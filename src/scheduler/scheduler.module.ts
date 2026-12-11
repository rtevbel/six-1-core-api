import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ScheduledTaskEntity } from './entities/scheduled_task.entity';
import { ScheduledTaskHistoryEntity } from './entities/scheduled_task_history.entity';
import { ScheduledTaskEventsEntity } from './entities/scheduled_task_event.entity';
import { ResourceAssignmentShiftEntity } from './entities/resource_assignment_shifts.entity';
import { ResourceEntity } from './entities/resource.entity';
import { ResourceAssignmentEntity } from './entities/resource_assignment.entity';
import { ResourceAvailabilityEntity } from './entities/resource_availability.entity';
import { ResourceBlackoutDateEntity } from './entities/resource_blackout_date.entity';
import { ResourceMetaEntity } from './entities/resource_meta.entity';
import { TaskDependencyEntity } from './entities/task_dependency.entity';
import { SchedulingRequirementEntity } from './entities/scheduling_requirement.entity';
import { SchedulingRequirementMemberEntity } from './entities/scheduling_requirement_member.entity';
import { ScheduleScenarioEntity } from './entities/schedule_scenario.entity';
import { ScenarioPlannedTaskEntity } from './entities/scenario_planned_task.entity';
import { ScenarioPlannedShiftEntity } from './entities/scenario_planned_shift.entity';
import { ScenarioResourceAssignmentEntity } from './entities/scenario_resource_assignment.entity';
import { ScheduleScenarioEventEntity } from './entities/schedule_scenario_event.entity';
import { ScheduleScenarioSnapshotEntity } from './entities/schedule_scenario_snapshot.entity';
import { ScheduleScenarioVersionEntity } from './entities/schedule_scenario_version.entity';
import { ScheduleConstraintEventEntity } from './entities/schedule_constraint_event.entity';
import { ScheduleScenarioManageRecordEntity } from './entities/schedule_scenario_manage_record.entity';
import { PlannerGuestEntity } from './entities/planner_guest.entity';
import { PlannerGuestGrantEntity } from './entities/planner_guest_grant.entity';
import { PlannerItemLockEntity } from './entities/planner_item_lock.entity';
import { PlannerItemCommentEntity } from './entities/planner_item_comment.entity';
import { PlannerLockTakeoverRequestEntity } from './entities/planner_lock_takeover_request.entity';
import { SharedResourceEntity } from '../sharing/entities/shared_resource.entity';
import { SharedProjectEntity } from '../sharing/entities/shared_project.entity';
import { SharingInvitationEntity } from '../sharing/entities/sharing_invitation.entity';
import { ConfigObjectEntity } from '../config_objects/entities/config_object.entity';
import { ConfigCustomObjectInstanceEntity } from '../config_objects/entities/config_custom_object_instance.entity';
import { TaskEntity } from '../projects/tasks/entities/task.entity';
import { ProjectEntity } from '../projects/entities/project.entity';
import { TenantConfigurationsEntity } from '../tenants/tenant_configurations/entities/tenant_configuration.entity';
import { TenantUserConfigurationsEntity } from '../tenants/tenant_users/tenant_user_configurations/entities/tenant_user_configuration.entity';
import { TenantWorkingHoursEntity } from '../tenants/tenant_working_hours/entities/tenant_working_hour.entity';
import { TenantUserWorkingHoursEntity } from '../tenants/tenant_users/tenant_user_working_hours/entities/tenant_user_working_hour.entity';
import { TenantOffDaysEntity } from '../tenants/tenant_off_days/entities/tenant_off_day.entity';
import { TenantUserOffDaysEntity } from '../tenants/tenant_users/tenant_user_off_days/entities/tenant_user_off_day.entity';
import { TenantTeamMemberEntity } from '../tenants/tenant_teams/tenant_team_members/entities/tenant_team_member.entity';
import { TenantTeamEntity } from '../tenants/tenant_teams/entities/tenant_team.entity';
import { TenantUsersEntity } from '../tenants/tenant_users/entities/tenant_user.entity';
import { TenantEntity } from '../tenants/entities/tenant.entity';

import { SchedulerService } from './services/scheduler.service';
import { ScheduledTasksService } from './services/scheduled_tasks.service';
import { DependencyResolverService } from './services/dependency_resolver.service';
import { HistoryService } from './services/history.service';
import { EventsService } from './services/events.service';
import { ResourceAssignmentsService } from './services/resource_assignments.service';
import { ResourcesService } from './services/resources.service';
import { ResourceAvailabilityService } from './services/resource_availability.service';
import { ResourceBlackoutDatesService } from './services/resource_blackout_dates.service';
import { TaskProcessor } from './processors/task.processor';
import { ConfigObjectsModule } from '../config_objects/config_objects.module';
import { AutomationModule } from '../automation/automation.module';
import { SchedulerController } from './scheduler.controller';
import { ResourceAssignmentsController } from './controllers/resource_assignments.controller';
import { ResourcesController } from './controllers/resources.controller';
import { ResourceAvailabilityController } from './controllers/resource_availability.controller';
import { ResourceBlackoutDatesController } from './controllers/resource_blackout_dates.controller';
import { SchedulingRequirementsController } from './requirements/scheduling-requirements.controller';
import { ScheduleScenariosController } from './scenarios/schedule-scenarios.controller';
import { ScenarioPlanningController } from './planning/scenario-planning.controller';

import { CalendarAdapter } from './adapters/calendar.adapter';
import { TaskContextAdapter } from './adapters/task_context.adapter';
import { CALENDAR_PROVIDER, TASK_CONTEXT_PROVIDER } from './constants';
import {
  ConstraintCapacityEngine,
  ResourceAvailabilityAdapter,
} from './constraints';
import { SchedulingRequirementsService } from './requirements/scheduling-requirements.service';
import { ScheduleScenariosService } from './scenarios/schedule-scenarios.service';
import { ScenarioPlanningService } from './planning/scenario-planning.service';
import { PromoteOrchestratorService } from './scenarios/promote-orchestrator.service';
import { ScenarioAuditService } from './scenarios/scenario-audit.service';
import { PlannerReadService } from './planning/planner-read.service';
import { PlannerReadController } from './planning/planner-read.controller';
import { PlannerMutateService } from './planning/planner-mutate.service';
import { PlannerMutateController } from './planning/planner-mutate.controller';
import { PlannerManageService } from './planning/planner-manage.service';
import { PlannerManageController } from './planning/planner-manage.controller';
import { PlannerManagePublishService } from './planning/planner-manage-publish.service';
import { PlannerPeopleService } from './planning/planner-people.service';
import { PlannerGuestService } from './planning/planner-guest.service';
import { PlannerPeopleController } from './planning/planner-people.controller';
import { PlannerPartnerInviteService } from './planning/planner-partner-invite.service';
import { PlannerGuestPortalService } from './planning/planner-guest-portal.service';
import { PlannerCollabController } from './planning/planner-collab.controller';
import { PlannerHumanCollabController } from './planning/planner-human-collab.controller';
import { PlannerCollaboratorAccessService } from './planning/planner-collaborator-access.service';
import { PlannerSharedWithMeService } from './planning/planner-shared-with-me.service';
import { PlannerCollabPresenceService } from './planning/planner-collab-presence.service';
import { PlannerItemLockService } from './planning/planner-item-lock.service';
import { PlannerItemCommentService } from './planning/planner-item-comment.service';
import { PlannerLockTakeoverService } from './planning/planner-lock-takeover.service';
import { PlannerConflictForkService } from './planning/planner-conflict-fork.service';
import { PlannerPhaseDockService } from './planning/planner-phase-dock.service';
import { PlannerPhaseDockController } from './planning/planner-phase-dock.controller';
import { PlannerProfileService } from './planning/planner-profile.service';
import { PlannerProfileController } from './planning/planner-profile.controller';
import { PlannerEventsRedisBridge } from './events/planner-events-redis.bridge';
import { TenantUsersModule } from '../tenants/tenant_users/tenant_users.module';
import { AuthorizationModule } from '../authorization/authorization.module';
import { SharedTaskEntity } from '../sharing/entities/shared_task.entity';

import {
  REDIS_DATABASE_HOST_KEY,
  REDIS_DATABASE_PASSWORD_KEY,
  REDIS_DATABASE_PORT_KEY,
} from '../auth/constants';

@Module({
  imports: [
    ConfigModule,
    TenantUsersModule,
    AuthorizationModule,
    TypeOrmModule.forFeature([
      ScheduledTaskEntity,
      ScheduledTaskHistoryEntity,
      ScheduledTaskEventsEntity,
      ResourceAssignmentShiftEntity,
      ResourceEntity,
      ResourceAssignmentEntity,
      ResourceAvailabilityEntity,
      ResourceBlackoutDateEntity,
      ResourceMetaEntity,
      TaskDependencyEntity,
      SchedulingRequirementEntity,
      SchedulingRequirementMemberEntity,
      ScheduleScenarioEntity,
      ScenarioPlannedTaskEntity,
      ScenarioPlannedShiftEntity,
      ScenarioResourceAssignmentEntity,
      ScheduleScenarioEventEntity,
      ScheduleScenarioSnapshotEntity,
      ScheduleScenarioVersionEntity,
      ScheduleConstraintEventEntity,
      ScheduleScenarioManageRecordEntity,
      PlannerGuestEntity,
      PlannerGuestGrantEntity,
      PlannerItemLockEntity,
      PlannerItemCommentEntity,
      PlannerLockTakeoverRequestEntity,
      SharedResourceEntity,
      SharedProjectEntity,
      SharedTaskEntity,
      SharingInvitationEntity,
      ConfigObjectEntity,
      ConfigCustomObjectInstanceEntity,
      TaskEntity,
      ProjectEntity,
      TenantConfigurationsEntity,
      TenantUserConfigurationsEntity,
      TenantWorkingHoursEntity,
      TenantUserWorkingHoursEntity,
      TenantOffDaysEntity,
      TenantUserOffDaysEntity,
      TenantTeamMemberEntity,
      TenantTeamEntity,
      TenantUsersEntity,
      TenantEntity,
    ]),
    BullModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: async (config: ConfigService) => ({
        connection: {
          host: config.get<string>(REDIS_DATABASE_HOST_KEY),
          port: config.get<number>(REDIS_DATABASE_PORT_KEY),
          password:
            config.get<string>(REDIS_DATABASE_PASSWORD_KEY) || undefined,
        },
      }),
      inject: [ConfigService],
    }),
    BullModule.registerQueue({ name: 'task-scheduler' }),
    ConfigObjectsModule,
    AutomationModule,
  ],
  controllers: [
    SchedulerController,
    ResourceAssignmentsController,
    ResourcesController,
    ResourceAvailabilityController,
    ResourceBlackoutDatesController,
    SchedulingRequirementsController,
    ScheduleScenariosController,
    ScenarioPlanningController,
    PlannerReadController,
    PlannerMutateController,
    PlannerManageController,
    PlannerPeopleController,
    PlannerCollabController,
    PlannerHumanCollabController,
    PlannerPhaseDockController,
    PlannerProfileController,
  ],
  providers: [
    SchedulerService,
    ScheduledTasksService,
    DependencyResolverService,
    HistoryService,
    EventsService,
    ResourceAssignmentsService,
    ResourcesService,
    ResourceAvailabilityService,
    ResourceBlackoutDatesService,
    ResourceAvailabilityAdapter,
    ConstraintCapacityEngine,
    SchedulingRequirementsService,
    ScheduleScenariosService,
    ScenarioPlanningService,
    PromoteOrchestratorService,
    ScenarioAuditService,
    PlannerReadService,
    PlannerMutateService,
    PlannerManageService,
    PlannerManagePublishService,
    PlannerPeopleService,
    PlannerGuestService,
    PlannerPartnerInviteService,
    PlannerGuestPortalService,
    PlannerCollaboratorAccessService,
    PlannerSharedWithMeService,
    PlannerCollabPresenceService,
    PlannerItemLockService,
    PlannerItemCommentService,
    PlannerLockTakeoverService,
    PlannerConflictForkService,
    PlannerPhaseDockService,
    PlannerProfileService,
    PlannerEventsRedisBridge,
    TaskProcessor,
    CalendarAdapter,
    { provide: CALENDAR_PROVIDER, useExisting: CalendarAdapter },
    TaskContextAdapter,
    { provide: TASK_CONTEXT_PROVIDER, useExisting: TaskContextAdapter },
  ],
  exports: [
    ResourceAssignmentsService,
    ResourcesService,
    ResourceAvailabilityService,
    ResourceBlackoutDatesService,
    ConstraintCapacityEngine,
    SchedulerService,
    SchedulingRequirementsService,
    ScheduleScenariosService,
    PromoteOrchestratorService,
  ],
})
export class SchedulerModule {}
