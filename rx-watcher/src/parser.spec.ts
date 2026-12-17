import { describe, expect, it } from 'vitest';
import { isSupportedImage, parseImageFilename } from './parser';

describe('parser', () => {
  it('extrae nombre y fecha/hora del formato New IDA', () => {
    const parsed = parseImageFilename('CRUZ RIOS JONATHAN JOSUE_2026_11_8_10_43_36.tif');
    expect(parsed.extractedName).toBe('CRUZ RIOS JONATHAN JOSUE');
    expect(parsed.extractedTooth).toBeNull();
    expect(parsed.capturedAt).not.toBeNull();
    expect(parsed.capturedAt?.getFullYear()).toBe(2026);
    expect(parsed.capturedAt?.getMonth()).toBe(10);
    expect(parsed.capturedAt?.getDate()).toBe(8);
    expect(parsed.capturedAt?.getHours()).toBe(10);
    expect(parsed.capturedAt?.getMinutes()).toBe(43);
    expect(parsed.capturedAt?.getSeconds()).toBe(36);
  });

  it('extrae pieza dental cuando viene en el nombre del archivo', () => {
    const parsed = parseImageFilename('CRUZ RIOS JONATHAN JOSUE pza 47.tif');
    expect(parsed.extractedName).toBe('CRUZ RIOS JONATHAN JOSUE');
    expect(parsed.extractedTooth).toBe('pza 47');
    expect(parsed.capturedAt).toBeNull();
  });

  it('filtra solo extensiones de imagen válidas', () => {
    expect(isSupportedImage('placa.TIF')).toBe(true);
    expect(isSupportedImage('placa.tiff')).toBe(true);
    expect(isSupportedImage('placa.jpg')).toBe(true);
    expect(isSupportedImage('placa.png')).toBe(true);
    expect(isSupportedImage('db.sqlite')).toBe(false);
  });
});
