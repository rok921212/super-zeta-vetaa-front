// Hue / saturation / lightness / darkness for the image studio (team logo,
// flag, player photo and the tournament logo all go through it). Applied to
// the finished RGBA pixels on this computer, before the picture is composed
// onto its fixed canvas and uploaded — the overlays just show the result.

export interface ColorAdjust {
  /** Degrees, -180..180: turns every colour round the colour wheel. */
  hue: number;
  /** -100 (grey) .. 100 (twice as vivid). */
  saturation: number;
  /** -100 (black) .. 100 (white); 0 = unchanged. */
  lightness: number;
  /** 0..100: shades the picture toward black, keeping its colours. */
  darkness: number;
}

export const NO_ADJUST: ColorAdjust = { hue: 0, saturation: 0, lightness: 0, darkness: 0 };

export const isNoAdjust = (a: ColorAdjust | null | undefined): boolean =>
  !a || (a.hue === 0 && a.saturation === 0 && a.lightness === 0 && a.darkness === 0);

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h / 6, s, l];
}

function hueToRgb(p: number, q: number, t: number): number {
  if (t < 0) t += 1;
  if (t > 1) t -= 1;
  if (t < 1 / 6) return p + (q - p) * 6 * t;
  if (t < 1 / 2) return q;
  if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
  return p;
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) return [l, l, l];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [hueToRgb(p, q, h + 1 / 3), hueToRgb(p, q, h), hueToRgb(p, q, h - 1 / 3)];
}

/** Adjusts RGBA pixels in place. Fully transparent pixels are left alone. */
export function adjustColors(data: Uint8ClampedArray, adjust: ColorAdjust | null | undefined): void {
  if (!adjust || isNoAdjust(adjust)) return;
  const hueShift = (adjust.hue % 360) / 360;
  const satMul = 1 + Math.max(-100, Math.min(100, adjust.saturation)) / 100;
  const light = Math.max(-100, Math.min(100, adjust.lightness)) / 100;
  const shade = 1 - Math.max(0, Math.min(100, adjust.darkness)) / 100;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    let [h, s, l] = rgbToHsl(data[i] / 255, data[i + 1] / 255, data[i + 2] / 255);
    h = (h + hueShift + 1) % 1;
    s = clamp01(s * satMul);
    l = light >= 0 ? l + (1 - l) * light : l * (1 + light);
    const [r, g, b] = hslToRgb(h, s, clamp01(l));
    data[i] = Math.round(r * shade * 255);
    data[i + 1] = Math.round(g * shade * 255);
    data[i + 2] = Math.round(b * shade * 255);
  }
}
