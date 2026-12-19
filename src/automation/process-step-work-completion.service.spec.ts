import { RpcException } from '@nestjs/microservices';
import { ProcessStepWorkCompletionService } from './process-step-work-completion.service';
import { StepOrchestratorService } from './step-orchestrator.service';
import { ConfigObjectStepExecutor } from './config-object-step-executor.service';

describe('ProcessStepWorkCompletionService', () => {
  const query = jest.fn();
  const dataSource = {
    query,
    manager: {},
  };
  const orchestrator = {
    markCompleted: jest.fn().mockResolvedValue(undefined),
  };
  const configObjectExecutor = {
    areMandatoryBindingsValid: jest.fn().mockResolvedValue(true),
  };

  const service = new ProcessStepWorkCompletionService(
    dataSource as never,
    orchestrator as unknown as StepOrchestratorService,
    configObjectExecutor as unknown as ConfigObjectStepExecutor,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    orchestrator.markCompleted.mockResolvedValue(undefined);
    configObjectExecutor.areMandatoryBindingsValid.mockResolvedValue(true);
  });

  it('completes ready steps configured completeOn planner_commit', async () => {
    query
      .mockResolvedValueOnce([{ process_instance_id: 123 }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          step_instance_id: 208,
          step_extensions_json: {
            workSurface: 'planner',
            completeOn: 'planner_commit',
          },
        },
        {
          step_instance_id: 209,
          step_extensions_json: {
            workSurface: 'task',
            completeOn: 'bound_task_done',
          },
        },
      ]);

    const completed = await service.completeReadyStepsForPlannerCommit({
      tenantId: 4,
      actorUserId: 32,
      projectIds: [21],
    });

    expect(completed).toEqual([208]);
    expect(orchestrator.markCompleted).toHaveBeenCalledTimes(1);
    expect(orchestrator.markCompleted).toHaveBeenCalledWith(
      208,
      expect.objectContaining({
        cause: 'planner_commit',
        expectedTenantId: 4,
      }),
    );
  });

  it('does not complete a bound step unless completeOn is bound_task_done', async () => {
    query
      .mockResolvedValueOnce([{ step_engine_state: 'completed' }])
      .mockResolvedValueOnce([
        {
          step_instance_id: 209,
          status: 'ready',
          step_extensions_json: { completeOn: 'manual' },
          tenant_id: 4,
          process_instance_id: 123,
        },
      ]);

    const completed = await service.completeBoundStepIfTaskDone({
      taskId: 42,
      projectId: 21,
      tenantId: 4,
      stepInstanceId: 209,
      nextStatusId: 15,
      actorUserId: 32,
    });

    expect(completed).toBe(false);
    expect(orchestrator.markCompleted).not.toHaveBeenCalled();
  });

  it('rejects task Done when mandatory OD bindings are incomplete', async () => {
    query
      .mockResolvedValueOnce([{ step_engine_state: 'completed' }])
      .mockResolvedValueOnce([
        {
          step_instance_id: 209,
          status: 'ready',
          step_extensions_json: { completeOn: 'bound_task_done' },
          tenant_id: 4,
          process_instance_id: 123,
        },
      ]);
    configObjectExecutor.areMandatoryBindingsValid.mockResolvedValue(false);

    await expect(
      service.completeBoundStepIfTaskDone({
        taskId: 42,
        projectId: 21,
        tenantId: 4,
        stepInstanceId: 209,
        nextStatusId: 15,
        actorUserId: 32,
      }),
    ).rejects.toBeInstanceOf(RpcException);
    expect(orchestrator.markCompleted).not.toHaveBeenCalled();
  });

  it('completes the bound step when the task maps to Done', async () => {
    query
      .mockResolvedValueOnce([{ step_engine_state: 'completed' }])
      .mockResolvedValueOnce([
        {
          step_instance_id: 209,
          status: 'ready',
          step_extensions_json: { completeOn: 'bound_task_done' },
          tenant_id: 4,
          process_instance_id: 123,
        },
      ]);

    const completed = await service.completeBoundStepIfTaskDone({
      taskId: 42,
      projectId: 21,
      tenantId: 4,
      stepInstanceId: 209,
      nextStatusId: 15,
      actorUserId: 32,
    });

    expect(completed).toBe(true);
    expect(orchestrator.markCompleted).toHaveBeenCalledWith(
      209,
      expect.objectContaining({ cause: 'bound_task_done' }),
    );
  });
});
