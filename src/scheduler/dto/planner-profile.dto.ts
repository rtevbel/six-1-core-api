import { Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  Max,
  Min,
} from 'class-validator';

export const PLANNER_SUBJECT_TYPES = ['user', 'team'] as const;
export type PlannerSubjectType = (typeof PLANNER_SUBJECT_TYPES)[number];

/**
 * PL-06 — Tenant scheduling settings preview for Planner.
 */
export class PlannerTenantProfileQueryDto {
  @IsInt()
  @Type(() => Number)
  tenantId!: number;

  /** Optional window to limit returned off-days (inclusive ISO dates). */
  @IsOptional()
  @IsDateString()
  rangeStart?: string;

  @IsOptional()
  @IsDateString()
  rangeEnd?: string;

  /** Max off-day rows when no range is provided (newest by date first). */
  @IsOptional()
  @IsInt()
  @Type(() => Number)
  @Min(1)
  @Max(366)
  offDaysLimit?: number;
}

/**
 * PL-07 — Person or team profile preview (calendar + busy windows).
 */
export class PlannerSubjectProfileQueryDto {
  @IsInt()
  @Type(() => Number)
  tenantId!: number;

  @IsIn(PLANNER_SUBJECT_TYPES)
  subjectType!: PlannerSubjectType;

  /** tenantUserId when subjectType=user; tenantTeamId when subjectType=team. */
  @IsInt()
  @Type(() => Number)
  subjectId!: number;

  @IsOptional()
  @IsInt()
  @Type(() => Number)
  scheduleScenarioId?: number;

  @IsOptional()
  @IsDateString()
  rangeStart?: string;

  @IsOptional()
  @IsDateString()
  rangeEnd?: string;

  @IsOptional()
  @IsInt()
  @Type(() => Number)
  @Min(1)
  @Max(366)
  offDaysLimit?: number;
}

/**
 * PL-08 — Integrated Task Management + Work Drawer read model.
 */
export class PlannerTaskDetailQueryDto {
  @IsInt()
  @Type(() => Number)
  tenantId!: number;

  @IsInt()
  @Type(() => Number)
  scheduleScenarioId!: number;

  @IsInt()
  @Type(() => Number)
  taskId!: number;
}
