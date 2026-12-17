import { IsDateString, IsOptional, IsString, MaxLength } from 'class-validator';

export class IngestaBandejaDto {
  @IsOptional()
  @IsString()
  @MaxLength(255)
  originalFilename?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  extractedName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  extractedTooth?: string;

  @IsOptional()
  @IsDateString()
  capturedAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1024)
  sourcePath?: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  fileHash?: string;
}
