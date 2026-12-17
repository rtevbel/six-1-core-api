import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes } from 'crypto';
import { RpcException } from '@nestjs/microservices';
import { In, Repository } from 'typeorm';
import { TenantUsersService } from '../../tenants/tenant_users/tenant_users.service';
import { ProcessInstanceEntity } from '../entities/process_instance.entity';
import { ProcessInstanceStepEntity } from '../process_instance_steps/entities/process_instance_step.entity';
import { ProcessRunnerService } from '../process-runner.service';
import { StepOrchestratorService } from '../../automation/step-orchestrator.service';
import { ProcessLifecycleFacade } from '../../automation/process-lifecycle.facade';
import { DEBOER_CUSTOMER_ONBOARDING_DP_A_NAME } from '../../process_templates/seed/deboer-customer-onboarding-processes.seed';
import { ProcessPublicAccessTokenEntity } from './entities/process_public_access_token.entity';
import {
  PROCESS_PUBLIC_ACCESS_DEFAULT_TTL_HOURS,
  PROCESS_PUBLIC_ACCESS_GENERIC_CONFIRMATION,
  PROCESS_PUBLIC_ACCESS_MAX_TTL_HOURS,
} from './constants';
import {
  DEFAULT_PUBLIC_ONBOARDING_EMBED_TTL_DAYS,
  PUBLIC_ONBOARDING_EMBED_HMAC_SECRET_KEY,
  PUBLIC_ONBOARDING_EMBED_KEY_REQUIRED_KEY,
} from './public-onboarding-embed.constants';
import {
  signPublicOnboardingEmbedKey,
  verifyPublicOnboardingEmbedKey,
} from './public-onboarding-embed-credential.util';
import { PublicOnboardingStartRateLimitService } from './public-onboarding-start-rate-limit.service';
import type { IssueProcessPublicAccessTokenDto } from './dto/issue-process-public-access-token.dto';
import type { IssuePublicOnboardingEmbedKeyDto } from './dto/issue-public-onboarding-embed-key.dto';
import type { RevokeProcessPublicAccessTokenDto } from './dto/revoke-process-public-access-token.dto';
import type { StartPublicOnboardingDto } from './dto/start-public-onboarding.dto';
import type {
  CompleteProcessStepByPublicTokenResult,
  IssueProcessPublicAccessTokenResult,
  IssuePublicOnboardingEmbedKeyResult,
  PublicAccessBrand,
  PublicFormField,
  PublicFormFieldOption,
  PublicFormPayload,
  PublicProcessRunnerObjectBinding,
  PublicProcessRunnerPayload,
  SaveProcessStepDraftByPublicTokenResult,
  StartPublicOnboardingResult,
  ValidateProcessPublicAccessTokenResult,
} from './interfaces/process-public-access.interfaces';

type TenantBrandRow = {
  tenant_id: number;
  tenant_indentifier: string | null;
  name: string | null;
  branding_logo: string | null;
  primary_color: string | null;
};

@Injectable()
export class ProcessPublicAccessService {
  constructor(
    @InjectRepository(ProcessPublicAccessTokenEntity)
    private readonly tokenRepository: Repository<ProcessPublicAccessTokenEntity>,
    @InjectRepository(ProcessInstanceEntity)
    private readonly processInstanceRepository: Repository<ProcessInstanceEntity>,
    @InjectRepository(ProcessInstanceStepEntity)
    private readonly stepRepository: Repository<ProcessInstanceStepEntity>,
    private readonly tenantUsers: TenantUsersService,
    private readonly processRunner: ProcessRunnerService,
    private readonly orchestrator: StepOrchestratorService,
    private readonly processLifecycle: ProcessLifecycleFacade,
    private readonly configService: ConfigService,
    private readonly startRateLimit: PublicOnboardingStartRateLimitService,
  ) {}

  /**
   * Authenticated: issue signed embed credential for website HTML.
   * Not a process token — pair with CAPTCHA + gateway rate limits on start.
   */
  async issuePublicOnboardingEmbedKey(
    userId: number,
    dto: IssuePublicOnboardingEmbedKeyDto,
  ): Promise<IssuePublicOnboardingEmbedKeyResult> {
    await this.tenantUsers.assertTenantAccess(userId, dto.tenantId);
    const secret = this.requireEmbedHmacSecret();
    const tenant = await this.resolveTenantById(dto.tenantId);
    const tenantKey = (dto.tenantKey?.trim() || tenant.tenantKey).trim();
    if (tenantKey !== tenant.tenantKey) {
      throw new RpcException(
        'tenantKey must match the tenant identifier for this tenantId.',
      );
    }

    const ttlDays =
      dto.ttlDays === undefined
        ? DEFAULT_PUBLIC_ONBOARDING_EMBED_TTL_DAYS
        : dto.ttlDays;
    const iat = Date.now();
    const exp =
      ttlDays && ttlDays > 0 ? iat + ttlDays * 24 * 60 * 60 * 1000 : null;
    const embedKey = signPublicOnboardingEmbedKey(
      { v: 1, tenantKey, iat, exp },
      secret,
    );

    return {
      embedKey,
      tenantId: tenant.tenantId,
      tenantKey,
      issuedAt: new Date(iat).toISOString(),
      expiresAt: exp != null ? new Date(exp).toISOString() : null,
    };
  }

  /**
   * Website embed / public page: tenantKey (+ signed embedKey) → start DP-A + mint Step 1 token.
   * No JWT; no staff action per visitor. CAPTCHA belongs at gateway/FE.
   */
  async startPublicOnboarding(
    dto: StartPublicOnboardingDto,
  ): Promise<StartPublicOnboardingResult> {
    const tenantKey = String(dto.tenantKey ?? '').trim();
    if (!tenantKey) {
      throw new RpcException('tenantKey is required.');
    }

    this.assertEmbedKeyAllowed(tenantKey, dto.embedKey);

    const rate = this.startRateLimit.checkAndRecord({
      tenantKey,
      clientKey: dto.clientKey,
    });
    if (!rate.allowed) {
      throw new RpcException(
        `Public onboarding start rate limit exceeded. Retry after ${rate.retryAfterSeconds}s.`,
      );
    }

    const entrySource = dto.entrySource ?? 'public';
    const tenant = await this.resolveTenantByKey(tenantKey);
    const templateId = await this.resolvePublicOnboardingTemplateId(
      tenant.tenantId,
    );
    const actorUserId = await this.resolvePublicStartActorUserId(
      tenant.tenantId,
    );

    const started = await this.processLifecycle.startWorkflowProcess({
      tenantId: tenant.tenantId,
      createdBy: actorUserId,
      templateId,
      context: {
        source: entrySource,
        tenantKey,
        ...(dto.leadChannel ? { leadChannel: dto.leadChannel } : {}),
      },
      subjectMetadata: {
        source: entrySource,
        tenantKey,
        publicEntry: true,
      },
    });

    if (started.firstStepInstanceId) {
      await this.orchestrator.attemptAdvance(started.firstStepInstanceId, {
        cause: 'manual',
        correlationId: started.correlationId,
        actorTenantUserId: actorUserId,
      });
    }

    const stepInstanceId =
      started.firstStepInstanceId ??
      (await this.findFirstStepInstanceId(started.processInstanceId));
    if (!stepInstanceId) {
      throw new RpcException(
        'Public onboarding process started without a Step 1 instance.',
      );
    }

    const minted = await this.mintToken({
      tenantId: tenant.tenantId,
      processInstanceId: started.processInstanceId,
      allowedStepInstanceIds: [stepInstanceId],
      entrySource,
      ttlHours: dto.ttlHours,
      createdBy: actorUserId,
    });

    const brand = await this.loadBrand(tenant.tenantId, entrySource);
    const confirmationMessage = await this.resolveConfirmationMessage([
      stepInstanceId,
    ]);

    return {
      token: minted.token,
      tokenPrefix: minted.tokenPrefix,
      expiresAt: minted.expiresAt,
      processInstanceId: started.processInstanceId,
      stepInstanceId,
      allowedStepInstanceIds: [stepInstanceId],
      entrySource,
      brand,
      confirmationMessage,
    };
  }

  async issue(
    userId: number,
    dto: IssueProcessPublicAccessTokenDto,
  ): Promise<IssueProcessPublicAccessTokenResult> {
    await this.tenantUsers.assertTenantAccess(userId, dto.tenantId);

    const instance = await this.processInstanceRepository.findOne({
      where: {
        processInstanceId: dto.processInstanceId,
        tenantId: dto.tenantId,
      },
    });
    if (!instance) {
      throw new RpcException('Process instance not found for tenant.');
    }

    const uniqueStepIds = [
      ...new Set(
        (dto.allowedStepInstanceIds?.length
          ? dto.allowedStepInstanceIds
          : dto.stepInstanceId != null
            ? [dto.stepInstanceId]
            : []
        ).map(Number),
      ),
    ];
    if (!uniqueStepIds.length) {
      throw new RpcException(
        'allowedStepInstanceIds or stepInstanceId is required.',
      );
    }

    const steps = await this.stepRepository.find({
      where: {
        stepInstanceId: In(uniqueStepIds),
        processInstanceId: dto.processInstanceId,
      },
    });
    if (steps.length !== uniqueStepIds.length) {
      throw new RpcException(
        'One or more allowed steps do not belong to this process instance.',
      );
    }

    return this.mintToken({
      tenantId: dto.tenantId,
      processInstanceId: dto.processInstanceId,
      allowedStepInstanceIds: uniqueStepIds,
      entrySource: dto.entrySource ?? 'public',
      ttlHours: dto.ttlHours,
      createdBy: userId,
    });
  }

  async revoke(
    userId: number,
    dto: RevokeProcessPublicAccessTokenDto,
  ): Promise<{ status: 'revoked'; processPublicAccessTokenId: number }> {
    await this.tenantUsers.assertTenantAccess(userId, dto.tenantId);

    const token = await this.loadTokenForTenant(dto);
    if (token.status === 'revoked') {
      return {
        status: 'revoked',
        processPublicAccessTokenId: token.processPublicAccessTokenId,
      };
    }

    token.status = 'revoked';
    token.revokedAt = new Date();
    await this.tokenRepository.save(token);

    return {
      status: 'revoked',
      processPublicAccessTokenId: token.processPublicAccessTokenId,
    };
  }

  async validate(
    rawToken: string,
  ): Promise<ValidateProcessPublicAccessTokenResult> {
    const loaded = await this.loadActiveTokenOrReason(rawToken);
    if (!loaded.ok) {
      return { valid: false, reason: loaded.reason };
    }

    const { token } = loaded;
    const brand = await this.loadBrand(token.tenantId, token.entrySource);
    const confirmationMessage = await this.resolveConfirmationMessage(
      token.allowedStepInstanceIds,
    );

    return {
      valid: true,
      ...brand,
      processInstanceId: token.processInstanceId,
      allowedStepInstanceIds: token.allowedStepInstanceIds,
      entrySource: token.entrySource,
      expiresAt: token.expiresAt.toISOString(),
      status: token.status,
      confirmationMessage,
    };
  }

  async getRunnerByToken(
    rawToken: string,
  ): Promise<PublicProcessRunnerPayload> {
    const loaded = await this.loadActiveTokenOrReason(rawToken);
    if (!loaded.ok) {
      throw new RpcException(loaded.reason);
    }

    const { token } = loaded;
    const brand = await this.loadBrand(token.tenantId, token.entrySource);
    const confirmationMessage = await this.resolveConfirmationMessage(
      token.allowedStepInstanceIds,
    );

    const payload = await this.processRunner.buildPayload(
      token.createdBy,
      token.processInstanceId,
      token.tenantId,
    );

    const allowed = new Set(token.allowedStepInstanceIds.map(Number));
    const filteredSteps = payload.steps.filter((step) =>
      allowed.has(step.stepInstanceId),
    );

    const enrichedSteps = [];
    for (const step of filteredSteps) {
      const objectBindings: PublicProcessRunnerObjectBinding[] = [];
      for (const binding of step.objectBindings ?? []) {
        const publicForm = await this.buildPublicForm(
          token.tenantId,
          binding,
        );
        objectBindings.push(
          publicForm ? { ...binding, publicForm } : { ...binding },
        );
      }
      enrichedSteps.push({ ...step, objectBindings });
    }

    return {
      ...payload,
      steps: enrichedSteps,
      brand,
      confirmationMessage,
      publicAccess: {
        allowedStepInstanceIds: token.allowedStepInstanceIds,
        entrySource: token.entrySource,
        expiresAt: token.expiresAt.toISOString(),
      },
    };
  }

  async saveDraftByToken(
    rawToken: string,
    stepInstanceId: number,
    values: Record<string, unknown>,
  ): Promise<SaveProcessStepDraftByPublicTokenResult> {
    const loaded = await this.loadActiveTokenOrReason(rawToken);
    if (!loaded.ok) {
      throw new RpcException(loaded.reason);
    }

    const { token } = loaded;
    this.assertStepAllowed(token, stepInstanceId);

    if (!values || typeof values !== 'object' || Array.isArray(values)) {
      throw new RpcException('values must be an object.');
    }

    const merged = await this.persistPublicIntakeValues(
      token.tenantId,
      stepInstanceId,
      values,
      { requireInstance: true },
    );

    return {
      processInstanceId: token.processInstanceId,
      stepInstanceId,
      status: 'saved',
      values: merged,
    };
  }

  async completeStepByToken(
    rawToken: string,
    stepInstanceId: number,
    correlationId?: string,
    values?: Record<string, unknown>,
  ): Promise<CompleteProcessStepByPublicTokenResult> {
    const loaded = await this.loadActiveTokenOrReason(rawToken);
    if (!loaded.ok) {
      throw new RpcException(loaded.reason);
    }

    const { token } = loaded;
    this.assertStepAllowed(token, stepInstanceId);

    if (values && typeof values === 'object' && !Array.isArray(values)) {
      await this.persistPublicIntakeValues(
        token.tenantId,
        stepInstanceId,
        values,
        { requireInstance: false },
      );
    }

    await this.orchestrator.markCompleted(stepInstanceId, {
      cause: 'manual',
      correlationId,
      actorTenantUserId: token.createdBy,
      failOnPrecondition: true,
      expectedProcessInstanceId: token.processInstanceId,
      expectedTenantId: token.tenantId,
    });

    token.status = 'consumed';
    token.consumedAt = new Date();
    await this.tokenRepository.save(token);

    const confirmationMessage = await this.resolveConfirmationMessage([
      stepInstanceId,
    ]);

    return {
      processInstanceId: token.processInstanceId,
      stepInstanceId,
      status: 'completed',
      tokenStatus: 'consumed',
      confirmation: {
        received: true,
        message: confirmationMessage,
      },
    };
  }

  private assertStepAllowed(
    token: ProcessPublicAccessTokenEntity,
    stepInstanceId: number,
  ): void {
    const allowed = token.allowedStepInstanceIds.map(Number);
    if (!allowed.includes(Number(stepInstanceId))) {
      throw new RpcException(
        'Step is not allowed for this public access token.',
      );
    }
  }

  private async loadBrand(
    tenantId: number,
    entrySource: string,
  ): Promise<PublicAccessBrand> {
    const rows: TenantBrandRow[] = await this.tokenRepository.manager.query(
      `
      SELECT t.tenant_id,
             t.tenant_indentifier,
             t.name,
             tc.branding_logo,
             NULL AS primary_color
        FROM tenants t
        LEFT JOIN tenant_configurations tc ON tc.tenant_id = t.tenant_id
       WHERE t.tenant_id = ?
       LIMIT 1
      `,
      [tenantId],
    );
    const row = rows[0];
    const tenantName = row?.name?.trim() || null;
    const tenantKey = row?.tenant_indentifier?.trim() || null;
    const brand: PublicAccessBrand = {
      tenantId,
      tenantKey,
      tenantName,
      brandName: tenantName,
      brandMark: this.deriveBrandMark(tenantName),
      brandSub: this.entrySourceLabel(entrySource),
      logoUrl: row?.branding_logo?.trim() || null,
    };
    const primary = row?.primary_color?.trim();
    if (primary) {
      brand.primaryColor = primary;
    }
    return brand;
  }

  private deriveBrandMark(tenantName: string | null): string | null {
    if (!tenantName) {
      return null;
    }
    const parts = tenantName.split(/\s+/).filter(Boolean);
    if (!parts.length) {
      return null;
    }
    if (parts.length === 1) {
      return parts[0].slice(0, 2).toUpperCase();
    }
    return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
  }

  private entrySourceLabel(entrySource: string): string {
    switch (entrySource) {
      case 'invite':
        return 'Invitation';
      case 'quotation':
        return 'Quotation request';
      case 'internal_uat':
        return 'Internal';
      default:
        return 'Public request';
    }
  }

  private async resolveConfirmationMessage(
    stepInstanceIds: number[],
  ): Promise<string> {
    if (!stepInstanceIds.length) {
      return PROCESS_PUBLIC_ACCESS_GENERIC_CONFIRMATION;
    }

    const rows: Array<{ step_extensions_json: unknown }> =
      await this.tokenRepository.manager.query(
        `
        SELECT step_extensions_json
          FROM process_instance_steps
         WHERE step_instance_id IN (${stepInstanceIds.map(() => '?').join(',')})
         ORDER BY step_order ASC
         LIMIT 1
        `,
        stepInstanceIds,
      );

    const ext = this.parseJsonObject(rows[0]?.step_extensions_json);
    const ui =
      ext?.ui && typeof ext.ui === 'object' && !Array.isArray(ext.ui)
        ? (ext.ui as Record<string, unknown>)
        : null;
    const fromStep =
      typeof ui?.confirmationMessage === 'string'
        ? ui.confirmationMessage.trim()
        : '';
    return fromStep || PROCESS_PUBLIC_ACCESS_GENERIC_CONFIRMATION;
  }

  private async buildPublicForm(
    tenantId: number,
    binding: {
      configObjectId: number;
      objectType: string;
      instanceId?: number;
      stepObjectInstanceId: number;
      defaultValues?: Record<string, unknown> | null;
      resolutionMode?: string;
    },
  ): Promise<PublicFormPayload | null> {
    if (binding.resolutionMode && binding.resolutionMode !== 'standalone') {
      // Public Step 1 is standalone draft OD; still attach field catalog when instance exists.
    }

    const fieldRows: Array<{
      field_key: string;
      label: string;
      description: string | null;
      field_type: string;
      is_required: number;
      section_key: string | null;
      order_index: number;
      default_value: unknown;
      validation_json: unknown;
    }> = await this.tokenRepository.manager.query(
      `
      SELECT field_key, label, description, field_type, is_required,
             section_key, order_index, default_value, validation_json
        FROM config_object_fields
       WHERE config_object_id = ?
         AND (is_system = 0 OR is_system IS NULL)
       ORDER BY order_index ASC, config_object_field_id ASC
      `,
      [binding.configObjectId],
    );

    const fields: PublicFormField[] = fieldRows.map((row) => {
      const validation = this.parseJsonObject(row.validation_json);
      const field: PublicFormField = {
        fieldKey: String(row.field_key),
        label: String(row.label),
        description: row.description ?? null,
        fieldType: String(row.field_type),
        required: Boolean(row.is_required),
        sectionKey: row.section_key ?? null,
        orderIndex: Number(row.order_index ?? 0),
        defaultValue: this.parseJsonValue(row.default_value),
        validation,
      };
      const options = this.extractFieldOptions(validation);
      if (options?.length) {
        field.options = options;
      }
      return field;
    });

    let payload: Record<string, unknown> = {};
    const instanceId =
      binding.instanceId != null ? Number(binding.instanceId) : null;
    if (instanceId) {
      const payloadRows: Array<{ payload: unknown }> =
        await this.tokenRepository.manager.query(
          `
          SELECT payload
            FROM config_custom_object_instances
           WHERE config_custom_object_instance_id = ?
             AND tenant_id = ?
           LIMIT 1
          `,
          [instanceId, tenantId],
        );
      payload = this.parseJsonObject(payloadRows[0]?.payload) ?? {};
    }

    const values = this.mergeEmptyOnly(
      binding.defaultValues ?? null,
      payload,
    );

    return {
      configObjectId: binding.configObjectId,
      objectType: binding.objectType,
      instanceId,
      stepObjectInstanceId: binding.stepObjectInstanceId,
      fields,
      values,
    };
  }

  private extractFieldOptions(
    validation: Record<string, unknown> | null,
  ): PublicFormFieldOption[] | undefined {
    if (!validation) {
      return undefined;
    }
    const enumValues = validation.enum;
    if (!Array.isArray(enumValues) || !enumValues.length) {
      return undefined;
    }
    const labelsRaw = validation['x-enumLabels'];
    const labelMap =
      labelsRaw && typeof labelsRaw === 'object' && !Array.isArray(labelsRaw)
        ? (labelsRaw as Record<string, unknown>)
        : {};

    return enumValues.map((value) => {
      const key = String(value);
      const label =
        typeof labelMap[key] === 'string' ? String(labelMap[key]) : key;
      return { value: key, label };
    });
  }

  /** Display seed: fill empty payload keys from binding.defaultValues only. */
  private mergeEmptyOnly(
    defaults: Record<string, unknown> | null,
    payload: Record<string, unknown>,
  ): Record<string, unknown> {
    const merged: Record<string, unknown> = { ...payload };
    for (const [key, value] of Object.entries(defaults ?? {})) {
      if (
        merged[key] === undefined ||
        merged[key] === null ||
        merged[key] === ''
      ) {
        merged[key] = value;
      }
    }
    return merged;
  }

  /**
   * Persist public Step 1 field values onto the bound standalone instance payload.
   * Column is `config_custom_object_instance_id` (not `instance_id`).
   */
  private async persistPublicIntakeValues(
    tenantId: number,
    stepInstanceId: number,
    values: Record<string, unknown>,
    opts: { requireInstance: boolean },
  ): Promise<Record<string, unknown>> {
    const rows: Array<{
      config_custom_object_instance_id: number | null;
      payload: unknown;
    }> = await this.tokenRepository.manager.query(
      `
      SELECT oi.config_custom_object_instance_id AS config_custom_object_instance_id,
             coi.payload AS payload
        FROM process_instance_step_object_instances oi
        LEFT JOIN config_custom_object_instances coi
          ON coi.config_custom_object_instance_id = oi.config_custom_object_instance_id
         AND coi.tenant_id = ?
       WHERE oi.step_instance_id = ?
         AND oi.config_custom_object_instance_id IS NOT NULL
       ORDER BY oi.step_object_instance_id ASC
       LIMIT 1
      `,
      [tenantId, stepInstanceId],
    );

    const row = rows[0];
    if (!row?.config_custom_object_instance_id) {
      if (opts.requireInstance) {
        throw new RpcException(
          'No standalone form instance is bound to this step yet.',
        );
      }
      return values;
    }

    const existing = this.parseJsonObject(row.payload) ?? {};
    const merged: Record<string, unknown> = { ...existing, ...values };

    await this.tokenRepository.manager.query(
      `
      UPDATE config_custom_object_instances
         SET payload = ?, updated_at = NOW(6)
       WHERE config_custom_object_instance_id = ?
         AND tenant_id = ?
      `,
      [
        JSON.stringify(merged),
        row.config_custom_object_instance_id,
        tenantId,
      ],
    );

    return merged;
  }

  private async loadTokenForTenant(
    dto: RevokeProcessPublicAccessTokenDto,
  ): Promise<ProcessPublicAccessTokenEntity> {
    let token: ProcessPublicAccessTokenEntity | null = null;

    if (dto.processPublicAccessTokenId) {
      token = await this.tokenRepository.findOne({
        where: {
          processPublicAccessTokenId: dto.processPublicAccessTokenId,
          tenantId: dto.tenantId,
        },
      });
    } else if (dto.token) {
      token = await this.tokenRepository.findOne({
        where: {
          tokenHash: this.hashToken(dto.token),
          tenantId: dto.tenantId,
        },
      });
    }

    if (!token) {
      throw new RpcException('Public access token not found.');
    }
    return token;
  }

  private async loadActiveTokenOrReason(
    rawToken: string,
  ): Promise<
    | { ok: true; token: ProcessPublicAccessTokenEntity }
    | { ok: false; reason: string }
  > {
    const trimmed = String(rawToken ?? '').trim();
    if (trimmed.length < 16) {
      return { ok: false, reason: 'Invalid public access token.' };
    }

    const token = await this.tokenRepository.findOne({
      where: { tokenHash: this.hashToken(trimmed) },
    });
    if (!token) {
      return { ok: false, reason: 'Invalid public access token.' };
    }

    if (token.status === 'revoked') {
      return { ok: false, reason: 'Public access token has been revoked.' };
    }
    if (token.status === 'consumed') {
      return { ok: false, reason: 'Public access token has already been used.' };
    }
    if (token.expiresAt.getTime() <= Date.now()) {
      if (token.status === 'active') {
        token.status = 'expired';
        await this.tokenRepository.save(token);
      }
      return { ok: false, reason: 'Public access token has expired.' };
    }
    if (token.status !== 'active') {
      return { ok: false, reason: 'Public access token is not active.' };
    }

    return { ok: true, token };
  }

  private parseJsonObject(value: unknown): Record<string, unknown> | null {
    if (value == null) {
      return null;
    }
    if (typeof value === 'string') {
      if (!value.trim()) {
        return null;
      }
      try {
        const parsed = JSON.parse(value) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
        return null;
      } catch {
        return null;
      }
    }
    if (typeof value === 'object' && !Array.isArray(value)) {
      return value as Record<string, unknown>;
    }
    return null;
  }

  private parseJsonValue(value: unknown): unknown {
    if (typeof value !== 'string') {
      return value ?? null;
    }
    if (!value.trim()) {
      return null;
    }
    try {
      return JSON.parse(value) as unknown;
    } catch {
      return value;
    }
  }

  private async mintToken(params: {
    tenantId: number;
    processInstanceId: number;
    allowedStepInstanceIds: number[];
    entrySource: string;
    ttlHours?: number;
    createdBy: number;
  }): Promise<IssueProcessPublicAccessTokenResult> {
    const ttlHours = Math.min(
      Math.max(
        params.ttlHours ?? PROCESS_PUBLIC_ACCESS_DEFAULT_TTL_HOURS,
        1,
      ),
      PROCESS_PUBLIC_ACCESS_MAX_TTL_HOURS,
    );
    const rawToken = this.generateRawToken();
    const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000);

    const entity = this.tokenRepository.create({
      tenantId: params.tenantId,
      processInstanceId: params.processInstanceId,
      tokenHash: this.hashToken(rawToken),
      tokenPrefix: rawToken.slice(0, 8),
      allowedStepInstanceIds: params.allowedStepInstanceIds,
      entrySource: params.entrySource,
      status: 'active',
      expiresAt,
      revokedAt: null,
      consumedAt: null,
      createdBy: params.createdBy,
    });
    const saved = await this.tokenRepository.save(entity);

    return {
      processPublicAccessTokenId: saved.processPublicAccessTokenId,
      token: rawToken,
      tokenPrefix: saved.tokenPrefix,
      tenantId: saved.tenantId,
      processInstanceId: saved.processInstanceId,
      allowedStepInstanceIds: saved.allowedStepInstanceIds,
      entrySource: saved.entrySource,
      expiresAt: saved.expiresAt.toISOString(),
      status: 'active',
    };
  }

  private assertEmbedKeyAllowed(
    tenantKey: string,
    embedKey: string | undefined,
  ): void {
    const required = this.isEmbedKeyRequired();
    const secret = this.getEmbedHmacSecret();

    if (required) {
      if (!secret) {
        throw new RpcException(
          'Public onboarding embed signing is not configured.',
        );
      }
      if (!embedKey?.trim()) {
        throw new RpcException('embedKey is required for public onboarding.');
      }
    }

    if (!embedKey?.trim()) {
      return;
    }
    if (!secret) {
      throw new RpcException(
        'embedKey was provided but PUBLIC_ONBOARDING_EMBED_HMAC_SECRET is not set.',
      );
    }

    const verified = verifyPublicOnboardingEmbedKey(
      embedKey,
      secret,
      tenantKey,
    );
    if (!verified.ok) {
      throw new RpcException(verified.reason);
    }
  }

  private isEmbedKeyRequired(): boolean {
    const raw = String(
      this.configService.get(PUBLIC_ONBOARDING_EMBED_KEY_REQUIRED_KEY) ?? '',
    )
      .trim()
      .toLowerCase();
    return raw === 'true' || raw === '1' || raw === 'yes' || raw === 'on';
  }

  private getEmbedHmacSecret(): string | null {
    const secret = String(
      this.configService.get(PUBLIC_ONBOARDING_EMBED_HMAC_SECRET_KEY) ?? '',
    ).trim();
    return secret || null;
  }

  private requireEmbedHmacSecret(): string {
    const secret = this.getEmbedHmacSecret();
    if (!secret) {
      throw new RpcException(
        'PUBLIC_ONBOARDING_EMBED_HMAC_SECRET is not configured.',
      );
    }
    return secret;
  }

  private async resolveTenantByKey(
    tenantKey: string,
  ): Promise<{ tenantId: number; tenantKey: string }> {
    const rows: Array<{ tenant_id: number; tenant_indentifier: string }> =
      await this.tokenRepository.manager.query(
        `
        SELECT tenant_id, tenant_indentifier
          FROM tenants
         WHERE tenant_indentifier = ?
         LIMIT 1
        `,
        [tenantKey],
      );
    if (!rows[0]?.tenant_id) {
      throw new RpcException('Unknown tenant for public onboarding.');
    }
    return {
      tenantId: Number(rows[0].tenant_id),
      tenantKey: String(rows[0].tenant_indentifier),
    };
  }

  private async resolveTenantById(
    tenantId: number,
  ): Promise<{ tenantId: number; tenantKey: string }> {
    const rows: Array<{ tenant_id: number; tenant_indentifier: string }> =
      await this.tokenRepository.manager.query(
        `
        SELECT tenant_id, tenant_indentifier
          FROM tenants
         WHERE tenant_id = ?
         LIMIT 1
        `,
        [tenantId],
      );
    if (!rows[0]?.tenant_id) {
      throw new RpcException('Tenant not found.');
    }
    return {
      tenantId: Number(rows[0].tenant_id),
      tenantKey: String(rows[0].tenant_indentifier),
    };
  }

  /**
   * Prefer a published tenant template whose Step 1 has ui.publicEntry;
   * fall back to De Boer DP-A name for the pilot pack.
   */
  private async resolvePublicOnboardingTemplateId(
    tenantId: number,
  ): Promise<number> {
    const byFlag: Array<{ process_template_id: number }> =
      await this.tokenRepository.manager.query(
        `
        SELECT pt.process_template_id
          FROM process_templates pt
          JOIN process_template_steps pts
            ON pts.process_template_id = pt.process_template_id
         WHERE pt.tenant_id = ?
           AND pt.status = 'PUBLISHED'
           AND pts.step_order = 1
           AND JSON_CONTAINS(pts.step_extensions_json, 'true', '$.ui.publicEntry')
         ORDER BY pt.process_template_id ASC
         LIMIT 1
        `,
        [tenantId],
      );
    if (byFlag[0]?.process_template_id) {
      return Number(byFlag[0].process_template_id);
    }

    const byName: Array<{ process_template_id: number }> =
      await this.tokenRepository.manager.query(
        `
        SELECT pt.process_template_id
          FROM process_templates pt
          JOIN process_template_descriptions d
            ON d.process_template_id = pt.process_template_id
         WHERE pt.tenant_id = ?
           AND pt.status = 'PUBLISHED'
           AND d.language_id = 1
           AND d.name = ?
         LIMIT 1
        `,
        [tenantId, DEBOER_CUSTOMER_ONBOARDING_DP_A_NAME],
      );
    if (byName[0]?.process_template_id) {
      return Number(byName[0].process_template_id);
    }

    throw new RpcException(
      'No public customer-onboarding process template is published for this tenant.',
    );
  }

  private async resolvePublicStartActorUserId(
    tenantId: number,
  ): Promise<number> {
    const systemRows: Array<{ user_id: number }> =
      await this.tokenRepository.manager.query(
        `SELECT user_id FROM users WHERE username = 'system' LIMIT 1`,
      );
    if (systemRows[0]?.user_id) {
      return Number(systemRows[0].user_id);
    }

    const tenantUserRows: Array<{ user_id: number }> =
      await this.tokenRepository.manager.query(
        `
        SELECT user_id
          FROM tenant_users
         WHERE tenant_id = ?
         ORDER BY tenant_user_id ASC
         LIMIT 1
        `,
        [tenantId],
      );
    if (tenantUserRows[0]?.user_id) {
      return Number(tenantUserRows[0].user_id);
    }

    throw new RpcException(
      'Cannot start public onboarding: no system or tenant actor user.',
    );
  }

  private async findFirstStepInstanceId(
    processInstanceId: number,
  ): Promise<number | null> {
    const rows: Array<{ step_instance_id: number }> =
      await this.tokenRepository.manager.query(
        `
        SELECT step_instance_id
          FROM process_instance_steps
         WHERE process_instance_id = ?
         ORDER BY step_order ASC
         LIMIT 1
        `,
        [processInstanceId],
      );
    return rows[0]?.step_instance_id
      ? Number(rows[0].step_instance_id)
      : null;
  }

  private generateRawToken(): string {
    return randomBytes(32).toString('base64url');
  }

  private hashToken(rawToken: string): string {
    return createHash('sha256').update(rawToken).digest('hex');
  }
}
