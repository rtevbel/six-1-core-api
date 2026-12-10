import { Controller, ParseIntPipe, UseFilters, UsePipes } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { AppRpcValidationPipe } from '../../common/pipes/app-rpc-validation.pipe';
import { AppRpcExceptionsFilter } from '../../common/filters/app-rpc-exceptions.filter';
import { RequirePermissions } from '../../authorization/authorization.decorator';
import { PlannerPartnerInviteService } from './planner-partner-invite.service';
import { PlannerGuestPortalService } from './planner-guest-portal.service';
import {
  PlannerAssetShareDto,
  PlannerGuestInviteCreateDto,
  PlannerGuestPortalTaskUpdateDto,
  PlannerGuestPortalTokenDto,
  PlannerPartnerCompanyInviteDto,
  PlannerPartnerSearchDto,
} from '../dto/planner-manage.dto';
import {
  MICROSERVICE_PLANNER_ASSET_SHARE_PATTERN,
  MICROSERVICE_PLANNER_COLLAB_CATALOG_PATTERN,
  MICROSERVICE_PLANNER_GUEST_INVITE_CREATE_PATTERN,
  MICROSERVICE_PLANNER_GUEST_PORTAL_ASSIGNED_PATTERN,
  MICROSERVICE_PLANNER_GUEST_PORTAL_SESSION_PATTERN,
  MICROSERVICE_PLANNER_GUEST_PORTAL_TASK_UPDATE_PATTERN,
  MICROSERVICE_PLANNER_PARTNER_COMPANY_INVITE_PATTERN,
  MICROSERVICE_PLANNER_PARTNER_SEARCH_PATTERN,
} from '../constants';

@Controller('planner-collab')
@UseFilters(AppRpcExceptionsFilter)
export class PlannerCollabController {
  constructor(
    private readonly partnerInvite: PlannerPartnerInviteService,
    private readonly guestPortal: PlannerGuestPortalService,
  ) {}

  @MessagePattern(MICROSERVICE_PLANNER_COLLAB_CATALOG_PATTERN)
  @RequirePermissions('scheduler.read')
  collabCatalog() {
    return this.partnerInvite.catalog();
  }

  @MessagePattern(MICROSERVICE_PLANNER_PARTNER_SEARCH_PATTERN)
  @RequirePermissions('scheduler.read')
  @UsePipes(AppRpcValidationPipe)
  async partnerSearch(
    @Payload('userId', ParseIntPipe) userId: number,
    @Payload('data') dto: PlannerPartnerSearchDto,
  ) {
    return this.partnerInvite.searchPartners(userId, {
      tenantId: dto.tenantId,
      q: dto.q ?? undefined,
      schedulingRequirementId: dto.schedulingRequirementId,
      scheduleScenarioId: dto.scheduleScenarioId,
      page: dto.page,
      limit: dto.limit,
    });
  }

  @MessagePattern(MICROSERVICE_PLANNER_PARTNER_COMPANY_INVITE_PATTERN)
  @RequirePermissions('scheduler.scenario.manage')
  @UsePipes(AppRpcValidationPipe)
  async partnerCompanyInvite(
    @Payload('userId', ParseIntPipe) userId: number,
    @Payload('data') dto: PlannerPartnerCompanyInviteDto,
  ) {
    return this.partnerInvite.inviteCompany(userId, dto);
  }

  @MessagePattern(MICROSERVICE_PLANNER_ASSET_SHARE_PATTERN)
  @RequirePermissions('scheduler.scenario.manage')
  @UsePipes(AppRpcValidationPipe)
  async assetShare(
    @Payload('userId', ParseIntPipe) userId: number,
    @Payload('data') dto: PlannerAssetShareDto,
  ) {
    return this.partnerInvite.shareAssets(userId, dto);
  }

  @MessagePattern(MICROSERVICE_PLANNER_GUEST_INVITE_CREATE_PATTERN)
  @RequirePermissions('scheduler.scenario.manage')
  @UsePipes(AppRpcValidationPipe)
  async guestInviteCreate(
    @Payload('userId', ParseIntPipe) userId: number,
    @Payload('data') dto: PlannerGuestInviteCreateDto,
  ) {
    return this.guestPortal.createInvite(userId, dto);
  }

  /** Token-authenticated — Gateway must rate-limit; no host JWT required. */
  @MessagePattern(MICROSERVICE_PLANNER_GUEST_PORTAL_SESSION_PATTERN)
  @UsePipes(AppRpcValidationPipe)
  async guestPortalSession(@Payload('data') dto: PlannerGuestPortalTokenDto) {
    return this.guestPortal.resolveSession(dto);
  }

  @MessagePattern(MICROSERVICE_PLANNER_GUEST_PORTAL_ASSIGNED_PATTERN)
  @UsePipes(AppRpcValidationPipe)
  async guestPortalAssigned(@Payload('data') dto: PlannerGuestPortalTokenDto) {
    return this.guestPortal.listAssigned(dto);
  }

  @MessagePattern(MICROSERVICE_PLANNER_GUEST_PORTAL_TASK_UPDATE_PATTERN)
  @UsePipes(AppRpcValidationPipe)
  async guestPortalTaskUpdate(
    @Payload('data') dto: PlannerGuestPortalTaskUpdateDto,
  ) {
    return this.guestPortal.updateAssignedTask(dto);
  }
}
