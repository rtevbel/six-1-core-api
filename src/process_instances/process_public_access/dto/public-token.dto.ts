import {
  IsInt,
  IsObject,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Type } from 'class-transformer';

export class PublicTokenDto {
  @IsString()
  @MinLength(16)
  @MaxLength(256)
  token!: string;
}

export class CompleteProcessStepByPublicTokenDto {
  @IsString()
  @MinLength(16)
  @MaxLength(256)
  token!: string;

  @Type(() => Number)
  @IsInt()
  @IsPositive()
  stepInstanceId!: number;

  @IsOptional()
  @IsObject()
  values?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  correlationId?: string;
}

export class SaveProcessStepDraftByPublicTokenDto {
  @IsString()
  @MinLength(16)
  @MaxLength(256)
  token!: string;

  @Type(() => Number)
  @IsInt()
  @IsPositive()
  stepInstanceId!: number;

  @IsObject()
  values!: Record<string, unknown>;
}
