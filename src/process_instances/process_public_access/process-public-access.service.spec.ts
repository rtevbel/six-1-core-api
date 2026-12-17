import { RpcException } from '@nestjs/microservices';
import { ProcessPublicAccessService } from './process-public-access.service';

describe('ProcessPublicAccessService', () => {
  const tenantUsers = { assertTenantAccess: jest.fn() };
  const processRunner = { buildPayload: jest.fn() };
  const orchestrator = { markCompleted: jest.fn(), attemptAdvance: jest.fn() };
  const processLifecycle = { startWorkflowProcess: jest.fn() };
  const configService = { get: jest.fn() };
  const startRateLimit = {
    checkAndRecord: jest.fn(
      (): { allowed: boolean; retryAfterSeconds?: number } => ({
        allowed: true,
      }),
    ),
  };

  const tokenRepository = {
    create: jest.fn((v) => v),
    save: jest.fn(async (v) => ({
      ...v,
      processPublicAccessTokenId: 9,
    })),
    findOne: jest.fn(),
    manager: {
      query: jest.fn(),
    },
  };

  const processInstanceRepository = {
    findOne: jest.fn(),
  };

  const stepRepository = {
    find: jest.fn(),
  };

  let service: ProcessPublicAccessService;

  beforeEach(() => {
    jest.clearAllMocks();
    configService.get.mockReturnValue(undefined);
    startRateLimit.checkAndRecord.mockReturnValue({ allowed: true });
    tokenRepository.manager.query.mockImplementation(async (sql: string) => {
      if (sql.includes('FROM tenants') && sql.includes('tenant_indentifier = ?')) {
        return [{ tenant_id: 32, tenant_indentifier: 'deboer-bouw' }];
      }
      if (
        sql.includes('FROM tenants') &&
        sql.includes('WHERE tenant_id = ?') &&
        !sql.includes('branding_logo')
      ) {
        return [{ tenant_id: 32, tenant_indentifier: 'deboer-bouw' }];
      }
      if (sql.includes('FROM tenants') || sql.includes('FROM tenants t')) {
        return [
          {
            tenant_id: 32,
            tenant_indentifier: 'deboer-bouw',
            name: 'Demo Tenant',
            branding_logo: 'https://cdn.example/logo.png',
            primary_color: null,
          },
        ];
      }
      if (sql.includes('JSON_CONTAINS')) {
        return [{ process_template_id: 501 }];
      }
      if (sql.includes('username = \'system\'')) {
        return [{ user_id: 1 }];
      }
      if (sql.includes('step_extensions_json')) {
        return [
          {
            step_extensions_json: JSON.stringify({
              ui: { confirmationMessage: 'Thanks — we got your request.' },
            }),
          },
        ];
      }
      if (sql.includes('config_object_fields')) {
        return [
          {
            field_key: 'contact_email',
            label: 'Email',
            description: 'Contact email',
            field_type: 'text',
            is_required: 1,
            section_key: 'contact',
            order_index: 10,
            default_value: '""',
            validation_json: JSON.stringify({ type: 'string', format: 'email' }),
          },
        ];
      }
      if (sql.includes('FROM config_custom_object_instances')) {
        return [{ payload: JSON.stringify({ contact_email: 'a@b.com' }) }];
      }
      if (sql.includes('process_instance_step_object_instances')) {
        return [
          {
            config_custom_object_instance_id: 55,
            payload: JSON.stringify({ contact_email: 'old@x.com' }),
          },
        ];
      }
      return [];
    });

    service = new ProcessPublicAccessService(
      tokenRepository as never,
      processInstanceRepository as never,
      stepRepository as never,
      tenantUsers as never,
      processRunner as never,
      orchestrator as never,
      processLifecycle as never,
      configService as never,
      startRateLimit as never,
    );
  });

  it('startPublicOnboarding starts DP-A and mints a Step 1 token', async () => {
    processLifecycle.startWorkflowProcess.mockResolvedValue({
      processInstanceId: 100,
      firstStepInstanceId: 11,
      correlationId: 'corr-1',
    });
    orchestrator.attemptAdvance.mockResolvedValue(undefined);

    const result = await service.startPublicOnboarding({
      tenantKey: 'deboer-bouw',
      entrySource: 'public',
      leadChannel: 'website',
    });

    expect(processLifecycle.startWorkflowProcess).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: 32,
        templateId: 501,
        context: expect.objectContaining({
          source: 'public',
          tenantKey: 'deboer-bouw',
          leadChannel: 'website',
        }),
      }),
    );
    expect(orchestrator.attemptAdvance).toHaveBeenCalledWith(
      11,
      expect.objectContaining({ correlationId: 'corr-1' }),
    );
    expect(result.token.length).toBeGreaterThan(16);
    expect(result.processInstanceId).toBe(100);
    expect(result.stepInstanceId).toBe(11);
    expect(result.brand.tenantKey).toBe('deboer-bouw');
    expect(result.brand.brandName).toBe('Demo Tenant');
    expect(result.confirmationMessage).toBe('Thanks — we got your request.');
  });

  it('startPublicOnboarding rejects unknown tenantKey', async () => {
    tokenRepository.manager.query.mockImplementation(async (sql: string) => {
      if (sql.includes('tenant_indentifier = ?')) {
        return [];
      }
      return [];
    });

    await expect(
      service.startPublicOnboarding({ tenantKey: 'missing-tenant' }),
    ).rejects.toBeInstanceOf(RpcException);
  });

  it('startPublicOnboarding rejects when soft rate limit is exceeded', async () => {
    startRateLimit.checkAndRecord.mockReturnValue({
      allowed: false,
      retryAfterSeconds: 42,
    });

    await expect(
      service.startPublicOnboarding({ tenantKey: 'deboer-bouw' }),
    ).rejects.toBeInstanceOf(RpcException);
    expect(processLifecycle.startWorkflowProcess).not.toHaveBeenCalled();
  });

  it('startPublicOnboarding requires embedKey when configured', async () => {
    configService.get.mockImplementation((key: string) => {
      if (key === 'PUBLIC_ONBOARDING_EMBED_KEY_REQUIRED') return 'true';
      if (key === 'PUBLIC_ONBOARDING_EMBED_HMAC_SECRET') {
        return 'test-hmac-secret-value';
      }
      return undefined;
    });

    await expect(
      service.startPublicOnboarding({ tenantKey: 'deboer-bouw' }),
    ).rejects.toBeInstanceOf(RpcException);
    expect(processLifecycle.startWorkflowProcess).not.toHaveBeenCalled();
  });

  it('issuePublicOnboardingEmbedKey signs a tenant-bound credential', async () => {
    configService.get.mockImplementation((key: string) => {
      if (key === 'PUBLIC_ONBOARDING_EMBED_HMAC_SECRET') {
        return 'test-hmac-secret-value';
      }
      return undefined;
    });

    const result = await service.issuePublicOnboardingEmbedKey(7, {
      tenantId: 32,
      ttlDays: 30,
    });

    expect(tenantUsers.assertTenantAccess).toHaveBeenCalledWith(7, 32);
    expect(result.tenantKey).toBe('deboer-bouw');
    expect(result.embedKey.includes('.')).toBe(true);
    expect(result.expiresAt).not.toBeNull();
  });

  it('issues a token after tenant + step ownership checks', async () => {
    processInstanceRepository.findOne.mockResolvedValue({
      processInstanceId: 100,
      tenantId: 32,
    });
    stepRepository.find.mockResolvedValue([
      { stepInstanceId: 1, processInstanceId: 100 },
    ]);

    const result = await service.issue(7, {
      tenantId: 32,
      processInstanceId: 100,
      allowedStepInstanceIds: [1],
      entrySource: 'public',
      ttlHours: 24,
    });

    expect(tenantUsers.assertTenantAccess).toHaveBeenCalledWith(7, 32);
    expect(result.status).toBe('active');
    expect(result.token.length).toBeGreaterThan(16);
    expect(result.allowedStepInstanceIds).toEqual([1]);
  });

  it('issues when only singular stepInstanceId is provided', async () => {
    processInstanceRepository.findOne.mockResolvedValue({
      processInstanceId: 100,
      tenantId: 32,
    });
    stepRepository.find.mockResolvedValue([
      { stepInstanceId: 3, processInstanceId: 100 },
    ]);

    const result = await service.issue(7, {
      tenantId: 32,
      processInstanceId: 100,
      stepInstanceId: 3,
      allowedStepInstanceIds: [],
    } as never);

    expect(result.allowedStepInstanceIds).toEqual([3]);
  });

  it('rejects issue when steps do not belong to the instance', async () => {
    processInstanceRepository.findOne.mockResolvedValue({
      processInstanceId: 100,
      tenantId: 32,
    });
    stepRepository.find.mockResolvedValue([]);

    await expect(
      service.issue(7, {
        tenantId: 32,
        processInstanceId: 100,
        allowedStepInstanceIds: [99],
      }),
    ).rejects.toBeInstanceOf(RpcException);
  });

  it('validate returns branding fields for active token', async () => {
    tokenRepository.findOne.mockResolvedValue({
      processPublicAccessTokenId: 9,
      tenantId: 32,
      processInstanceId: 100,
      allowedStepInstanceIds: [1],
      entrySource: 'public',
      status: 'active',
      expiresAt: new Date(Date.now() + 60_000),
      createdBy: 7,
      tokenHash: 'x',
    });

    const result = await service.validate('a'.repeat(32));
    expect(result.valid).toBe(true);
    expect(result.tenantKey).toBe('deboer-bouw');
    expect(result.tenantName).toBe('Demo Tenant');
    expect(result.brandName).toBe('Demo Tenant');
    expect(result.logoUrl).toBe('https://cdn.example/logo.png');
    expect(result.confirmationMessage).toBe('Thanks — we got your request.');
  });

  it('validate returns invalid for unknown token', async () => {
    tokenRepository.findOne.mockResolvedValue(null);
    const result = await service.validate('not-a-real-token-value');
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/Invalid/);
  });

  it('getRunnerByToken attaches publicForm and brand', async () => {
    tokenRepository.findOne.mockResolvedValue({
      processPublicAccessTokenId: 9,
      tenantId: 32,
      processInstanceId: 100,
      allowedStepInstanceIds: [1],
      entrySource: 'quotation',
      status: 'active',
      expiresAt: new Date(Date.now() + 60_000),
      createdBy: 7,
      tokenHash: 'x',
    });
    processRunner.buildPayload.mockResolvedValue({
      processInstanceId: 100,
      steps: [
        {
          stepInstanceId: 1,
          objectBindings: [
            {
              stepObjectInstanceId: 10,
              bindingId: 1,
              configObjectId: 77,
              objectType: 'deboer_customer_intake',
              instanceId: 55,
              resolutionMode: 'standalone',
              status: 'active',
              lastError: null,
              defaultValues: { contact_email: '' },
            },
          ],
        },
        { stepInstanceId: 2, objectBindings: [] },
      ],
    });

    const result = await service.getRunnerByToken('a'.repeat(32));
    expect(result.steps).toHaveLength(1);
    expect(result.brand.brandName).toBe('Demo Tenant');
    expect(result.steps[0].objectBindings[0].publicForm?.fields[0].fieldKey).toBe(
      'contact_email',
    );
    expect(result.steps[0].objectBindings[0].publicForm?.values.contact_email).toBe(
      'a@b.com',
    );
  });

  it('saveDraftByToken updates payload without consuming token', async () => {
    const token = {
      processPublicAccessTokenId: 9,
      tenantId: 32,
      processInstanceId: 100,
      allowedStepInstanceIds: [1],
      entrySource: 'public',
      status: 'active',
      expiresAt: new Date(Date.now() + 60_000),
      createdBy: 7,
      tokenHash: 'x',
    };
    tokenRepository.findOne.mockResolvedValue(token);

    const result = await service.saveDraftByToken('a'.repeat(32), 1, {
      contact_email: 'new@x.com',
    });

    expect(result.status).toBe('saved');
    expect(result.values.contact_email).toBe('new@x.com');
    expect(token.status).toBe('active');
    expect(orchestrator.markCompleted).not.toHaveBeenCalled();
  });

  it('completeStepByToken persists values, consumes token, returns confirmation', async () => {
    const expiresAt = new Date(Date.now() + 60_000);
    const token = {
      processPublicAccessTokenId: 9,
      tenantId: 32,
      processInstanceId: 100,
      allowedStepInstanceIds: [1],
      entrySource: 'public',
      status: 'active',
      expiresAt,
      createdBy: 7,
      tokenHash: 'x',
    };
    tokenRepository.findOne.mockResolvedValue(token);
    orchestrator.markCompleted.mockResolvedValue(undefined);
    tokenRepository.save.mockImplementation(async (v) => v);

    const result = await service.completeStepByToken(
      'a'.repeat(32),
      1,
      undefined,
      { contact_email: 'done@x.com' },
    );

    expect(orchestrator.markCompleted).toHaveBeenCalled();
    expect(result.status).toBe('completed');
    expect(result.tokenStatus).toBe('consumed');
    expect(result.confirmation.received).toBe(true);
    expect(result.confirmation.message).toBe('Thanks — we got your request.');
  });
});
