import { describe, expect, it } from 'vitest';
import {
  computeMatricula,
  formatDicomPatientName,
  splitFullName,
} from './matricula.util';

describe('matricula.util', () => {
  it('calcula matrícula masculina según año, mes, día e iniciales', () => {
    expect(
      computeMatricula({
        apellidoPaterno: 'Linares',
        apellidoMaterno: 'Quispe',
        nombres: 'Jared',
        fechaNacimiento: '1993-10-17',
        sexo: 'M',
      }),
    ).toBe('19931017LQJ');
  });

  it('suma 50 al mes cuando el sexo es femenino', () => {
    expect(
      computeMatricula({
        apellidoPaterno: 'Linares',
        apellidoMaterno: 'Quispe',
        nombres: 'Jared',
        fechaNacimiento: '1993-10-17',
        sexo: 'F',
      }),
    ).toBe('19936017LQJ');
  });

  it('normaliza tildes y toma solo el primer nombre para la tercera inicial', () => {
    expect(
      computeMatricula({
        apellidoPaterno: 'Ávila',
        apellidoMaterno: 'Ñaupa',
        nombres: 'María José',
        fechaNacimiento: '2001-03-05',
        sexo: 'F',
      }),
    ).toBe('20015305ANM');
  });

  it('soporta pacientes sin apellido materno', () => {
    expect(
      computeMatricula({
        apellidoPaterno: 'Cruz',
        apellidoMaterno: '',
        nombres: 'Jonathan Josue',
        fechaNacimiento: '1999-01-09',
        sexo: 'M',
      }),
    ).toBe('19990109CJ');
  });

  it('separa APELLIDOS NOMBRES desde convención New IDA', () => {
    expect(splitFullName('CRUZ RIOS JONATHAN JOSUE')).toEqual({
      apellidoPaterno: 'CRUZ',
      apellidoMaterno: 'RIOS',
      nombres: 'JONATHAN JOSUE',
      nombreCompleto: 'CRUZ RIOS JONATHAN JOSUE',
    });
  });

  it('formatea PatientName según estándar DICOM APELLIDOS^NOMBRES', () => {
    expect(formatDicomPatientName('Linares', 'Quispe', 'Jared')).toBe('LINARES QUISPE^JARED');
  });
});
