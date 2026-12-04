import { Controller, ParseIntPipe, UseFilters, UsePipes } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { AppRpcValidationPipe } from '../../common/pipes/app-rpc-validation.pipe';
import { AppRpcExceptionsFilter } from '../../common/filters/app-rpc-exceptions.filter';
import { RequirePermissions } from '../../authorization/authorization.decorator';
import {
  MICROSERVICE_PLANNER_SUBJECT_PROFILE_PATTERN,
  MICROSERVICE_PLANNER_TASK_DETAIL_PATTERN,
  MICROSERVICE_PLANNER_TENANT_PROFILE_PATTERN,
} from '../constants';
import {
  PlannerSubjectProfileQueryDto,
  PlannerTaskDetailQueryDto,
  PlannerTenantProfileQueryDto,
} from '../dto/planner-profile.dto';
import { PlannerProfileService } from './planner-profile.service';

@Controller('planner-profile')
@UseFilters(AppRpcExceptionsFilter)
export class PlannerProfileController {
  constructor(private readonly plannerProfile: PlannerProfileService) {}

  @MessagePattern(MICROSERVICE_PLANNER_TENANT_PROFILE_PATTERN)
  @RequirePermissions('scheduler.read')
  @UsePipes(AppRpcValidationPipe)
  async tenantProfile(
    @Payload('userId', ParseIntPipe) userId: number,
    @Payload('data') dto: PlannerTenantProfileQueryDto,
  ) {
    return this.plannerProfile.getTenantProfile(userId, dto);
  }

  @MessagePattern(MICROSERVICE_PLANNER_SUBJECT_PROFILE_PATTERN)
  @RequirePermissions('scheduler.read')
  @UsePipes(AppRpcValidationPipe)
  async subjectProfile(
    @Payload('userId', ParseIntPipe) userId: number,
    @Payload('data') dto: PlannerSubjectProfileQueryDto,
  ) {
    return this.plannerProfile.getSubjectProfile(userId, dto);
  }

  @MessagePattern(MICROSERVICE_PLANNER_TASK_DETAIL_PATTERN)
  @RequirePermissions('scheduler.read')
  @UsePipes(AppRpcValidationPipe)
  async taskDetail(
    @Payload('userId', ParseIntPipe) userId: number,
    @Payload('data') dto: PlannerTaskDetailQueryDto,
  ) {
    return this.plannerProfile.getTaskDetail(userId, dto);
  }
}
