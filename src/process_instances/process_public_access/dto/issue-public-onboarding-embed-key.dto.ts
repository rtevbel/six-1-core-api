import { IsInt, IsOptional, IsPositive, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { Type } from 'class-transformer';
import { DEFAULT_PUBLIC_ONBOARDING_EMBED_TTL_DAYS } from '../public-onboarding-embed.constants';

export class IssuePublicOnboardingEmbedKeyDto {
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  tenantId!: number;

  /** Optional override; defaults to tenant's tenant_indentifier. */
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(128)
  tenantKey?: string;

  /** Days until expiry; omit or 0 = no expiry. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(3650)
  ttlDays?: number = DEFAULT_PUBLIC_ONBOARDING_EMBED_TTL_DAYS;
}
