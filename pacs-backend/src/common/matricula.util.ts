export type SexoCode = 'M' | 'F' | 'O';

export interface MatriculaInput {
  apellidoPaterno: string;
  apellidoMaterno?: string;
  nombres: string;
  fechaNacimiento: string;
  sexo: SexoCode;
}

export interface ParsedPersonName {
  apellidoPaterno: string;
  apellidoMaterno: string;
  nombres: string;
  nombreCompleto: string;
}

export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

function firstInitial(value?: string): string {
  if (!value) return '';
  const cleaned = normalizeText(value).replace(/[^A-Z0-9]/g, '');
  return cleaned.charAt(0);
}

/**
 * Calcula la matrícula clínica:
 * YYYY + (MM o MM+50 si sexo === 'F') + DD + Inicial(Paterno) + Inicial(Materno) + Inicial(Primer Nombre).
 * Ejemplo: Linares Quispe Jared, 1993-10-17, M -> 19931017LQJ; F -> 19936017LQJ.
 */
export function computeMatricula(input: MatriculaInput): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(input.fechaNacimiento.trim());
  if (!match) {
    throw new Error('fechaNacimiento debe tener formato YYYY-MM-DD');
  }

  const year = match[1];
  const monthNum = Number(match[2]);
  const day = match[3];
  if (monthNum < 1 || monthNum > 12) {
    throw new Error('Mes de nacimiento inválido');
  }

  const adjustedMonth = input.sexo === 'F' ? monthNum + 50 : monthNum;
  const monthStr = String(adjustedMonth).padStart(2, '0');

  const pInitial = firstInitial(input.apellidoPaterno);
  const mInitial = firstInitial(input.apellidoMaterno);
  const firstNombre = input.nombres.trim().split(/\s+/)[0] ?? '';
  const nInitial = firstInitial(firstNombre);

  return `${year}${monthStr}${day}${pInitial}${mInitial}${nInitial}`;
}

export function buildNombreCompleto(
  apellidoPaterno: string,
  apellidoMaterno: string | undefined,
  nombres: string,
): string {
  return [apellidoPaterno, apellidoMaterno ?? '', nombres]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .toUpperCase();
}

export function formatDicomPatientName(
  apellidoPaterno: string,
  apellidoMaterno: string | undefined,
  nombres: string,
): string {
  const apellidos = [apellidoPaterno, apellidoMaterno ?? '']
    .map((p) => p.trim().toUpperCase())
    .filter(Boolean)
    .join(' ');
  const cleanNombres = nombres.trim().toUpperCase();
  if (!cleanNombres) return apellidos;
  return `${apellidos}^${cleanNombres}`;
}

export function splitFullName(rawName: string): ParsedPersonName {
  const cleaned = rawName.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase();
  const tokens = cleaned ? cleaned.split(' ') : [];

  if (tokens.length >= 3) {
    const [apellidoPaterno, apellidoMaterno, ...rest] = tokens;
    const nombres = rest.join(' ');
    return {
      apellidoPaterno,
      apellidoMaterno,
      nombres,
      nombreCompleto: buildNombreCompleto(apellidoPaterno, apellidoMaterno, nombres),
    };
  }

  if (tokens.length === 2) {
    return {
      apellidoPaterno: tokens[0],
      apellidoMaterno: '',
      nombres: tokens[1],
      nombreCompleto: buildNombreCompleto(tokens[0], '', tokens[1]),
    };
  }

  return {
    apellidoPaterno: tokens[0] ?? '',
    apellidoMaterno: '',
    nombres: '',
    nombreCompleto: tokens[0] ?? '',
  };
}

export function formatDicomDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

export function formatDicomTime(date: Date): string {
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  const s = String(date.getSeconds()).padStart(2, '0');
  return `${h}${m}${s}`;
}

export function isoDateToDicomDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) {
    throw new Error('Fecha inválida, se esperaba YYYY-MM-DD');
  }
  return `${match[1]}${match[2]}${match[3]}`;
}
