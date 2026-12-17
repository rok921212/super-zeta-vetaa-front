/* ============================================================================
   THEME11 · "BGMI" — design kit
   ----------------------------------------------------------------------------
   Colours, fonts and small helpers taken from the three reference pictures in
   D:\broadcast\bgmi (alerts.jpeg, stats.jpeg, overall stats.jpeg):
   deep purple rows with a diagonal sheen, a lilac → gold header bar, gold
   rank cells, white condensed type.

   Every Theme11 view that has the new look imports from here, so the
   remaining views (still Theme9 copies) can be restyled the same way.
   See D:\broadcast\bgmi\THEME11.md.
   ========================================================================== */

import type React from 'react';

/* ── palette (from the pictures) ── */
export const PURPLE_DEEP = '#22085C';
export const PURPLE = '#3D10A0';
export const VIOLET = '#5A1EC2';
export const LILAC = '#B98AF0';
export const GOLD = '#EBC287';
export const GOLD_DIM = '#C9A26A';
export const KNOCK = '#E0141E';
export const DEAD = '#12071F';
export const WHITE = '#FFFFFF';
export const DIM_TEXT = 'rgba(255,255,255,0.38)';

/* ── type ── condensed bold faces already registered in front/src/index.css */
/** Headers (titles, column headers, tags, ELIMINATED): bold Tungsten. */
export const FONT_HEAD = "'Tungsten', 'Bebas Neue', 'Bebas', 'AGENCYB', sans-serif";
/** Content (names, tags, numbers, legends): Agency FB — reads better at small sizes. */
export const FONT = "'AGENCYB', 'Agency FB', 'AgencyFB', 'Barlow Condensed', 'Arial Narrow', sans-serif";
/** Both faces are drawn bold. */
export const WEIGHT = 700;

/* ── shared surfaces ── */
/** Header / tag bar: lilac on the left fading to gold on the right. */
export const HEADER_GRAD = `linear-gradient(90deg, ${LILAC} 0%, ${LILAC} 35%, ${GOLD} 100%)`;

/** Purple row with the faint diagonal streaks seen in the references. */
export const rowBg = (primary = PURPLE, deep = PURPLE_DEEP, gold = GOLD): string =>
  [
    'repeating-linear-gradient(125deg, rgba(255,255,255,0) 0px, rgba(255,255,255,0) 26px, rgba(255,255,255,0.035) 27px, rgba(255,255,255,0.035) 30px)',
    `linear-gradient(90deg, ${deep} 0%, ${primary} 45%, ${mix(primary, gold, 0.22)} 100%)`,
  ].join(', ');

/** Elimination glow panel (alerts.jpeg): purple with a warm gold glow on the left. */
export const glowBg = (primary = PURPLE, deep = PURPLE_DEEP, gold = GOLD): string =>
  [
    `radial-gradient(ellipse 55% 95% at 22% 100%, ${hexA(gold, 0.75)} 0%, ${hexA(gold, 0.18)} 45%, ${hexA(gold, 0)} 75%)`,
    `linear-gradient(90deg, ${deep} 0%, ${primary} 55%, ${deep} 100%)`,
  ].join(', ');

/* ── tournament colours ──
   Every Theme11 surface follows the tournament: primaryColor replaces the
   purple (rows, panels; deep / violet / lilac are derived from it) and
   secondaryColor replaces the gold (rank cells, totals, alive bars, header
   fade). Without colours set, the exact reference purple / gold is used. */
export interface Theme11Palette {
  purple: string;
  deep: string;
  violet: string;
  lilac: string;
  gold: string;
  header: string;
  /** text on the lilac → gold header bars */
  ink: string;
}

export function palette(tournament?: { primaryColor?: string; secondaryColor?: string } | null, useBrand = true): Theme11Palette {
  const purple = (useBrand && tournament?.primaryColor) || PURPLE;
  const gold = (useBrand && tournament?.secondaryColor) || GOLD;
  const ref = purple === PURPLE;
  const deep = ref ? PURPLE_DEEP : mix(purple, '#000000', 0.55);
  const violet = ref ? VIOLET : mix(purple, '#FFFFFF', 0.12);
  const lilac = ref ? LILAC : mix(purple, '#FFFFFF', 0.5);
  return {
    purple,
    deep,
    violet,
    lilac,
    gold,
    header: `linear-gradient(90deg, ${lilac} 0%, ${lilac} 35%, ${gold} 100%)`,
    ink: mix(deep, '#000000', 0.35),
  };
}

/* ── manual events ──
   A round with apiEnable off is scored by hand: only kills / placement exist.
   Views read this to hide what can't be known (knocks, damage, …). */
export const apiOn = (round?: { apiEnable?: boolean } | null): boolean => round?.apiEnable === true;

/** Manual event: only hand-entered data may be shown (see THEME11.md §4).
 *  Allowed: player name / kills / photo, team name / tag / logo / kills,
 *  K/D, matches played, placement / WWCD / total, alive or eliminated.
 *  Never: damage, assists, knocks, headshots, health, survival, distance,
 *  grenade / vehicle kills, throwables, weapons, airdrops, recalls. */
export const manualMode = (round?: { apiEnable?: boolean } | null): boolean => !apiOn(round);

/** Stat cells marked `api: true` are dropped in manual mode (layouts re-flow). */
export interface StatCell<V = number | string> { key: string; label: string; value: V; api?: boolean }
export const visibleStats = <V,>(cells: StatCell<V>[], manual: boolean): StatCell<V>[] =>
  manual ? cells.filter((c) => !c.api) : cells;

/** Player key used across matches (same as fraggerScore's pool key). */
export const playerKey = (p: any): string => String(p?.uId || p?._id || p?.playerName || '');

/** Matches each player appeared in (had a roster entry in a played match). */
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

/** Event kills per player across matchDatas. */
export function playerKillTotals(matchDatas: any[] | null | undefined): Map<string, number> {
  const out = new Map<string, number>();
  (matchDatas || []).forEach((md) => (md?.teams || []).forEach((t: any) => (t?.players || []).forEach((p: any) => {
    const k = playerKey(p);
    if (k) out.set(k, (out.get(k) || 0) + (Number(p?.killNum) || 0));
  })));
  return out;
}

/** A team's kills in one match. */
export const teamKills = (t: any): number => (t?.players || []).reduce((s: number, p: any) => s + (Number(p?.killNum) || 0), 0);

/** Kills per match played, 2 decimals ("3.00"). 0 matches → "0.00". */
export function killsPerMatch(kills: number, matches: number): string {
  if (!matches || matches <= 0) return '0.00';
  return (kills / matches).toFixed(2);
}

/* ── small colour helpers ── */
function parse(hex: string): [number, number, number] {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16);
  if (Number.isNaN(n)) return [61, 16, 160];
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

/** Text style used for every number / label cell. */
export const cellText = (size: number, color = WHITE): React.CSSProperties => ({
  fontFamily: FONT,
  fontSize: size,
  fontWeight: 700,
  color,
  lineHeight: 1,
  letterSpacing: '0.02em',
  fontVariantNumeric: 'tabular-nums',
  whiteSpace: 'nowrap',
});

/** Preview button placed just outside the 1920×1080 canvas. */
export const previewBtn = (left: number, top: number): React.CSSProperties => ({
  position: 'absolute',
  left,
  top,
  padding: '10px 16px',
  background: PURPLE_DEEP,
  color: WHITE,
  border: `2px solid ${GOLD}`,
  fontFamily: FONT,
  fontWeight: 700,
  fontSize: 20,
  letterSpacing: '0.08em',
  cursor: 'pointer',
  whiteSpace: 'nowrap',
});
