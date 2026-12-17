import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AutomationModule } from '../../automation/automation.module';
import { TenantUsersModule } from '../../tenants/tenant_users/tenant_users.module';
import { ProcessInstanceEntity } from '../entities/process_instance.entity';
import { ProcessInstanceStepEntity } from '../process_instance_steps/entities/process_instance_step.entity';
import { ProcessInstancesModule } from '../process_Instances.module';
import { ProcessPublicAccessTokenEntity } from './entities/process_public_access_token.entity';
import { ProcessPublicAccessController } from './process-public-access.controller';
import { ProcessPublicAccessService } from './process-public-access.service';
import { PublicOnboardingStartRateLimitService } from './public-onboarding-start-rate-limit.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ProcessPublicAccessTokenEntity,
      ProcessInstanceEntity,
      ProcessInstanceStepEntity,
    ]),
    TenantUsersModule,
    forwardRef(() => AutomationModule),
    forwardRef(() => ProcessInstancesModule),
  ],
  controllers: [ProcessPublicAccessController],
  providers: [
    ProcessPublicAccessService,
    PublicOnboardingStartRateLimitService,
  ],
  exports: [ProcessPublicAccessService],
})
export class ProcessPublicAccessModule {}
