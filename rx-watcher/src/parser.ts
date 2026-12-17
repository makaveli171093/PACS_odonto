import * as path from 'node:path';

export const SUPPORTED_IMAGE_EXTENSIONS = new Set([
  '.tif',
  '.tiff',
  '.jpg',
  '.jpeg',
  '.png',
]);

export interface ParsedImageFilename {
  extractedName: string | null;
  extractedTooth: string | null;
  capturedAt: Date | null;
}

export function isSupportedImage(filePath: string): boolean {
  return SUPPORTED_IMAGE_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

export function extractToothNote(text: string): { cleanText: string; tooth: string | null } {
  const match = /\b((?:pza|pieza|pz)\.?\s*\d{1,2}(?:\s*[-y,/]\s*\d{1,2})*)\b/i.exec(text);
  if (!match) {
    return { cleanText: text.trim(), tooth: null };
  }

  const tooth = match[1].replace(/\s+/g, ' ').trim();
  const cleanText = text
    .replace(match[0], ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return { cleanText, tooth };
}

/**
 * Parsea nombres exportados por New IDA:
 * Ejemplo: CRUZ RIOS JONATHAN JOSUE_2026_11_8_10_43_36.tif
 * o variantes con pieza dental: CRUZ RIOS JONATHAN JOSUE pza 47.tif
 */
export function parseImageFilename(filename: string): ParsedImageFilename {
  const stem = path.basename(filename, path.extname(filename)).trim();
  if (!stem) {
    return { extractedName: null, extractedTooth: null, capturedAt: null };
  }

  const newIdaMatch =
    /^(.+?)_(\d{4})_(\d{1,2})_(\d{1,2})_(\d{1,2})_(\d{1,2})_(\d{1,2})$/.exec(stem);

  let rawPrefix = stem;
  let capturedAt: Date | null = null;

  if (newIdaMatch) {
    rawPrefix = newIdaMatch[1].trim();
    const year = Number(newIdaMatch[2]);
    const month = Number(newIdaMatch[3]);
    const day = Number(newIdaMatch[4]);
    const hour = Number(newIdaMatch[5]);
    const minute = Number(newIdaMatch[6]);
    const second = Number(newIdaMatch[7]);

    const candidate = new Date(year, month - 1, day, hour, minute, second);
    if (
      !Number.isNaN(candidate.getTime()) &&
      candidate.getFullYear() === year &&
      candidate.getMonth() === month - 1 &&
      candidate.getDate() === day
    ) {
      capturedAt = candidate;
    }
  }

  const normalizedPrefix = rawPrefix.replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
  const { cleanText, tooth } = extractToothNote(normalizedPrefix);
  const extractedName = cleanText ? cleanText.toUpperCase() : null;

  return {
    extractedName,
    extractedTooth: tooth,
    capturedAt,
  };
}
