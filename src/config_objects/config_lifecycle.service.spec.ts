import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { RpcException } from '@nestjs/microservices';
import { ConfigLifecycleService } from './config_lifecycle.service';
import { ConfigObjectEntity } from './entities/config_object.entity';
import { ConfigObjectLifecycleEntity } from './entities/config_object_lifecycle.entity';
import { ConfigObjectLifecycleTransitionEntity } from './entities/config_object_lifecycle_transition.entity';
import { ConfigObjectFieldRuleEntity } from './entities/config_object_field_rule.entity';
import { ProjectEntity } from '../projects/entities/project.entity';
import { TaskEntity } from '../projects/tasks/entities/task.entity';
import { ProjectStepStatusMappingEntity } from '../projects/entities/project_step_status_mappings.entity';
import { ConfigTemplateSetEntity } from './entities/config_template_set.entity';
import { ConfigAuditLogEntity } from './entities/config_audit_log.entity';

describe('ConfigLifecycleService', () => {
  let service: ConfigLifecycleService;
  let configObjectRepo: Repository<ConfigObjectEntity>;
  let transitionRepo: Repository<ConfigObjectLifecycleTransitionEntity>;
  let statusMappingRepo: Repository<ProjectStepStatusMappingEntity>;
  let templateSetRepo: Repository<ConfigTemplateSetEntity>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ConfigLifecycleService,
        {
          provide: getRepositoryToken(ConfigObjectEntity),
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
          provide: getRepositoryToken(ConfigObjectFieldRuleEntity),
          useClass: Repository,
        },
        {
          provide: getRepositoryToken(ProjectStepStatusMappingEntity),
          useClass: Repository,
        },
        {
          provide: getRepositoryToken(ProjectEntity),
          useClass: Repository,
        },
        {
          provide: getRepositoryToken(TaskEntity),
          useClass: Repository,
        },
        {
          provide: getRepositoryToken(ConfigTemplateSetEntity),
          useClass: Repository,
        },
        {
          provide: getRepositoryToken(ConfigAuditLogEntity),
          useClass: Repository,
        },
      ],
    }).compile();

    service = module.get<ConfigLifecycleService>(ConfigLifecycleService);
    configObjectRepo = module.get(getRepositoryToken(ConfigObjectEntity));
    transitionRepo = module.get(
      getRepositoryToken(ConfigObjectLifecycleTransitionEntity),
    );
    statusMappingRepo = module.get(
      getRepositoryToken(ProjectStepStatusMappingEntity),
    );
    templateSetRepo = module.get(getRepositoryToken(ConfigTemplateSetEntity));
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('validateProjectStatusTransition should allow transition when config is absent', async () => {
    const project = {
      status: 'active',
    } as ProjectEntity;

    jest
      .spyOn(configObjectRepo, 'findOne')
      .mockResolvedValueOnce(null as any);

    await expect(
      service.validateProjectStatusTransition(project, 'completed'),
    ).resolves.toBeUndefined();
  });

  it('validateProjectStatusTransition should throw for invalid transition when config exists', async () => {
    const project = {
      status: 'active',
    } as ProjectEntity;

    jest.spyOn(configObjectRepo, 'findOne').mockResolvedValueOnce({
      configObjectId: 100,
      objectType: 'project',
    } as any);

    jest
      .spyOn(transitionRepo, 'findOne')
      .mockResolvedValueOnce(null as any);

    await expect(
      service.validateProjectStatusTransition(project, 'archived'),
    ).rejects.toBeInstanceOf(RpcException);
  });

  it('validateTaskStatusTransition should allow when the tenant has no published task lifecycle', async () => {
    const task = {
      tenantId: 22,
      projectId: 23,
      taskStatusId: 57,
    } as TaskEntity;

    jest.spyOn(templateSetRepo, 'find').mockResolvedValueOnce([
      { configTemplateSetId: 17, tenantId: 22, status: 'PUBLISHED' },
    ] as any);
    jest.spyOn(configObjectRepo, 'findOne').mockResolvedValueOnce(null as any);
    const mappingSpy = jest.spyOn(statusMappingRepo, 'findOne');
    const transitionSpy = jest.spyOn(transitionRepo, 'findOne');

    await expect(
      service.validateTaskStatusTransition(task, 60),
    ).resolves.toBeUndefined();

    expect(templateSetRepo.find).toHaveBeenCalledWith({
      where: { tenantId: 22, status: 'PUBLISHED' },
    });
    expect(configObjectRepo.findOne).toHaveBeenCalledWith({
      where: {
        objectType: 'task',
        status: 'PUBLISHED',
        configTemplateSetId: In([17]),
      },
      order: { configObjectId: 'ASC' },
    });
    expect(mappingSpy).not.toHaveBeenCalled();
    expect(transitionSpy).not.toHaveBeenCalled();
  });

  it('validateTaskStatusTransition should allow when transition exists', async () => {
    const task = {
      tenantId: 22,
      projectId: 23,
      taskStatusId: 1,
    } as TaskEntity;

    jest.spyOn(templateSetRepo, 'find').mockResolvedValueOnce([
      { configTemplateSetId: 17, tenantId: 22, status: 'PUBLISHED' },
    ] as any);
    jest.spyOn(configObjectRepo, 'findOne').mockResolvedValueOnce({
      configObjectId: 200,
      objectType: 'task',
    } as any);
    jest.spyOn(statusMappingRepo, 'findOne').mockResolvedValue(null as any);

    jest.spyOn(transitionRepo, 'findOne').mockResolvedValueOnce({
      configObjectId: 200,
      fromStateKey: '1',
      toStateKey: '2',
    } as any);

    await expect(
      service.validateTaskStatusTransition(task, 2),
    ).resolves.toBeUndefined();
  });

  it('validateTaskStatusTransition should reject when the tenant lifecycle has no matching transition', async () => {
    const task = {
      tenantId: 22,
      projectId: 23,
      taskStatusId: 57,
    } as TaskEntity;

    jest.spyOn(templateSetRepo, 'find').mockResolvedValueOnce([
      { configTemplateSetId: 17, tenantId: 22, status: 'PUBLISHED' },
    ] as any);
    jest.spyOn(configObjectRepo, 'findOne').mockResolvedValueOnce({
      configObjectId: 200,
      objectType: 'task',
    } as any);
    jest
      .spyOn(statusMappingRepo, 'findOne')
      .mockResolvedValueOnce({ stepEngineState: 'ready' } as any)
      .mockResolvedValueOnce({ stepEngineState: 'completed' } as any);
    jest.spyOn(transitionRepo, 'findOne').mockResolvedValueOnce(null as any);

    await expect(
      service.validateTaskStatusTransition(task, 60),
    ).rejects.toBeInstanceOf(RpcException);
  });
});
