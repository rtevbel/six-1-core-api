import { Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/**
 * List payload for `v0.1_scheduler_planner_assignees_list`.
 * Gateway lookup-options sends `search`; planner people uses `q`.
 */
export class PlannerAssigneesListDto {
  @IsInt()
  @Type(() => Number)
  tenantId!: number;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  q?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  search?: string | null;

  @IsOptional()
  @IsInt()
  @Type(() => Number)
  @Min(1)
  page?: number;

  @IsOptional()
  @IsInt()
  @Type(() => Number)
  @Min(1)
  @Max(200)
  limit?: number;
}
