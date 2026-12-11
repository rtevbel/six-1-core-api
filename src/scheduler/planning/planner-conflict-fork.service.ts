import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { RpcException } from '@nestjs/microservices';
import { Repository } from 'typeorm';
import {
  PlannerCollabConflictForkDto,
} from '../dto/planner-human-collab.dto';
import { ScheduleScenarioEntity } from '../entities/schedule_scenario.entity';
import { PlannerConflictForkView } from '../interfaces/planner-human-collab.interface';
import { ScheduleScenariosService } from '../scenarios/schedule-scenarios.service';
import { PlannerCollaboratorAccessService } from './planner-collaborator-access.service';

/**
 * Mode C — fork a host-owned conflict draft from the current scenario.
 * Partners cannot open conflict forks (P7).
 */
@Injectable()
export class PlannerConflictForkService {
  constructor(
    private readonly access: PlannerCollaboratorAccessService,
    private readonly scenarios: ScheduleScenariosService,
    @InjectRepository(ScheduleScenarioEntity)
    private readonly scenarioRepo: Repository<ScheduleScenarioEntity>,
  ) {}

  async fork(
    userId: number,
    dto: PlannerCollabConflictForkDto,
  ): Promise<PlannerConflictForkView> {
    const ctx = await this.access.assertAccess(
      userId,
      dto.tenantId,
      dto.scenarioId,
      { plannedTaskId: dto.plannedTaskId, need: 'read' },
    );

    if (ctx.collaboratorKind === 'partner') {
      throw new RpcException({
        statusCode: 403,
        message: 'Partners cannot open conflict scenario forks',
        errorCode: 'collaborator_forbidden',
      });
    }

    const source = await this.scenarioRepo.findOne({
      where: {
        scheduleScenarioId: dto.scenarioId,
        tenantId: dto.tenantId,
      },
    });
    if (!source) {
      throw new RpcException({
        statusCode: 404,
        message: 'Scenario not found',
        errorCode: 'scenario_not_found',
      });
    }

    const name =
      dto.name?.trim() ||
      `Conflict · ${source.name}`.slice(0, 255);

    const forked = await this.scenarios.fork(userId, {
      tenantId: dto.tenantId,
      scheduleScenarioId: dto.scenarioId,
      name,
      activate: false,
    });

    forked.conflictOfScenarioId = dto.scenarioId;
    forked.conflictOfPlannedTaskId = dto.plannedTaskId;
    forked.conflictOpenedBy = userId;
    const saved = await this.scenarioRepo.save(forked);

    return {
      scheduleScenarioId: Number(saved.scheduleScenarioId),
      schedulingRequirementId: Number(saved.schedulingRequirementId),
      tenantId: Number(saved.tenantId),
      name: saved.name,
      parentScenarioId: saved.parentScenarioId
        ? Number(saved.parentScenarioId)
        : null,
      conflictOfScenarioId: saved.conflictOfScenarioId
        ? Number(saved.conflictOfScenarioId)
        : null,
      conflictOfPlannedTaskId: saved.conflictOfPlannedTaskId
        ? Number(saved.conflictOfPlannedTaskId)
        : null,
      conflictOpenedBy: saved.conflictOpenedBy,
      status: saved.status,
      revision: saved.revision,
    };
  }
}
