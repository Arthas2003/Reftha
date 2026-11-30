import React, { useEffect, useRef, useState } from 'react';
import { Pipette } from 'lucide-react';

interface HsvColor {
  h: number; // 0..360
  s: number; // 0..100
  v: number; // 0..100
}

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function normalizeHex(raw: string): string | null {
  const cleaned = raw.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const expanded = cleaned
      .split('')
      .map((c) => c + c)
      .join('');
    return `#${expanded.toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`;
  }
  return null;
}

function hexToRgb(hex: string): RgbColor {
  const normalized = normalizeHex(hex) || '#8B5CF6';
  const n = parseInt(normalized.slice(1), 16);
  return {
    r: (n >> 16) & 255,
    g: (n >> 8) & 255,
    b: n & 255
  };
}

function rgbToHex({ r, g, b }: RgbColor): string {
  const toByte = (v: number) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`.toUpperCase();
}

function rgbToHsv({ r, g, b }: RgbColor): HsvColor {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;

  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }

  const s = max === 0 ? 0 : (d / max) * 100;
  const v = max * 100;
  return { h, s, v };
}

function hsvToRgb({ h, s, v }: HsvColor): RgbColor {
  const sn = clamp(s, 0, 100) / 100;
  const vn = clamp(v, 0, 100) / 100;
  const c = vn * sn;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = vn - c;

  let rp = 0;
  let gp = 0;
  let bp = 0;
  if (h < 60) {
    rp = c; gp = x; bp = 0;
  } else if (h < 120) {
    rp = x; gp = c; bp = 0;
  } else if (h < 180) {
    rp = 0; gp = c; bp = x;
  } else if (h < 240) {
    rp = 0; gp = x; bp = c;
  } else if (h < 300) {
    rp = x; gp = 0; bp = c;
  } else {
    rp = c; gp = 0; bp = x;
  }

  return {
    r: Math.round((rp + m) * 255),
    g: Math.round((gp + m) * 255),
    b: Math.round((bp + m) * 255)
  };
}

interface GlassColorPickerProps {
  value: string;
  onChange: (hex: string) => void;
}

/**
 * Dark frosted-glass HSV color picker studio replacing the bright native <input type="color"> popup.
 */
export const GlassColorPicker: React.FC<GlassColorPickerProps> = ({ value, onChange }) => {
  const normalizedValue = normalizeHex(value) || '#8B5CF6';
  const [hsv, setHsv] = useState<HsvColor>(() => rgbToHsv(hexToRgb(normalizedValue)));
  const [hexDraft, setHexDraft] = useState(normalizedValue);
  const lastEmittedRef = useRef<string | null>(null);
  const svAreaRef = useRef<HTMLDivElement>(null);
  const hueBarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setHexDraft(normalizedValue);
    if (lastEmittedRef.current === normalizedValue) {
      lastEmittedRef.current = null;
      return;
    }
    const nextHsv = rgbToHsv(hexToRgb(normalizedValue));
    setHsv((prev) => ({
      h: nextHsv.s === 0 ? prev.h : nextHsv.h,
      s: nextHsv.s,
      v: nextHsv.v
    }));
  }, [normalizedValue]);

  const emitHsv = (next: HsvColor) => {
    setHsv(next);
    const hex = rgbToHex(hsvToRgb(next));
    lastEmittedRef.current = hex;
    setHexDraft(hex);
    onChange(hex);
  };

  const updateSvFromPointer = (clientX: number, clientY: number) => {
    const el = svAreaRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const s = clamp(((clientX - rect.left) / rect.width) * 100, 0, 100);
    const v = clamp((1 - (clientY - rect.top) / rect.height) * 100, 0, 100);
    emitHsv({ ...hsv, s, v });
  };

  const updateHueFromPointer = (clientX: number) => {
    const el = hueBarRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const h = clamp(((clientX - rect.left) / rect.width) * 360, 0, 360);
    emitHsv({ ...hsv, h });
  };

  const startDrag = (updateFn: (x: number, y: number) => void) => (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    updateFn(e.clientX, e.clientY);

    const onMove = (ev: PointerEvent) => updateFn(ev.clientX, ev.clientY);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const rgb = hsvToRgb(hsv);
  const supportsEyeDropper =
    typeof window !== 'undefined' && 'EyeDropper' in window;

  const handleEyeDropper = async () => {
    try {
      const EyeDropperCtor = (
        window as unknown as { EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> } }
      ).EyeDropper;
      if (!EyeDropperCtor) return;
      const result = await new EyeDropperCtor().open();
      const picked = normalizeHex(result?.sRGBHex || '');
      if (picked) {
        setHexDraft(picked);
        setHsv(rgbToHsv(hexToRgb(picked)));
        onChange(picked);
      }
    } catch {
      // User cancelled eyedropper
    }
  };

  const handleRgbChange = (channel: keyof RgbColor, raw: string) => {
    const parsed = parseInt(raw, 10);
    const nextVal = Number.isNaN(parsed) ? 0 : clamp(parsed, 0, 255);
    const nextRgb = { ...rgb, [channel]: nextVal };
    const nextHex = rgbToHex(nextRgb);
    lastEmittedRef.current = nextHex;
    setHexDraft(nextHex);
    setHsv(rgbToHsv(nextRgb));
    onChange(nextHex);
  };

  const commitHexDraft = () => {
    const valid = normalizeHex(hexDraft);
    if (valid) {
      setHexDraft(valid);
      setHsv(rgbToHsv(hexToRgb(valid)));
      onChange(valid);
    } else {
      setHexDraft(normalizedValue);
    }
  };

  return (
    <div
      data-no-drag="true"
      className="mt-2 rounded-xl border border-white/15 bg-black/50 p-2.5 space-y-2.5 shadow-inner"
    >
      {/* 2D Saturation / Brightness Square */}
      <div
        ref={svAreaRef}
        onPointerDown={startDrag(updateSvFromPointer)}
        className="relative h-32 w-full rounded-xl border border-white/15 overflow-hidden cursor-crosshair select-none touch-none"
        style={{ backgroundColor: `hsl(${hsv.h}, 100%, 50%)` }}
      >
        <div
          className="absolute inset-0"
          style={{ background: 'linear-gradient(to right, #ffffff, rgba(255,255,255,0))' }}
        />
        <div
          className="absolute inset-0"
          style={{ background: 'linear-gradient(to top, #000000, rgba(0,0,0,0))' }}
        />
        <div
          className="pointer-events-none absolute w-3.5 h-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.65),0_2px_6px_rgba(0,0,0,0.8)]"
          style={{
            left: `${hsv.s}%`,
            top: `${100 - hsv.v}%`,
            backgroundColor: normalizedValue
          }}
        />
      </div>

      {/* Eyedropper + Swatch + Hue Rainbow Bar */}
      <div className="flex items-center gap-2">
        {supportsEyeDropper && (
          <button
            type="button"
            onClick={handleEyeDropper}
            title="Ambil warna dari layar (Eyedropper)"
            className="p-1.5 rounded-lg bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 text-neutral-200 hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <Pipette className="w-3.5 h-3.5" />
          </button>
        )}

        <div
          className="w-6 h-6 rounded-full border border-white/30 shadow-inner shrink-0"
          style={{ backgroundColor: normalizedValue }}
        />

        <div
          ref={hueBarRef}
          onPointerDown={startDrag((x) => updateHueFromPointer(x))}
          className="relative flex-1 h-3 rounded-full border border-white/15 cursor-pointer select-none touch-none"
          style={{
            background:
              'linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)'
          }}
        >
          <div
            className="pointer-events-none absolute top-1/2 w-3.5 h-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.65),0_2px_4px_rgba(0,0,0,0.8)]"
            style={{
              left: `${(hsv.h / 360) * 100}%`,
              backgroundColor: `hsl(${hsv.h}, 100%, 50%)`
            }}
          />
        </div>
      </div>

      {/* Editable Hex + R/G/B Channels */}
      <div className="grid grid-cols-[1.35fr_1fr_1fr_1fr] gap-1.5 pt-0.5">
        <label className="flex flex-col gap-0.5">
          <input
            type="text"
            value={hexDraft}
            onChange={(e) => {
              const val = e.target.value;
              setHexDraft(val);
              const valid = normalizeHex(val);
              if (valid) {
                lastEmittedRef.current = valid;
                setHsv(rgbToHsv(hexToRgb(valid)));
                onChange(valid);
              }
            }}
            onBlur={commitHexDraft}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commitHexDraft();
              }
            }}
            className="w-full px-2 py-1 rounded-lg bg-white/[0.06] border border-white/15 text-[11px] font-mono text-white text-center uppercase focus:outline-none focus:border-indigo-400 select-text"
            aria-label="Hex Color"
          />
          <span className="text-[9px] text-center uppercase tracking-wider text-neutral-500">
            HEX
          </span>
        </label>

        {(['r', 'g', 'b'] as const).map((ch) => (
          <label key={ch} className="flex flex-col gap-0.5">
            <input
              type="number"
              min={0}
              max={255}
              value={rgb[ch]}
              onChange={(e) => handleRgbChange(ch, e.target.value)}
              className="w-full px-1 py-1 rounded-lg bg-white/[0.06] border border-white/15 text-[11px] font-mono text-white text-center focus:outline-none focus:border-indigo-400 select-text [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              aria-label={ch.toUpperCase()}
            />
            <span className="text-[9px] text-center uppercase tracking-wider text-neutral-500">
              {ch}
            </span>
          </label>
        ))}
      </div>
    </div>
  );
};
