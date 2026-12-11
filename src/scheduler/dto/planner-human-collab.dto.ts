import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class PlannerCollabPresenceHeartbeatDto {
  @IsInt()
  @Type(() => Number)
  tenantId!: number;

  @IsInt()
  @Type(() => Number)
  scenarioId!: number;

  @IsString()
  @MinLength(1)
  @MaxLength(64)
  clientId!: string;

  @IsOptional()
  @IsInt()
  @Type(() => Number)
  focusedTaskId?: number | null;
}

export class PlannerCollabPresenceListDto {
  @IsInt()
  @Type(() => Number)
  tenantId!: number;

  @IsInt()
  @Type(() => Number)
  scenarioId!: number;
}

export class PlannerCollabLockAcquireDto {
  @IsInt()
  @Type(() => Number)
  tenantId!: number;

  @IsInt()
  @Type(() => Number)
  scenarioId!: number;

  @IsInt()
  @Type(() => Number)
  plannedTaskId!: number;

  @IsString()
  @MinLength(1)
  @MaxLength(64)
  clientId!: string;

  @IsOptional()
  @IsBoolean()
  override?: boolean;
}

export class PlannerCollabLockReleaseDto {
  @IsInt()
  @Type(() => Number)
  tenantId!: number;

  @IsInt()
  @Type(() => Number)
  scenarioId!: number;

  @IsInt()
  @Type(() => Number)
  plannedTaskId!: number;

  @IsString()
  @MinLength(1)
  @MaxLength(64)
  clientId!: string;
}

export class PlannerCollabLockHeartbeatDto {
  @IsInt()
  @Type(() => Number)
  tenantId!: number;

  @IsInt()
  @Type(() => Number)
  scenarioId!: number;

  @IsInt()
  @Type(() => Number)
  plannedTaskId!: number;

  @IsString()
  @MinLength(1)
  @MaxLength(64)
  clientId!: string;
}

export class PlannerCollabLockListDto {
  @IsInt()
  @Type(() => Number)
  tenantId!: number;

  @IsInt()
  @Type(() => Number)
  scenarioId!: number;
}

export class PlannerCollabCommentListDto {
  @IsInt()
  @Type(() => Number)
  tenantId!: number;

  @IsInt()
  @Type(() => Number)
  scenarioId!: number;

  @IsOptional()
  @IsInt()
  @Type(() => Number)
  plannedTaskId?: number;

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

export class PlannerCollabCommentCreateDto {
  @IsInt()
  @Type(() => Number)
  tenantId!: number;

  @IsInt()
  @Type(() => Number)
  scenarioId!: number;

  @IsOptional()
  @IsInt()
  @Type(() => Number)
  plannedTaskId?: number | null;

  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  body!: string;
}

export class PlannerCollabCommentDeleteDto {
  @IsInt()
  @Type(() => Number)
  tenantId!: number;

  @IsInt()
  @Type(() => Number)
  scenarioId!: number;

  @IsInt()
  @Type(() => Number)
  commentId!: number;
}

export class PlannerCollabTakeoverRequestDto {
  @IsInt()
  @Type(() => Number)
  tenantId!: number;

  @IsInt()
  @Type(() => Number)
  scenarioId!: number;

  @IsInt()
  @Type(() => Number)
  plannedTaskId!: number;

  @IsString()
  @MinLength(1)
  @MaxLength(64)
  clientId!: string;
}

export class PlannerCollabTakeoverResolveDto {
  @IsInt()
  @Type(() => Number)
  tenantId!: number;

  @IsInt()
  @Type(() => Number)
  scenarioId!: number;

  @IsInt()
  @Type(() => Number)
  requestId!: number;

  @IsIn(['approve', 'deny'])
  decision!: 'approve' | 'deny';

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  clientId?: string;
}

export class PlannerCollabTakeoverListDto {
  @IsInt()
  @Type(() => Number)
  tenantId!: number;

  @IsInt()
  @Type(() => Number)
  scenarioId!: number;

  @IsOptional()
  @IsInt()
  @Type(() => Number)
  plannedTaskId?: number;
}

export class PlannerCollabConflictForkDto {
  @IsInt()
  @Type(() => Number)
  tenantId!: number;

  @IsInt()
  @Type(() => Number)
  scenarioId!: number;

  @IsInt()
  @Type(() => Number)
  plannedTaskId!: number;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  name?: string;
}
