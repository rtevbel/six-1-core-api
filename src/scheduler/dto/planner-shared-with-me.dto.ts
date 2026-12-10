import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

/**
 * Partner-home inbox: list projects/tasks shared with the caller's home tenant.
 * `tenantId` = partner home tenant (not host).
 */
export class PlannerSharedWithMeQueryDto {
  @IsInt()
  @Type(() => Number)
  tenantId!: number;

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
