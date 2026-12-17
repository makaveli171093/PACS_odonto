import { describe, expect, it } from 'vitest';
import { computeMatricula, formatDicomDateDisplay } from './matricula';

describe('frontend matricula utils', () => {
  it('calcula matrícula para hombre y mujer', () => {
    expect(
      computeMatricula({
        apellidoPaterno: 'Linares',
        apellidoMaterno: 'Quispe',
        nombres: 'Jared',
        fechaNacimiento: '1993-10-17',
        sexo: 'M',
      }),
    ).toBe('19931017LQJ');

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

  it('formatea fecha DICOM DD/MM/YYYY', () => {
    expect(formatDicomDateDisplay('20261108')).toBe('08/11/2026');
  });
});
