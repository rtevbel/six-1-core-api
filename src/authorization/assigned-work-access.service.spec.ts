import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { AssignedWorkAccessService } from './assigned-work-access.service';
import { AuthorizationService } from './authorization.service';
import { TenantUsersService } from '../tenants/tenant_users/tenant_users.service';
import { TaskEntity } from '../projects/tasks/entities/task.entity';
import { ProjectEntity } from '../projects/entities/project.entity';
import { ProcessInstanceStepObjectInstanceEntity } from '../process_instances/process_instance_steps/process_instance_step_object_instances/entities/process_instance_step_object_instance.entity';
import { ProcessInstanceStepAssigneeEntity } from '../process_instances/process_instance_steps/entities/process_instance_step_assignee.entity';

describe('AssignedWorkAccessService', () => {
  let service: AssignedWorkAccessService;
  const tenantUsers = { assertTenantAccess: jest.fn() };
  const authorization = {
    hasAnyPermissions: jest.fn(),
    hasPermissions: jest.fn(),
  };
  const taskRepo = { findOne: jest.fn() };
  const projectRepo = { findOne: jest.fn() };
  const bindingRepo = { findOne: jest.fn() };
  const assigneeRepo = { findOne: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AssignedWorkAccessService,
        { provide: TenantUsersService, useValue: tenantUsers },
        { provide: AuthorizationService, useValue: authorization },
        { provide: getRepositoryToken(TaskEntity), useValue: taskRepo },
        { provide: getRepositoryToken(ProjectEntity), useValue: projectRepo },
        {
          provide: getRepositoryToken(ProcessInstanceStepObjectInstanceEntity),
          useValue: bindingRepo,
        },
        {
          provide: getRepositoryToken(ProcessInstanceStepAssigneeEntity),
          useValue: assigneeRepo,
        },
      ],
    }).compile();
    service = module.get(AssignedWorkAccessService);
  });

  it('restricts members without planner or task-manage access to assigned tasks', async () => {
    tenantUsers.assertTenantAccess.mockResolvedValue({
      allowed: true,
      tenantUserId: 23,
      isSuperAdmin: false,
      tenantId: 22,
    });
    authorization.hasAnyPermissions.mockResolvedValue(false);

    await expect(
      service.resolveTaskListAccess(33, { tenantId: 22 }),
    ).resolves.toEqual({
      tenantId: 22,
      tenantUserId: 23,
      restrictToAssignee: true,
    });
  });

  it('lets planners view all tenant tasks', async () => {
    tenantUsers.assertTenantAccess.mockResolvedValue({
      allowed: true,
      tenantUserId: 22,
      isSuperAdmin: false,
      tenantId: 22,
    });
    authorization.hasAnyPermissions.mockResolvedValue(true);

    await expect(
      service.resolveTaskListAccess(32, { tenantId: 22 }),
    ).resolves.toMatchObject({ restrictToAssignee: false });
  });

  it('rejects a member opening another user assigned task', async () => {
    tenantUsers.assertTenantAccess.mockResolvedValue({
      allowed: true,
      tenantUserId: 23,
      isSuperAdmin: false,
      tenantId: 22,
    });
    authorization.hasAnyPermissions.mockResolvedValue(false);

    await expect(
      service.assertCanAccessTask(33, {
        tenantId: 22,
        primaryAssigneeId: 22,
      }),
    ).rejects.toMatchObject({
      error: { statusCode: 403, message: 'Task is not assigned to you' },
    });
  });

  it('allows a member to save a form bound to their assigned step', async () => {
    tenantUsers.assertTenantAccess.mockResolvedValue({
      allowed: true,
      tenantUserId: 23,
      isSuperAdmin: false,
      tenantId: 22,
    });
    authorization.hasPermissions
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);
    bindingRepo.findOne.mockResolvedValue({
      stepObjectInstanceId: 1,
      stepInstanceId: 50,
    });
    assigneeRepo.findOne.mockResolvedValue({ instanceStepAssigneeId: 9 });

    await expect(
      service.assertCanUpdateCustomObjectInstance(33, 22, 192),
    ).resolves.toBeUndefined();
  });
});
