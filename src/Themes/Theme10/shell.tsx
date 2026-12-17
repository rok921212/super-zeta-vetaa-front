// THEME10 shell — the look every Theme10 overlay shares (presentation only;
// data, sorting and detection come from Themes/shared like every theme).
//
//   palette   tournament.primaryColor (fallback reference red), darkened just
//             enough for white text to read on it
//   type      AGENCYB; MIN_TEXT is the smallest size any Theme10 text may use
//             on the 1920×1080 canvas — nothing smaller, so it reads on stream
//   fit/Squeeze  long names shrink to their box (font first, then a measured
//             horizontal squeeze) instead of being clipped
//   motion    the three-step opening every Theme10 overlay uses, on a 45°
//             slant: 1) black slab, 2) colour slab, 3) the content. Each slab
//             wipes in along a "/" edge; closing runs the steps in reverse.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

export const FONT = "'AGENCYB', 'Agency FB', 'AgencyFB', 'Barlow Condensed', 'Arial Narrow', sans-serif";
/** Smallest text size (px on the 1920×1080 canvas) any Theme10 overlay uses. */
export const MIN_TEXT = 20;

/* ---------------- colour ---------------- */
export type RGB = [number, number, number];
const FALLBACK_RED: RGB = [227, 20, 27]; // #e3141b
const BLACK: RGB = [0, 0, 0];
const WHITE: RGB = [255, 255, 255];

export function toRgb(c: string | undefined | null, fb: RGB = FALLBACK_RED): RGB {
  if (!c) return fb;
  const s = c.trim();
  const hex = s.match(/^#([0-9a-f]{3,8})$/i);
  if (hex) {
    let h = hex[1];
    if (h.length === 3 || h.length === 4) h = h.slice(0, 3).split('').map((x) => x + x).join('');
    if (h.length < 6) return fb;
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  const rgb = s.match(/^rgba?\(([^)]+)\)$/i);
  if (rgb) {
    const p = rgb[1].split(/[\s,/]+/).filter(Boolean).slice(0, 3).map(Number);
    if (p.length === 3 && p.every((n) => !isNaN(n))) return p as RGB;
  }
  return fb;
}
export const mix = (a: RGB, b: RGB, t: number): RGB => a.map((v, i) => Math.round(v + (b[i] - v) * t)) as RGB;
export const css = (c: RGB) => `rgb(${c[0]},${c[1]},${c[2]})`;
export const lum = (c: RGB) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
/** Darken just enough for white text on top to stay readable. */
const deepen = (c: RGB, max = 0.42): RGB => (lum(c) <= max ? c : mix(c, BLACK, 1 - max / lum(c)));

export interface Palette {
  /** The theme colour, safe under white text. */
  block: string;
  blockEdge: string;
  /** Black → theme colour, left to right. */
  grad: string;
  /** Theme colour → darker, top to bottom (panels). */
  panel: string;
  /** Theme colour as text on black / on white. */
  onBlack: string;
  onWhite: string;
  /** Darker shade of the theme colour (strips, dead rows). */
  dark: string;
  /** tournament.secondaryColor (fallback orange): underlines and accents. */
  accent: string;
}

const FALLBACK_ACCENT: RGB = [255, 122, 0];

export function palette(primary?: string | null, secondary?: string | null): Palette {
  const p = deepen(toRgb(primary));
  const onBlack = lum(p) < 0.25 ? mix(p, WHITE, 0.35) : p;
  const onWhite = lum(p) > 0.5 ? mix(p, BLACK, 0.4) : p;
  return {
    block: css(p),
    blockEdge: css(mix(p, BLACK, 0.25)),
    grad: `linear-gradient(90deg, #000 0%, ${css(mix(p, BLACK, 0.55))} 45%, ${css(p)} 100%)`,
    panel: `linear-gradient(180deg, ${css(p)} 0%, ${css(mix(p, BLACK, 0.35))} 100%)`,
    onBlack: css(onBlack),
    onWhite: css(onWhite),
    dark: css(mix(p, BLACK, 0.6)),
    accent: css(toRgb(secondary, FALLBACK_ACCENT)),
  };
}

export function usePalette(primary?: string | null, secondary?: string | null): Palette {
  return useMemo(() => palette(primary, secondary), [primary, secondary]);
}

/* ---------------- text ---------------- */
/** Shrinks `base` for long text, never below MIN_TEXT (Squeeze takes it from there). */
export const fit = (text: string, base: number, maxChars: number) =>
  text.length > maxChars ? Math.max((base * maxChars) / text.length, base * 0.6, MIN_TEXT) : base;

export const TEXT_SHADOW = '0 2px 0 rgba(0,0,0,.25)';

/** Last resort: if the text still overflows its box after `fit`, squeeze it
 *  horizontally (condensed look) so nothing is ever clipped. */
export function Squeeze({
  children,
  style,
  origin = 'left',
}: {
  children: React.ReactNode;
  style: React.CSSProperties;
  origin?: 'left' | 'center' | 'right';
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [sx, setSx] = useState(1);
  useLayoutEffect(() => {
    const el = ref.current;
    const box = el?.parentElement;
    if (!el || !box) return;
    const cs = getComputedStyle(box);
    const avail = box.clientWidth - parseFloat(cs.paddingLeft || '0') - parseFloat(cs.paddingRight || '0');
    const w = el.scrollWidth;
    setSx(w > 0 && avail > 0 && w > avail ? avail / w : 1);
  }, [children, style.fontSize]);
  return (
    <span
      ref={ref}
      style={{
        ...style,
        display: 'inline-block',
        whiteSpace: 'nowrap',
        transform: sx < 1 ? `scaleX(${sx})` : undefined,
        transformOrigin: `${origin} center`,
        flexShrink: 0,
      }}
    >
      {children}
    </span>
  );
}

/** Text that shrinks its FONT SIZE (measured, not guessed from the length)
 *  until it fits the parent box, never below `min`; only past that does it
 *  squeeze horizontally. Use where a long name must stop before the next
 *  column (Overall Rankings full team names). */
export function FitText({
  text,
  base,
  min = MIN_TEXT,
  style,
  origin = 'left',
}: {
  text: string;
  base: number;
  min?: number;
  style?: React.CSSProperties;
  origin?: 'left' | 'center' | 'right';
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [fit, setFit] = useState({ size: base, sx: 1 });
  useLayoutEffect(() => {
    const measure = () => {
      const el = ref.current;
      const box = el?.parentElement;
      if (!el || !box) return;
      const cs = getComputedStyle(box);
      const avail = box.clientWidth - parseFloat(cs.paddingLeft || '0') - parseFloat(cs.paddingRight || '0');
      el.style.transform = 'none';
      el.style.fontSize = `${base}px`;
      const w = el.scrollWidth;
      let size = base;
      if (avail > 0 && w > avail) size = Math.max(min, Math.floor((base * avail) / w));
      el.style.fontSize = `${size}px`;
      const w2 = el.scrollWidth;
      const sx = avail > 0 && w2 > avail ? avail / w2 : 1;
      el.style.transform = sx < 1 ? `scaleX(${sx})` : 'none';
      setFit((f) => (f.size === size && f.sx === sx ? f : { size, sx }));
    };
    measure();
    // the web font can land after the first measure
    let alive = true;
    (document as any).fonts?.ready?.then(() => { if (alive) measure(); });
    return () => { alive = false; };
  }, [text, base, min]);
  return (
    <span
      ref={ref}
      style={{
        ...style,
        fontSize: fit.size,
        display: 'inline-block',
        whiteSpace: 'nowrap',
        transform: fit.sx < 1 ? `scaleX(${fit.sx})` : 'none',
        transformOrigin: `${origin} center`,
        flexShrink: 0,
      }}
    >
      {text}
    </span>
  );
}

/* ---------------- motion: three slanted steps ---------------- */
/** One slab's wipe. */
export const WIPE_MS = 420;
/** Between the starts of two steps. */
export const STEP_MS = 230;
/** From `open` going false until every step has closed. */
export const CLOSE_MS = STEP_MS * 2 + WIPE_MS;
export const OPEN_MS = STEP_MS * 2 + WIPE_MS;
export const EASE = 'cubic-bezier(.7,0,.2,1)';

/**
 * clip-path for a box `w`×`h` wiped open along a 45° "/" edge, left → right.
 * Closed, the whole polygon sits left of the box; open, it covers it.
 * Same point count both ways, so CSS transitions it smoothly.
 */
export const slantClip = (open: boolean, w: number, h: number): string => {
  const t = open ? w + h + 2 : 0;
  return `polygon(${-h - 2}px 0px, ${t}px 0px, ${t - h}px ${h}px, ${-h - 2}px ${h}px)`;
};

/** The three step flags for `open`: in 1 → 2 → 3, out 3 → 2 → 1. */
export function useThreeStep(open: boolean): [boolean, boolean, boolean] {
  const [s, setS] = useState<[boolean, boolean, boolean]>([false, false, false]);
  useEffect(() => {
    const t: ReturnType<typeof setTimeout>[] = [];
    const at = (ms: number, fn: () => void) => t.push(setTimeout(fn, ms));
    if (open) {
      at(16, () => setS([true, false, false]));
      at(16 + STEP_MS, () => setS([true, true, false]));
      at(16 + STEP_MS * 2, () => setS([true, true, true]));
    } else {
      setS((cur) => [cur[0], cur[1], false]);
      at(STEP_MS, () => setS((cur) => [cur[0], false, false]));
      at(STEP_MS * 2, () => setS([false, false, false]));
    }
    return () => t.forEach(clearTimeout);
  }, [open]);
  return s;
}

/** A layer of a step: absolutely filled, wiped open/closed on the slant. */
export function SlantLayer({
  open,
  w,
  h,
  style,
  children,
  ms = WIPE_MS,
}: {
  open: boolean;
  w: number;
  h: number;
  style?: React.CSSProperties;
  children?: React.ReactNode;
  ms?: number;
}) {
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        clipPath: slantClip(open, w, h),
        WebkitClipPath: slantClip(open, w, h),
        transition: `clip-path ${ms}ms ${EASE}, -webkit-clip-path ${ms}ms ${EASE}`,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

/** Step-3 content: slides in from the left on the same slant and fades. */
export function SlantContent({ open, children, style }: { open: boolean; children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        opacity: open ? 1 : 0,
        transform: open ? 'translate(0,0)' : 'translate(-36px, 0) skewX(-8deg)',
        transition: `opacity ${WIPE_MS}ms ${EASE}, transform ${WIPE_MS}ms ${EASE}`,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

/** True one frame after mount — lets a static overlay play its opening once. */
export function useMounted(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const r = requestAnimationFrame(() => setOn(true));
    return () => cancelAnimationFrame(r);
  }, []);
  return on;
}

/* ---------------- small shared bits ---------------- */
/** Player photo with the default character on an empty / broken URL. */
export const DEF_CHAR = '/def_char.avif';
export const DEF_LOGO = '/def_logo.png';

/** Preview button outside the 1920×1080 canvas (x ≥ 1940), like Theme9's. */
export function PreviewButton({ top, label, onClick, color }: { top: number; label: string; onClick: () => void; color: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        position: 'absolute',
        left: 1940,
        top,
        padding: '10px 16px',
        background: '#0B0B0E',
        color: '#fff',
        border: `2px solid ${color}`,
        fontFamily: FONT,
        fontWeight: 700,
        fontSize: 18,
        letterSpacing: '0.1em',
        cursor: 'pointer',
        whiteSpace: 'nowrap',
        pointerEvents: 'auto',
      }}
    >
      {label}
    </button>
  );
}
