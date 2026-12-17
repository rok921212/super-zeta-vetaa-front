// HighlightSchedule box size — shared by every theme's HighlightSchedule.
//
// The operator types a WIDTH and HEIGHT (px, on the 1920×1080 canvas) in the
// two boxes under the 1080 line, next to Vertical / Horizontal. The schedule
// then becomes exactly that size (fillGrid + FillCell): the cards stretch to
// the new width / height (wrapping into more columns or rows when that keeps
// their shape closer), they do not just zoom at their own aspect.
// Both boxes empty = the theme's own default size.
//
//   priority: ?scheduleW=…&scheduleH=… URL params › last value typed
//             (localStorage) › none
//   Live across tabs/windows of one browser (BroadcastChannel + storage
//   event), the same way the vertical/horizontal switch syncs.

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface ScheduleBoxSize { w: number; h: number }

export const STAGE_W = 1920;
export const STAGE_H = 1080;
const MIN_SIDE = 60;
const KEY = 'highlightSchedule.box';
const CHANNEL = 'highlight-schedule-box';

const clampSide = (v: number, max: number) => Math.round(Math.min(max, Math.max(MIN_SIDE, v)));

const parse = (raw: unknown): ScheduleBoxSize | null => {
  if (!raw || typeof raw !== 'object') return null;
  const { w, h } = raw as { w?: unknown; h?: unknown };
  if (typeof w !== 'number' || typeof h !== 'number' || !isFinite(w) || !isFinite(h) || w <= 0 || h <= 0) return null;
  return { w: clampSide(w, STAGE_W), h: clampSide(h, STAGE_H) };
};

const readStored = (): ScheduleBoxSize | null => {
  if (typeof window === 'undefined') return null;
  try {
    const q = new URLSearchParams(window.location.search);
    const fromUrl = parse({ w: Number(q.get('scheduleW')), h: Number(q.get('scheduleH')) });
    if (fromUrl) return fromUrl;
    return parse(JSON.parse(window.localStorage.getItem(KEY) || 'null'));
  } catch {
    return null; // storage can throw in locked-down browser sources
  }
};

const listeners = new Set<(s: ScheduleBoxSize | null) => void>();
let channel: BroadcastChannel | null = null;
const getChannel = () => {
  if (channel || typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return channel;
  channel = new BroadcastChannel(CHANNEL);
  channel.onmessage = (e) => {
    const s = e.data === null ? null : parse(e.data);
    listeners.forEach((l) => l(s));
  };
  return channel;
};

/** Set the box (null = back to the theme's default size). */
export const setScheduleBoxSize = (size: ScheduleBoxSize | null) => {
  const s = size ? parse(size) : null;
  try {
    if (s) window.localStorage.setItem(KEY, JSON.stringify(s));
    else window.localStorage.removeItem(KEY);
  } catch { /* ignore */ }
  getChannel()?.postMessage(s);
  listeners.forEach((l) => l(s));
};

export const useScheduleBoxSize = (): ScheduleBoxSize | null => {
  const [s, setS] = useState<ScheduleBoxSize | null>(readStored);
  useEffect(() => {
    getChannel();
    listeners.add(setS);
    const onStorage = (e: StorageEvent) => {
      if (e.key !== KEY) return;
      try { setS(parse(JSON.parse(e.newValue || 'null'))); } catch { setS(null); }
    };
    window.addEventListener('storage', onStorage);
    return () => {
      listeners.delete(setS);
      window.removeEventListener('storage', onStorage);
    };
  }, []);
  return s;
};

// ── Fitting ─────────────────────────────────────────────────────────────────

/** Uniform scale that fits a cw×ch block inside the box (up or down). */
export const fitScale = (cw: number, ch: number, box: ScheduleBoxSize) =>
  Math.min(box.w / Math.max(cw, 1), box.h / Math.max(ch, 1));

export interface GridFit { cols: number; rows: number; scale: number; width: number; height: number }

/**
 * Best way to lay `n` cards of cardW×cardH into the box.
 * vertical   → cards run top-to-bottom, then into a new column.
 * horizontal → cards run left-to-right, then onto a new row.
 * Tries every column/row count and keeps the one with the biggest cards
 * (ties go to fewer wraps, so a box that fits the plain list keeps it).
 */
export function fitGrid(n: number, cardW: number, cardH: number, gap: number, box: ScheduleBoxSize, layout: 'vertical' | 'horizontal'): GridFit {
  const count = Math.max(n, 1);
  let best: GridFit | null = null;
  for (let wraps = 1; wraps <= count; wraps++) {
    const per = Math.ceil(count / wraps);
    if (wraps > 1 && Math.ceil(count / (wraps - 1)) === per) continue; // same shape as fewer wraps
    const cols = layout === 'vertical' ? wraps : per;
    const rows = layout === 'vertical' ? per : wraps;
    const width = cols * cardW + (cols - 1) * gap;
    const height = rows * cardH + (rows - 1) * gap;
    const scale = fitScale(width, height, box);
    if (!best || scale > best.scale + 1e-6) best = { cols, rows, scale, width, height };
  }
  return best!;
}

/**
 * The typed box is the schedule's REAL outer size: the cards stretch so the
 * grid fills exactly W×H (wider box → wider cards, taller box → taller
 * cards), instead of the whole block zooming at its own aspect.
 *
 * Each card is laid out at innerW×innerH (its own px — it reflows to that
 * shape) and scaled by `k` so text keeps a sane size: k is the smaller of the
 * two stretch factors, so the card's shorter side keeps its design size
 * relation and only the other side grows.
 */
export interface FillFit {
  cols: number; rows: number; gap: number;
  /** One cell on the canvas. */
  cellW: number; cellH: number;
  /** Text/size scale of a card. */
  k: number;
  /** The card's own layout size (cell / k). */
  innerW: number; innerH: number;
  /** = the typed box. */
  width: number; height: number;
}

export function fillGrid(n: number, natW: number, natH: number, gap: number, box: ScheduleBoxSize, layout: 'vertical' | 'horizontal'): FillFit {
  const count = Math.max(n, 1);
  const natAspect = natW / natH;
  let best: FillFit | null = null;
  let bestErr = Infinity;
  for (let wraps = 1; wraps <= count; wraps++) {
    const per = Math.ceil(count / wraps);
    if (wraps > 1 && Math.ceil(count / (wraps - 1)) === per) continue;
    const cols = layout === 'vertical' ? wraps : per;
    const rows = layout === 'vertical' ? per : wraps;
    const cellW = (box.w - (cols - 1) * gap) / cols;
    const cellH = (box.h - (rows - 1) * gap) / rows;
    if (cellW < 20 || cellH < 20) continue;
    // least change of card shape wins; ties go to fewer wraps
    const err = Math.abs(Math.log(cellW / cellH / natAspect));
    if (err < bestErr - 1e-6) {
      bestErr = err;
      const k = Math.max(0.2, Math.min(cellW / natW, cellH / natH));
      best = { cols, rows, gap, cellW, cellH, k, innerW: cellW / k, innerH: cellH / k, width: box.w, height: box.h };
    }
  }
  if (!best) {
    const cellW = Math.max(20, box.w), cellH = Math.max(20, (box.h - (count - 1) * gap) / count);
    const k = Math.max(0.2, Math.min(cellW / natW, cellH / natH));
    best = { cols: 1, rows: count, gap, cellW, cellH, k, innerW: cellW / k, innerH: cellH / k, width: box.w, height: box.h };
  }
  return best;
}

/** Grid container for a FillFit — exactly the typed W×H, no transform. */
export const fillGridStyle = (fit: FillFit, layout: 'vertical' | 'horizontal'): React.CSSProperties => ({
  display: 'grid',
  gridTemplateColumns: `repeat(${fit.cols}, ${fit.cellW}px)`,
  gridTemplateRows: `repeat(${fit.rows}, ${fit.cellH}px)`,
  gridAutoFlow: layout === 'vertical' ? 'column' : 'row',
  gap: fit.gap,
  width: fit.width,
  height: fit.height,
  flex: 'none',
});

/** One grid cell: the card inside is laid out at innerW×innerH and scaled by k. */
export const FillCell: React.FC<{ fit: FillFit; children: React.ReactNode }> = ({ fit, children }) => (
  <div style={{ position: 'relative', width: fit.cellW, height: fit.cellH }}>
    <div style={{ position: 'absolute', left: 0, top: 0, width: fit.innerW, height: fit.innerH, transform: `scale(${fit.k})`, transformOrigin: 'top left' }}>
      {children}
    </div>
  </div>
);

/** CSS grid styles that place cards in the order fitGrid assumes. */
export const gridStyle = (fit: GridFit, cardW: number, cardH: number, gap: number, layout: 'vertical' | 'horizontal'): React.CSSProperties => ({
  display: 'grid',
  gridTemplateColumns: `repeat(${fit.cols}, ${cardW}px)`,
  gridTemplateRows: `repeat(${fit.rows}, ${cardH}px)`,
  gridAutoFlow: layout === 'vertical' ? 'column' : 'row',
  gap,
  width: fit.width,
  height: fit.height,
});

// ── Controls ────────────────────────────────────────────────────────────────

/** WIDTH / HEIGHT boxes + Auto. Typing applies as soon as both are numbers. */
export const ScheduleSizeInputs: React.FC<{ primary?: string; compact?: boolean }> = ({ primary = '#E11D2E', compact }) => {
  const size = useScheduleBoxSize();
  const [w, setW] = useState(size ? String(size.w) : '');
  const [h, setH] = useState(size ? String(size.h) : '');
  const editing = useRef(false);

  // Follow changes made elsewhere (another tab, Auto) unless we're typing.
  useEffect(() => {
    if (editing.current) return;
    setW(size ? String(size.w) : '');
    setH(size ? String(size.h) : '');
  }, [size]);

  const commit = (nw: string, nh: string) => {
    const wn = Number(nw), hn = Number(nh);
    if (nw.trim() && nh.trim() && wn >= MIN_SIDE && hn >= MIN_SIDE) setScheduleBoxSize({ w: wn, h: hn });
    else if (!nw.trim() && !nh.trim()) setScheduleBoxSize(null);
  };

  const input = (label: string, value: string, set: (v: string) => void, other: string, isW: boolean, max: number) => (
    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, font: '600 12px system-ui, sans-serif', color: 'rgba(255,255,255,0.7)' }}>
      {label}
      <input
        type="number"
        inputMode="numeric"
        min={MIN_SIDE}
        max={max}
        step={10}
        value={value}
        placeholder="auto"
        onFocus={() => { editing.current = true; }}
        onBlur={() => {
          editing.current = false;
          // Both filled: show what was actually applied (clamped to the canvas).
          // One still empty: leave it, the other box is probably next.
          if (!value.trim() || !other.trim()) return;
          const cur = readStored();
          if (cur) { setW(String(cur.w)); setH(String(cur.h)); }
        }}
        onChange={(e) => { set(e.target.value); isW ? commit(e.target.value, other) : commit(other, e.target.value); }}
        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); e.stopPropagation(); }}
        title={`${label} of the schedule box in px (${MIN_SIDE}–${max}). Empty both = theme default.`}
        style={{
          width: compact ? 64 : 76, padding: '7px 8px', borderRadius: 6, border: `1px solid ${size ? primary : 'rgba(255,255,255,0.25)'}`,
          background: '#0b0d12', color: '#fff', font: '700 13px system-ui, sans-serif', outline: 'none',
        }}
      />
    </label>
  );

  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '0 6px' }}>
      {input('W', w, setW, h, true, STAGE_W)}
      <span style={{ color: 'rgba(255,255,255,0.4)', font: '600 12px system-ui' }}>×</span>
      {input('H', h, setH, w, false, STAGE_H)}
      <button
        type="button"
        onClick={() => { setW(''); setH(''); setScheduleBoxSize(null); }}
        disabled={!size}
        title="Back to the theme's own size"
        style={{
          padding: '7px 10px', border: 0, borderRadius: 6, cursor: size ? 'pointer' : 'default',
          font: '700 12px system-ui, sans-serif', color: '#fff', background: size ? primary : 'transparent', opacity: size ? 1 : 0.45,
        }}
      >
        AUTO
      </button>
    </span>
  );
};

const controlsAllowed = () => {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  try { return new URLSearchParams(window.location.search).get('controls') !== '0'; } catch { return true; }
};

/**
 * Control bar placed just BELOW the 1920×1080 canvas (portal into <body>, so
 * an overflow-hidden canvas can't clip it) — visible in OBS Interact / the
 * browser, never on stream. Hidden with ?controls=0.
 */
export const FloatingScheduleControls: React.FC<{
  anchorRef: React.RefObject<HTMLElement | null>;
  primary?: string;
  children?: React.ReactNode;
}> = ({ anchorRef, primary = '#E11D2E', children }) => {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(controlsAllowed()), []);
  const [pos, setPos] = useState({ top: STAGE_H + 12, left: 0 });
  useEffect(() => {
    if (!mounted) return;
    const update = () => {
      const el = anchorRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      setPos({ top: r.bottom + window.scrollY + 12, left: r.left + window.scrollX });
    };
    update();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    if (ro && anchorRef.current) ro.observe(anchorRef.current);
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [mounted, anchorRef]);
  if (!mounted) return null;
  return createPortal(
    <div
      style={{
        position: 'absolute', top: pos.top, left: pos.left, zIndex: 2147483647,
        display: 'flex', alignItems: 'center', gap: 4, padding: 4,
        background: 'rgba(11,13,18,0.92)', border: '1px solid rgba(255,255,255,0.18)', borderRadius: 10,
        boxShadow: '0 6px 20px rgba(0,0,0,0.4)',
      }}
      title="Schedule controls — below the 1080 frame, so they are not captured on stream."
    >
      <span style={{ font: '600 12px system-ui, sans-serif', color: 'rgba(255,255,255,0.6)', padding: '0 8px' }}>SCHEDULE</span>
      {children}
      <ScheduleSizeInputs primary={primary} />
    </div>,
    document.body
  );
};
