import { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { cn } from '../lib/utils';

export const KREA_DEFAULT_HEX = '#D8522E';

const QUICK_SWATCHES = [
  { name: 'Terracota KREA', hex: '#D8522E' },
  { name: 'Negro Mate', hex: '#1A1A1A' },
  { name: 'Crema Hueso', hex: '#E8E2D5' },
  { name: 'Blanco Puro', hex: '#F7F7F5' },
] as const;

interface RGB {
  r: number;
  g: number;
  b: number;
}

interface HSV {
  h: number; // 0..360
  s: number; // 0..100
  v: number; // 0..100
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function hexToRgb(hex: string): RGB | null {
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return {
      r: parseInt(clean[0] + clean[0], 16),
      g: parseInt(clean[1] + clean[1], 16),
      b: parseInt(clean[2] + clean[2], 16),
    };
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16),
    };
  }
  return null;
}

export function rgbToHex({ r, g, b }: RGB): string {
  const toHex = (c: number) => clamp(Math.round(c), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function rgbToHsv({ r, g, b }: RGB): HSV {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;

  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
    else if (max === gn) h = ((bn - rn) / d + 2) * 60;
    else h = ((rn - gn) / d + 4) * 60;
  }

  const s = max === 0 ? 0 : (d / max) * 100;
  const v = max * 100;
  return { h, s, v };
}

function hsvToRgb({ h, s, v }: HSV): RGB {
  const sn = clamp(s, 0, 100) / 100;
  const vn = clamp(v, 0, 100) / 100;
  const c = vn * sn;
  const hh = ((h % 360) + 360) % 360;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = vn - c;

  let r1 = 0;
  let g1 = 0;
  let b1 = 0;

  if (hh < 60) {
    r1 = c;
    g1 = x;
  } else if (hh < 120) {
    r1 = x;
    g1 = c;
  } else if (hh < 180) {
    g1 = c;
    b1 = x;
  } else if (hh < 240) {
    g1 = x;
    b1 = c;
  } else if (hh < 300) {
    r1 = x;
    b1 = c;
  } else {
    r1 = c;
    b1 = x;
  }

  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
  };
}

interface FilamentColorPickerProps {
  value: string;
  onChange: (hex: string) => void;
}

export function FilamentColorPicker({ value, onChange }: FilamentColorPickerProps) {
  const initialRgb = hexToRgb(value) ?? { r: 216, g: 82, b: 46 };
  const [hsv, setHsv] = useState<HSV>(() => rgbToHsv(initialRgb));
  const [hexDraft, setHexDraft] = useState<string>(value.toUpperCase());

  const svRef = useRef<HTMLDivElement>(null);
  const hueRef = useRef<HTMLDivElement>(null);

  const rgb = hexToRgb(value) ?? initialRgb;

  // Keep draft synchronized when external value changes (e.g. Reset or quick swatch)
  useEffect(() => {
    const normalized = value.toUpperCase();
    setHexDraft(normalized);
    const parsed = hexToRgb(normalized);
    if (parsed) {
      setHsv((prev) => {
        const next = rgbToHsv(parsed);
        // Preserve previous hue when grayscale so the hue slider doesn't snap to red
        return next.s === 0 ? { ...next, h: prev.h } : next;
      });
    }
  }, [value]);

  const emitFromHsv = (next: HSV) => {
    setHsv(next);
    const nextHex = rgbToHex(hsvToRgb(next));
    setHexDraft(nextHex);
    onChange(nextHex);
  };

  const updateSvFromPointer = (clientX: number, clientY: number) => {
    const box = svRef.current?.getBoundingClientRect();
    if (!box || box.width === 0 || box.height === 0) return;
    const s = clamp(((clientX - box.left) / box.width) * 100, 0, 100);
    const v = clamp((1 - (clientY - box.top) / box.height) * 100, 0, 100);
    emitFromHsv({ h: hsv.h, s, v });
  };

  const updateHueFromPointer = (clientX: number) => {
    const bar = hueRef.current?.getBoundingClientRect();
    if (!bar || bar.width === 0) return;
    const h = clamp(((clientX - bar.left) / bar.width) * 360, 0, 360);
    emitFromHsv({ h, s: hsv.s, v: hsv.v });
  };

  const handleSvPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    updateSvFromPointer(e.clientX, e.clientY);
  };

  const handleSvPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.buttons !== 1 && e.pointerType === 'mouse') return;
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    updateSvFromPointer(e.clientX, e.clientY);
  };

  const handleHuePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    updateHueFromPointer(e.clientX);
  };

  const handleHuePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.buttons !== 1 && e.pointerType === 'mouse') return;
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    updateHueFromPointer(e.clientX);
  };

  const handleHexInputChange = (raw: string) => {
    const sanitized = raw.startsWith('#') ? raw : `#${raw}`;
    setHexDraft(sanitized.toUpperCase().slice(0, 7));
    const parsed = hexToRgb(sanitized);
    if (parsed && sanitized.replace('#', '').length === 6) {
      const nextHex = rgbToHex(parsed);
      onChange(nextHex);
    }
  };

  const handleHexBlur = () => {
    const parsed = hexToRgb(hexDraft);
    if (parsed) {
      const nextHex = rgbToHex(parsed);
      setHexDraft(nextHex);
      onChange(nextHex);
    } else {
      setHexDraft(value.toUpperCase());
    }
  };

  const handleRgbChannelChange = (channel: 'r' | 'g' | 'b', raw: string) => {
    const digits = raw.replace(/[^\d]/g, '');
    const numeric = digits === '' ? 0 : clamp(parseInt(digits, 10), 0, 255);
    const nextRgb: RGB = { ...rgb, [channel]: numeric };
    const nextHex = rgbToHex(nextRgb);
    onChange(nextHex);
  };

  const pureHueColor = `hsl(${Math.round(hsv.h)}, 100%, 50%)`;
  const isDefaultColor = value.toUpperCase() === KREA_DEFAULT_HEX;

  return (
    <div className="flex flex-col gap-3">
      {/* Header row with live swatch + Reset button */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-[12.5px] font-light text-white/55">Color de filamento</span>
          <span
            aria-hidden="true"
            className="h-3.5 w-3.5 rounded-full ring-1 ring-white/25"
            style={{ backgroundColor: value }}
          />
        </div>

        <button
          type="button"
          onClick={() => onChange(KREA_DEFAULT_HEX)}
          disabled={isDefaultColor}
          className={cn(
            'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11.5px] font-light transition-colors',
            isDefaultColor
              ? 'text-white/25 cursor-default'
              : 'text-white/60 hover:bg-white/[0.06] hover:text-white'
          )}
        >
          <RotateCcw className="h-3 w-3" />
          <span>Reset</span>
        </button>
      </div>

      {/* 2D Saturation / Brightness Spectrum Map */}
      <div
        ref={svRef}
        role="slider"
        aria-label="Selector de saturación y brillo"
        aria-valuetext={value}
        tabIndex={0}
        onPointerDown={handleSvPointerDown}
        onPointerMove={handleSvPointerMove}
        className="relative h-[132px] w-full cursor-crosshair overflow-hidden rounded-lg border border-white/12 touch-none select-none"
        style={{ backgroundColor: pureHueColor }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{ background: 'linear-gradient(to right, #FFFFFF, transparent)' }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{ background: 'linear-gradient(to top, #000000, transparent)' }}
        />

        {/* Active reticle dot */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.55),0_2px_6px_rgba(0,0,0,0.45)]"
          style={{
            left: `${hsv.s}%`,
            top: `${100 - hsv.v}%`,
            backgroundColor: value,
          }}
        />
      </div>

      {/* Horizontal Hue Spectrum Bar */}
      <div
        ref={hueRef}
        role="slider"
        aria-label="Selector de matiz"
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={Math.round(hsv.h)}
        tabIndex={0}
        onPointerDown={handleHuePointerDown}
        onPointerMove={handleHuePointerMove}
        className="relative h-3 w-full cursor-ew-resize rounded-full border border-white/12 touch-none select-none"
        style={{
          background:
            'linear-gradient(to right, #FF0000 0%, #FFFF00 17%, #00FF00 33%, #00FFFF 50%, #0000FF 67%, #FF00FF 83%, #FF0000 100%)',
        }}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.5)]"
          style={{
            left: `${(hsv.h / 360) * 100}%`,
            backgroundColor: pureHueColor,
          }}
        />
      </div>

      {/* Synced HEX + RGB editable inputs */}
      <div className="grid grid-cols-12 gap-1.5 sm:gap-2">
        <label className="col-span-4 sm:col-span-5 flex flex-col gap-1">
          <span className="text-[10.5px] font-light uppercase tracking-[0.04em] text-white/45">
            HEX
          </span>
          <input
            type="text"
            aria-label="Color HEX"
            value={hexDraft}
            onChange={(e) => handleHexInputChange(e.target.value)}
            onBlur={handleHexBlur}
            spellCheck={false}
            maxLength={7}
            className="w-full rounded-lg border border-white/12 bg-[#111113] px-2 sm:px-2.5 py-1.5 text-[12px] sm:text-[12.5px] font-normal text-white outline-none transition-colors focus:border-krea-accent"
          />
        </label>

        {(['r', 'g', 'b'] as const).map((ch) => (
          <label key={ch} className="col-span-2 flex flex-col gap-1">
            <span className="text-[10.5px] font-light uppercase tracking-[0.04em] text-white/45">
              {ch.toUpperCase()}
            </span>
            <input
              type="text"
              inputMode="numeric"
              aria-label={`Canal ${ch.toUpperCase()}`}
              value={rgb[ch]}
              onChange={(e) => handleRgbChannelChange(ch, e.target.value)}
              maxLength={3}
              className="w-full rounded-lg border border-white/12 bg-[#111113] px-1 sm:px-2 py-1.5 text-center text-[12px] sm:text-[12.5px] font-normal text-white outline-none transition-colors focus:border-krea-accent"
            />
          </label>
        ))}

        {/* Quick-access native picker fallback button */}
        <div className="col-span-2 sm:col-span-1 flex flex-col justify-end">
          <label
            title="Selector nativo"
            className="relative flex h-[32px] w-full cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-white/12 bg-[#111113] transition-colors hover:border-white/30"
          >
            <span
              className="h-4 w-4 rounded-sm"
              style={{ backgroundColor: value }}
            />
            <input
              type="color"
              aria-label="Selector de color del sistema"
              value={value}
              onChange={(e) => onChange(e.target.value.toUpperCase())}
              className="sr-only"
            />
          </label>
        </div>
      </div>

      {/* Minimal quick shortcuts */}
      <div className="flex items-center justify-between pt-0.5">
        <span className="text-[11px] font-light text-white/38">Atajos</span>
        <div className="flex items-center gap-2">
          {QUICK_SWATCHES.map((swatch) => {
            const active = value.toUpperCase() === swatch.hex;
            return (
              <button
                key={swatch.hex}
                type="button"
                onClick={() => onChange(swatch.hex)}
                aria-label={swatch.name}
                title={swatch.name}
                className={cn(
                  'h-4.5 w-4.5 h-[18px] w-[18px] rounded-full transition-transform duration-150',
                  active
                    ? 'ring-2 ring-krea-accent ring-offset-1 ring-offset-[#151517] scale-110'
                    : 'ring-1 ring-white/20 hover:scale-110'
                )}
                style={{ backgroundColor: swatch.hex }}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
