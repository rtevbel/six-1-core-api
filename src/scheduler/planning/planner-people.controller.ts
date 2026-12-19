import { Controller, ParseIntPipe, UseFilters, UsePipes } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { AppRpcValidationPipe } from '../../common/pipes/app-rpc-validation.pipe';
import { AppRpcExceptionsFilter } from '../../common/filters/app-rpc-exceptions.filter';
import { RequirePermissions } from '../../authorization/authorization.decorator';
import { PlannerPeopleService } from './planner-people.service';
import { PlannerGuestService } from './planner-guest.service';
import {
  PlannerGuestGrantListDto,
  PlannerGuestGrantUpsertDto,
  PlannerGuestListDto,
  PlannerPeopleListDto,
} from '../dto/planner-manage.dto';
import { PlannerAssigneesListDto } from '../dto/planner-assignees-list.dto';
import {
  MICROSERVICE_PLANNER_ASSIGNEES_LIST_PATTERN,
  MICROSERVICE_PLANNER_GUEST_GRANT_LIST_PATTERN,
  MICROSERVICE_PLANNER_GUEST_GRANT_UPSERT_PATTERN,
  MICROSERVICE_PLANNER_GUEST_LIST_PATTERN,
  MICROSERVICE_PLANNER_PEOPLE_LIST_PATTERN,
} from '../constants';

@Controller('planner-people')
@UseFilters(AppRpcExceptionsFilter)
export class PlannerPeopleController {
  constructor(
    private readonly people: PlannerPeopleService,
    private readonly guests: PlannerGuestService,
  ) {}

  @MessagePattern(MICROSERVICE_PLANNER_PEOPLE_LIST_PATTERN)
  @RequirePermissions('scheduler.read')
  @UsePipes(AppRpcValidationPipe)
  async listPeople(
    @Payload('userId', ParseIntPipe) userId: number,
    @Payload('data') dto: PlannerPeopleListDto,
  ) {
    return this.people.listPeople(userId, {
      tenantId: dto.tenantId,
      q: dto.q ?? undefined,
      page: dto.page,
      limit: dto.limit,
    });
  }

  @MessagePattern(MICROSERVICE_PLANNER_ASSIGNEES_LIST_PATTERN)
  @RequirePermissions('scheduler.read')
  @UsePipes(AppRpcValidationPipe)
  async listAssignees(
    @Payload('userId', ParseIntPipe) userId: number,
    @Payload('data') dto: PlannerAssigneesListDto,
  ) {
    return this.people.listAssignees(userId, {
      tenantId: dto.tenantId,
      q: dto.q ?? undefined,
      search: dto.search ?? undefined,
      page: dto.page,
      limit: dto.limit,
    });
  }

  @MessagePattern(MICROSERVICE_PLANNER_GUEST_LIST_PATTERN)
  @RequirePermissions('scheduler.read')
  @UsePipes(AppRpcValidationPipe)
  async listGuests(
    @Payload('userId', ParseIntPipe) userId: number,
    @Payload('data') dto: PlannerGuestListDto,
  ) {
    return {
      tenantId: dto.tenantId,
      items: await this.guests.listGuests(userId, dto.tenantId),
    };
  }

  @MessagePattern(MICROSERVICE_PLANNER_GUEST_GRANT_UPSERT_PATTERN)
  @RequirePermissions('scheduler.scenario.manage')
  @UsePipes(AppRpcValidationPipe)
  async upsertGuestGrant(
    @Payload('userId', ParseIntPipe) userId: number,
    @Payload('data') dto: PlannerGuestGrantUpsertDto,
  ) {
    return this.guests.upsertGrant(userId, dto);
  }

  @MessagePattern(MICROSERVICE_PLANNER_GUEST_GRANT_LIST_PATTERN)
  @RequirePermissions('scheduler.read')
  @UsePipes(AppRpcValidationPipe)
  async listGuestGrants(
    @Payload('userId', ParseIntPipe) userId: number,
    @Payload('data') dto: PlannerGuestGrantListDto,
  ) {
    return this.guests.listGrants(userId, dto);
  }
}
