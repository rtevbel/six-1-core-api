import {
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { Type } from 'class-transformer';

export class RevokeProcessPublicAccessTokenDto {
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  tenantId!: number;

  @ValidateIf((o: RevokeProcessPublicAccessTokenDto) => !o.processPublicAccessTokenId)
  @IsString()
  @MinLength(16)
  @MaxLength(256)
  token?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  processPublicAccessTokenId?: number;
}
