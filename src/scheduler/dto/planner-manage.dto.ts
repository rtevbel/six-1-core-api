import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  MANAGE_RECORD_CATEGORIES,
  ManageRecordCategory,
} from '../constants';

/**
 * List scenario-scoped Manage draft records (Option A).
 */
export class PlannerManageListDto {
  @IsInt()
  @Type(() => Number)
  tenantId!: number;

  @IsInt()
  @Type(() => Number)
  schedulingRequirementId!: number;

  @IsInt()
  @Type(() => Number)
  scheduleScenarioId!: number;

  @IsOptional()
  @IsIn(MANAGE_RECORD_CATEGORIES)
  category?: ManageRecordCategory;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  q?: string | null;

  @IsOptional()
  @IsUUID('4')
  recordKey?: string | null;

  /** When true, merge live SoR rows (e.g. guests) not already linked in drafts. */
  @IsOptional()
  @IsBoolean()
  @Type(() => Boolean)
  includeLive?: boolean;

  @IsOptional()
  @IsInt()
  @Type(() => Number)
  @Min(1)
  page?: number;

  @IsOptional()
  @IsInt()
  @Type(() => Number)
  @Min(1)
  @Max(100)
  limit?: number;
}

export class PlannerPeopleListDto {
  @IsInt()
  @Type(() => Number)
  tenantId!: number;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  q?: string | null;

  @IsOptional()
  @IsInt()
  @Type(() => Number)
  @Min(1)
  page?: number;

  @IsOptional()
  @IsInt()
  @Type(() => Number)
  @Min(1)
  @Max(100)
  limit?: number;
}

export class PlannerGuestListDto {
  @IsInt()
  @Type(() => Number)
  tenantId!: number;
}

export class PlannerGuestGrantUpsertDto {
  @IsInt()
  @Type(() => Number)
  tenantId!: number;

  @IsInt()
  @Type(() => Number)
  plannerGuestId!: number;

  @IsOptional()
  @IsInt()
  @Type(() => Number)
  plannerGuestGrantId?: number;

  @IsOptional()
  @IsInt()
  @Type(() => Number)
  projectId?: number | null;

  @IsOptional()
  @IsInt()
  @Type(() => Number)
  taskId?: number | null;

  @IsIn(['view', 'edit', 'assign', 'manage'])
  permissionLevel!: 'view' | 'edit' | 'assign' | 'manage';

  @IsOptional()
  @IsString()
  validFrom?: string;

  @IsOptional()
  @IsString()
  validUntil?: string | null;

  @IsOptional()
  @IsIn(['pending', 'active', 'revoked'])
  grantStatus?: 'pending' | 'active' | 'revoked';
}

export class PlannerGuestGrantListDto {
  @IsInt()
  @Type(() => Number)
  tenantId!: number;

  @IsOptional()
  @IsInt()
  @Type(() => Number)
  plannerGuestId?: number;

  @IsOptional()
  @IsInt()
  @Type(() => Number)
  projectId?: number;
}

/**
 * Create or update a Manage draft record.
 */
export class PlannerManageUpsertDto {
  @IsInt()
  @Type(() => Number)
  tenantId!: number;

  @IsInt()
  @Type(() => Number)
  schedulingRequirementId!: number;

  @IsInt()
  @Type(() => Number)
  scheduleScenarioId!: number;

  @IsOptional()
  @IsUUID('4')
  recordKey?: string | null;

  @IsIn(MANAGE_RECORD_CATEGORIES)
  category!: ManageRecordCategory;

  @IsString()
  @MaxLength(255)
  name!: string;

  @IsOptional()
  @IsUUID('4')
  parentRecordKey?: string | null;

  @IsOptional()
  @IsInt()
  @Type(() => Number)
  linkedMasterId?: number | null;

  @IsOptional()
  @IsObject()
  attrs?: Record<string, unknown>;

  @IsOptional()
  @IsInt()
  @Type(() => Number)
  expectedRevision?: number;
}

/**
 * Catalog of Manage categories for process-driven / Object Runner UI (Phase 2).
 * No scenario required — keys and field schemas are platform defaults.
 */
export class PlannerManageCatalogDto {
  @IsInt()
  @Type(() => Number)
  tenantId!: number;
}

/**
 * Field schema for one Manage category (scenario-draft Runner).
 */
export class PlannerManageSchemaDto {
  @IsInt()
  @Type(() => Number)
  tenantId!: number;

  @IsIn(MANAGE_RECORD_CATEGORIES)
  category!: ManageRecordCategory;
}

/**
 * Resolve one Manage draft record for Object Runner (by recordKey).
 */
export class PlannerManageResolveDto {
  @IsInt()
  @Type(() => Number)
  tenantId!: number;

  @IsInt()
  @Type(() => Number)
  schedulingRequirementId!: number;

  @IsInt()
  @Type(() => Number)
  scheduleScenarioId!: number;

  @IsUUID('4')
  recordKey!: string;
}

/**
 * Remove a Manage draft record (referential protection may block).
 */
export class PlannerManageRemoveDto {
  @IsInt()
  @Type(() => Number)
  tenantId!: number;

  @IsInt()
  @Type(() => Number)
  schedulingRequirementId!: number;

  @IsInt()
  @Type(() => Number)
  scheduleScenarioId!: number;

  @IsUUID('4')
  recordKey!: string;

  @IsOptional()
  @IsInt()
  @Type(() => Number)
  expectedRevision?: number;
}

/**
 * Unified Manage → Partners search: guest partners + onboarded SIX-1 companies.
 * FE shows badge only (Guest / Company) — no Kind dropdown.
 */
export class PlannerPartnerSearchDto {
  @IsInt()
  @Type(() => Number)
  tenantId!: number;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  q?: string | null;

  /** When set with scheduleScenarioId, also match Manage draft guest partners. */
  @IsOptional()
  @IsInt()
  @Type(() => Number)
  schedulingRequirementId?: number;

  @IsOptional()
  @IsInt()
  @Type(() => Number)
  scheduleScenarioId?: number;

  @IsOptional()
  @IsInt()
  @Type(() => Number)
  @Min(1)
  page?: number;

  @IsOptional()
  @IsInt()
  @Type(() => Number)
  @Min(1)
  @Max(100)
  limit?: number;
}

/** @deprecated Prefer PlannerPartnerSearchDto */
export class PlannerPartnerCompanySearchDto extends PlannerPartnerSearchDto {}

export class PlannerPartnerCompanyInviteDto {
  @IsInt()
  @Type(() => Number)
  tenantId!: number;

  @IsInt()
  @Type(() => Number)
  partnerTenantId!: number;

  @IsInt()
  @Type(() => Number)
  projectId!: number;

  @IsIn(['share_all_project', 'pick_tasks', 'pick'])
  shareMode!: 'share_all_project' | 'pick_tasks' | 'pick';

  /** Required when shareMode=pick_tasks. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @IsInt({ each: true })
  @Type(() => Number)
  taskIds?: number[];

  /**
   * Optional people share (humans).
   * Required when shareMode=pick (deprecated people-only mode).
   */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @IsInt({ each: true })
  @Type(() => Number)
  resourceIds?: number[];

  @IsOptional()
  @IsIn(['view', 'edit', 'manage'])
  projectPermission?: 'view' | 'edit' | 'manage';

  @IsOptional()
  @IsIn(['view', 'use', 'manage'])
  resourcePermission?: 'view' | 'use' | 'manage';

  @IsOptional()
  @IsString()
  validFrom?: string;

  @IsOptional()
  @IsString()
  validUntil?: string | null;
}

export class PlannerAssetShareDto {
  @IsInt()
  @Type(() => Number)
  tenantId!: number;

  @IsInt()
  @Type(() => Number)
  partnerTenantId!: number;

  @IsArray()
  @ArrayMaxSize(200)
  @IsInt({ each: true })
  @Type(() => Number)
  resourceIds!: number[];

  @IsOptional()
  @IsIn(['view', 'use', 'manage'])
  permissionLevel?: 'view' | 'use' | 'manage';

  @IsOptional()
  @IsString()
  validFrom?: string;

  @IsOptional()
  @IsString()
  validUntil?: string | null;
}

export class PlannerGuestInviteCreateDto {
  @IsInt()
  @Type(() => Number)
  tenantId!: number;

  @IsInt()
  @Type(() => Number)
  plannerGuestId!: number;

  @IsOptional()
  @IsInt()
  @Type(() => Number)
  @Min(1)
  @Max(90)
  expiresInDays?: number;
}

export class PlannerGuestPortalTokenDto {
  @IsString()
  @MaxLength(128)
  inviteToken!: string;
}

export class PlannerGuestPortalTaskUpdateDto {
  @IsString()
  @MaxLength(128)
  inviteToken!: string;

  @IsInt()
  @Type(() => Number)
  taskId!: number;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;
}
