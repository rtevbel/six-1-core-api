import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { PROCESS_PUBLIC_ACCESS_MAX_TTL_HOURS } from '../constants';

export class IssueProcessPublicAccessTokenDto {
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  tenantId!: number;

  @Type(() => Number)
  @IsInt()
  @IsPositive()
  processInstanceId!: number;

  /**
   * Preferred list of allowed step instance ids.
   * Gateway may send singular `stepInstanceId` instead — normalized here.
   */
  @Transform(({ value, obj }) => {
    if (Array.isArray(value) && value.length > 0) {
      return value.map((v: unknown) => Number(v));
    }
    if (obj?.stepInstanceId != null && obj.stepInstanceId !== '') {
      return [Number(obj.stepInstanceId)];
    }
    return Array.isArray(value) ? value : [];
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @Type(() => Number)
  @IsInt({ each: true })
  @IsPositive({ each: true })
  allowedStepInstanceIds!: number[];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  stepInstanceId?: number;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  @IsIn(['public', 'invite', 'quotation', 'internal_uat'])
  entrySource?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(PROCESS_PUBLIC_ACCESS_MAX_TTL_HOURS)
  ttlHours?: number;
}
