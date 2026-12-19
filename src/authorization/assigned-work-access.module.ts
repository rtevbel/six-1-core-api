import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AssignedWorkAccessService } from './assigned-work-access.service';
import { AuthorizationModule } from './authorization.module';
import { TenantUsersModule } from '../tenants/tenant_users/tenant_users.module';
import { TaskEntity } from '../projects/tasks/entities/task.entity';
import { ProjectEntity } from '../projects/entities/project.entity';
import { ProcessInstanceStepObjectInstanceEntity } from '../process_instances/process_instance_steps/process_instance_step_object_instances/entities/process_instance_step_object_instance.entity';
import { ProcessInstanceStepAssigneeEntity } from '../process_instances/process_instance_steps/entities/process_instance_step_assignee.entity';

@Module({
  imports: [
    AuthorizationModule,
    forwardRef(() => TenantUsersModule),
    TypeOrmModule.forFeature([
      TaskEntity,
      ProjectEntity,
      ProcessInstanceStepObjectInstanceEntity,
      ProcessInstanceStepAssigneeEntity,
    ]),
  ],
  providers: [AssignedWorkAccessService],
  exports: [AssignedWorkAccessService],
})
export class AssignedWorkAccessModule {}
