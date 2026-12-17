import { Jimp } from 'jimp';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function isPngBuffer(buf: Buffer): boolean {
  return buf.length >= 24 && buf.subarray(0, 8).equals(PNG_SIGNATURE);
}

export function readPngDimensions(buf: Buffer): { width: number; height: number } {
  if (!isPngBuffer(buf)) {
    throw new Error('Buffer no es un PNG válido');
  }
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

export async function normalizeToLosslessPng(
  buf: Buffer,
): Promise<{ pngBuffer: Buffer; width: number; height: number }> {
  // Si ya viene en PNG sin pérdida (desde rx-watcher o canvas), lo preservamos byte a byte.
  if (isPngBuffer(buf)) {
    const { width, height } = readPngDimensions(buf);
    return { pngBuffer: buf, width, height };
  }

  const image = await Jimp.fromBuffer(buf);
  const pngBuffer = await image.getBuffer('image/png');
  return {
    pngBuffer,
    width: image.width,
    height: image.height,
  };
}

export async function createPreviewPng(buf: Buffer, maxWidth = 420): Promise<Buffer> {
  const image = await Jimp.fromBuffer(buf);
  if (image.width > maxWidth) {
    image.resize({ w: maxWidth });
  }
  return image.getBuffer('image/png');
}
