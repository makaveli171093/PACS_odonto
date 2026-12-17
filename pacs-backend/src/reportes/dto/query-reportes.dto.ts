import { IsEnum, IsOptional, IsString, IsUUID, Matches } from 'class-validator';
import { StudyStatus } from '@prisma/client';

export class QueryReportesDto {
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  desde?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  hasta?: string;

  @IsOptional()
  @IsUUID()
  technicianId?: string;

  @IsOptional()
  @IsString()
  medico?: string;

  @IsOptional()
  @IsEnum(StudyStatus)
  estado?: StudyStatus;
}
