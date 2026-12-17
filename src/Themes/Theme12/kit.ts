/* ============================================================================
   THEME12 · "PMGC" — design kit
   ----------------------------------------------------------------------------
   Broadcast look modelled on the 2026 PUBG MOBILE Global Championship package
   (reference stills: docs/theme12-reference/, plan: docs/THEME12_PMGC_PLAN.md):
   saturated red panels on near-black / deep maroon, a red → orange → violet
   "heat" background behind full screens, tall condensed caps, two-tone titles
   ("MATCH" white + "RANKINGS" red), a red/white context pill, green alive bars.

   Only layout, hierarchy and motion are taken from the reference. No PMGC /
   PUBG / KRAFTON marks, slogans, sponsors or their typeface: every logo slot is
   the tournament's or the team's own, the face is Barlow Condensed (OFL,
   self-hosted in front/src/assets/fonts, registered in index.css).

   The export names match Theme11/kit.ts on purpose: Theme12 started as a copy
   of Theme11, so every view that is not rewritten picks up this palette and
   type through the same identifiers (`purple` = row/panel colour, `gold` =
   accent colour, `lilac` = light accent, `header` = title bar fill).
   ========================================================================== */

import type React from 'react';

/* ── palette ── */
export const RED = '#E5141B';
export const RED_DARK = '#9E0A10';
export const ORANGE = '#FF5A1F';
export const VIOLET_HEAT = '#4B1D8F';
export const INK = '#0B0709';
export const MAROON = '#2A0508';
export const ROW = '#1A0B0D';
export const ROW_ALT = '#22100F';
export const ALIVE = '#28D16C';
export const KNOCK = '#E5141B';
export const DEAD = '#3A3436';
export const WHITE = '#FFFFFF';
export const DIM_TEXT = 'rgba(255,255,255,0.38)';

/* Theme11-compatible names (inherited views read these). */
export const PURPLE_DEEP = INK;
export const PURPLE = MAROON;
export const VIOLET = RED_DARK;
export const LILAC = ORANGE;
export const GOLD = RED;
export const GOLD_DIM = RED_DARK;

/* ── type ── */
export const FONT_HEAD = "'Barlow Condensed', 'Bebas Neue', 'Bebas', 'Arial Narrow', sans-serif";
export const FONT = "'Barlow Condensed', 'AGENCYB', 'Arial Narrow', sans-serif";
export const WEIGHT = 800;

/* ── surfaces ── */
/** Title / header bar: solid red with a hot orange edge on the right. */
export const HEADER_GRAD = `linear-gradient(90deg, ${RED} 0%, ${RED} 62%, ${ORANGE} 100%)`;

/** Table row: near-black with a faint maroon lift on the right. */
export const rowBg = (primary = MAROON, deep = INK, _accent = RED): string =>
  `linear-gradient(90deg, ${deep} 0%, ${mix(deep, primary, 0.55)} 55%, ${primary} 100%)`;

/** Alert / card panel: deep red with a hot glow from the lower left. */
export const glowBg = (primary = MAROON, deep = INK, accent = RED): string =>
  [
    `radial-gradient(ellipse 60% 110% at 18% 100%, ${hexA(accent, 0.85)} 0%, ${hexA(accent, 0.2)} 50%, ${hexA(accent, 0)} 80%)`,
    `linear-gradient(90deg, ${deep} 0%, ${primary} 60%, ${deep} 100%)`,
  ].join(', ');

/** The swirling "heat" background behind full screens (static layers; HeatBg animates them). */
export const heatLayers = (accent = RED): string[] => [
  `radial-gradient(ellipse 55% 70% at 88% 18%, ${hexA(ORANGE, 0.55)} 0%, ${hexA(ORANGE, 0)} 70%)`,
  `radial-gradient(ellipse 60% 80% at 8% 92%, ${hexA(accent, 0.7)} 0%, ${hexA(accent, 0)} 70%)`,
  `radial-gradient(ellipse 50% 60% at 70% 95%, ${hexA(VIOLET_HEAT, 0.65)} 0%, ${hexA(VIOLET_HEAT, 0)} 70%)`,
  `radial-gradient(ellipse 45% 55% at 30% 10%, ${hexA(VIOLET_HEAT, 0.45)} 0%, ${hexA(VIOLET_HEAT, 0)} 70%)`,
  `linear-gradient(160deg, #120507 0%, ${INK} 45%, #160409 100%)`,
];

/* ── tournament colours ──
   One accent, like the reference: the tournament primary colour replaces the
   red (rank cells, two-tone titles, pills, MVP letters). Panels stay near-black
   tinted towards that accent. Without colours set, the reference red is used. */
export interface Theme12Palette {
  /** panel / row colour (dark) */
  purple: string;
  /** darkest panel colour */
  deep: string;
  /** darker accent */
  violet: string;
  /** light accent (hot edge) */
  lilac: string;
  /** THE accent (red by default) */
  gold: string;
  /** title bar fill */
  header: string;
  /** text on the title bar */
  ink: string;
}
/** Theme11-compatible alias (inherited views import this name). */
export type Theme11Palette = Theme12Palette;

export function palette(tournament?: { primaryColor?: string; secondaryColor?: string } | null, useBrand = true): Theme12Palette {
  const accent = (useBrand && tournament?.primaryColor) || RED;
  const ref = accent === RED;
  return {
    purple: ref ? MAROON : mix(accent, '#000000', 0.82),
    deep: ref ? INK : mix(accent, '#000000', 0.93),
    violet: ref ? RED_DARK : mix(accent, '#000000', 0.35),
    lilac: ref ? ORANGE : mix(accent, '#FFFFFF', 0.35),
    gold: accent,
    header: `linear-gradient(90deg, ${accent} 0%, ${accent} 62%, ${ref ? ORANGE : mix(accent, '#FFFFFF', 0.35)} 100%)`,
    ink: WHITE,
  };
}

/* ── manual events (same rules as Theme11) ── */
export const apiOn = (round?: { apiEnable?: boolean } | null): boolean => round?.apiEnable === true;
export const manualMode = (round?: { apiEnable?: boolean } | null): boolean => !apiOn(round);
export interface StatCell<V = number | string> { key: string; label: string; value: V; api?: boolean }
export const visibleStats = <V,>(cells: StatCell<V>[], manual: boolean): StatCell<V>[] =>
  manual ? cells.filter((c) => !c.api) : cells;

export const playerKey = (p: any): string => String(p?.uId || p?._id || p?.playerName || '');

export function playerMatchCounts(matchDatas: any[] | null | undefined): Map<string, number> {
  const out = new Map<string, number>();
  (matchDatas || []).forEach((md) => {
    const teams: any[] = md?.teams || [];
    const played = teams.some((t) => Number(t?.placePoints) > 0 || (t?.players || []).some((p: any) => Number(p?.killNum) > 0));
    if (!played) return;
    teams.forEach((t) => (t?.players || []).forEach((p: any) => {
      const k = playerKey(p);
      if (k) out.set(k, (out.get(k) || 0) + 1);
    }));
  });
  return out;
}

export function playerKillTotals(matchDatas: any[] | null | undefined): Map<string, number> {
  const out = new Map<string, number>();
  (matchDatas || []).forEach((md) => (md?.teams || []).forEach((t: any) => (t?.players || []).forEach((p: any) => {
    const k = playerKey(p);
    if (k) out.set(k, (out.get(k) || 0) + (Number(p?.killNum) || 0));
  })));
  return out;
}

export const teamKills = (t: any): number => (t?.players || []).reduce((s: number, p: any) => s + (Number(p?.killNum) || 0), 0);

export function killsPerMatch(kills: number, matches: number): string {
  if (!matches || matches <= 0) return '0.00';
  return (kills / matches).toFixed(2);
}

/* ── context pill text ("GRAND FINALS DAY 1" │ "MATCH 1/18") ── */
export function contextPill(round?: { roundName?: string; day?: string } | null, matchNo?: number | null, matchCount?: number | null): [string, string] {
  const left = [round?.roundName, round?.day].filter(Boolean).join(' ').toUpperCase() || 'MATCH';
  const right = matchNo != null ? `MATCH ${matchNo}${matchCount ? `/${matchCount}` : ''}` : '';
  return [left, right];
}

/* ── colour helpers ── */
function parse(hex: string): [number, number, number] {
  let h = String(hex || '').replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16);
  if (Number.isNaN(n)) return [229, 20, 27];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function hexA(hex: string, a: number): string {
  const [r, g, b] = parse(hex);
  return `rgba(${r},${g},${b},${a})`;
}

export function mix(a: string, b: string, t: number): string {
  const x = parse(a);
  const y = parse(b);
  const c = x.map((v, i) => Math.round(v + (y[i] - v) * t));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

export const cellText = (size: number, color = WHITE): React.CSSProperties => ({
  fontFamily: FONT,
  fontSize: size,
  fontWeight: 700,
  color,
  lineHeight: 1,
  letterSpacing: '0.01em',
  fontVariantNumeric: 'tabular-nums',
  whiteSpace: 'nowrap',
});

export const previewBtn = (left: number, top: number): React.CSSProperties => ({
  position: 'absolute',
  left,
  top,
  padding: '10px 16px',
  background: INK,
  color: WHITE,
  border: `2px solid ${RED}`,
  fontFamily: FONT,
  fontWeight: 700,
  fontSize: 20,
  letterSpacing: '0.08em',
  cursor: 'pointer',
  whiteSpace: 'nowrap',
});

/** Theme12 is plain PMGC: the forest ornaments the inherited Theme9 layouts
 *  carry (vines, leaf fringes, pine silhouettes, drifting leaves, garlands)
 *  render nothing. Layout and data logic of those views are unchanged. */
export const PMGC_PLAIN = true;
