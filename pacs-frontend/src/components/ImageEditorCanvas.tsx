import { Crop, RotateCcw, RotateCw, SlidersHorizontal, SunMedium, Undo2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { resolveAuthedUrl } from '../api/pacsApi';

interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface ImageEditorCanvasProps {
  stagingId: string;
  originalUrl: string;
  onImageChange: (stagingId: string, editedBase64: string | undefined) => void;
}

export function ImageEditorCanvas({
  stagingId,
  originalUrl,
  onImageChange,
}: ImageEditorCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);

  const [loaded, setLoaded] = useState(false);
  const [naturalSize, setNaturalSize] = useState({ width: 0, height: 0 });
  const [brightness, setBrightness] = useState(0); // -100..100
  const [contrast, setContrast] = useState(0); // -100..100
  const [invert, setInvert] = useState(false);
  const [rotation, setRotation] = useState<0 | 90 | 180 | 270>(0);
  const [scalePct, setScalePct] = useState(100);
  const [appliedCrop, setAppliedCrop] = useState<CropRect | null>(null);

  // Modo recorte interactivo sobre el canvas mostrado
  const [cropMode, setCropMode] = useState(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [draftSelection, setDraftSelection] = useState<CropRect | null>(null);

  const isModified =
    brightness !== 0 ||
    contrast !== 0 ||
    invert ||
    rotation !== 0 ||
    scalePct !== 100 ||
    appliedCrop !== null;

  useEffect(() => {
    setLoaded(false);
    setBrightness(0);
    setContrast(0);
    setInvert(false);
    setRotation(0);
    setScalePct(100);
    setAppliedCrop(null);
    setCropMode(false);
    setDraftSelection(null);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imageRef.current = img;
      setNaturalSize({ width: img.naturalWidth, height: img.naturalHeight });
      setLoaded(true);
    };
    img.src = resolveAuthedUrl(originalUrl);
  }, [stagingId, originalUrl]);

  const renderToCanvas = useCallback(
    (emitOutput: boolean) => {
      const img = imageRef.current;
      const canvas = canvasRef.current;
      if (!img || !canvas || !loaded) return;

      // 1. Lienzo base rotado
      const rotCanvas = document.createElement('canvas');
      const isQuarterTurn = rotation === 90 || rotation === 270;
      rotCanvas.width = isQuarterTurn ? img.naturalHeight : img.naturalWidth;
      rotCanvas.height = isQuarterTurn ? img.naturalWidth : img.naturalHeight;
      const rotCtx = rotCanvas.getContext('2d');
      if (!rotCtx) return;

      rotCtx.save();
      rotCtx.translate(rotCanvas.width / 2, rotCanvas.height / 2);
      rotCtx.rotate((rotation * Math.PI) / 180);
      rotCtx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
      rotCtx.restore();

      // 2. Región recortada
      const sx = appliedCrop ? Math.max(0, Math.round(appliedCrop.x)) : 0;
      const sy = appliedCrop ? Math.max(0, Math.round(appliedCrop.y)) : 0;
      const sw = appliedCrop
        ? Math.max(1, Math.min(rotCanvas.width - sx, Math.round(appliedCrop.w)))
        : rotCanvas.width;
      const sh = appliedCrop
        ? Math.max(1, Math.min(rotCanvas.height - sy, Math.round(appliedCrop.h)))
        : rotCanvas.height;

      // 3. Redimensión
      const outW = Math.max(16, Math.round((sw * scalePct) / 100));
      const outH = Math.max(16, Math.round((sh * scalePct) / 100));

      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const brightnessPct = 100 + brightness;
      const contrastPct = 100 + contrast;
      ctx.filter = `brightness(${brightnessPct}%) contrast(${contrastPct}%)${invert ? ' invert(1)' : ''}`;
      ctx.drawImage(rotCanvas, sx, sy, sw, sh, 0, 0, outW, outH);
      ctx.filter = 'none';

      if (emitOutput) {
        if (isModified) {
          onImageChange(stagingId, canvas.toDataURL('image/png'));
        } else {
          onImageChange(stagingId, undefined);
        }
      }

      // Overlay visual del rectángulo de recorte en progreso (no afecta el export)
      if (cropMode && draftSelection && draftSelection.w > 4 && draftSelection.h > 4) {
        ctx.save();
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.fillRect(0, 0, outW, outH);
        ctx.clearRect(draftSelection.x, draftSelection.y, draftSelection.w, draftSelection.h);
        ctx.filter = `brightness(${brightnessPct}%) contrast(${contrastPct}%)${invert ? ' invert(1)' : ''}`;
        ctx.drawImage(
          rotCanvas,
          sx + (draftSelection.x * sw) / outW,
          sy + (draftSelection.y * sh) / outH,
          (draftSelection.w * sw) / outW,
          (draftSelection.h * sh) / outH,
          draftSelection.x,
          draftSelection.y,
          draftSelection.w,
          draftSelection.h,
        );
        ctx.filter = 'none';
        ctx.strokeStyle = '#2dd4bf';
        ctx.lineWidth = Math.max(2, Math.round(outW / 320));
        ctx.strokeRect(draftSelection.x, draftSelection.y, draftSelection.w, draftSelection.h);
        ctx.restore();
      }
    },
    [
      loaded,
      rotation,
      appliedCrop,
      scalePct,
      brightness,
      contrast,
      invert,
      isModified,
      cropMode,
      draftSelection,
      stagingId,
      onImageChange,
    ],
  );

  useEffect(() => {
    renderToCanvas(!cropMode);
  }, [renderToCanvas, cropMode]);

  const toCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: Math.max(0, Math.min(canvas.width, (e.clientX - rect.left) * scaleX)),
      y: Math.max(0, Math.min(canvas.height, (e.clientY - rect.top) * scaleY)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!cropMode) return;
    const pt = toCanvasCoords(e);
    setDragStart(pt);
    setDraftSelection({ x: pt.x, y: pt.y, w: 0, h: 0 });
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!cropMode || !dragStart) return;
    const pt = toCanvasCoords(e);
    setDraftSelection({
      x: Math.min(dragStart.x, pt.x),
      y: Math.min(dragStart.y, pt.y),
      w: Math.abs(pt.x - dragStart.x),
      h: Math.abs(pt.y - dragStart.y),
    });
  };

  const handlePointerUp = () => {
    if (!cropMode) return;
    setDragStart(null);
  };

  const applyCropSelection = () => {
    const canvas = canvasRef.current;
    if (!canvas || !draftSelection || draftSelection.w < 12 || draftSelection.h < 12) return;

    const img = imageRef.current;
    if (!img) return;
    const isQuarterTurn = rotation === 90 || rotation === 270;
    const rotW = isQuarterTurn ? img.naturalHeight : img.naturalWidth;
    const rotH = isQuarterTurn ? img.naturalWidth : img.naturalHeight;

    const baseX = appliedCrop ? appliedCrop.x : 0;
    const baseY = appliedCrop ? appliedCrop.y : 0;
    const baseW = appliedCrop ? appliedCrop.w : rotW;
    const baseH = appliedCrop ? appliedCrop.h : rotH;

    setAppliedCrop({
      x: baseX + (draftSelection.x / canvas.width) * baseW,
      y: baseY + (draftSelection.y / canvas.height) * baseH,
      w: (draftSelection.w / canvas.width) * baseW,
      h: (draftSelection.h / canvas.height) * baseH,
    });
    setDraftSelection(null);
    setCropMode(false);
  };

  const resetAll = () => {
    setBrightness(0);
    setContrast(0);
    setInvert(false);
    setRotation(0);
    setScalePct(100);
    setAppliedCrop(null);
    setCropMode(false);
    setDraftSelection(null);
    onImageChange(stagingId, undefined);
  };

  const currentDim = canvasRef.current
    ? `${canvasRef.current.width} × ${canvasRef.current.height} px`
    : `${naturalSize.width} × ${naturalSize.height} px`;

  return (
    <div className="editor-shell">
      <div className="editor-toolbar">
        <div className="editor-tool-group">
          <button
            type="button"
            className={`btn btn-ghost ${cropMode ? 'is-active' : ''}`}
            onClick={() => {
              setCropMode((prev) => !prev);
              setDraftSelection(null);
            }}
          >
            <Crop size={16} strokeWidth={1.5} />
            <span>{cropMode ? 'Cancelar recorte' : 'Recortar'}</span>
          </button>

          {cropMode && draftSelection && draftSelection.w >= 12 && draftSelection.h >= 12 && (
            <button type="button" className="btn btn-accent" onClick={applyCropSelection}>
              Aplicar recorte
            </button>
          )}

          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              setAppliedCrop(null);
              setRotation((r) => (((r + 270) % 360) as 0 | 90 | 180 | 270));
            }}
            title="Rotar 90° izquierda"
          >
            <RotateCcw size={16} strokeWidth={1.5} />
            <span>-90°</span>
          </button>

          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              setAppliedCrop(null);
              setRotation((r) => (((r + 90) % 360) as 0 | 90 | 180 | 270));
            }}
            title="Rotar 90° derecha"
          >
            <RotateCw size={16} strokeWidth={1.5} />
            <span>+90°</span>
          </button>

          <button
            type="button"
            className={`btn btn-ghost ${invert ? 'is-active' : ''}`}
            onClick={() => setInvert((v) => !v)}
          >
            <span>Invertir</span>
          </button>
        </div>

        <div className="editor-tool-group">
          <span className="meta-mono">{currentDim}</span>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={resetAll}
            disabled={!isModified}
          >
            <Undo2 size={16} strokeWidth={1.5} />
            <span>Restablecer original</span>
          </button>
        </div>
      </div>

      <div className={`editor-viewport ${cropMode ? 'is-cropping' : ''}`}>
        {!loaded && <div className="editor-loading">Cargando placa original...</div>}
        <canvas
          ref={canvasRef}
          className="editor-canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
        />
        {cropMode && (
          <p className="crop-hint">
            Arrastra sobre la placa para marcar el área de recorte y luego pulsa Aplicar recorte.
          </p>
        )}
      </div>

      <div className="editor-sliders">
        <label className="slider-control">
          <span className="slider-label">
            <SunMedium size={15} strokeWidth={1.5} />
            Brillo
            <strong className="meta-mono">{brightness > 0 ? `+${brightness}` : brightness}</strong>
          </span>
          <input
            type="range"
            min={-80}
            max={80}
            step={2}
            value={brightness}
            onChange={(e) => setBrightness(Number(e.target.value))}
          />
        </label>

        <label className="slider-control">
          <span className="slider-label">
            <SlidersHorizontal size={15} strokeWidth={1.5} />
            Contraste
            <strong className="meta-mono">{contrast > 0 ? `+${contrast}` : contrast}</strong>
          </span>
          <input
            type="range"
            min={-80}
            max={120}
            step={2}
            value={contrast}
            onChange={(e) => setContrast(Number(e.target.value))}
          />
        </label>

        <label className="slider-control">
          <span className="slider-label">
            Escala
            <strong className="meta-mono">{scalePct}%</strong>
          </span>
          <input
            type="range"
            min={25}
            max={100}
            step={5}
            value={scalePct}
            onChange={(e) => setScalePct(Number(e.target.value))}
          />
        </label>
      </div>
    </div>
  );
}
