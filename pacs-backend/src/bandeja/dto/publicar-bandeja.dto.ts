import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export enum SexoDto {
  M = 'M',
  F = 'F',
  O = 'O',
}

export class PublicarPlacaItemDto {
  @IsUUID()
  stagingId!: string;

  @IsOptional()
  @IsString()
  editedImageBase64?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  descripcion?: string;
}

export class PublicarBandejaDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PublicarPlacaItemDto)
  items!: PublicarPlacaItemDto[];

  @IsOptional()
  @IsUUID()
  patientId?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  apellidoPaterno!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  apellidoMaterno?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  nombres!: string;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'fechaNacimiento debe tener el formato YYYY-MM-DD',
  })
  fechaNacimiento!: string;

  @IsEnum(SexoDto)
  sexo!: SexoDto;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  matricula?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  medicoRemitente!: string;

  @IsOptional()
  @IsString()
  @MaxLength(250)
  descripcionGeneral?: string;
}
