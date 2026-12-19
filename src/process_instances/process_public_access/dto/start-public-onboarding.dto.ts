import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PROCESS_PUBLIC_ACCESS_MAX_TTL_HOURS } from '../constants';

/**
 * Website embed / public page entry.
 * Prefer signed embedKey + CAPTCHA at gateway; tenantKey alone is not auth.
 */
export class StartPublicOnboardingDto {
  /** tenants.tenant_indentifier for the published onboarding pack */
  @IsString()
  @MinLength(2)
  @MaxLength(128)
  tenantKey!: string;

  /**
   * Signed embed credential (HMAC) issued for this tenant.
   * Required when PUBLIC_ONBOARDING_EMBED_KEY_REQUIRED=true.
   */
  @IsOptional()
  @IsString()
  @MinLength(16)
  @MaxLength(2048)
  embedKey?: string;

  /**
   * Opaque client key from gateway (e.g. hashed IP) for soft rate limiting.
   */
  @IsOptional()
  @IsString()
  @MaxLength(128)
  clientKey?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  @IsIn(['public', 'quotation'])
  entrySource?: 'public' | 'quotation';

  @IsOptional()
  @IsString()
  @MaxLength(128)
  leadChannel?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(PROCESS_PUBLIC_ACCESS_MAX_TTL_HOURS)
  ttlHours?: number;
}
