export type SexoCode = 'M' | 'F' | 'O';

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
  return normalizeText(value).replace(/[^A-Z0-9]/g, '').charAt(0);
}

export function computeMatricula(params: {
  apellidoPaterno: string;
  apellidoMaterno?: string;
  nombres: string;
  fechaNacimiento: string;
  sexo: SexoCode;
}): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(params.fechaNacimiento.trim());
  if (!match) return '';

  const year = match[1];
  const monthNum = Number(match[2]);
  const day = match[3];
  if (monthNum < 1 || monthNum > 12) return '';

  const month = String(params.sexo === 'F' ? monthNum + 50 : monthNum).padStart(2, '0');
  const p = firstInitial(params.apellidoPaterno);
  const m = firstInitial(params.apellidoMaterno);
  const firstNombre = params.nombres.trim().split(/\s+/)[0] ?? '';
  const n = firstInitial(firstNombre);

  return `${year}${month}${day}${p}${m}${n}`;
}

export function formatDicomDateDisplay(yyyymmdd: string): string {
  if (!/^\d{8}$/.test(yyyymmdd)) return yyyymmdd;
  return `${yyyymmdd.slice(6, 8)}/${yyyymmdd.slice(4, 6)}/${yyyymmdd.slice(0, 4)}`;
}

export function formatDicomTimeDisplay(hhmmss: string): string {
  if (!/^\d{6}$/.test(hhmmss)) return hhmmss;
  return `${hhmmss.slice(0, 2)}:${hhmmss.slice(2, 4)}`;
}
