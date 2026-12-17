import { Jimp } from 'jimp';
import { describe, expect, it } from 'vitest';
import { createPreviewPng, isPngBuffer, normalizeToLosslessPng } from './image.util';

describe('image.util', () => {
  it('preserva PNG sin pérdida y genera miniatura proporcional', async () => {
    const img = new Jimp({ width: 800, height: 400, color: 0x333333ff });
    const rawPng = await img.getBuffer('image/png');

    expect(isPngBuffer(rawPng)).toBe(true);

    const normalized = await normalizeToLosslessPng(rawPng);
    expect(normalized.width).toBe(800);
    expect(normalized.height).toBe(400);
    expect(normalized.pngBuffer).toBe(rawPng);

    const preview = await createPreviewPng(rawPng, 420);
    const previewNorm = await normalizeToLosslessPng(preview);
    expect(previewNorm.width).toBe(420);
    expect(previewNorm.height).toBe(210);
  });
});
