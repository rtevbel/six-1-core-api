import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { RpcException } from '@nestjs/microservices';
import { AuthoringErrorCode } from './constants/authoring-error-codes';
import { RuntimeErrorCode } from './constants/runtime-error-codes';
import { DataSource, In, IsNull, Repository } from 'typeorm';
import { ProjectEntity } from '../projects/entities/project.entity';
import { ProjectMetaEntity } from '../projects/entities/project_meta.entity';
import { ConfigObjectsService } from './config_objects.service';
import { ConfigTemplateSetEntity } from './entities/config_template_set.entity';
import { ConfigObjectEntity } from './entities/config_object.entity';
import { ConfigObjectFieldEntity } from './entities/config_object_field.entity';
import { ConfigObjectFieldRuleEntity } from './entities/config_object_field_rule.entity';
import { ConfigObjectRuntimeFieldMetadataEntity } from './entities/config_object_runtime_field_metadata.entity';
import { ConfigAuditLogEntity } from './entities/config_audit_log.entity';
import { ConfigObjectLifecycleEntity } from './entities/config_object_lifecycle.entity';
import { ConfigObjectLifecycleTransitionEntity } from './entities/config_object_lifecycle_transition.entity';
import { ConfigObjectRelationshipEntity } from './entities/config_object_relationship.entity';
import { ConfigObjectViewEntity } from './entities/config_object_view.entity';
import { ConfigObjectViewPanelEntity } from './entities/config_object_view_panel.entity';
import { TaskEntity } from '../projects/tasks/entities/task.entity';
import { TaskMetaEntity } from '../projects/tasks/entities/task_meta.entity';
import { CustomerEntity } from '../customers/entities/customer.entity';
import { CustomerMetaEntity } from '../customers/entities/customer_meta.entity';
import { CustomerContactInfoEntity } from '../customers/customer_contact_info/entities/customer_contact_info.entity';
import { CustomerContactInfoMetaEntity } from '../customers/customer_contact_info/entities/customer_contact_info_meta.entity';
import { ResourceEntity } from '../scheduler/entities/resource.entity';
import { ResourceMetaEntity } from '../scheduler/entities/resource_meta.entity';
import { ConfigCustomObjectInstanceEntity } from './entities/config_custom_object_instance.entity';
import { ConfigObjectStatusMappingEntity } from './entities/config_object_status_mapping.entity';
import { EventsService } from '../events/events.service';
import { ConfigService } from '@nestjs/config';
import { ProcessStepLocksService } from '../process_instances/process_step_locks/process-step-locks.service';
import { PLATFORM_EVENT_NAMES } from '../events/constants/platform-event-names.constants';
import { MediaService } from '../storage/media.service';
import { AssignedWorkAccessService } from '../authorization/assigned-work-access.service';

describe('ConfigObjectsService', () => {
  let service: ConfigObjectsService;
  let dataSource: DataSource;
  let eventsService: { emit: jest.Mock };

  let templateSetRepo: Repository<ConfigTemplateSetEntity>;
  let configObjectRepo: Repository<ConfigObjectEntity>;
  let fieldRepo: Repository<ConfigObjectFieldEntity>;
  let fieldRuleRepo: Repository<ConfigObjectFieldRuleEntity>;
  let runtimeFieldMetadataRepo: Repository<ConfigObjectRuntimeFieldMetadataEntity>;
  let lifecycleRepo: Repository<ConfigObjectLifecycleEntity>;
  let lifecycleTransitionRepo: Repository<ConfigObjectLifecycleTransitionEntity>;
  let relationshipRepo: Repository<ConfigObjectRelationshipEntity>;
  let viewRepo: Repository<ConfigObjectViewEntity>;
  let panelRepo: Repository<ConfigObjectViewPanelEntity>;
  let auditLogRepo: Repository<ConfigAuditLogEntity>;
  let statusMappingRepo: Repository<ConfigObjectStatusMappingEntity>;
  let customerMetaRepo: Repository<CustomerMetaEntity>;
  let customObjectInstanceRepo: Repository<ConfigCustomObjectInstanceEntity>;
  let stepLocksService: {
    resolveStepIdForCustomObjectInstance: jest.Mock;
    assertCanMutateStep: jest.Mock;
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ConfigObjectsService,
        {
          provide: getRepositoryToken(ConfigTemplateSetEntity),
          useClass: Repository,
        },
        {
          provide: getRepositoryToken(ConfigObjectEntity),
          useClass: Repository,
        },
        {
          provide: getRepositoryToken(ConfigObjectFieldEntity),
          useClass: Repository,
        },
        {
          provide: getRepositoryToken(ConfigObjectFieldRuleEntity),
          useClass: Repository,
        },
        {
          provide: getRepositoryToken(ConfigObjectRuntimeFieldMetadataEntity),
          useClass: Repository,
        },
        {
          provide: getRepositoryToken(ConfigObjectLifecycleEntity),
          useClass: Repository,
        },
        {
          provide: getRepositoryToken(ConfigObjectLifecycleTransitionEntity),
          useClass: Repository,
        },
        {
          provide: getRepositoryToken(ConfigObjectRelationshipEntity),
          useClass: Repository,
        },
        {
          provide: getRepositoryToken(ConfigObjectViewEntity),
          useClass: Repository,
        },
        {
          provide: getRepositoryToken(ConfigObjectViewPanelEntity),
          useClass: Repository,
        },
        {
          provide: getRepositoryToken(ConfigAuditLogEntity),
          useClass: Repository,
        },
        {
          provide: getRepositoryToken(ProjectEntity),
          useClass: Repository,
        },
        {
          provide: getRepositoryToken(ProjectMetaEntity),
          useClass: Repository,
        },
        {
          provide: getRepositoryToken(TaskEntity),
          useClass: Repository,
        },
        {
          provide: getRepositoryToken(TaskMetaEntity),
          useClass: Repository,
        },
        {
          provide: getRepositoryToken(CustomerEntity),
          useClass: Repository,
        },
        {
          provide: getRepositoryToken(CustomerMetaEntity),
          useClass: Repository,
        },
        {
          provide: getRepositoryToken(CustomerContactInfoEntity),
          useClass: Repository,
        },
        {
          provide: getRepositoryToken(CustomerContactInfoMetaEntity),
          useClass: Repository,
        },
        {
          provide: getRepositoryToken(ResourceEntity),
          useClass: Repository,
        },
        {
          provide: getRepositoryToken(ResourceMetaEntity),
          useClass: Repository,
        },
        {
          provide: getRepositoryToken(ConfigCustomObjectInstanceEntity),
          useClass: Repository,
        },
        {
          provide: getRepositoryToken(ConfigObjectStatusMappingEntity),
          useClass: Repository,
        },
        {
          provide: DataSource,
          useValue: {
            transaction: jest.fn(),
            manager: {
              // Prefer exact tenant_user_id match so unit tests keep their actor ids.
              query: jest
                .fn()
                .mockImplementation(async (_sql: string, params?: unknown[]) => {
                  const actorId = Array.isArray(params) ? Number(params[1]) : NaN;
                  if (Number.isInteger(actorId) && actorId >= 1) {
                    return [{ tenant_user_id: actorId }];
                  }
                  return [];
                }),
            },
            getMetadata: jest.fn().mockReturnValue({
              primaryColumns: [{ propertyName: 'id' }],
              relations: [],
              columns: [],
              oneToManyRelations: [],
              manyToOneRelations: [],
              tableName: 'mock_table',
            }),
            getRepository: jest.fn(),
          },
        },
        {
          provide: EventsService,
          useValue: { emit: jest.fn() },
        },
        {
          provide: ProcessStepLocksService,
          useValue: {
            resolveStepIdForCustomObjectInstance: jest.fn().mockResolvedValue(null),
            assertCanMutateStep: jest.fn(),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn().mockReturnValue(undefined),
          },
        },
        {
          provide: MediaService,
          useValue: {
            deleteRemovedPaths: jest.fn().mockResolvedValue(undefined),
            deletePaths: jest.fn().mockResolvedValue({ deleted: [] }),
          },
        },
        {
          provide: AssignedWorkAccessService,
          useValue: {
            assertCanUpdateCustomObjectInstance: jest
              .fn()
              .mockResolvedValue(undefined),
          },
        },
      ],
    }).compile();

    service = module.get<ConfigObjectsService>(ConfigObjectsService);
    dataSource = module.get<DataSource>(DataSource);
    eventsService = module.get(EventsService);

    templateSetRepo = module.get(getRepositoryToken(ConfigTemplateSetEntity));
    configObjectRepo = module.get(getRepositoryToken(ConfigObjectEntity));
    fieldRepo = module.get(getRepositoryToken(ConfigObjectFieldEntity));
    fieldRuleRepo = module.get(getRepositoryToken(ConfigObjectFieldRuleEntity));
    runtimeFieldMetadataRepo = module.get(
      getRepositoryToken(ConfigObjectRuntimeFieldMetadataEntity),
    );
    lifecycleRepo = module.get(getRepositoryToken(ConfigObjectLifecycleEntity));
    lifecycleTransitionRepo = module.get(
      getRepositoryToken(ConfigObjectLifecycleTransitionEntity),
    );
    relationshipRepo = module.get(
      getRepositoryToken(ConfigObjectRelationshipEntity),
    );
    viewRepo = module.get(getRepositoryToken(ConfigObjectViewEntity));
    panelRepo = module.get(getRepositoryToken(ConfigObjectViewPanelEntity));
    auditLogRepo = module.get(getRepositoryToken(ConfigAuditLogEntity));
    statusMappingRepo = module.get(
      getRepositoryToken(ConfigObjectStatusMappingEntity),
    );
    customerMetaRepo = module.get(getRepositoryToken(CustomerMetaEntity));
    customObjectInstanceRepo = module.get(
      getRepositoryToken(ConfigCustomObjectInstanceEntity),
    );
    stepLocksService = module.get(ProcessStepLocksService);

    jest.spyOn(configObjectRepo, 'findOne').mockResolvedValue(null as any);
    jest.spyOn(fieldRepo, 'find').mockResolvedValue([]);
    jest.spyOn(fieldRuleRepo, 'find').mockResolvedValue([]);
    jest.spyOn(relationshipRepo, 'find').mockResolvedValue([]);
  });

  /**
   * Mocks unscoped entity resolution (published template-set walk + object lookup).
   * Used by getObjectSchema / getActiveScopedConfigView / listActiveScopedConfigViews.
   */
  function mockUnscopedConfigObjectResolve(opts: {
    tenantSets?: Array<{
      configTemplateSetId: number;
      tenantId?: number | null;
      status?: string;
      key?: string;
    }>;
    globalSets?: Array<{
      configTemplateSetId: number;
      tenantId?: number | null;
      status?: string;
      key?: string;
    }>;
    objectsBySetId: Record<number, Record<string, unknown> | null>;
    /** When effectiveTenantId is null (e.g. tenantId 0 / omitted), only global find runs. */
    skipTenantWalk?: boolean;
  }): void {
    const findSpy = jest.spyOn(templateSetRepo, 'find');
    if (!opts.skipTenantWalk) {
      findSpy.mockResolvedValueOnce((opts.tenantSets ?? []) as any);
    }
    findSpy.mockResolvedValueOnce((opts.globalSets ?? []) as any);

    jest
      .spyOn(configObjectRepo, 'findOne')
      .mockImplementation(async (options: any) => {
        const where = options?.where ?? {};
        if (typeof where.configObjectId === 'number') {
          for (const obj of Object.values(opts.objectsBySetId)) {
            if (obj && obj.configObjectId === where.configObjectId) {
              return obj as any;
            }
          }
          return null as any;
        }
        const setId = where.configTemplateSetId;
        if (typeof setId === 'number') {
          return (opts.objectsBySetId[setId] ?? null) as any;
        }
        return null as any;
      });
  }

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('createCustomObjectInstance should reject sor_bound config objects', async () => {
    jest.spyOn(templateSetRepo, 'findOne').mockResolvedValueOnce({
      configTemplateSetId: 1,
      tenantId: 1,
    } as any);

    jest.spyOn(configObjectRepo, 'findOne').mockResolvedValueOnce({
      configObjectId: 10,
      configTemplateSetId: 1,
      bindingMode: 'sor_bound',
    } as any);

    await expect(
      service.createCustomObjectInstance({
        tenantId: 1,
        configObjectId: 10,
        createdBy: 99,
      }),
    ).rejects.toThrow(RpcException);
  });

  describe('standalone custom object instances (stored tenantId)', () => {
    const standaloneConfigObject = {
      configObjectId: 6,
      configTemplateSetId: 20,
      objectType: 'demo_intake',
      bindingMode: 'standalone',
      status: 'PUBLISHED',
    } as ConfigObjectEntity;

    function mockStandaloneSchemaLookup(): void {
      mockUnscopedConfigObjectResolve({
        skipTenantWalk: true,
        globalSets: [
          {
            configTemplateSetId: 20,
            tenantId: null,
            status: 'PUBLISHED',
          },
        ],
        objectsBySetId: { 20: standaloneConfigObject as any },
      });
      jest.spyOn(fieldRepo, 'find').mockResolvedValueOnce([
        {
          configObjectFieldId: 1,
          fieldKey: 'site_name',
          label: 'Site name',
          fieldType: 'text',
          orderIndex: 0,
          sectionKey: null,
          defaultValue: null,
        } as any,
      ]);
      jest.spyOn(fieldRuleRepo, 'find').mockResolvedValueOnce([]);
      jest.spyOn(relationshipRepo, 'find').mockResolvedValueOnce([]);
    }

    it('resolveObjectInstance rejects null tenantId when resolving by instanceId', async () => {
      await expect(
        service.resolveObjectInstance(null, 'demo_intake', undefined, 44),
      ).rejects.toThrow('tenantId is required.');
    });

    it('resolveObjectInstance accepts tenantId 0 for standalone instanceId resolve', async () => {
      mockStandaloneSchemaLookup();
      jest.spyOn(customObjectInstanceRepo, 'findOne').mockResolvedValueOnce({
        configCustomObjectInstanceId: 44,
        tenantId: 0,
        configObjectId: 6,
        payload: { site_name: 'North lot' },
        status: 'DRAFT',
      } as any);

      const resolved = await service.resolveObjectInstance(
        0,
        'demo_intake',
        undefined,
        44,
      );

      expect(resolved).toMatchObject({
        resolutionMode: 'standalone',
        objectType: 'demo_intake',
        instanceId: 44,
        tenantId: 0,
        dynamicFields: { site_name: 'North lot' },
      });
    });

    it('getCustomObjectInstance accepts tenantId 0 for system-scoped rows', async () => {
      jest.spyOn(customObjectInstanceRepo, 'findOne').mockResolvedValueOnce({
        configCustomObjectInstanceId: 44,
        tenantId: 0,
        configObjectId: 6,
        payload: {},
        status: 'DRAFT',
      } as ConfigCustomObjectInstanceEntity);
      jest
        .spyOn(configObjectRepo, 'findOne')
        .mockResolvedValueOnce(standaloneConfigObject as any);
      jest.spyOn(templateSetRepo, 'findOne').mockResolvedValueOnce({
        configTemplateSetId: 20,
        tenantId: null,
        status: 'PUBLISHED',
      } as any);

      const row = await service.getCustomObjectInstance({
        tenantId: 0,
        configCustomObjectInstanceId: 44,
      });

      expect(row).toMatchObject({
        configCustomObjectInstanceId: 44,
        tenantId: 0,
      });
    });

    it('uses global template set scope when validating standalone definition for tenantId 0', async () => {
      jest.spyOn(customObjectInstanceRepo, 'findOne').mockResolvedValueOnce({
        configCustomObjectInstanceId: 44,
        tenantId: 0,
        configObjectId: 6,
        payload: {},
        status: 'DRAFT',
      } as ConfigCustomObjectInstanceEntity);
      jest
        .spyOn(configObjectRepo, 'findOne')
        .mockResolvedValueOnce(standaloneConfigObject as any);
      const templateSetFindOne = jest
        .spyOn(templateSetRepo, 'findOne')
        .mockResolvedValueOnce({
          configTemplateSetId: 20,
          tenantId: null,
          status: 'PUBLISHED',
        } as any);

      await service.getCustomObjectInstance({
        tenantId: 0,
        configCustomObjectInstanceId: 44,
      });

      expect(templateSetFindOne).toHaveBeenCalledWith({
        where: { configTemplateSetId: 20 },
      });
    });

    it('updateCustomObjectInstance accepts tenantId 0 for system-scoped rows', async () => {
      const row = {
        configCustomObjectInstanceId: 44,
        tenantId: 0,
        configObjectId: 6,
        payload: {},
        status: 'DRAFT',
        updatedBy: null,
      } as ConfigCustomObjectInstanceEntity;

      jest.spyOn(customObjectInstanceRepo, 'findOne').mockResolvedValueOnce(row);
      jest
        .spyOn(configObjectRepo, 'findOne')
        .mockResolvedValue(standaloneConfigObject as any);
      jest.spyOn(templateSetRepo, 'findOne').mockResolvedValue({
        configTemplateSetId: 20,
        tenantId: null,
        status: 'PUBLISHED',
      } as any);
      jest.spyOn(templateSetRepo, 'find').mockResolvedValue([
        {
          configTemplateSetId: 20,
          tenantId: null,
          status: 'PUBLISHED',
        },
      ] as any);
      jest.spyOn(fieldRepo, 'find').mockResolvedValue([]);
      jest.spyOn(fieldRuleRepo, 'find').mockResolvedValue([]);
      jest.spyOn(relationshipRepo, 'find').mockResolvedValue([]);
      jest.spyOn(customObjectInstanceRepo, 'save').mockImplementation(async (entity) => ({
        ...entity,
        payload: { site_name: 'Updated lot' },
      }) as ConfigCustomObjectInstanceEntity);
      jest.spyOn(auditLogRepo, 'create').mockReturnValue({} as any);
      jest.spyOn(auditLogRepo, 'save').mockResolvedValue({} as any);

      const saved = await service.updateCustomObjectInstance({
        tenantId: 0,
        configCustomObjectInstanceId: 44,
        updatedBy: 99,
        payload: { site_name: 'Updated lot' },
      });

      expect(saved.payload).toEqual({ site_name: 'Updated lot' });
      expect(customObjectInstanceRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({ tenantId: 0 }),
      );
    });

    it('updateCustomObjectInstance falls back to updatedBy for step lock when tenantUserId omitted', async () => {
      const row = {
        configCustomObjectInstanceId: 44,
        tenantId: 0,
        configObjectId: 6,
        payload: {},
        status: 'DRAFT',
        updatedBy: null,
      } as ConfigCustomObjectInstanceEntity;

      stepLocksService.resolveStepIdForCustomObjectInstance.mockResolvedValueOnce(115);
      stepLocksService.assertCanMutateStep.mockResolvedValueOnce(undefined);

      jest.spyOn(customObjectInstanceRepo, 'findOne').mockResolvedValueOnce(row);
      jest
        .spyOn(configObjectRepo, 'findOne')
        .mockResolvedValue(standaloneConfigObject as any);
      jest.spyOn(templateSetRepo, 'findOne').mockResolvedValue({
        configTemplateSetId: 20,
        tenantId: null,
        status: 'PUBLISHED',
      } as any);
      jest.spyOn(templateSetRepo, 'find').mockResolvedValue([
        {
          configTemplateSetId: 20,
          tenantId: null,
          status: 'PUBLISHED',
        },
      ] as any);
      jest.spyOn(fieldRepo, 'find').mockResolvedValue([]);
      jest.spyOn(fieldRuleRepo, 'find').mockResolvedValue([]);
      jest.spyOn(relationshipRepo, 'find').mockResolvedValue([]);
      jest.spyOn(customObjectInstanceRepo, 'save').mockImplementation(async (entity) => entity as any);
      jest.spyOn(auditLogRepo, 'create').mockReturnValue({} as any);
      jest.spyOn(auditLogRepo, 'save').mockResolvedValue({} as any);

      await service.updateCustomObjectInstance({
        tenantId: 0,
        configCustomObjectInstanceId: 44,
        updatedBy: 1,
        payload: { site_name: 'x' },
      });

      expect(stepLocksService.assertCanMutateStep).toHaveBeenCalledWith({
        stepInstanceId: 115,
        tenantUserId: 1,
      });
    });

    it('listCustomObjectInstances accepts tenantId 0 and queries stored tenant_id', async () => {
      jest
        .spyOn(configObjectRepo, 'findOne')
        .mockResolvedValueOnce(standaloneConfigObject as any);
      jest.spyOn(templateSetRepo, 'findOne').mockResolvedValueOnce({
        configTemplateSetId: 20,
        tenantId: null,
        status: 'PUBLISHED',
      } as any);
      const find = jest
        .spyOn(customObjectInstanceRepo, 'find')
        .mockResolvedValueOnce([]);

      await service.listCustomObjectInstances({
        tenantId: 0,
        configObjectId: 6,
      });

      expect(find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            tenantId: 0,
            configObjectId: 6,
          }),
        }),
      );
    });

    it('listCustomObjectInstances allows tenant users to list instances for global published packs', async () => {
      jest.spyOn(configObjectRepo, 'findOne').mockResolvedValueOnce({
        configObjectId: 36,
        configTemplateSetId: 4,
        objectType: 'hvac_site_survey',
        bindingMode: 'standalone',
        status: 'PUBLISHED',
      } as any);
      jest.spyOn(templateSetRepo, 'findOne').mockResolvedValueOnce({
        configTemplateSetId: 4,
        key: 'industry_hvac_install',
        tenantId: null,
        status: 'PUBLISHED',
      } as any);
      const find = jest
        .spyOn(customObjectInstanceRepo, 'find')
        .mockResolvedValueOnce([]);

      await service.listCustomObjectInstances({
        tenantId: 20,
        configObjectId: 36,
      });

      expect(find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            tenantId: 20,
            configObjectId: 36,
          }),
        }),
      );
    });

    it('listCustomObjectInstances rejects tenant access when pack is not global and not owned', async () => {
      jest.spyOn(configObjectRepo, 'findOne').mockResolvedValueOnce({
        configObjectId: 99,
        configTemplateSetId: 9,
        objectType: 'other_intake',
        bindingMode: 'standalone',
        status: 'PUBLISHED',
      } as any);
      jest.spyOn(templateSetRepo, 'findOne').mockResolvedValueOnce({
        configTemplateSetId: 9,
        tenantId: 3,
        status: 'PUBLISHED',
      } as any);

      await expect(
        service.listCustomObjectInstances({
          tenantId: 20,
          configObjectId: 99,
        }),
      ).rejects.toThrow('Config object does not belong to the specified tenant.');
    });

    it('resolveObjectInstance still resolves SoR objects when tenantId is null', async () => {
      mockUnscopedConfigObjectResolve({
        skipTenantWalk: true,
        globalSets: [
          {
            configTemplateSetId: 20,
            tenantId: null,
            status: 'PUBLISHED',
          },
        ],
        objectsBySetId: {
          20: {
            configObjectId: 120,
            configTemplateSetId: 20,
            objectType: 'customer',
            bindingMode: 'sor_bound',
            status: 'PUBLISHED',
          },
        },
      });

      jest.spyOn(fieldRepo, 'find').mockResolvedValueOnce([]);
      jest.spyOn(fieldRuleRepo, 'find').mockResolvedValueOnce([]);
      jest.spyOn(relationshipRepo, 'find').mockResolvedValueOnce([]);
      jest.spyOn(customerMetaRepo, 'findOne').mockResolvedValueOnce({
        customerId: 9,
        metaJson: { company_name: 'Acme' },
      } as any);
      jest.spyOn(dataSource, 'getMetadata').mockReturnValue({
        primaryColumns: [{ propertyName: 'customerId' }],
        oneToManyRelations: [],
        manyToOneRelations: [],
        relations: [],
        columns: [],
        tableName: 'customers',
      } as any);
      jest.spyOn(dataSource, 'getRepository').mockReturnValue({
        findOne: jest.fn().mockResolvedValue({ customerId: 9, email: 'a@b.c' }),
      } as any);

      const resolved = await service.resolveObjectInstance(null, 'customer', 9);

      expect(resolved).toMatchObject({
        resolutionMode: 'sor_bound',
        coreId: 9,
      });
    });
  });

  it('getObjectSchema should return null when no active template set exists', async () => {
    mockUnscopedConfigObjectResolve({
      tenantSets: [],
      globalSets: [],
      objectsBySetId: {},
    });

    const schema = await service.getObjectSchema(1, 'project');

    expect(schema).toBeNull();
  });

  it('getObjectSchema should fallback to global published template set when tenant has none', async () => {
    mockUnscopedConfigObjectResolve({
      tenantSets: [],
      globalSets: [
        {
          configTemplateSetId: 20,
          tenantId: null,
          status: 'PUBLISHED',
        },
      ],
      objectsBySetId: {
        20: {
          configObjectId: 120,
          configTemplateSetId: 20,
          objectType: 'customer',
          bindingMode: 'sor_bound',
          status: 'PUBLISHED',
        },
      },
    });
    jest.spyOn(fieldRepo, 'find').mockResolvedValueOnce([]);
    jest.spyOn(fieldRuleRepo, 'find').mockResolvedValueOnce([]);
    jest.spyOn(relationshipRepo, 'find').mockResolvedValueOnce([]);

    const schema = await service.getObjectSchema(17, 'customer');

    expect(schema).not.toBeNull();
    expect(schema?.configObject.objectType).toBe('customer');
  });

  it('getObjectSchema should return fields and rules when configuration exists', async () => {
    mockUnscopedConfigObjectResolve({
      tenantSets: [
        {
          configTemplateSetId: 10,
          tenantId: 1,
          status: 'PUBLISHED',
        },
      ],
      objectsBySetId: {
        10: {
          configObjectId: 100,
          configTemplateSetId: 10,
          objectType: 'project',
          bindingMode: 'sor_bound',
          status: 'PUBLISHED',
        },
      },
    });

    jest.spyOn(fieldRepo, 'find').mockResolvedValueOnce([
      {
        configObjectFieldId: 1,
        fieldKey: 'project_type',
        label: 'Project Type',
        fieldType: 'text',
        orderIndex: 0,
        sectionKey: null,
        defaultValue: 'customer',
        validationJson: {
          _six1LookupSelectAuthoring: {
            schemaVersion: 1,
            dataRef: 'core.system_statuses.list',
            valueKey: 'statusId',
            labelKey: 'name',
          },
          _six1DerivedRuntimeAuthoring: {
            schemaVersion: 1,
            operation: 'concat',
            sourceFieldKeys: ['groupName', 'name'],
            separator: ' - ',
          },
        },
      } as any,
    ]);

    jest
      .spyOn(fieldRuleRepo, 'find')
      .mockResolvedValueOnce([{ configObjectFieldId: 1 } as any]);
    jest.spyOn(relationshipRepo, 'find').mockResolvedValueOnce([]);

    const schema = await service.getObjectSchema(1, 'project');

    expect(schema).not.toBeNull();
    expect(schema?.configObject.configObjectId).toBe(100);
    expect(schema?.fields.length).toBe(1);
    expect(schema?.fields[0].rules.length).toBe(1);
    expect(schema?.runnerKind).toBe('sor_bound');
    expect(schema?.supportsCustomFields).toBe(true);
    expect(schema?.resolveInstanceWith).toBe('coreId');
    expect(schema?.fieldSchemaSource).toBe('sor_plus_custom');
    expect(schema?.fieldMergePolicy.order).toBe('sor_first_then_custom');
    expect(schema?.sorFieldDescriptors.length).toBeGreaterThan(0);
    expect(schema?.mergedFieldOrder.some((e) => e.source === 'sor')).toBe(true);
    expect(schema?.mergedFieldOrder.some((e) => e.source === 'custom')).toBe(
      true,
    );
    expect(schema?.fieldRegistry.some((field) => field.fieldKey === 'projectId')).toBe(
      true,
    );
    expect(
      schema?.fieldRegistry.some((field) => field.fieldKey === 'project_type'),
    ).toBe(true);
    const projectType = schema?.fieldRegistry.find(
      (field) => field.fieldKey === 'project_type',
    );
    expect(projectType?.lookupSelectConfig?.dataRef).toBe(
      'core.system_statuses.list',
    );
    expect(projectType?.derivedRuntimeConfig?.operation).toBe('concat');
    // Keep v0.1_get_config_schema baseline stable and avoid leaking runtime-manifest keys.
    expect(schema).toHaveProperty('configObject');
    expect(schema).toHaveProperty('fields');
    expect(schema).not.toHaveProperty('list');
    expect(schema).not.toHaveProperty('detail');
    expect(schema).not.toHaveProperty('form');
    expect(schema).toHaveProperty('fieldRegistry');
    expect(Array.isArray(schema?.relations)).toBe(true);
    expect(schema?.relations?.some((r) => r.relationshipKey === 'project_tasks')).toBe(
      true,
    );
    expect(schema?.relatedFieldRegistryByRelationKey).toBeDefined();
    expect(schema?.relationManifestsByKey).toBeDefined();
    expect(schema?.lookupCatalog?.[0]?.token).toBe('core.system_status.list');
  });

  it('getReferenceListCatalog should return canonical lookup entries', () => {
    const catalog = service.getReferenceListCatalog();
    expect(catalog).toHaveProperty('entries');
    expect(catalog?.catalogVersion).toBe(1);
    expect(
      (catalog as { entries: { token: string }[] }).entries.some(
        (e) => e.token === 'core.roles.list',
      ),
    ).toBe(true);
    expect(
      (catalog as { entries: { token: string }[] }).entries.some(
        (e) => e.token === 'core.system_status.list',
      ),
    ).toBe(true);
    expect(
      (catalog as { entries: { token: string }[] }).entries.some(
        (e) => e.token === 'core.system_language.list',
      ),
    ).toBe(true);
    expect(
      (catalog as { entries: { token: string }[] }).entries.some(
        (e) => e.token === 'entity-key:tenant_user',
      ),
    ).toBe(true);
  });

  it('getReferenceListCatalog should resolve singular dataRef for gateway lookup', () => {
    const lookup = service.getReferenceListCatalog({
      dataRef: 'core.system_status.list',
    });
    expect(lookup).toEqual(
      expect.objectContaining({
        entityKey: 'system_status',
        entry: expect.objectContaining({
          token: 'core.system_status.list',
          objectType: 'system_status',
          valueKey: 'statusId',
          labelKey: 'name',
        }),
      }),
    );
  });

  it('getReferenceListCatalog should normalize legacy plural dataRef', () => {
    const lookup = service.getReferenceListCatalog({
      dataRef: 'core.system_statuses.list',
    });
    expect(lookup).toEqual(
      expect.objectContaining({
        entityKey: 'system_status',
        entry: expect.objectContaining({
          token: 'core.system_status.list',
        }),
      }),
    );
  });

  it('resolveCompositeSnapshot returns null when schema is missing', async () => {
    jest.spyOn(service, 'getObjectSchema').mockResolvedValueOnce(null);
    const result = await service.resolveCompositeSnapshot({
      tenantId: 1,
      objectType: 'tenant_user',
      id: 100,
    });
    expect(result).toBeNull();
  });

  it('resolveCompositeSnapshot rejects tenant mismatch on primary row', async () => {
    jest.spyOn(service, 'getObjectSchema').mockResolvedValueOnce({
      configObject: { objectType: 'tenant_user', bindingMode: 'system_table' },
      fields: [],
      fieldRegistry: [],
      runnerKind: 'system_entity',
      supportsCustomFields: false,
      resolveInstanceWith: 'none',
      fieldSchemaSource: 'entity_dto',
      fieldMergePolicy: { order: 'sor_first_then_custom' },
      sorFieldDescriptors: [],
      mergedFieldOrder: [],
    } as any);

    jest
      .spyOn(
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        require('./core-entity-registry.loader') as typeof import('./core-entity-registry.loader'),
        'loadCoreEntityFromRegistry',
      )
      .mockResolvedValueOnce({ tenantUserId: 100, tenantId: 99, userId: 10 });

    await expect(
      service.resolveCompositeSnapshot({
        tenantId: 1,
        objectType: 'tenant_user',
        id: 100,
      }),
    ).rejects.toThrow(/does not belong to the specified tenant/);
  });

  it('getObjectSchema should resolve legacy plural objectType rows for canonical requests', async () => {
    mockUnscopedConfigObjectResolve({
      tenantSets: [
        {
          configTemplateSetId: 10,
          tenantId: 1,
          status: 'PUBLISHED',
        },
      ],
      objectsBySetId: {
        10: {
          configObjectId: 101,
          configTemplateSetId: 10,
          objectType: 'customers',
          bindingMode: 'sor_bound',
          status: 'PUBLISHED',
        },
      },
    });

    jest.spyOn(fieldRepo, 'find').mockResolvedValueOnce([]);
    jest.spyOn(fieldRuleRepo, 'find').mockResolvedValueOnce([]);
    jest.spyOn(relationshipRepo, 'find').mockResolvedValueOnce([]);

    const schema = await service.getObjectSchema(1, 'customer');

    expect(schema).not.toBeNull();
    expect(schema?.configObject.objectType).toBe('customers');
  });

  it('getObjectSchema should include system_entity runner hints for system_table', async () => {
    mockUnscopedConfigObjectResolve({
      tenantSets: [
        {
          configTemplateSetId: 10,
          tenantId: 1,
          status: 'PUBLISHED',
        },
      ],
      objectsBySetId: {
        10: {
          configObjectId: 200,
          configTemplateSetId: 10,
          objectType: 'tenant_teams',
          bindingMode: 'system_table',
          sorTableName: 'tenant_teams',
          status: 'PUBLISHED',
        },
      },
    });

    jest.spyOn(fieldRepo, 'find').mockResolvedValueOnce([]);
    jest.spyOn(runtimeFieldMetadataRepo, 'find').mockResolvedValueOnce([]);
    jest.spyOn(relationshipRepo, 'find').mockResolvedValueOnce([]);

    const schema = await service.getObjectSchema(1, 'tenant_teams');

    expect(schema).not.toBeNull();
    expect(schema?.runnerKind).toBe('system_entity');
    expect(schema?.supportsCustomFields).toBe(false);
    expect(schema?.resolveInstanceWith).toBe('none');
    expect(schema?.fieldSchemaSource).toBe('external_dto');
    expect(schema?.fieldRegistry.length).toBeGreaterThan(0);
    expect(schema?.fieldRegistry.some((field) => field.fieldKey === 'tenantTeamId')).toBe(
      true,
    );
    expect(schema?.sorFieldDescriptors).toEqual([]);
    expect(schema?.mergedFieldOrder).toEqual([]);
    expect(schema?.relations?.some((rel) => rel.relationshipKey === 'tenant_teams_projects')).toBe(
      true,
    );
  });

  it('getObjectSchema should include merged relation catalogs and related field registries', async () => {
    jest.spyOn(templateSetRepo, 'find').mockResolvedValueOnce([
      {
        configTemplateSetId: 10,
        tenantId: 1,
        status: 'PUBLISHED',
      } as any,
    ]);

    jest.spyOn(configObjectRepo, 'findOne').mockImplementation(async (opts: any) => {
      const w = opts?.where ?? {};
      const candidateObjectTypes: string[] = Array.isArray(w.objectType?.value)
        ? w.objectType.value
        : typeof w.objectType === 'string'
          ? [w.objectType]
          : [];
      if (candidateObjectTypes.includes('role')) {
        return {
          configObjectId: 301,
          configTemplateSetId: 10,
          objectType: 'role',
          bindingMode: 'system_table',
          status: 'PUBLISHED',
        } as any;
      }
      if (candidateObjectTypes.includes('permissions')) {
        return {
          configObjectId: 302,
          configTemplateSetId: 10,
          objectType: 'permissions',
          bindingMode: 'system_table',
          status: 'PUBLISHED',
        } as any;
      }
      if (candidateObjectTypes.includes('role_descriptions')) {
        return {
          configObjectId: 303,
          configTemplateSetId: 10,
          objectType: 'role_descriptions',
          bindingMode: 'system_table',
          status: 'PUBLISHED',
        } as any;
      }
      return null as any;
    });

    jest.spyOn(fieldRepo, 'find').mockResolvedValue([]);
    jest.spyOn(fieldRuleRepo, 'find').mockResolvedValue([]);
    jest.spyOn(runtimeFieldMetadataRepo, 'find').mockResolvedValue([]);
    jest.spyOn(relationshipRepo, 'find').mockResolvedValueOnce([
      {
        fromObjectType: 'role',
        toObjectType: 'custom_checklist',
        relationshipKey: 'role_custom_checklist',
        displayName: 'Role custom checklist',
        cardinality: 'one_to_many',
        relationshipSource: 'designer',
        isActive: true,
        queryConfig: {},
        relationManifestJson: { actionRef: 'assignChecklist' },
      } as any,
    ]);

    const schema = await service.getObjectSchema(1, 'role');

    expect(schema?.relations?.some((r) => r.relationshipKey === 'role_permissions')).toBe(true);
    expect(schema?.relations?.some((r) => r.relationshipKey === 'role_descriptions')).toBe(true);
    expect(schema?.relations?.some((r) => r.relationshipKey === 'role_custom_checklist')).toBe(true);
    expect(
      schema?.relatedFieldRegistryByRelationKey?.role_permissions?.some(
        (f) => f.fieldKey === 'permissionId',
      ),
    ).toBe(true);
    expect(
      (
        schema?.relatedFieldRegistryByRelationKey?.role_tenant_user_invitations ??
        []
      ).length,
    ).toBeGreaterThan(0);
    expect(
      schema?.relatedFieldRegistrySourceByRelationKey?.role_permissions,
    ).toBe('configured_object');
    expect(
      schema?.relatedFieldRegistrySourceByRelationKey?.role_tenant_user_invitations,
    ).toBe('entity_fallback');
    expect(schema?.fieldRegistry.some((f) => f.fieldKey === 'roleId')).toBe(true);
    expect(schema?.relationManifestsByKey?.role_custom_checklist).toEqual({
      actionRef: 'assignChecklist',
    });
  });

  it('applySorBoundInstancePatch should merge core and meta in one transaction for project', async () => {
    mockUnscopedConfigObjectResolve({
      tenantSets: [
        {
          configTemplateSetId: 10,
          tenantId: 1,
          status: 'PUBLISHED',
        },
      ],
      objectsBySetId: {
        10: {
          configObjectId: 100,
          configTemplateSetId: 10,
          objectType: 'project',
          bindingMode: 'sor_bound',
          status: 'PUBLISHED',
        },
      },
    });

    jest.spyOn(fieldRepo, 'find').mockResolvedValueOnce([
      {
        configObjectFieldId: 1,
        fieldKey: 'dyn1',
        label: 'Dyn 1',
        fieldType: 'text',
        orderIndex: 0,
        sectionKey: null,
      } as any,
    ]);
    jest.spyOn(fieldRuleRepo, 'find').mockResolvedValueOnce([]);
    jest.spyOn(relationshipRepo, 'find').mockResolvedValueOnce([]);

    const mockManager = {
      findOne: jest
        .fn()
        .mockResolvedValueOnce({
          projectId: 5,
          tenantId: 1,
          name: 'Old',
        })
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({
          projectId: 5,
          tenantId: 1,
          name: 'New',
        }),
      save: jest.fn(async (e) => e),
      create: jest.fn((_Entity: unknown, row: Record<string, unknown>) => ({
        ...row,
      })),
    };

    (dataSource.transaction as jest.Mock).mockImplementation(async (fn: unknown) =>
      (fn as (m: typeof mockManager) => Promise<unknown>)(mockManager),
    );

    const result = await service.applySorBoundInstancePatch({
      tenantId: 1,
      objectType: 'project',
      coreId: 5,
      corePatch: { name: 'New' },
      metaPatch: { dyn1: 'x' },
    });

    expect((result.core as { name: string }).name).toBe('New');
    expect(result.metaJson).toEqual({ dyn1: 'x' });
    expect(mockManager.save).toHaveBeenCalled();
    expect(eventsService.emit).toHaveBeenCalledWith(
      PLATFORM_EVENT_NAMES.SOR_BOUND_INSTANCE_UPDATED,
      expect.objectContaining({
        tenantId: 1,
        data: expect.objectContaining({
          objectType: 'project',
          coreId: 5,
          resolutionMode: 'sor_bound',
          changedFields: expect.arrayContaining(['name', 'dyn1']),
        }),
      }),
    );
  });

  it('applySorBoundInstancePatch should apply meta under global schema when tenantId is omitted', async () => {
    mockUnscopedConfigObjectResolve({
      skipTenantWalk: true,
      globalSets: [
        {
          configTemplateSetId: 20,
          tenantId: null,
          status: 'PUBLISHED',
        },
      ],
      objectsBySetId: {
        20: {
          configObjectId: 120,
          configTemplateSetId: 20,
          objectType: 'customer',
          bindingMode: 'sor_bound',
          status: 'PUBLISHED',
        },
      },
    });

    jest.spyOn(fieldRepo, 'find').mockResolvedValueOnce([
      {
        configObjectFieldId: 1,
        fieldKey: 'customer_code',
        label: 'Code',
        fieldType: 'text',
        orderIndex: 0,
        sectionKey: null,
      } as any,
    ]);
    jest.spyOn(fieldRuleRepo, 'find').mockResolvedValueOnce([]);
    jest.spyOn(relationshipRepo, 'find').mockResolvedValueOnce([]);

    const mockManager = {
      findOne: jest
        .fn()
        .mockResolvedValueOnce({ customerId: 9, email: 'a@b.c' })
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ customerId: 9, email: 'a@b.c' }),
      save: jest.fn(async (e) => e),
      create: jest.fn((_Entity: unknown, row: Record<string, unknown>) => ({
        ...row,
      })),
    };

    (dataSource.transaction as jest.Mock).mockImplementation(async (fn: unknown) =>
      (fn as (m: typeof mockManager) => Promise<unknown>)(mockManager),
    );

    const result = await service.applySorBoundInstancePatch({
      objectType: 'customer',
      coreId: 9,
      metaPatch: { customer_code: 'C-9' },
    });

    expect(result.metaJson).toEqual({ customer_code: 'C-9' });
    expect(mockManager.save).toHaveBeenCalled();
    expect(eventsService.emit).toHaveBeenCalledWith(
      PLATFORM_EVENT_NAMES.SOR_BOUND_INSTANCE_UPDATED,
      expect.objectContaining({
        tenantId: 0,
        data: expect.objectContaining({
          objectType: 'customer',
          coreId: 9,
          tenantId: 0,
        }),
      }),
    );
  });

  it('applySorBoundInstancePatch should persist customer verification meta fields', async () => {
    mockUnscopedConfigObjectResolve({
      skipTenantWalk: true,
      globalSets: [
        {
          configTemplateSetId: 20,
          tenantId: null,
          status: 'PUBLISHED',
        },
      ],
      objectsBySetId: {
        20: {
          configObjectId: 120,
          configTemplateSetId: 20,
          objectType: 'customer',
          bindingMode: 'sor_bound',
          status: 'PUBLISHED',
          verificationFieldMap: {
            tokenField: 'verification_token',
            expiresAtField: 'token_expires_at',
            verifiedField: 'email_verified',
            defaultTtlHours: 24,
          },
        },
      },
    });

    jest.spyOn(fieldRepo, 'find').mockResolvedValueOnce([
      {
        configObjectFieldId: 1,
        fieldKey: 'verification_token',
        label: 'Verification Token',
        fieldType: 'text',
        orderIndex: 1,
        sectionKey: '__verification',
        isSystem: true,
      },
      {
        configObjectFieldId: 2,
        fieldKey: 'token_expires_at',
        label: 'Token Expires At',
        fieldType: 'datetime',
        orderIndex: 2,
        sectionKey: '__verification',
        isSystem: true,
      },
      {
        configObjectFieldId: 3,
        fieldKey: 'email_verified',
        label: 'Email Verified',
        fieldType: 'boolean',
        orderIndex: 3,
        sectionKey: '__verification',
        isSystem: true,
        defaultValue: false,
      },
    ] as any);
    jest.spyOn(fieldRuleRepo, 'find').mockResolvedValueOnce([]);
    jest.spyOn(relationshipRepo, 'find').mockResolvedValueOnce([]);

    const mockManager = {
      findOne: jest
        .fn()
        .mockResolvedValueOnce({ customerId: 9, email: 'a@b.c' })
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ customerId: 9, email: 'a@b.c' }),
      save: jest.fn(async (e) => e),
      create: jest.fn((_Entity: unknown, row: Record<string, unknown>) => ({
        ...row,
      })),
    };

    (dataSource.transaction as jest.Mock).mockImplementation(async (fn: unknown) =>
      (fn as (m: typeof mockManager) => Promise<unknown>)(mockManager),
    );

    const result = await service.applySorBoundInstancePatch({
      objectType: 'customer',
      coreId: 9,
      metaPatch: {
        verification_token: 'tok-abc',
        token_expires_at: '2026-06-26T12:00:00.000Z',
        email_verified: false,
      },
    });

    expect(result.metaJson).toEqual({
      verification_token: 'tok-abc',
      token_expires_at: '2026-06-26T12:00:00.000Z',
      email_verified: false,
    });
  });

  it('resolveObjectInstance should expose customer verification meta fields', async () => {
    mockUnscopedConfigObjectResolve({
      skipTenantWalk: true,
      globalSets: [
        {
          configTemplateSetId: 20,
          tenantId: null,
          status: 'PUBLISHED',
        },
      ],
      objectsBySetId: {
        20: {
          configObjectId: 120,
          configTemplateSetId: 20,
          objectType: 'customer',
          bindingMode: 'sor_bound',
          status: 'PUBLISHED',
          verificationFieldMap: {
            tokenField: 'verification_token',
            expiresAtField: 'token_expires_at',
            verifiedField: 'email_verified',
            defaultTtlHours: 24,
          },
        },
      },
    });

    jest.spyOn(fieldRepo, 'find').mockResolvedValueOnce([
      {
        configObjectFieldId: 1,
        fieldKey: 'verification_token',
        label: 'Verification Token',
        fieldType: 'text',
        orderIndex: 1,
        sectionKey: '__verification',
      },
      {
        configObjectFieldId: 2,
        fieldKey: 'token_expires_at',
        label: 'Token Expires At',
        fieldType: 'datetime',
        orderIndex: 2,
        sectionKey: '__verification',
      },
      {
        configObjectFieldId: 3,
        fieldKey: 'email_verified',
        label: 'Email Verified',
        fieldType: 'boolean',
        orderIndex: 3,
        sectionKey: '__verification',
        defaultValue: false,
      },
    ] as any);
    jest.spyOn(fieldRuleRepo, 'find').mockResolvedValueOnce([]);
    jest.spyOn(relationshipRepo, 'find').mockResolvedValueOnce([]);

    jest.spyOn(customerMetaRepo, 'findOne').mockResolvedValueOnce({
      customerId: 9,
      metaJson: {
        verification_token: 'tok-abc',
        token_expires_at: '2026-06-26T12:00:00.000Z',
        email_verified: false,
      },
    } as any);

    jest.spyOn(dataSource, 'getMetadata').mockReturnValue({
      primaryColumns: [{ propertyName: 'customerId' }],
      oneToManyRelations: [],
      manyToOneRelations: [],
      relations: [],
      columns: [],
      tableName: 'customers',
    } as any);
    jest.spyOn(dataSource, 'getRepository').mockReturnValue({
      findOne: jest
        .fn()
        .mockResolvedValueOnce({ customerId: 9, email: 'a@b.c' })
        .mockResolvedValueOnce({
          customerId: 9,
          metaJson: {
            verification_token: 'tok-abc',
            token_expires_at: '2026-06-26T12:00:00.000Z',
            email_verified: false,
          },
        }),
    } as any);

    const resolved = await service.resolveObjectInstance(null, 'customer', 9);

    expect(resolved).not.toBeNull();
    expect(resolved?.resolutionMode).toBe('sor_bound');
    expect(resolved?.dynamicFields).toMatchObject({
      verification_token: 'tok-abc',
      token_expires_at: '2026-06-26T12:00:00.000Z',
      email_verified: false,
    });
    expect(resolved?.schema.verificationFieldMap).toEqual({
      tokenField: 'verification_token',
      expiresAtField: 'token_expires_at',
      verifiedField: 'email_verified',
      defaultTtlHours: 24,
    });
  });

  it('applySorBoundInstancePatch should reject corePatch without tenant scope', async () => {
    mockUnscopedConfigObjectResolve({
      skipTenantWalk: true,
      globalSets: [
        {
          configTemplateSetId: 20,
          tenantId: null,
          status: 'PUBLISHED',
        },
      ],
      objectsBySetId: {
        20: {
          configObjectId: 100,
          configTemplateSetId: 20,
          objectType: 'project',
          bindingMode: 'sor_bound',
          status: 'PUBLISHED',
        },
      },
    });

    jest.spyOn(fieldRepo, 'find').mockResolvedValueOnce([]);
    jest.spyOn(fieldRuleRepo, 'find').mockResolvedValueOnce([]);
    jest.spyOn(relationshipRepo, 'find').mockResolvedValueOnce([]);

    await expect(
      service.applySorBoundInstancePatch({
        objectType: 'project',
        coreId: 5,
        corePatch: { name: 'New' },
      }),
    ).rejects.toThrow(
      'Core field updates require tenant scope. Omit corePatch or provide tenantId >= 1.',
    );

    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('getLifecyclesForObjectType should return lifecycles when configured', async () => {
    jest.spyOn(configObjectRepo, 'findOne').mockResolvedValueOnce({
      configObjectId: 100,
      objectType: 'project',
      status: 'PUBLISHED',
    } as any);

    jest.spyOn(lifecycleRepo, 'find').mockResolvedValueOnce([
      { stateKey: 'active' } as any,
      { stateKey: 'completed' } as any,
    ]);

    const lifecycles = await service.getLifecyclesForObjectType('project');

    expect(lifecycles).toHaveLength(2);
    expect(lifecycles[0].stateKey).toBe('active');
  });

  it('getRelationshipsForObjectType should return merged orm+designer relationships', async () => {
    jest.spyOn(relationshipRepo, 'find').mockResolvedValueOnce([
      {
        fromObjectType: 'project',
        toObjectType: 'custom_checklist',
        relationshipKey: 'project_custom_checklist',
        displayName: 'Project custom checklist',
        cardinality: 'one_to_many',
        relationshipSource: 'designer',
        isActive: true,
        queryConfig: {},
      } as any,
    ]);

    const relationships = await service.getRelationshipsForObjectType('project');

    expect(
      relationships.some((r) => r.relationshipKey === 'project_custom_checklist'),
    ).toBe(true);
    expect(
      relationships.some(
        (r) => r.relationshipSource === 'orm' && r.fromObjectType === 'project',
      ),
    ).toBe(true);
  });

  it('createConfigRelationship defaults displayName to relationshipKey and queryConfig to {} when omitted', async () => {
    jest.spyOn(templateSetRepo, 'findOne').mockResolvedValueOnce({
      configTemplateSetId: 10,
      tenantId: 1,
      status: 'PUBLISHED',
    } as any);
    jest
      .spyOn(configObjectRepo, 'findOne')
      .mockResolvedValueOnce({
        configTemplateSetId: 10,
        objectType: 'role',
        status: 'PUBLISHED',
      } as any)
      .mockResolvedValueOnce({
        configTemplateSetId: 10,
        objectType: 'permission',
        status: 'PUBLISHED',
      } as any);
    jest.spyOn(relationshipRepo, 'findOne').mockResolvedValueOnce(null);
    jest
      .spyOn(relationshipRepo, 'create')
      .mockImplementation((dto) => ({ ...dto, configObjectRelationshipId: 501 }) as any);
    jest.spyOn(relationshipRepo, 'save').mockImplementation(async (e) => e as any);
    jest
      .spyOn(auditLogRepo, 'create')
      .mockImplementation((row) => row as any);
    jest.spyOn(auditLogRepo, 'save').mockResolvedValue({} as any);

    const saved = await service.createConfigRelationship({
      tenantId: 1,
      fromObjectType: 'role',
      toObjectType: 'permission',
      relationshipKey: 'role_permission',
      cardinality: 'one_to_many',
      createdBy: 42,
      isActive: true,
    });

    expect(saved.displayName).toBe('role_permission');
    expect(saved.queryConfig).toEqual({});
    expect(relationshipRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        fromObjectType: 'role',
        toObjectType: 'permission',
        relationshipKey: 'role_permission',
        relationshipSource: 'designer',
        displayName: 'role_permission',
        queryConfig: {},
        relationManifestJson: null,
        cardinality: 'one_to_many',
        isActive: true,
      }),
    );
    expect(auditLogRepo.save).toHaveBeenCalled();
    const auditRow = (auditLogRepo.save as jest.Mock).mock.calls[0][0];
    expect(auditRow.newValue).toMatchObject({
      displayName: 'role_permission',
      queryConfig: {},
    });
  });

  it('createConfigRelationship keeps explicit displayName and queryConfig when provided', async () => {
    jest.spyOn(templateSetRepo, 'findOne').mockResolvedValueOnce({
      configTemplateSetId: 10,
      tenantId: 1,
      status: 'PUBLISHED',
    } as any);
    jest
      .spyOn(configObjectRepo, 'findOne')
      .mockResolvedValueOnce({
        configTemplateSetId: 10,
        objectType: 'role',
        status: 'PUBLISHED',
      } as any)
      .mockResolvedValueOnce({
        configTemplateSetId: 10,
        objectType: 'permission',
        status: 'PUBLISHED',
      } as any);
    jest.spyOn(relationshipRepo, 'findOne').mockResolvedValueOnce(null);
    jest
      .spyOn(relationshipRepo, 'create')
      .mockImplementation((dto) => ({ ...dto, configObjectRelationshipId: 502 }) as any);
    jest.spyOn(relationshipRepo, 'save').mockImplementation(async (e) => e as any);
    jest
      .spyOn(auditLogRepo, 'create')
      .mockImplementation((row) => row as any);
    jest.spyOn(auditLogRepo, 'save').mockResolvedValue({} as any);

    const queryConfig = { filter: { status: 'active' } };
    const saved = await service.createConfigRelationship({
      tenantId: 1,
      fromObjectType: 'role',
      toObjectType: 'permission',
      relationshipKey: 'role_permission',
      displayName: 'Role permissions',
      cardinality: 'one_to_many',
      queryConfig,
      createdBy: 42,
    });

    expect(saved.displayName).toBe('Role permissions');
    expect(saved.queryConfig).toEqual(queryConfig);
    expect(relationshipRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        displayName: 'Role permissions',
        queryConfig,
        relationshipSource: 'designer',
        relationManifestJson: null,
      }),
    );
  });

  it('createConfigRelationship should allow draft relationship endpoints', async () => {
    jest.spyOn(templateSetRepo, 'findOne').mockResolvedValueOnce({
      configTemplateSetId: 10,
      tenantId: 1,
      status: 'DRAFT',
    } as any);
    jest
      .spyOn(configObjectRepo, 'findOne')
      .mockResolvedValueOnce({
        configTemplateSetId: 10,
        objectType: 'role',
        status: 'DRAFT',
      } as any)
      .mockResolvedValueOnce({
        configTemplateSetId: 10,
        objectType: 'permission',
        status: 'DRAFT',
      } as any);
    jest.spyOn(relationshipRepo, 'findOne').mockResolvedValueOnce(null);
    jest
      .spyOn(relationshipRepo, 'create')
      .mockImplementation((dto) => ({ ...dto, configObjectRelationshipId: 503 }) as any);
    jest.spyOn(relationshipRepo, 'save').mockImplementation(async (e) => e as any);
    jest.spyOn(auditLogRepo, 'create').mockImplementation((row) => row as any);
    jest.spyOn(auditLogRepo, 'save').mockResolvedValue({} as any);

    const saved = await service.createConfigRelationship({
      tenantId: 1,
      fromObjectType: 'role',
      toObjectType: 'permission',
      relationshipKey: 'role_permission_draft',
      cardinality: 'one_to_many',
      createdBy: 1,
    });

    expect(saved.configObjectRelationshipId).toBe(503);
  });

  it('createConfigRelationship should reject missing toObjectType (B-4)', async () => {
    jest.spyOn(templateSetRepo, 'findOne').mockResolvedValueOnce({
      configTemplateSetId: 10,
      tenantId: 1,
      status: 'PUBLISHED',
    } as any);
    jest
      .spyOn(configObjectRepo, 'findOne')
      .mockResolvedValueOnce({
        configTemplateSetId: 10,
        objectType: 'role',
        status: 'PUBLISHED',
      } as any)
      .mockResolvedValueOnce(null as any);
    jest.spyOn(relationshipRepo, 'findOne').mockResolvedValueOnce(null);

    try {
      await service.createConfigRelationship({
        tenantId: 1,
        fromObjectType: 'role',
        toObjectType: 'ghost_type',
        relationshipKey: 'r1',
        cardinality: 'one_to_many',
        createdBy: 1,
      });
      fail('expected throw');
    } catch (e) {
      expect(e).toBeInstanceOf(RpcException);
      expect((e as RpcException).getError()).toMatchObject({
        code: AuthoringErrorCode.RelationPublishedEndpoints,
      });
    }
  });

  it('updateConfigRelationship should reject relationship outside tenant scope', async () => {
    jest.spyOn(relationshipRepo, 'findOne').mockResolvedValueOnce({
      configObjectRelationshipId: 77,
      fromObjectType: 'role',
      toObjectType: 'permission',
      relationshipKey: 'role_permission',
      displayName: 'Role permission',
      cardinality: 'one_to_many',
      queryConfig: {},
      isActive: true,
      relationshipSource: 'designer',
    } as any);
    jest.spyOn(templateSetRepo, 'findOne').mockResolvedValueOnce(null as any);

    await expect(
      service.updateConfigRelationship({
        tenantId: 1,
        configObjectRelationshipId: 77,
        updatedBy: 10,
        displayName: 'x',
      }),
    ).rejects.toThrow('No active config template set found');
  });

  it('deleteConfigRelationship should reject relationship outside tenant scope', async () => {
    jest.spyOn(relationshipRepo, 'findOne').mockResolvedValueOnce({
      configObjectRelationshipId: 78,
      fromObjectType: 'role',
      toObjectType: 'permission',
      relationshipKey: 'role_permission',
      displayName: 'Role permission',
      cardinality: 'one_to_many',
      queryConfig: {},
      isActive: true,
      relationshipSource: 'designer',
    } as any);
    jest.spyOn(templateSetRepo, 'findOne').mockResolvedValueOnce(null as any);

    await expect(
      service.deleteConfigRelationship({
        tenantId: 1,
        configObjectRelationshipId: 78,
        deletedBy: 10,
      }),
    ).rejects.toThrow('No active config template set found');
  });

  it('getRelatedFieldCatalogForRelationship should return field keys from target schema', async () => {
    jest.spyOn(relationshipRepo, 'find').mockResolvedValueOnce([
      {
      fromObjectType: 'role',
      relationshipKey: 'role_perms',
      toObjectType: 'permission',
      cardinality: 'many_to_many',
      relationshipSource: 'designer',
      isActive: true,
      queryConfig: {},
    } as any,
    ]);
    jest.spyOn(service, 'getObjectSchema').mockResolvedValueOnce({
      fields: [
        { field: { fieldKey: 'name' } },
        { field: { fieldKey: 'code' } },
      ],
    } as any);

    const out = await service.getRelatedFieldCatalogForRelationship({
      tenantId: 1,
      fromObjectType: 'role',
      relationshipKey: 'role_perms',
    });

    expect(out.toObjectType).toBe('permission');
    expect(out.fieldKeys).toEqual(['name', 'code']);
    expect(out.relationshipSource).toBe('designer');
  });

  it('getRelationshipsForObjectType should prefer designer over orm when keys collide', async () => {
    jest.spyOn(relationshipRepo, 'find').mockResolvedValueOnce([
      {
        fromObjectType: 'role',
        toObjectType: 'permission',
        relationshipKey: 'role_permissions',
        displayName: 'Role permissions (designer)',
        cardinality: 'many_to_many',
        relationshipSource: 'designer',
        isActive: true,
        queryConfig: { join_table: 'role_permissions' },
      } as any,
    ]);

    const out = await service.getRelationshipsForObjectType('role');
    const hit = out.find((r) => r.relationshipKey === 'role_permissions');
    expect(hit?.relationshipSource).toBe('designer');
    expect(hit?.displayName).toBe('Role permissions (designer)');
  });

  it('getRelationshipsForObjectType should reject duplicate designer relation keys', async () => {
    jest.spyOn(relationshipRepo, 'find').mockResolvedValueOnce([
      {
        fromObjectType: 'tenant',
        toObjectType: 'tenant_billing_info',
        relationshipKey: 'pack_only_rel',
        displayName: 'A',
        cardinality: 'one_to_many',
        relationshipSource: 'designer',
        isActive: true,
        queryConfig: {},
      } as any,
      {
        fromObjectType: 'tenant',
        toObjectType: 'tenant_billing_info',
        relationshipKey: 'pack_only_rel',
        displayName: 'B',
        cardinality: 'one_to_many',
        relationshipSource: 'designer',
        isActive: true,
        queryConfig: {},
      } as any,
    ]);

    await expect(service.getRelationshipsForObjectType('tenant')).rejects.toThrow(
      /Duplicate designer relationship key/,
    );
  });

  it('getViewsForObjectType should return views with panels when configured', async () => {
    jest.spyOn(configObjectRepo, 'findOne').mockResolvedValueOnce({
      configObjectId: 100,
      objectType: 'project',
      status: 'PUBLISHED',
    } as any);

    jest.spyOn(viewRepo, 'find').mockResolvedValueOnce([
      {
        viewKey: 'project_list_default',
        panels: [{ panelKey: 'project_summary' }],
      } as any,
    ]);

    const views = await service.getViewsForObjectType('project');

    expect(views).toHaveLength(1);
    expect(views[0].viewKey).toBe('project_list_default');
    expect(views[0].panels[0].panelKey).toBe('project_summary');
  });

  it('listConfigViews should resolve tenant-owned template sets when tenantId is omitted (global scope)', async () => {
    jest.spyOn(configObjectRepo, 'findOne').mockResolvedValueOnce({
      configObjectId: 100,
      configTemplateSetId: 10,
      objectType: 'project',
      status: 'PUBLISHED',
    } as any);

    jest.spyOn(templateSetRepo, 'findOne').mockResolvedValueOnce({
      configTemplateSetId: 10,
      tenantId: 42,
    } as any);

    jest.spyOn(viewRepo, 'find').mockResolvedValueOnce([
      { viewKey: 'project_list_default', panels: [] } as any,
    ]);

    const views = await service.listConfigViews(undefined, 'project');

    expect(views).toHaveLength(1);
    expect(templateSetRepo.findOne).toHaveBeenCalledWith({
      where: { configTemplateSetId: 10 },
    });
  });

  it('createConfigView should auto-provision draft system_table config object when missing', async () => {
    jest.spyOn(configObjectRepo, 'findOne').mockResolvedValueOnce(null as any);

    jest
      .spyOn(templateSetRepo, 'findOne')
      .mockResolvedValueOnce({
        configTemplateSetId: 10,
        tenantId: 1,
        status: 'PUBLISHED',
      } as any)
      .mockResolvedValueOnce({
        configTemplateSetId: 10,
        tenantId: 1,
      } as any);

    jest.spyOn(configObjectRepo, 'create').mockImplementation(
      (dto) =>
        ({
          ...dto,
          configObjectId: 501,
        }) as any,
    );
    jest.spyOn(configObjectRepo, 'save').mockImplementation(async (entity) => {
      if (Array.isArray(entity)) {
        return entity as any;
      }
      return entity as any;
    });

    jest.spyOn(viewRepo, 'findOne').mockResolvedValueOnce(null as any);
    jest.spyOn(viewRepo, 'create').mockImplementation(
      (dto) =>
        ({
          ...dto,
          configObjectViewId: 9001,
        }) as any,
    );
    jest.spyOn(viewRepo, 'save').mockImplementation(async (entity) => {
      if (Array.isArray(entity)) {
        return entity as any;
      }
      return entity as any;
    });
    jest.spyOn(auditLogRepo, 'create').mockImplementation((row) => row as any);
    jest.spyOn(auditLogRepo, 'save').mockResolvedValue({} as any);

    const view = await service.createConfigView({
      tenantId: 1,
      objectType: 'role',
      createdBy: 1,
      viewKey: 'system_roles',
      viewType: 'list',
      name: 'System Roles',
      roleKey: null,
      isDefault: false,
    });

    expect(configObjectRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        objectType: 'role',
        bindingMode: 'system_table',
        sorTableName: 'roles',
        status: 'DRAFT',
      }),
    );
    expect(view.configObjectViewId).toBe(9001);
    expect(view.viewKey).toBe('system_roles');
  });

  it('createConfigView should allow view creation against an existing draft config object', async () => {
    jest.spyOn(configObjectRepo, 'findOne').mockResolvedValueOnce({
      configObjectId: 501,
      configTemplateSetId: 10,
      objectType: 'project',
      status: 'DRAFT',
    } as any);

    jest.spyOn(templateSetRepo, 'findOne').mockResolvedValueOnce({
      configTemplateSetId: 10,
      tenantId: 1,
    } as any);

    jest.spyOn(viewRepo, 'findOne').mockResolvedValueOnce(null as any);
    jest.spyOn(viewRepo, 'create').mockImplementation(
      (dto) =>
        ({
          ...dto,
          configObjectViewId: 9002,
        }) as any,
    );
    jest.spyOn(viewRepo, 'save').mockImplementation(async (entity) => {
      if (Array.isArray(entity)) {
        return entity as any;
      }
      return entity as any;
    });
    jest.spyOn(auditLogRepo, 'create').mockImplementation((row) => row as any);
    jest.spyOn(auditLogRepo, 'save').mockResolvedValue({} as any);

    const view = await service.createConfigView({
      tenantId: 1,
      objectType: 'project',
      createdBy: 1,
      viewKey: 'project_list_draft',
      viewType: 'list',
      name: 'Project List',
    });

    expect(configObjectRepo.create).not.toHaveBeenCalled();
    expect(view.configObjectViewId).toBe(9002);
    expect(view.viewKey).toBe('project_list_draft');
  });

  it('createConfigView should reject non-system_table object types without config object', async () => {
    jest.spyOn(templateSetRepo, 'findOne').mockResolvedValueOnce({
      configTemplateSetId: 10,
      tenantId: 1,
      status: 'PUBLISHED',
    } as any);
    jest.spyOn(configObjectRepo, 'findOne').mockResolvedValueOnce(null as any);

    await expect(
      service.createConfigView({
        tenantId: 1,
        objectType: 'custom_invoice',
        createdBy: 1,
        viewKey: 'custom_invoice_list',
        viewType: 'list',
        name: 'Custom Invoice List',
      }),
    ).rejects.toThrow('Config object not found for view creation.');
  });

  it('listConfigObjects should apply configTemplateSetId when passed as a string (global scope)', async () => {
    jest.spyOn(templateSetRepo, 'find').mockResolvedValueOnce([
      { configTemplateSetId: 1001 } as any,
    ]);
    jest.spyOn(configObjectRepo, 'find').mockResolvedValueOnce([]);

    await service.listConfigObjects(undefined, '1001' as unknown as number);

    expect(templateSetRepo.find).toHaveBeenCalledWith({
      where: { configTemplateSetId: 1001 },
      order: { configTemplateSetId: 'ASC' },
    });
  });

  it('listConfigObjects without template id queries all template sets (global scope)', async () => {
    jest.spyOn(templateSetRepo, 'find').mockResolvedValueOnce([
      { configTemplateSetId: 1 } as any,
      { configTemplateSetId: 2 } as any,
    ]);
    jest.spyOn(configObjectRepo, 'find').mockResolvedValueOnce([]);

    await service.listConfigObjects(undefined, undefined);

    expect(templateSetRepo.find).toHaveBeenCalledWith({
      where: {},
      order: { configTemplateSetId: 'ASC' },
    });
  });

  it('listConfigObjects for tenant users includes own and global published template sets', async () => {
    jest.spyOn(templateSetRepo, 'find').mockResolvedValueOnce([
      { configTemplateSetId: 20 } as any,
      { configTemplateSetId: 9 } as any,
    ]);
    jest.spyOn(configObjectRepo, 'find').mockResolvedValueOnce([]);

    await service.listConfigObjects(20);

    expect(templateSetRepo.find).toHaveBeenCalledWith({
      where: [
        { tenantId: 20 },
        { tenantId: IsNull(), status: 'PUBLISHED' },
      ],
      order: { configTemplateSetId: 'ASC' },
    });
  });

  it('listTemplateSets for tenant users includes own and global published sets', async () => {
    jest.spyOn(templateSetRepo, 'find').mockResolvedValueOnce([]);

    await service.listTemplateSets(20);

    expect(templateSetRepo.find).toHaveBeenCalledWith({
      where: [
        { tenantId: 20, status: In(['DRAFT', 'PUBLISHED', 'CONFLICT']) },
        { tenantId: IsNull(), status: 'PUBLISHED' },
      ],
      order: { configTemplateSetId: 'ASC' },
    });
  });

  it('listTemplateSets for super admin omits archived packs', async () => {
    jest.spyOn(templateSetRepo, 'find').mockResolvedValueOnce([]);

    await service.listTemplateSets(null);

    expect(templateSetRepo.find).toHaveBeenCalledWith({
      where: {
        status: In(['DRAFT', 'PUBLISHED', 'CONFLICT']),
      },
      order: { configTemplateSetId: 'ASC' },
    });
  });

  it('createConfigObject should canonicalize objectType to singular form', async () => {
    jest.spyOn(templateSetRepo, 'findOne').mockResolvedValueOnce({
      configTemplateSetId: 10,
      tenantId: 1,
    } as any);
    jest.spyOn(configObjectRepo, 'find').mockResolvedValueOnce([]);
    jest.spyOn(configObjectRepo, 'create').mockImplementation((dto) => dto as any);
    jest.spyOn(configObjectRepo, 'save').mockImplementation(async (row: any) => ({
      configObjectId: 901,
      ...row,
    }));
    jest.spyOn(auditLogRepo, 'create').mockImplementation((row) => row as any);
    jest.spyOn(auditLogRepo, 'save').mockResolvedValue({} as any);

    const out = await service.createConfigObject({
      tenantId: 1,
      configTemplateSetId: 10,
      createdBy: 7,
      objectType: 'categories',
      bindingMode: 'system_table',
      sorTableName: 'categories',
      displayName: 'Categories',
    });

    expect(out.objectType).toBe('category');
    expect(configObjectRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ objectType: 'category' }),
    );
  });

  it('updateConfigObject should canonicalize incoming objectType to singular form', async () => {
    jest.spyOn(configObjectRepo, 'findOne').mockResolvedValueOnce({
      configObjectId: 902,
      configTemplateSetId: 10,
      objectType: 'categories',
      bindingMode: 'system_table',
      sorTableName: 'categories',
      displayName: 'Categories',
      description: null,
      status: 'PUBLISHED',
    } as any);
    jest.spyOn(templateSetRepo, 'findOne').mockResolvedValueOnce({
      configTemplateSetId: 10,
      tenantId: 1,
    } as any);
    jest.spyOn(configObjectRepo, 'find').mockResolvedValueOnce([
      { configObjectId: 902, objectType: 'categories' } as any,
    ]);
    jest.spyOn(configObjectRepo, 'save').mockImplementation(async (row: any) => row);
    jest.spyOn(auditLogRepo, 'create').mockImplementation((row) => row as any);
    jest.spyOn(auditLogRepo, 'save').mockResolvedValue({} as any);

    const out = await service.updateConfigObject({
      tenantId: 1,
      configObjectId: 902,
      updatedBy: 8,
      objectType: 'projects',
    });

    expect(out.objectType).toBe('project');
  });

  it('createConfigField should reject system_table binding_mode', async () => {
    jest.spyOn(configObjectRepo, 'findOne').mockResolvedValue({
      configObjectId: 10,
      configTemplateSetId: 1,
      bindingMode: 'system_table',
    } as any);

    jest.spyOn(templateSetRepo, 'findOne').mockResolvedValue({
      configTemplateSetId: 1,
      tenantId: 1,
    } as any);

    await expect(
      service.createConfigField({
        tenantId: 1,
        configObjectId: 10,
        createdBy: 1,
        fieldKey: 'x',
        label: 'X',
        fieldType: 'text',
      }),
    ).rejects.toThrow(
      'Custom config fields are not supported when binding_mode is system_table.',
    );
  });

  it('createConfigField normalizes field_key (trim, lowercase, spaces to underscores)', async () => {
    jest.spyOn(configObjectRepo, 'findOne').mockResolvedValue({
      configObjectId: 10,
      configTemplateSetId: 1,
      bindingMode: 'sor_bound',
    } as any);
    jest.spyOn(templateSetRepo, 'findOne').mockResolvedValue({
      configTemplateSetId: 1,
      tenantId: 1,
    } as any);
    jest.spyOn(fieldRepo, 'findOne').mockResolvedValue(null as any);
    const createSpy = jest
      .spyOn(fieldRepo, 'create')
      .mockImplementation((row) => ({ ...row, configObjectFieldId: 99 }) as any);
    jest.spyOn(fieldRepo, 'save').mockImplementation(async (e) => e as any);
    jest.spyOn(auditLogRepo, 'create').mockImplementation((row) => row as any);
    jest.spyOn(auditLogRepo, 'save').mockResolvedValue({} as any);

    await service.createConfigField({
      tenantId: 1,
      configObjectId: 10,
      createdBy: 1,
      fieldKey: '  My Custom Field ',
      label: 'My Custom Field',
      fieldType: 'text',
    });

    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({ fieldKey: 'my_custom_field' }),
    );
  });

  it('createConfigField rejects field_key that is not a valid identifier after normalization', async () => {
    jest.spyOn(configObjectRepo, 'findOne').mockResolvedValue({
      configObjectId: 10,
      configTemplateSetId: 1,
      bindingMode: 'sor_bound',
    } as any);
    jest.spyOn(templateSetRepo, 'findOne').mockResolvedValue({
      configTemplateSetId: 1,
      tenantId: 1,
    } as any);

    await expect(
      service.createConfigField({
        tenantId: 1,
        configObjectId: 10,
        createdBy: 1,
        fieldKey: 'bad-key',
        label: 'Bad',
        fieldType: 'text',
      }),
    ).rejects.toThrow(RpcException);
  });

  it('createConfigField should reject invalid lookup-select authoring metadata', async () => {
    jest.spyOn(configObjectRepo, 'findOne').mockResolvedValue({
      configObjectId: 10,
      configTemplateSetId: 1,
      bindingMode: 'sor_bound',
    } as any);
    jest.spyOn(templateSetRepo, 'findOne').mockResolvedValue({
      configTemplateSetId: 1,
      tenantId: 1,
    } as any);
    jest.spyOn(fieldRepo, 'findOne').mockResolvedValue(null as any);

    try {
      await service.createConfigField({
        tenantId: 1,
        configObjectId: 10,
        createdBy: 1,
        fieldKey: 'statusId',
        label: 'Status',
        fieldType: 'number',
        validationJson: {
          _six1LookupSelectAuthoring: {
            schemaVersion: 1,
            dataRef: 'https://bad.example/statuses',
            valueKey: 'statusId',
            labelKey: 'name',
          },
        },
      });
      fail('expected throw');
    } catch (e) {
      expect(e).toBeInstanceOf(RpcException);
      expect((e as RpcException).getError()).toMatchObject({
        code: AuthoringErrorCode.LookupSelectInvalid,
      });
    }
  });

  it('createConfigField should reject invalid derived-runtime authoring metadata', async () => {
    jest.spyOn(configObjectRepo, 'findOne').mockResolvedValue({
      configObjectId: 10,
      configTemplateSetId: 1,
      bindingMode: 'sor_bound',
    } as any);
    jest.spyOn(templateSetRepo, 'findOne').mockResolvedValue({
      configTemplateSetId: 1,
      tenantId: 1,
    } as any);
    jest.spyOn(fieldRepo, 'findOne').mockResolvedValue(null as any);

    try {
      await service.createConfigField({
        tenantId: 1,
        configObjectId: 10,
        createdBy: 1,
        fieldKey: 'displayName',
        label: 'Display Name',
        fieldType: 'text',
        validationJson: {
          _six1DerivedRuntimeAuthoring: {
            schemaVersion: 1,
            operation: 'concat',
            sourceFieldKeys: [],
          },
        },
      });
      fail('expected throw');
    } catch (e) {
      expect(e).toBeInstanceOf(RpcException);
      expect((e as RpcException).getError()).toMatchObject({
        code: AuthoringErrorCode.DerivedRuntimeInvalid,
      });
    }
  });

  it('listConfigFields should return empty array for system_table', async () => {
    jest.spyOn(configObjectRepo, 'findOne').mockResolvedValueOnce({
      configObjectId: 10,
      configTemplateSetId: 1,
      bindingMode: 'system_table',
    } as any);

    jest.spyOn(templateSetRepo, 'findOne').mockResolvedValueOnce({
      configTemplateSetId: 1,
      tenantId: 1,
    } as any);

    const fields = await service.listConfigFields({
      tenantId: 1,
      configObjectId: 10,
    });

    expect(fields).toEqual([]);
  });

  it('listConfigFieldRules should return rules for a tenant-owned field', async () => {
    jest.spyOn(fieldRepo, 'findOne').mockResolvedValueOnce({
      configObjectFieldId: 11,
      configObjectId: 10,
    } as any);
    jest.spyOn(configObjectRepo, 'findOne').mockResolvedValueOnce({
      configObjectId: 10,
      configTemplateSetId: 1,
      bindingMode: 'sor_bound',
    } as any);
    jest.spyOn(templateSetRepo, 'findOne').mockResolvedValueOnce({
      configTemplateSetId: 1,
      tenantId: 1,
    } as any);
    jest.spyOn(fieldRuleRepo, 'find').mockResolvedValueOnce([
      {
        configObjectFieldRuleId: 21,
        configObjectFieldId: 11,
        isVisible: true,
      } as any,
    ]);

    const rules = await service.listConfigFieldRules({
      tenantId: 1,
      configObjectFieldId: 11,
    });

    expect(rules).toHaveLength(1);
    expect(rules[0].configObjectFieldRuleId).toBe(21);
  });

  it('createConfigFieldRule should create a row for tenant-owned sor_bound field', async () => {
    jest.spyOn(fieldRepo, 'findOne').mockResolvedValueOnce({
      configObjectFieldId: 11,
      configObjectId: 10,
    } as any);
    jest.spyOn(configObjectRepo, 'findOne').mockResolvedValueOnce({
      configObjectId: 10,
      configTemplateSetId: 1,
      bindingMode: 'sor_bound',
    } as any);
    jest.spyOn(templateSetRepo, 'findOne').mockResolvedValueOnce({
      configTemplateSetId: 1,
      tenantId: 1,
    } as any);
    jest.spyOn(fieldRuleRepo, 'findOne').mockResolvedValueOnce(null as any);
    jest.spyOn(fieldRuleRepo, 'create').mockImplementation((v: any) => v);
    jest.spyOn(fieldRuleRepo, 'save').mockImplementation(async (v: any) => ({
      configObjectFieldRuleId: 31,
      ...v,
    }));
    jest.spyOn(auditLogRepo, 'create').mockImplementation((v: any) => v as any);
    jest.spyOn(auditLogRepo, 'save').mockResolvedValue({} as any);

    const saved = await service.createConfigFieldRule({
      tenantId: 1,
      configObjectFieldId: 11,
      createdBy: 9,
      lifecycleStateKey: 'open',
      roleKey: 'manager',
      isVisible: true,
      isReadonly: false,
      isRequired: true,
      rulesJson: { maxLength: 20 },
    });

    expect(saved.configObjectFieldRuleId).toBe(31);
    expect(saved.roleKey).toBe('manager');
    expect(saved.isRequired).toBe(true);
  });

  it('createConfigFieldRule should reject fields outside tenant scope', async () => {
    jest.spyOn(fieldRepo, 'findOne').mockResolvedValueOnce({
      configObjectFieldId: 11,
      configObjectId: 10,
    } as any);
    jest.spyOn(configObjectRepo, 'findOne').mockResolvedValueOnce({
      configObjectId: 10,
      configTemplateSetId: 1,
      bindingMode: 'sor_bound',
    } as any);
    jest.spyOn(templateSetRepo, 'findOne').mockResolvedValueOnce(null as any);

    await expect(
      service.createConfigFieldRule({
        tenantId: 1,
        configObjectFieldId: 11,
        createdBy: 9,
      }),
    ).rejects.toThrow('Config field does not belong to the specified tenant.');
  });

  it('getActiveScopedConfigView should fallback to global active view when tenant-scoped view does not exist', async () => {
    mockUnscopedConfigObjectResolve({
      tenantSets: [
        {
          configTemplateSetId: 10,
          tenantId: 1,
          status: 'PUBLISHED',
        },
      ],
      objectsBySetId: {
        10: {
          configObjectId: 100,
          configTemplateSetId: 10,
          objectType: 'project',
          status: 'PUBLISHED',
        },
      },
    });

    const findOneSpy = jest
      .spyOn(viewRepo, 'findOne')
      .mockResolvedValueOnce(null as any)
      .mockResolvedValueOnce({
        configObjectViewId: 200,
        tenantId: null,
        viewType: 'list',
        isActive: true,
      } as any);

    const result = await service.getActiveScopedConfigView({
      tenantId: 1,
      entityKey: 'project',
      viewType: 'list',
    });

    expect(result?.configObjectViewId).toBe(200);
    expect(findOneSpy).toHaveBeenCalledTimes(2);
  });

  it('getActiveScopedConfigView should return null when no config object exists for entityKey', async () => {
    mockUnscopedConfigObjectResolve({
      tenantSets: [],
      globalSets: [],
      objectsBySetId: {},
    });

    const result = await service.getActiveScopedConfigView({
      tenantId: 1,
      entityKey: 'category',
      viewType: 'list',
    });

    expect(result).toBeNull();
  });

  it('listActiveScopedConfigViews should return empty when no config object exists for entityKey', async () => {
    mockUnscopedConfigObjectResolve({
      tenantSets: [],
      globalSets: [],
      objectsBySetId: {},
    });

    const result = await service.listActiveScopedConfigViews({
      tenantId: 1,
      entityKey: 'category',
    });

    expect(result).toEqual([]);
  });

  it('listActiveScopedConfigViews should return global active views when tenant scope is omitted', async () => {
    mockUnscopedConfigObjectResolve({
      skipTenantWalk: true,
      globalSets: [
        {
          configTemplateSetId: 10,
          tenantId: null,
          status: 'PUBLISHED',
        },
      ],
      objectsBySetId: {
        10: {
          configObjectId: 101,
          configTemplateSetId: 10,
          objectType: 'project',
          status: 'PUBLISHED',
        },
      },
    });

    jest.spyOn(viewRepo, 'find').mockResolvedValueOnce([
      {
        configObjectViewId: 201,
        viewType: 'detail',
        tenantId: null,
        isActive: true,
      } as any,
    ]);

    const result = await service.listActiveScopedConfigViews({
      tenantId: undefined,
      entityKey: 'project',
    });

    expect(result).toHaveLength(1);
    expect(result[0].configObjectViewId).toBe(201);
  });

  describe('multi-pack objectType collision (customer id 3 vs HVAC 30)', () => {
    const defaultCustomer = {
      configObjectId: 3,
      configTemplateSetId: 1,
      objectType: 'customer',
      bindingMode: 'sor_bound',
      status: 'PUBLISHED',
      displayName: 'Customer',
    };
    const hvacCustomer = {
      configObjectId: 30,
      configTemplateSetId: 4,
      objectType: 'customer',
      bindingMode: 'sor_bound',
      status: 'PUBLISHED',
      displayName: 'HVAC Customer',
    };
    const defaultSet = {
      configTemplateSetId: 1,
      key: 'platform_default',
      tenantId: null,
      status: 'PUBLISHED',
    };
    const hvacSet = {
      configTemplateSetId: 4,
      key: 'industry_hvac_install',
      tenantId: null,
      status: 'PUBLISHED',
    };

    it('getObjectSchema prefers configObjectId 30 over unscoped default customer 3', async () => {
      jest.spyOn(configObjectRepo, 'findOne').mockResolvedValueOnce({
        ...hvacCustomer,
      } as any);
      jest.spyOn(templateSetRepo, 'findOne').mockResolvedValueOnce({
        ...hvacSet,
      } as any);
      jest.spyOn(fieldRepo, 'find').mockResolvedValueOnce([]);
      jest.spyOn(fieldRuleRepo, 'find').mockResolvedValueOnce([]);
      jest.spyOn(relationshipRepo, 'find').mockResolvedValueOnce([]);

      const schema = await service.getObjectSchema(1, 'customer', {
        configObjectId: 30,
      });

      expect(schema?.configObject.configObjectId).toBe(30);
      expect(configObjectRepo.findOne).toHaveBeenCalledWith({
        where: { configObjectId: 30 },
      });
    });

    it('getObjectSchema resolves HVAC customer via templateSetKey', async () => {
      jest
        .spyOn(templateSetRepo, 'findOne')
        .mockResolvedValueOnce(null as any) // tenant-owned key miss
        .mockResolvedValueOnce({ ...hvacSet } as any) // global key hit
        .mockResolvedValueOnce({ ...hvacSet } as any); // accessibility check
      jest.spyOn(configObjectRepo, 'findOne').mockResolvedValueOnce({
        ...hvacCustomer,
      } as any);
      jest.spyOn(fieldRepo, 'find').mockResolvedValueOnce([]);
      jest.spyOn(fieldRuleRepo, 'find').mockResolvedValueOnce([]);
      jest.spyOn(relationshipRepo, 'find').mockResolvedValueOnce([]);

      const schema = await service.getObjectSchema(1, 'customer', {
        templateSetKey: 'industry_hvac_install',
      });

      expect(schema?.configObject.configObjectId).toBe(30);
    });

    it('getObjectSchema resolves HVAC customer via configTemplateSetId 4', async () => {
      jest.spyOn(templateSetRepo, 'findOne').mockResolvedValueOnce({
        ...hvacSet,
      } as any);
      jest.spyOn(configObjectRepo, 'findOne').mockResolvedValueOnce({
        ...hvacCustomer,
      } as any);
      jest.spyOn(fieldRepo, 'find').mockResolvedValueOnce([]);
      jest.spyOn(fieldRuleRepo, 'find').mockResolvedValueOnce([]);
      jest.spyOn(relationshipRepo, 'find').mockResolvedValueOnce([]);

      const schema = await service.getObjectSchema(1, 'customer', {
        configTemplateSetId: 4,
      });

      expect(schema?.configObject.configObjectId).toBe(30);
    });

    it('unscoped getObjectSchema walks published sets ASC and returns default customer 3 first', async () => {
      mockUnscopedConfigObjectResolve({
        tenantSets: [],
        globalSets: [defaultSet, hvacSet],
        objectsBySetId: {
          1: defaultCustomer,
          4: hvacCustomer,
        },
      });
      jest.spyOn(fieldRepo, 'find').mockResolvedValueOnce([]);
      jest.spyOn(fieldRuleRepo, 'find').mockResolvedValueOnce([]);
      jest.spyOn(relationshipRepo, 'find').mockResolvedValueOnce([]);

      const schema = await service.getObjectSchema(1, 'customer');

      expect(schema?.configObject.configObjectId).toBe(3);
    });

    it('getActiveScopedConfigView uses HVAC configObjectId 30 for list view', async () => {
      jest.spyOn(configObjectRepo, 'findOne').mockResolvedValueOnce({
        ...hvacCustomer,
      } as any);
      jest.spyOn(templateSetRepo, 'findOne').mockResolvedValueOnce({
        ...hvacSet,
      } as any);
      jest.spyOn(viewRepo, 'findOne').mockResolvedValueOnce({
        configObjectViewId: 900,
        configObjectId: 30,
        viewType: 'list',
        tenantId: null,
        isActive: true,
        configJson: { columns: [{ fieldKey: 'service_zone' }] },
      } as any);

      const result = await service.getActiveScopedConfigView({
        tenantId: 1,
        entityKey: 'customer',
        viewType: 'list',
        configObjectId: 30,
      });

      expect(result?.configObjectViewId).toBe(900);
      expect(viewRepo.findOne).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ configObjectId: 30 }),
        }),
      );
    });

    it('getActiveScopedConfigView with templateSetKey does not resolve default customer 3', async () => {
      jest
        .spyOn(templateSetRepo, 'findOne')
        .mockResolvedValueOnce(null as any)
        .mockResolvedValueOnce({ ...hvacSet } as any)
        .mockResolvedValueOnce({ ...hvacSet } as any);
      jest.spyOn(configObjectRepo, 'findOne').mockResolvedValueOnce({
        ...hvacCustomer,
      } as any);
      jest
        .spyOn(viewRepo, 'findOne')
        .mockResolvedValueOnce(null as any)
        .mockResolvedValueOnce({
          configObjectViewId: 901,
          configObjectId: 30,
          viewType: 'detail',
          tenantId: null,
          isActive: true,
        } as any);

      const result = await service.getActiveScopedConfigView({
        tenantId: 1,
        entityKey: 'customer',
        viewType: 'detail',
        templateSetKey: 'industry_hvac_install',
      });

      expect(result?.configObjectViewId).toBe(901);
      expect(configObjectRepo.findOne).not.toHaveBeenCalledWith({
        where: { configObjectId: 3 },
      });
    });
  });

  it('upsertScopedConfigView should reject unknown field keys in configJson', async () => {
    jest.spyOn(configObjectRepo, 'findOne').mockResolvedValueOnce({
      configObjectId: 102,
      configTemplateSetId: 10,
      objectType: 'project',
      bindingMode: 'sor_bound',
    } as any);

    jest.spyOn(templateSetRepo, 'findOne').mockResolvedValueOnce({
      configTemplateSetId: 10,
      tenantId: 1,
    } as any);

    jest.spyOn(viewRepo, 'findOne').mockResolvedValueOnce(null as any);
    jest.spyOn(service, 'getObjectSchema').mockResolvedValueOnce({
      configObject: { configObjectId: 102 } as any,
      fields: [{ field: { fieldKey: 'knownField' } } as any],
    } as any);

    await expect(
      service.upsertScopedConfigView({
        tenantId: 1,
        entityKey: 'project',
        viewType: 'list',
        updatedBy: 10,
        isActive: false,
        configJson: {
          schemaVersion: 1,
          table: {
            columns: ['unknownField'],
          },
        },
      }),
    ).rejects.toThrow('Scoped view config contains unknown field keys');
  });

  it('upsertScopedConfigView should reject invalid list view config_json before field-key checks', async () => {
    jest.spyOn(configObjectRepo, 'findOne').mockResolvedValueOnce({
      configObjectId: 102,
      configTemplateSetId: 10,
      objectType: 'project',
      bindingMode: 'sor_bound',
    } as any);

    jest.spyOn(templateSetRepo, 'findOne').mockResolvedValueOnce({
      configTemplateSetId: 10,
      tenantId: 1,
    } as any);

    jest.spyOn(viewRepo, 'findOne').mockResolvedValueOnce(null as any);

    await expect(
      service.upsertScopedConfigView({
        tenantId: 1,
        entityKey: 'project',
        viewType: 'list',
        updatedBy: 10,
        isActive: false,
        configJson: {
          schemaVersion: 1,
          notAllowed: true,
        } as Record<string, unknown>,
      }),
    ).rejects.toThrow('Unknown top-level key');
  });

  it('upsertScopedConfigView should skip field-key validation for system_table binding mode', async () => {
    jest.spyOn(configObjectRepo, 'findOne').mockResolvedValueOnce({
      configObjectId: 104,
      configTemplateSetId: 10,
      objectType: 'tenant_teams',
      bindingMode: 'system_table',
    } as any);

    jest.spyOn(templateSetRepo, 'findOne').mockResolvedValueOnce({
      configTemplateSetId: 10,
      tenantId: 1,
    } as any);

    jest.spyOn(viewRepo, 'findOne').mockResolvedValueOnce(null as any);
    const createSpy = jest.spyOn(viewRepo, 'create').mockImplementation(
      (dto) =>
        ({
          configObjectViewId: 303,
          ...dto,
        }) as any,
    );
    jest.spyOn(viewRepo, 'save').mockImplementation(async (row) => row as any);
    jest.spyOn(auditLogRepo, 'create').mockImplementation((row) => row as any);
    jest.spyOn(auditLogRepo, 'save').mockResolvedValue({} as any);

    const result = await service.upsertScopedConfigView({
      tenantId: 1,
      entityKey: 'tenant_teams',
      viewType: 'list',
      updatedBy: 55,
      isActive: false,
      configJson: {
        schemaVersion: 1,
        table: { columns: ['external_openapi_field'] },
      },
    });

    expect(result.configObjectViewId).toBe(303);
    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        configObjectId: 104,
        viewType: 'list',
      }),
    );
  });

  it('upsertScopedConfigView should reject inline fieldDefinitions before detail schema (B-1)', async () => {
    jest.spyOn(configObjectRepo, 'findOne').mockResolvedValueOnce({
      configObjectId: 102,
      configTemplateSetId: 10,
      objectType: 'project',
      bindingMode: 'sor_bound',
    } as any);

    jest.spyOn(templateSetRepo, 'findOne').mockResolvedValueOnce({
      configTemplateSetId: 10,
      tenantId: 1,
    } as any);

    jest.spyOn(viewRepo, 'findOne').mockResolvedValueOnce({
      configObjectViewId: 900,
      configObjectId: 102,
      viewType: 'detail',
      tenantId: 1,
      isActive: false,
      viewKey: 'project_detail_1',
      name: 'Detail',
      description: null,
      roleKey: null,
      isDefault: false,
      configJson: { schemaVersion: 1, panels: [] },
    } as any);

    await expect(
      service.upsertScopedConfigView({
        tenantId: 1,
        entityKey: 'project',
        viewType: 'detail',
        updatedBy: 10,
        isActive: false,
        configJson: {
          schemaVersion: 1,
          panels: [],
          fieldDefinitions: [{ fieldKey: 'ghost' }],
        } as Record<string, unknown>,
      }),
    ).rejects.toThrow(/fieldDefinitions/);
  });

  it('upsertScopedConfigView should reject unknown panel keys for detail views (B-3)', async () => {
    jest.spyOn(configObjectRepo, 'findOne').mockResolvedValueOnce({
      configObjectId: 102,
      configTemplateSetId: 10,
      objectType: 'project',
      bindingMode: 'sor_bound',
    } as any);

    jest.spyOn(templateSetRepo, 'findOne').mockResolvedValueOnce({
      configTemplateSetId: 10,
      tenantId: 1,
    } as any);

    jest.spyOn(viewRepo, 'findOne').mockResolvedValueOnce({
      configObjectViewId: 900,
      configObjectId: 102,
      viewType: 'detail',
      tenantId: 1,
      isActive: false,
      viewKey: 'project_detail_1',
      name: 'Detail',
      description: null,
      roleKey: null,
      isDefault: false,
      configJson: { schemaVersion: 1, panels: [] },
    } as any);

    jest.spyOn(service, 'getObjectSchema').mockResolvedValueOnce({
      configObject: { configObjectId: 102 } as any,
      fields: [],
    } as any);

    jest.spyOn(panelRepo, 'find').mockResolvedValue([
      { panelKey: 'header' },
    ] as any);

    jest.spyOn(viewRepo, 'save').mockImplementation(async (e) => e as any);
    jest.spyOn(auditLogRepo, 'create').mockImplementation((row) => row as any);
    jest.spyOn(auditLogRepo, 'save').mockResolvedValue({} as any);

    try {
      await service.upsertScopedConfigView({
        tenantId: 1,
        entityKey: 'project',
        viewType: 'detail',
        updatedBy: 10,
        isActive: false,
        configJson: {
          schemaVersion: 1,
          panels: ['missing_panel'],
        },
      });
      fail('expected throw');
    } catch (e) {
      expect(e).toBeInstanceOf(RpcException);
      expect((e as RpcException).getError()).toMatchObject({
        code: AuthoringErrorCode.ViewPanelKeyUnknown,
      });
    }
  });

  it('upsertScopedConfigView should reject non-writable fields in form panel layouts', async () => {
    jest.spyOn(configObjectRepo, 'findOne').mockResolvedValueOnce({
      configObjectId: 102,
      configTemplateSetId: 10,
      objectType: 'project',
      bindingMode: 'sor_bound',
    } as any);

    jest.spyOn(templateSetRepo, 'findOne').mockResolvedValueOnce({
      configTemplateSetId: 10,
      tenantId: 1,
    } as any);

    jest.spyOn(viewRepo, 'findOne').mockResolvedValueOnce({
      configObjectViewId: 901,
      configObjectId: 102,
      viewType: 'form',
      tenantId: 1,
      isActive: false,
      viewKey: 'project_form_1',
      name: 'Form',
      configJson: { schemaVersion: 1, panels: ['main_section'] },
    } as any);

    jest.spyOn(service, 'getObjectSchema').mockResolvedValue({
      configObject: { configObjectId: 102 } as any,
      fields: [{ field: { fieldKey: 'readonlyField' } } as any],
      fieldRegistry: [
        {
          fieldKey: 'readonlyField',
          label: 'Readonly Field',
          fieldType: 'text',
          orderIndex: 10,
          canCreate: false,
          canUpdate: false,
        },
      ],
      relations: [],
    } as any);

    jest
      .spyOn(panelRepo, 'find')
      .mockResolvedValueOnce([{ panelKey: 'main_section' }] as any)
      .mockResolvedValueOnce([
        {
          panelKey: 'main_section',
          panelType: 'form-section',
          layoutConfig: {
            schemaVersion: 1,
            displayMode: 'form-section',
            layout: { fieldOrder: ['readonlyField'] },
          },
        },
      ] as any);

    await expect(
      service.upsertScopedConfigView({
        tenantId: 1,
        entityKey: 'project',
        viewType: 'form',
        updatedBy: 10,
        isActive: false,
        configJson: {
          schemaVersion: 1,
          panels: ['main_section'],
        },
      }),
    ).rejects.toThrow('Form panels reference non-writable fields');
  });

  it('upsertScopedConfigView should reject missing inline_required relation panels in form', async () => {
    jest.spyOn(configObjectRepo, 'findOne').mockResolvedValueOnce({
      configObjectId: 102,
      configTemplateSetId: 10,
      objectType: 'project',
      bindingMode: 'sor_bound',
    } as any);

    jest.spyOn(templateSetRepo, 'findOne').mockResolvedValueOnce({
      configTemplateSetId: 10,
      tenantId: 1,
    } as any);

    jest.spyOn(viewRepo, 'findOne').mockResolvedValueOnce({
      configObjectViewId: 902,
      configObjectId: 102,
      viewType: 'form',
      tenantId: 1,
      isActive: false,
      viewKey: 'project_form_2',
      name: 'Form',
      configJson: { schemaVersion: 1, panels: ['main_section'] },
    } as any);

    jest.spyOn(service, 'getObjectSchema').mockResolvedValue({
      configObject: { configObjectId: 102 } as any,
      fields: [{ field: { fieldKey: 'name' } } as any],
      fieldRegistry: [
        {
          fieldKey: 'name',
          label: 'Name',
          fieldType: 'text',
          orderIndex: 10,
          canCreate: true,
          canUpdate: true,
          requiredOnCreate: true,
        },
      ],
      relations: [
        {
          relationshipKey: 'project_role_descriptions',
          queryConfig: {
            inlineRelation: {
              mode: 'inline_required',
            },
          },
        },
      ],
    } as any);

    jest
      .spyOn(panelRepo, 'find')
      .mockResolvedValueOnce([{ panelKey: 'main_section' }] as any)
      .mockResolvedValueOnce([
        {
          panelKey: 'main_section',
          panelType: 'form-section',
          layoutConfig: {
            schemaVersion: 1,
            displayMode: 'form-section',
            layout: { fieldOrder: ['name'] },
          },
        },
      ] as any);

    await expect(
      service.upsertScopedConfigView({
        tenantId: 1,
        entityKey: 'project',
        viewType: 'form',
        updatedBy: 10,
        isActive: false,
        configJson: {
          schemaVersion: 1,
          panels: ['main_section'],
        },
      }),
    ).rejects.toThrow('Form panels must include inline_required relationships');
  });

  it('createConfigViewPanel should reject related panel without relation membership keys', async () => {
    jest.spyOn(viewRepo, 'findOne').mockResolvedValueOnce({
      configObjectViewId: 8802,
      configObjectId: 102,
    } as any);
    jest.spyOn(configObjectRepo, 'findOne').mockResolvedValueOnce({
      configObjectId: 102,
      configTemplateSetId: 10,
      objectType: 'project',
      bindingMode: 'sor_bound',
    } as any);
    jest.spyOn(templateSetRepo, 'findOne').mockResolvedValueOnce({
      configTemplateSetId: 10,
      tenantId: 1,
    } as any);
    jest.spyOn(panelRepo, 'findOne').mockResolvedValueOnce(null as any);

    await expect(
      service.createConfigViewPanel({
        tenantId: 1,
        configObjectViewId: 8802,
        createdBy: 1,
        panelKey: 'related_roles',
        title: 'Related Roles',
        panelType: 'table',
        layoutConfig: {
          schemaVersion: 1,
          displayMode: 'table',
          dataBinding: 'relation',
        layout: { columns: ['name'] },
          actions: { assignRef: 'x' },
        },
      }),
    ).rejects.toThrow('layout.relationKey');
  });

  it('createConfigViewPanel should accept valid related relation-membership panel', async () => {
    jest.spyOn(viewRepo, 'findOne').mockResolvedValueOnce({
      configObjectViewId: 8802,
      configObjectId: 102,
    } as any);
    jest.spyOn(configObjectRepo, 'findOne').mockResolvedValueOnce({
      configObjectId: 102,
      configTemplateSetId: 10,
      objectType: 'project',
      bindingMode: 'sor_bound',
    } as any);
    jest.spyOn(templateSetRepo, 'findOne').mockResolvedValueOnce({
      configTemplateSetId: 10,
      tenantId: 1,
    } as any);
    jest.spyOn(panelRepo, 'findOne').mockResolvedValueOnce(null as any);
    jest.spyOn(panelRepo, 'create').mockImplementation((dto) => dto as any);
    jest.spyOn(panelRepo, 'save').mockImplementation(async (row: any) => ({
      configObjectViewPanelId: 7733,
      ...row,
    }));
    jest.spyOn(auditLogRepo, 'create').mockImplementation((row) => row as any);
    jest.spyOn(auditLogRepo, 'save').mockResolvedValue({} as any);

    const out = await service.createConfigViewPanel({
      tenantId: 1,
      configObjectViewId: 8802,
      createdBy: 1,
      panelKey: 'related_roles',
      title: 'Related Roles',
      panelType: 'table',
      layoutConfig: {
        schemaVersion: 1,
        displayMode: 'table',
        dataBinding: 'relation',
        layout: {
          columns: ['name'],
          relationKey: 'project_roles',
          targetEntityKey: 'roles',
          selectionControl: 'checkbox',
        },
        actions: {
          assignRef: 'six1:action:project.roles.assign',
          unassignRef: 'six1:action:project.roles.unassign',
        },
      },
    });

    expect(out.configObjectViewPanelId).toBe(7733);
    expect(out.panelType).toBe('table');
  });

  describe('C-4 authoring vertical slice (sequential service calls, mocked repos)', () => {
    const projectCo = {
      configObjectId: 102,
      configTemplateSetId: 10,
      objectType: 'project',
      bindingMode: 'sor_bound',
    } as any;

    const templateRow = {
      configTemplateSetId: 10,
      tenantId: 1,
    } as any;

    it('chains field → list view → detail view + panel → relationship without throwing', async () => {
      jest.spyOn(configObjectRepo, 'findOne').mockImplementation(async (opts: any) => {
        const w = opts?.where ?? {};
        if (w.objectType === 'role' && w.status === 'PUBLISHED') {
          return { objectType: 'role', status: 'PUBLISHED' } as any;
        }
        if (w.objectType === 'permission' && w.status === 'PUBLISHED') {
          return { objectType: 'permission', status: 'PUBLISHED' } as any;
        }
        if (w.configObjectId === 102) {
          return projectCo;
        }
        if (w.objectType === 'project') {
          return projectCo;
        }
        return null as any;
      });

      jest
        .spyOn(templateSetRepo, 'findOne')
        .mockResolvedValue(templateRow as any);

      jest.spyOn(fieldRepo, 'findOne').mockResolvedValueOnce(null as any);
      jest
        .spyOn(fieldRepo, 'create')
        .mockImplementation((dto) => ({ ...dto, configObjectFieldId: 9101 }) as any);
      jest.spyOn(fieldRepo, 'save').mockImplementation(async (e) => e as any);
      jest.spyOn(auditLogRepo, 'create').mockImplementation((row) => row as any);
      jest.spyOn(auditLogRepo, 'save').mockResolvedValue({} as any);

      await service.createConfigField({
        tenantId: 1,
        configObjectId: 102,
        createdBy: 1,
        fieldKey: 'c4_custom_note',
        label: 'C4 note',
        fieldType: 'text',
      });

      jest.spyOn(service, 'getObjectSchema').mockResolvedValue({
        configObject: { configObjectId: 102 } as any,
        fields: [
          { field: { fieldKey: 'project_type' } } as any,
          { field: { fieldKey: 'c4_custom_note' } } as any,
        ],
      } as any);

      jest.spyOn(viewRepo, 'findOne').mockImplementation(async (opts: any) => {
        const w = opts?.where ?? {};
        if (w.configObjectViewId === 8802) {
          return {
            configObjectViewId: 8802,
            configObjectId: 102,
            viewType: 'detail',
            tenantId: 1,
            isActive: false,
            viewKey: 'project_detail_c4',
            name: 'Detail',
            description: null,
            roleKey: null,
            isDefault: false,
            configJson: { schemaVersion: 1, panels: [] },
          } as any;
        }
        if (w.viewType === 'list' && !w.configObjectViewId) {
          return null as any;
        }
        if (w.viewType === 'detail' && !w.configObjectViewId) {
          return null as any;
        }
        return null as any;
      });

      jest.spyOn(viewRepo, 'create').mockImplementation((dto) => ({ ...dto }) as any);
      jest.spyOn(viewRepo, 'save').mockImplementation(async (row: any) => {
        if (row.configObjectViewId) {
          return row as any;
        }
        if (row.viewType === 'list') {
          return { ...row, configObjectViewId: 8801 } as any;
        }
        if (row.viewType === 'detail') {
          return { ...row, configObjectViewId: 8802 } as any;
        }
        return { ...row, configObjectViewId: 8899 } as any;
      });
      jest.spyOn(viewRepo, 'remove').mockResolvedValue({} as any);

      const listView = await service.upsertScopedConfigView({
        tenantId: 1,
        entityKey: 'project',
        viewType: 'list',
        updatedBy: 1,
        isActive: false,
        configJson: {
          schemaVersion: 1,
          defaultPresentation: 'table',
          table: { columns: ['project_type', 'c4_custom_note'] },
          board: { groupByField: 'project_type', cardTitleField: 'c4_custom_note' },
        },
      });
      expect(listView.configObjectViewId).toBe(8801);

      await service.upsertScopedConfigView({
        tenantId: 1,
        entityKey: 'project',
        viewType: 'detail',
        updatedBy: 1,
        isActive: false,
        configJson: {},
      });

      jest.spyOn(panelRepo, 'findOne').mockResolvedValueOnce(null as any);
      jest
        .spyOn(panelRepo, 'create')
        .mockImplementation((dto) => ({ ...dto, configObjectViewPanelId: 7701 }) as any);
      jest.spyOn(panelRepo, 'save').mockImplementation(async (e) => e as any);

      const panel = await service.createConfigViewPanel({
        tenantId: 1,
        configObjectViewId: 8802,
        createdBy: 1,
        panelKey: 'main_section',
        title: 'Main',
        panelType: 'summary',
        layoutConfig: {
          schemaVersion: 1,
          displayMode: 'summary',
          layout: { keyValueFields: ['project_type'] },
        },
      });
      expect(panel.panelKey).toBe('main_section');

      jest.spyOn(panelRepo, 'find').mockResolvedValue([{ panelKey: 'main_section' }] as any);

      const detailUpdated = await service.upsertScopedConfigView({
        tenantId: 1,
        entityKey: 'project',
        viewType: 'detail',
        updatedBy: 1,
        isActive: false,
        configObjectViewId: 8802,
        configJson: {
          schemaVersion: 1,
          panels: ['main_section'],
        },
      });
      expect(detailUpdated.configObjectViewId).toBe(8802);

      jest.spyOn(relationshipRepo, 'findOne').mockResolvedValueOnce(null as any);
      jest
        .spyOn(relationshipRepo, 'create')
        .mockImplementation((dto) => ({ ...dto, configObjectRelationshipId: 6601 }) as any);
      jest.spyOn(relationshipRepo, 'save').mockImplementation(async (e) => e as any);

      const rel = await service.createConfigRelationship({
        tenantId: 1,
        fromObjectType: 'role',
        toObjectType: 'permission',
        relationshipKey: 'c4_role_perms',
        cardinality: 'many_to_many',
        createdBy: 1,
      });
      expect(rel.relationshipKey).toBe('c4_role_perms');
    });
  });

  it('activateScopedConfigView should enforce tenant scope match', async () => {
    jest.spyOn(configObjectRepo, 'findOne').mockResolvedValueOnce({
      configObjectId: 103,
      configTemplateSetId: 10,
      objectType: 'project',
    } as any);

    jest.spyOn(templateSetRepo, 'findOne').mockResolvedValueOnce({
      configTemplateSetId: 10,
      tenantId: 1,
    } as any);

    jest.spyOn(viewRepo, 'findOne').mockResolvedValueOnce({
      configObjectViewId: 202,
      configObjectId: 103,
      tenantId: null,
      viewType: 'list',
    } as any);

    await expect(
      service.activateScopedConfigView({
        tenantId: 1,
        entityKey: 'project',
        viewType: 'list',
        configObjectViewId: 202,
        updatedBy: 99,
      }),
    ).rejects.toThrow('Scoped config view does not match the requested tenant scope.');
  });

  it('getRuntimeManifest should include resolved list/detail/form sections with runtime blocks', async () => {
    jest.spyOn(service, 'getObjectSchema').mockResolvedValueOnce({
      configObject: {
        objectType: 'project',
      },
      fields: [],
      fieldRegistry: [
        { fieldKey: 'name', label: 'Name' },
        { fieldKey: 'status', label: 'Status' },
      ],
      relations: [],
      relatedFieldRegistryByRelationKey: {},
      relationManifestsByKey: {},
    } as any);

    jest
      .spyOn(service, 'getActiveScopedConfigView')
      .mockResolvedValueOnce({
        configObjectViewId: 1,
        viewType: 'list',
        configJson: {
          schemaVersion: 1,
          defaultPresentation: 'table',
          table: { columns: ['name', 'status'] },
        },
      } as any)
      .mockResolvedValueOnce({
        configObjectViewId: 2,
        viewType: 'detail',
        configJson: {
          schemaVersion: 1,
          panels: ['main_panel'],
        },
      } as any)
      .mockResolvedValueOnce({
        configObjectViewId: 3,
        viewType: 'form',
        configJson: {
          schemaVersion: 1,
          panels: ['main_panel'],
        },
      } as any);

    jest.spyOn(panelRepo, 'find').mockResolvedValue([
      {
        panelKey: 'main_panel',
        title: 'Main',
        panelType: 'summary',
        orderIndex: 10,
        layoutConfig: { schemaVersion: 1, displayMode: 'summary', layout: {} },
      },
    ] as any);

    const manifest = await service.getRuntimeManifest({
      tenantId: 1,
      entityKey: 'project',
    });

    expect(manifest.list?.resolved).toBeDefined();
    expect((manifest.list?.resolved as any)?.table?.columns).toEqual(['name', 'status']);
    expect((manifest.detail?.resolved as any)?.panels?.length).toBe(1);
    expect((manifest.form?.resolved as any)?.panels?.length).toBe(1);
  });

  it('getRuntimeManifest should emit schema-not-found diagnostic when schema is missing', async () => {
    jest.spyOn(service, 'getObjectSchema').mockResolvedValueOnce(null);

    const manifest = await service.getRuntimeManifest({
      tenantId: 1,
      entityKey: 'project',
      includeDiagnostics: true,
    });

    expect(manifest.list).toBeNull();
    expect(manifest.detail).toBeNull();
    expect(manifest.form).toBeNull();
    expect(
      manifest.diagnostics.some((d) => d.code === RuntimeErrorCode.SchemaNotFound),
    ).toBe(
      true,
    );
  });

  it('getRuntimeManifest should evaluate derivedRuntimeConfig preview values', async () => {
    jest.spyOn(service, 'getObjectSchema').mockResolvedValueOnce({
      configObject: {
        objectType: 'project',
      },
      fields: [
        {
          field: {
            fieldKey: 'firstName',
            defaultValue: 'John',
          },
          rules: [],
        },
        {
          field: {
            fieldKey: 'lastName',
            defaultValue: 'Doe',
          },
          rules: [],
        },
      ],
      fieldRegistry: [
        { fieldKey: 'firstName', label: 'First name' },
        { fieldKey: 'lastName', label: 'Last name' },
        {
          fieldKey: 'displayName',
          label: 'Display name',
          derivedRuntimeConfig: {
            schemaVersion: 1,
            operation: 'concat',
            sourceFieldKeys: ['firstName', 'lastName'],
            separator: ' ',
            trim: true,
            nullDisplayValue: 'N/A',
          },
        },
        {
          fieldKey: 'fallbackName',
          label: 'Fallback name',
          derivedRuntimeConfig: {
            schemaVersion: 1,
            operation: 'coalesce',
            sourceFieldKeys: ['preferredName', 'firstName'],
            nullDisplayValue: 'N/A',
            trim: true,
          },
        },
      ],
      relations: [],
      relatedFieldRegistryByRelationKey: {},
      relationManifestsByKey: {},
    } as any);

    jest
      .spyOn(service, 'getActiveScopedConfigView')
      .mockResolvedValueOnce({
        configObjectViewId: 10,
        viewType: 'list',
        configJson: {
          schemaVersion: 1,
          table: { columns: ['displayName', 'fallbackName'] },
        },
      } as any)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);

    const manifest = await service.getRuntimeManifest({
      tenantId: 1,
      entityKey: 'project',
    });

    const derivedRuntime = (manifest.list?.resolved as any)?.derivedRuntime;
    expect(derivedRuntime).toBeDefined();
    expect(derivedRuntime.valuesByFieldKey.displayName).toBe('John Doe');
    expect(derivedRuntime.valuesByFieldKey.fallbackName).toBe('John');
  });

  it('composeRuntimeSubmitPayload should compose root fields and inline relation block by path', async () => {
    jest.spyOn(service, 'getObjectSchema').mockResolvedValueOnce({
      configObject: { objectType: 'role' },
      fieldRegistry: [
        { fieldKey: 'name', canCreate: true, requiredOnCreate: true },
        { fieldKey: 'slug', canCreate: true },
      ],
      relations: [
        {
          relationshipKey: 'role_descriptions',
          queryConfig: {
            inlineRelation: { mode: 'inline_required', path: 'roleDescriptions' },
          },
        },
      ],
    } as any);

    const out = await service.composeRuntimeSubmitPayload({
      tenantId: 1,
      entityKey: 'role',
      operation: 'create',
      fieldValues: { name: 'Admin', slug: 'admin' },
      relationBlocks: {
        role_descriptions: [{ languageId: 1, name: 'Administrator' }],
      },
    });

    expect(out.payload).toEqual({
      name: 'Admin',
      slug: 'admin',
      roleDescriptions: [{ languageId: 1, name: 'Administrator' }],
    });
  });

  it('composeRuntimeSubmitPayload should reject missing inline_required relation block', async () => {
    jest.spyOn(service, 'getObjectSchema').mockResolvedValueOnce({
      configObject: { objectType: 'role' },
      fieldRegistry: [{ fieldKey: 'name', canCreate: true, requiredOnCreate: true }],
      relations: [
        {
          relationshipKey: 'role_descriptions',
          queryConfig: {
            inlineRelation: { mode: 'inline_required', path: 'roleDescriptions' },
          },
        },
      ],
    } as any);

    await expect(
      service.composeRuntimeSubmitPayload({
        tenantId: 1,
        entityKey: 'role',
        operation: 'create',
        fieldValues: { name: 'Admin' },
        relationBlocks: {},
      }),
    ).rejects.toThrow('Missing inline_required relation blocks');
  });

  it('composeRuntimeSubmitPayload should reject invalid attachment field payloads', async () => {
    jest.spyOn(service, 'getObjectSchema').mockResolvedValueOnce({
      configObject: { objectType: 'role' },
      fieldRegistry: [
        {
          fieldKey: 'evidence',
          canCreate: true,
          requiredOnCreate: true,
          fieldType: 'attachment',
        },
      ],
      relations: [],
    } as any);

    await expect(
      service.composeRuntimeSubmitPayload({
        tenantId: 1,
        entityKey: 'role',
        operation: 'create',
        fieldValues: { evidence: {} },
      }),
    ).rejects.toThrow('Invalid attachment value');
  });

  it('getRuntimeManifest should clamp unsafe relation query defaults', async () => {
    jest.spyOn(service, 'getObjectSchema').mockResolvedValueOnce({
      configObject: { objectType: 'project' },
      fields: [],
      fieldRegistry: [{ fieldKey: 'name', label: 'Name' }],
      relations: [],
      relationManifestsByKey: {
        project_roles: {
          queryDefaults: { page: 1, limit: 500, depth: 9 },
        },
      },
      relatedFieldRegistryByRelationKey: {},
    } as any);

    jest
      .spyOn(service, 'getActiveScopedConfigView')
      .mockResolvedValueOnce({
        configObjectViewId: 1,
        viewType: 'list',
        configJson: { schemaVersion: 1, table: { columns: ['name'] } },
      } as any)
      .mockResolvedValueOnce({
        configObjectViewId: 2,
        viewType: 'detail',
        configJson: { schemaVersion: 1, panels: [] },
      } as any)
      .mockResolvedValueOnce({
        configObjectViewId: 3,
        viewType: 'form',
        configJson: { schemaVersion: 1, panels: [] },
      } as any);

    const manifest = await service.getRuntimeManifest({
      tenantId: 1,
      entityKey: 'project',
    });
    const detailDefaults = (manifest.detail?.resolved as any)?.relationQueryDefaultsByKey
      ?.project_roles;
    expect(detailDefaults.limit).toBe(100);
    expect(detailDefaults.depth).toBe(1);
    expect(
      manifest.diagnostics.some((d) => d.code === RuntimeErrorCode.RelationQueryDepthExceeded),
    ).toBe(true);
  });

  it('getRuntimeManifest should validate form-section relation panels against related field registry', async () => {
    jest.spyOn(service, 'getObjectSchema').mockResolvedValueOnce({
      configObject: { objectType: 'tenant' },
      fields: [],
      fieldRegistry: [{ fieldKey: 'name', label: 'Name' }],
      relations: [
        {
          relationshipKey: 'tenant_billing_info',
          toObjectType: 'tenant_billing_info',
          cardinality: 'many_to_one',
          queryConfig: {},
        },
      ],
      relationManifestsByKey: {
        tenant_billing_info: {
          mode: 'embedded_form',
          targetEntityKey: 'tenant_billing_info',
          displayMode: 'form-section',
          actions: { upsertRef: 'six1:action:tenantBillingInfo.upsert' },
        },
      },
      relatedFieldRegistryByRelationKey: {
        tenant_billing_info: [{ fieldKey: 'billingEmail', label: 'Billing email' }],
      },
    } as any);

    jest
      .spyOn(service, 'getActiveScopedConfigView')
      .mockResolvedValueOnce({
        configObjectViewId: 1,
        viewType: 'list',
        configJson: { schemaVersion: 1, table: { columns: ['name'] } },
      } as any)
      .mockResolvedValueOnce({
        configObjectViewId: 2,
        viewType: 'detail',
        configJson: { schemaVersion: 1, panels: ['billing_panel'] },
      } as any)
      .mockResolvedValueOnce({
        configObjectViewId: 3,
        viewType: 'form',
        configJson: { schemaVersion: 1, panels: ['billing_panel'] },
      } as any);

    jest.spyOn(panelRepo, 'find').mockResolvedValue([
      {
        panelKey: 'billing_panel',
        title: 'Billing',
        panelType: 'form-section',
        orderIndex: 10,
        layoutConfig: {
          schemaVersion: 1,
          displayMode: 'form-section',
          layout: {
            relationKey: 'tenant_billing_info',
            fieldOrder: ['billingEmail', 'unknownKey'],
          },
        },
      },
    ] as any);

    const manifest = await service.getRuntimeManifest({
      tenantId: 1,
      entityKey: 'tenant',
      includeDiagnostics: true,
    });

    expect(
      manifest.diagnostics.some(
        (d) =>
          d.code === RuntimeErrorCode.FieldKeyUnresolved &&
          d.message.includes('tenant_billing_info::unknownKey'),
      ),
    ).toBe(true);

    // Ensure we did not incorrectly validate related fields against root fieldRegistry.
    expect(
      manifest.diagnostics.some(
        (d) =>
          d.code === RuntimeErrorCode.FieldKeyUnresolved &&
          d.message.includes('unknown field "billingEmail"'),
      ),
    ).toBe(false);
  });

  it('validateRuntimeRelationAction should reject missing required permissions', async () => {
    jest.spyOn(service, 'getObjectSchema').mockResolvedValueOnce({
      configObject: { objectType: 'project' },
      fields: [],
      fieldRegistry: [],
      relationManifestsByKey: {
        project_roles: {
          actions: {
            assignRef: 'six1:action:project.roles.assign',
          },
          requiredPermissionsByActionRef: {
            'six1:action:project.roles.assign': ['project.manage_roles'],
          },
        },
      },
    } as any);

    await expect(
      service.validateRuntimeRelationAction({
        tenantId: 1,
        entityKey: 'project',
        relationKey: 'project_roles',
        actionRef: 'six1:action:project.roles.assign',
        grantedPermissions: [],
      }),
    ).rejects.toThrow('Missing permissions for relation action');
  });

  it('getRuntimeManifest should keep contract stable across binding-mode matrix', async () => {
    const bindingModes: Array<'system_table' | 'sor_bound' | 'standalone'> = [
      'system_table',
      'sor_bound',
      'standalone',
    ];

    for (const mode of bindingModes) {
      jest.spyOn(service, 'getObjectSchema').mockResolvedValueOnce({
        configObject: { objectType: mode === 'sor_bound' ? 'project' : mode, bindingMode: mode },
        fields: [],
        fieldRegistry: [{ fieldKey: 'name', label: 'Name' }],
        relations: [],
        relationManifestsByKey: {},
        relatedFieldRegistryByRelationKey: {},
      } as any);

      jest
        .spyOn(service, 'getActiveScopedConfigView')
        .mockResolvedValueOnce({
          configObjectViewId: 1,
          viewType: 'list',
          configJson: { schemaVersion: 1, table: { columns: ['name'] } },
        } as any)
        .mockResolvedValueOnce({
          configObjectViewId: 2,
          viewType: 'detail',
          configJson: { schemaVersion: 1, panels: [] },
        } as any)
        .mockResolvedValueOnce({
          configObjectViewId: 3,
          viewType: 'form',
          configJson: { schemaVersion: 1, panels: [] },
        } as any);

      const manifest = await service.getRuntimeManifest({
        tenantId: 1,
        entityKey: mode === 'sor_bound' ? 'project' : mode,
      });

      expect(manifest.entityKey).toBe(mode === 'sor_bound' ? 'project' : mode);
      expect(manifest.list?.viewType).toBe('list');
      expect(manifest.detail?.viewType).toBe('detail');
      expect(manifest.form?.viewType).toBe('form');
      expect((manifest.list?.resolved as any)?.fieldRegistry).toBeDefined();
      expect((manifest.detail?.resolved as any)?.relations).toBeDefined();
    }
  });

  it('validateRuntimeRelationAction should allow relation-heavy action when permissions are satisfied', async () => {
    jest.spyOn(service, 'getObjectSchema').mockResolvedValueOnce({
      configObject: { objectType: 'role' },
      fields: [],
      fieldRegistry: [],
      relationManifestsByKey: {
        role_permissions: {
          actions: {
            assignRef: 'six1:action:role.permissions.assign',
            unassignRef: 'six1:action:role.permissions.unassign',
          },
          requiredPermissionsByActionRef: {
            'six1:action:role.permissions.assign': ['roles.manage_permissions'],
          },
        },
      },
    } as any);

    const result = await service.validateRuntimeRelationAction({
      tenantId: 1,
      entityKey: 'role',
      relationKey: 'role_permissions',
      actionRef: 'six1:action:role.permissions.assign',
      grantedPermissions: ['roles.manage_permissions'],
    });

    expect(result.allowed).toBe(true);
    expect(result.missingPermissions).toEqual([]);
  });

  describe('runtime field metadata (system_table)', () => {
    const systemTableConfigObject = {
      configObjectId: 200,
      configTemplateSetId: 10,
      objectType: 'tenant_teams',
      bindingMode: 'system_table',
      sorTableName: 'tenant_teams',
      status: 'PUBLISHED',
    } as const;

    function mockAuthoringScope(): void {
      jest.spyOn(templateSetRepo, 'findOne').mockResolvedValue({
        configTemplateSetId: 10,
        tenantId: 1,
        status: 'PUBLISHED',
      } as any);
      jest.spyOn(configObjectRepo, 'findOne').mockResolvedValue({
        ...systemTableConfigObject,
      } as any);
    }

    it('getObjectSchema should merge lookupSelectConfig from runtime field metadata', async () => {
      mockUnscopedConfigObjectResolve({
        tenantSets: [
          {
            configTemplateSetId: 10,
            tenantId: 1,
            status: 'PUBLISHED',
          },
        ],
        objectsBySetId: {
          10: {
            ...systemTableConfigObject,
          },
        },
      });
      jest.spyOn(runtimeFieldMetadataRepo, 'find').mockResolvedValueOnce([
        {
          configObjectRuntimeFieldMetadataId: 501,
          configObjectId: 200,
          fieldKey: 'tenantId',
          validationJson: {
            _six1LookupSelectAuthoring: {
              schemaVersion: 1,
              dataRef: 'core.system_statuses.list',
              valueKey: 'statusId',
              labelKey: 'name',
            },
          },
          rulesJson: null,
          createdBy: 1,
          updatedBy: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ] as any);
      jest.spyOn(relationshipRepo, 'find').mockResolvedValueOnce([]);

      const schema = await service.getObjectSchema(1, 'tenant_teams');

      expect(schema).not.toBeNull();
      const tenantIdField = schema?.fieldRegistry.find(
        (field) => field.fieldKey === 'tenantId',
      );
      expect(tenantIdField?.lookupSelectConfig?.dataRef).toBe(
        'core.system_statuses.list',
      );
      expect(schema?.fields).toHaveLength(1);
      expect(schema?.fields[0].field.fieldKey).toBe('tenantId');
    });

    it('getObjectSchema should merge related system_table runtime lookupSelectConfig', async () => {
      const parentObject = {
        configObjectId: 108,
        configTemplateSetId: 10,
        objectType: 'tenant_user',
        bindingMode: 'system_table',
        sorTableName: 'tenant_users',
        status: 'PUBLISHED',
      };
      const relatedObject = {
        configObjectId: 113,
        configTemplateSetId: 10,
        objectType: 'tenant_user_role',
        bindingMode: 'system_table',
        sorTableName: 'tenant_user_roles',
        status: 'PUBLISHED',
      };
      mockUnscopedConfigObjectResolve({
        tenantSets: [
          {
            configTemplateSetId: 10,
            tenantId: 1,
            status: 'PUBLISHED',
          },
        ],
        objectsBySetId: {
          10: parentObject,
        },
      });
      jest.spyOn(configObjectRepo, 'findOne').mockImplementation(async (opts: any) => {
        const w = opts?.where ?? {};
        if (w.objectType === 'tenant_user_role') return relatedObject as any;
        if (w.objectType === 'tenant_user') return parentObject as any;
        if (w.configObjectId === 113) return relatedObject as any;
        if (w.configObjectId === 108) return parentObject as any;
        if (w.configTemplateSetId === 10) return parentObject as any;
        return null as any;
      });
      jest.spyOn(runtimeFieldMetadataRepo, 'find').mockImplementation(async (opts: any) => {
        const id = opts?.where?.configObjectId;
        if (id === 113) {
          return [
            {
              configObjectRuntimeFieldMetadataId: 701,
              configObjectId: 113,
              fieldKey: 'roleId',
              validationJson: {
                _six1LookupSelectAuthoring: {
                  schemaVersion: 1,
                  dataRef: 'entity-key:role',
                  valueKey: 'roleId',
                  labelKey: 'name',
                },
              },
              rulesJson: null,
              createdBy: 1,
              updatedBy: 1,
              createdAt: new Date(),
              updatedAt: new Date(),
            },
          ] as any;
        }
        return [] as any;
      });
      jest.spyOn(relationshipRepo, 'find').mockResolvedValueOnce([
        {
          fromObjectType: 'tenant_user',
          toObjectType: 'tenant_user_role',
          relationshipKey: 'tenant_user_role',
          displayName: 'User roles',
          cardinality: 'one_to_many',
          relationshipSource: 'designer',
          isActive: true,
          queryConfig: {},
          relationManifestJson: {
            mode: 'related_list',
            targetEntityKey: 'tenant_user_role',
          },
        } as any,
      ]);

      const schema = await service.getObjectSchema(1, 'tenant_user');

      const roleId = schema?.relatedFieldRegistryByRelationKey?.tenant_user_role?.find(
        (field) => field.fieldKey === 'roleId',
      );
      expect(roleId?.lookupSelectConfig?.dataRef).toBe('entity-key:role');
      expect(roleId?.lookupSelectConfig?.labelKey).toBe('name');
    });

    it('upsertRuntimeFieldMetadata should create overlay and invalidate caches', async () => {
      mockAuthoringScope();
      jest.spyOn(runtimeFieldMetadataRepo, 'findOne').mockResolvedValue(null as any);
      const createSpy = jest
        .spyOn(runtimeFieldMetadataRepo, 'create')
        .mockImplementation((row) => ({
          ...row,
          configObjectRuntimeFieldMetadataId: 77,
        }) as any);
      jest
        .spyOn(runtimeFieldMetadataRepo, 'save')
        .mockImplementation(async (entity) => entity as any);
      jest.spyOn(auditLogRepo, 'create').mockImplementation((row) => row as any);
      jest.spyOn(auditLogRepo, 'save').mockResolvedValue({} as any);
      const invalidateSpy = jest
        .spyOn(service, 'invalidateRuntimeCaches')
        .mockResolvedValue({
          ttlMs: 30_000,
          cleared: { schema: 1, view: 0, manifest: 1 },
        });

      const saved = await service.upsertRuntimeFieldMetadata({
        tenantId: 1,
        objectType: 'tenant_teams',
        fieldKey: 'tenantId',
        updatedBy: 8,
        validationJson: {
          _six1LookupSelectAuthoring: {
            schemaVersion: 1,
            dataRef: 'core.system_statuses.list',
            valueKey: 'statusId',
            labelKey: 'name',
          },
        },
      });

      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({ fieldKey: 'tenantId' }),
      );
      expect(saved.fieldKey).toBe('tenantId');
      expect(invalidateSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          entityKey: 'tenant_teams',
          includeSchemaCache: true,
          includeManifestCache: true,
        }),
      );
    });

    it('upsertRuntimeFieldMetadata should reject unknown field_key', async () => {
      mockAuthoringScope();

      try {
        await service.upsertRuntimeFieldMetadata({
          tenantId: 1,
          objectType: 'tenant_teams',
          fieldKey: 'not_a_real_column',
          updatedBy: 8,
          validationJson: {
            _six1LookupSelectAuthoring: {
              schemaVersion: 1,
              dataRef: 'core.system_statuses.list',
              valueKey: 'statusId',
              labelKey: 'name',
            },
          },
        });
        fail('expected throw');
      } catch (e) {
        expect(e).toBeInstanceOf(RpcException);
        expect((e as RpcException).getError()).toMatchObject({
          code: AuthoringErrorCode.RuntimeFieldMetadataUnknownFieldKey,
        });
      }
    });

    it('upsertRuntimeFieldMetadata should reject lookup and derived together', async () => {
      mockAuthoringScope();

      try {
        await service.upsertRuntimeFieldMetadata({
          tenantId: 1,
          objectType: 'tenant_teams',
          fieldKey: 'name',
          updatedBy: 8,
          validationJson: {
            _six1LookupSelectAuthoring: {
              schemaVersion: 1,
              dataRef: 'core.system_statuses.list',
              valueKey: 'statusId',
              labelKey: 'name',
            },
            _six1DerivedRuntimeAuthoring: {
              schemaVersion: 1,
              operation: 'concat',
              sourceFieldKeys: ['name'],
            },
          },
        });
        fail('expected throw');
      } catch (e) {
        expect(e).toBeInstanceOf(RpcException);
        expect((e as RpcException).getError()).toMatchObject({
          code: AuthoringErrorCode.RuntimeFieldMetadataLookupDerivedExclusive,
        });
      }
    });

    it('upsertRuntimeFieldMetadata should reject non-system_table binding mode', async () => {
      jest.spyOn(templateSetRepo, 'findOne').mockResolvedValue({
        configTemplateSetId: 10,
        tenantId: 1,
        status: 'PUBLISHED',
      } as any);
      jest.spyOn(configObjectRepo, 'findOne').mockResolvedValue({
        configObjectId: 10,
        configTemplateSetId: 10,
        objectType: 'project',
        bindingMode: 'sor_bound',
        status: 'PUBLISHED',
      } as any);

      try {
        await service.upsertRuntimeFieldMetadata({
          tenantId: 1,
          objectType: 'project',
          fieldKey: 'name',
          updatedBy: 8,
          validationJson: {
            _six1LookupSelectAuthoring: {
              schemaVersion: 1,
              dataRef: 'core.system_statuses.list',
              valueKey: 'statusId',
              labelKey: 'name',
            },
          },
        });
        fail('expected throw');
      } catch (e) {
        expect(e).toBeInstanceOf(RpcException);
        expect((e as RpcException).getError()).toMatchObject({
          code: AuthoringErrorCode.RuntimeFieldMetadataBindingModeInvalid,
        });
      }
    });

    it('deleteRuntimeFieldMetadata should be idempotent', async () => {
      mockAuthoringScope();
      jest.spyOn(runtimeFieldMetadataRepo, 'findOne').mockResolvedValue(null as any);
      const removeSpy = jest.spyOn(runtimeFieldMetadataRepo, 'remove');

      await service.deleteRuntimeFieldMetadata({
        tenantId: 1,
        objectType: 'tenant_teams',
        fieldKey: 'tenantId',
        deletedBy: 8,
      });

      expect(removeSpy).not.toHaveBeenCalled();
    });
  });

  describe('listConfigAuditLogs', () => {
    const mockAuditQueryBuilder = (rows: any[], total: number) => {
      const qb: any = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        addOrderBy: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        orWhere: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getCount: jest.fn().mockResolvedValue(total),
        getMany: jest.fn().mockResolvedValue(rows),
      };
      jest
        .spyOn(auditLogRepo, 'createQueryBuilder')
        .mockReturnValue(qb);
      return qb;
    };

    beforeEach(() => {
      jest.spyOn(configObjectRepo, 'findOne').mockResolvedValue({
        configObjectId: 42,
        configTemplateSetId: 7,
        objectType: 'project',
      } as any);
      jest.spyOn(templateSetRepo, 'findOne').mockResolvedValue({
        configTemplateSetId: 7,
        tenantId: 1,
        status: 'PUBLISHED',
      } as any);
      jest.spyOn(fieldRepo, 'find').mockResolvedValue([
        { configObjectFieldId: 100 },
      ] as any);
      jest.spyOn(viewRepo, 'find').mockResolvedValue([]);
      jest.spyOn(relationshipRepo, 'find').mockResolvedValue([]);
      jest.spyOn(lifecycleRepo, 'find').mockResolvedValue([]);
      jest.spyOn(lifecycleTransitionRepo, 'find').mockResolvedValue([]);
      jest.spyOn(runtimeFieldMetadataRepo, 'find').mockResolvedValue([]);
      jest.spyOn(statusMappingRepo, 'find').mockResolvedValue([]);
      jest.spyOn(fieldRuleRepo, 'find').mockResolvedValue([
        { configObjectFieldRuleId: 200 },
      ] as any);
      jest.spyOn(panelRepo, 'find').mockResolvedValue([]);
    });

    it('throws when config object is missing', async () => {
      jest.spyOn(configObjectRepo, 'findOne').mockResolvedValue(null as any);

      await expect(
        service.listConfigAuditLogs({
          tenantId: 1,
          configObjectId: 999,
        }),
      ).rejects.toThrow(RpcException);
    });

    it('throws when config object is outside tenant scope', async () => {
      jest.spyOn(templateSetRepo, 'findOne').mockResolvedValue(null as any);

      await expect(
        service.listConfigAuditLogs({
          tenantId: 1,
          configObjectId: 42,
        }),
      ).rejects.toThrow(/does not belong to the specified tenant/);
    });

    it('allows audit logs for global PUBLISHED packs in tenant scope', async () => {
      jest.spyOn(templateSetRepo, 'findOne').mockResolvedValue({
        configTemplateSetId: 7,
        tenantId: null,
        status: 'PUBLISHED',
      } as any);
      const qb = mockAuditQueryBuilder([], 0);

      const result = await service.listConfigAuditLogs({
        tenantId: 20,
        configObjectId: 42,
      });

      expect(result.total).toBe(0);
      expect(result.items).toEqual([]);
      expect(qb.getMany).toHaveBeenCalled();
    });

    it('returns mapped items including related field and field_rule history', async () => {
      const qb = mockAuditQueryBuilder(
        [
          {
            configAuditLogId: 1,
            tenantId: 1,
            entityType: 'field',
            entityId: 100,
            action: 'update',
            oldValue: { label: 'Old' },
            newValue: { label: 'New' },
            changedBy: 9,
            changedAt: new Date('2026-07-01T12:00:00.000Z'),
            changedByUser: {
              user: {
                displayName: 'Ada Lovelace',
                firstName: 'Ada',
                lastName: 'Lovelace',
                email: 'ada@example.com',
              },
            },
          },
        ],
        1,
      );

      const result = await service.listConfigAuditLogs({
        tenantId: 1,
        configObjectId: 42,
        page: 1,
        limit: 10,
      });

      expect(result.total).toBe(1);
      expect(result.page).toBe(1);
      expect(result.limit).toBe(10);
      expect(result.items).toEqual([
        expect.objectContaining({
          configAuditLogId: 1,
          entityType: 'field',
          entityId: 100,
          action: 'update',
          changedBy: 9,
          changedByDisplayName: 'Ada Lovelace',
          changedAt: '2026-07-01T12:00:00.000Z',
        }),
      ]);
      expect(fieldRepo.find).toHaveBeenCalled();
      expect(fieldRuleRepo.find).toHaveBeenCalled();
      expect(qb.andWhere).toHaveBeenCalled();
      expect(qb.orderBy).toHaveBeenCalledWith('audit.changedAt', 'DESC');
    });

    it('returns empty items when object exists but has no matching audit rows', async () => {
      mockAuditQueryBuilder([], 0);

      const result = await service.listConfigAuditLogs({
        tenantId: 1,
        configObjectId: 42,
      });

      expect(result.items).toEqual([]);
      expect(result.total).toBe(0);
      expect(result.limit).toBe(25);
    });
  });
});

