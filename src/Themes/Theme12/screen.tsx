/* ============================================================================
   THEME12 · full-screen kit (PMGC style)
   ----------------------------------------------------------------------------
   Pieces every Theme12 full screen is built from (refs 07–11 in
   docs/theme12-reference/):
     Stage        1920×1080, the slow red/orange/violet "heat" background,
                  tournament logo top-right, the progress line along the bottom,
                  a PREVIEW button just outside the canvas
     TwoTone      "MATCH" white + "RANKINGS" accent, tall condensed caps
     ContextPill  [ GRAND FINALS DAY 1 │ MATCH 1/18 ]  red + white
     WinnerPanel  the leading team's players, "#1", flag · logo · tag and
                  three big numbers (count up)
     RankTable    red header, dark rows, red rank cell, flag · logo · tag,
                  number columns, the last one highlighted; rows build in
   ========================================================================== */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { TeamLogo } from '../shared/components/TeamLogo';
import { playerPhoto } from '../shared/playerPhoto';
import { FONT, FONT_HEAD, WHITE, INK, ROW, ROW_ALT, heatLayers, palette, mix, hexA, previewBtn, contextPill, Theme12Palette } from './kit';

export const EASE = [0.16, 1, 0.3, 1] as const;
export const DEF_CHAR = '/def_char.avif';
export const num = (v: unknown): number => Number(v) || 0;
export const tagOf = (t: any): string => String(t?.teamTag ?? t?.teamName ?? '').toUpperCase();

export function usePal(tournament?: { primaryColor?: string; secondaryColor?: string } | null): Theme12Palette {
  return useMemo(() => palette(tournament), [tournament]);
}

/** true `ms` after mount / after `key` changes */
export function useAfter(ms: number, key?: unknown): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    setOn(false);
    const t = setTimeout(() => setOn(true), ms);
    return () => clearTimeout(t);
  }, [ms, key]);
  return on;
}

/** counts 0 → value once `on` */
export function useCountUp(value: number, on: boolean, ms = 900): number {
  const [v, setV] = useState(0);
  const raf = useRef(0);
  useEffect(() => {
    if (!on) { setV(0); return; }
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / ms);
      setV(value * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
  }, [value, on, ms]);
  return v;
}

const STAGE_CSS = `
@keyframes t12-heat-a { 0% { transform: translate(0,0) scale(1.05) rotate(0deg); } 50% { transform: translate(-3%,2%) scale(1.12) rotate(4deg); } 100% { transform: translate(0,0) scale(1.05) rotate(0deg); } }
@keyframes t12-heat-b { 0% { transform: translate(0,0) scale(1.1); } 50% { transform: translate(4%,-3%) scale(1.02); } 100% { transform: translate(0,0) scale(1.1); } }
@keyframes t12-dot { 0% { left: 0%; } 100% { left: 100%; } }
`;

/** The full-screen canvas with the moving heat background. */
export const Stage: React.FC<{
  tournament?: { torLogo?: string; primaryColor?: string } | null;
  pal: Theme12Palette;
  onPreview?: () => void;
  previewLabel?: string;
  children?: React.ReactNode;
}> = ({ tournament, pal, onPreview, previewLabel = '▶ PREVIEW', children }) => {
  const layers = heatLayers(pal.gold);
  return (
    <div style={{ width: 1920, height: 1080, position: 'relative', overflow: 'visible', fontFamily: FONT, color: WHITE }}>
      <style>{STAGE_CSS}</style>
      <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: layers[layers.length - 1] }}>
        <div style={{ position: 'absolute', inset: '-10%', background: layers.slice(0, 2).join(', '), animation: 't12-heat-a 26s ease-in-out infinite' }} />
        <div style={{ position: 'absolute', inset: '-10%', background: layers.slice(2, 4).join(', '), animation: 't12-heat-b 32s ease-in-out infinite' }} />
        <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse 80% 70% at 50% 50%, rgba(0,0,0,0) 40%, rgba(0,0,0,.55) 100%)' }} />
      </div>
      {tournament?.torLogo && (
        <img src={tournament.torLogo} alt="" style={{ position: 'absolute', right: 48, top: 34, height: 70, maxWidth: 240, objectFit: 'contain', zIndex: 5 }} />
      )}
      <ProgressLine pal={pal} />
      <div style={{ position: 'absolute', inset: 0 }}>{children}</div>
      {onPreview && (
        <button type="button" onClick={onPreview} style={previewBtn(20, 1100)}>{previewLabel}</button>
      )}
    </div>
  );
};

/** Thin line along the bottom with a dot running along it. */
export const ProgressLine: React.FC<{ pal: Theme12Palette }> = ({ pal }) => (
  <div style={{ position: 'absolute', left: 480, right: 140, bottom: 40, height: 2, background: hexA(WHITE, 0.35), zIndex: 5 }}>
    <div style={{ position: 'absolute', top: -5, width: 12, height: 12, borderRadius: '50%', background: WHITE, boxShadow: `0 0 12px ${pal.gold}`, animation: 't12-dot 12s linear infinite' }} />
  </div>
);

/** "MATCH" white + "RANKINGS" accent. */
export const TwoTone: React.FC<{ white: string; colour: string; pal: Theme12Palette; size?: number; on?: boolean; align?: 'left' | 'right' | 'center' }> = ({ white, colour, pal, size = 120, on = true, align = 'left' }) => (
  <motion.div
    initial={{ opacity: 0, y: -24 }}
    animate={on ? { opacity: 1, y: 0 } : { opacity: 0, y: -24 }}
    transition={{ duration: 0.6, ease: EASE }}
    style={{ fontFamily: FONT_HEAD, fontWeight: 800, fontSize: size, lineHeight: 0.9, letterSpacing: '-0.005em', textAlign: align, whiteSpace: 'nowrap', textShadow: '0 6px 24px rgba(0,0,0,.45)' }}
  >
    <span style={{ color: WHITE }}>{white} </span>
    <span style={{ color: pal.gold }}>{colour}</span>
  </motion.div>
);

/** [ GRAND FINALS DAY 1 │ MATCH 1/18 ] */
export const ContextPill: React.FC<{ round?: any; match?: any; total?: number | null; pal: Theme12Palette; size?: number; on?: boolean }> = ({ round, match, total, pal, size = 26, on = true }) => {
  const [left, right] = contextPill(round, match?.matchNo ?? match?._matchNo ?? null, total ?? null);
  return (
    <motion.div
      initial={{ clipPath: 'inset(0 100% 0 0)' }}
      animate={{ clipPath: on ? 'inset(0 0% 0 0)' : 'inset(0 100% 0 0)' }}
      transition={{ duration: 0.5, ease: EASE, delay: 0.15 }}
      style={{ display: 'inline-flex', alignItems: 'stretch', fontFamily: FONT_HEAD, fontWeight: 700, fontSize: size, lineHeight: 1, whiteSpace: 'nowrap' }}
    >
      <span style={{ background: pal.gold, color: WHITE, padding: '4px 12px' }}>{left}</span>
      {right && <span style={{ background: WHITE, color: INK, padding: '4px 12px' }}>{right}</span>}
    </motion.div>
  );
};

/** A player cut-out (photo with fallback). */
export const Photo: React.FC<{ url?: string; style?: React.CSSProperties; on?: boolean; delay?: number; dim?: boolean }> = ({ url, style, on = true, delay = 0, dim }) => (
  <motion.img
    src={playerPhoto(url) || DEF_CHAR}
    alt=""
    onError={(e) => { (e.target as HTMLImageElement).src = DEF_CHAR; }}
    initial={{ opacity: 0, y: 40 }}
    animate={on ? { opacity: 1, y: 0 } : { opacity: 0, y: 40 }}
    transition={{ duration: 0.6, ease: EASE, delay: delay / 1000 }}
    style={{ objectFit: 'cover', objectPosition: 'top center', filter: dim ? 'grayscale(1) brightness(.6)' : 'drop-shadow(0 10px 24px rgba(0,0,0,.5))', ...style }}
  />
);

/** Team flag image (team.teamFlag), hidden when missing or broken. */
export const Flag: React.FC<{ src?: string; w?: number; h?: number }> = ({ src, w = 34, h = 22 }) =>
  src ? <img src={src} alt="" style={{ width: w, height: h, objectFit: 'cover', flex: 'none' }} onError={(e) => { (e.target as HTMLImageElement).style.visibility = 'hidden'; }} /> : null;

const BigNum: React.FC<{ value: number; label: string; on: boolean; pal: Theme12Palette }> = ({ value, label, on, pal }) => {
  const v = useCountUp(value, on);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, minWidth: 120 }}>
      <span style={{ fontFamily: FONT_HEAD, fontWeight: 800, fontSize: 92, lineHeight: 0.85, fontVariantNumeric: 'tabular-nums' }}>{Math.round(v)}</span>
      <span style={{ fontFamily: FONT_HEAD, fontWeight: 700, fontSize: 20, padding: '3px 10px', background: pal.gold, letterSpacing: '0.04em' }}>{label}</span>
    </div>
  );
};

/** Left panel: the leading team's players, "#1", flag · logo · tag, three numbers. */
export const WinnerPanel: React.FC<{ team: any; stats: { label: string; value: number }[]; pal: Theme12Palette; run?: unknown; rankLabel?: string; w?: number }> = ({ team, stats, pal, run, rankLabel = '#1', w = 560 }) => {
  const on = useAfter(120, run);
  const nums = useAfter(900, run);
  const players: any[] = (team?.players || []).slice(0, 4);
  return (
    <motion.div
      key={String(run)}
      initial={{ clipPath: 'inset(100% 0 0 0)' }}
      animate={{ clipPath: 'inset(0% 0 0 0)' }}
      transition={{ duration: 0.7, ease: EASE }}
      style={{ position: 'absolute', left: 0, top: 0, width: w, height: 1080, overflow: 'hidden', background: `linear-gradient(175deg, ${mix(pal.gold, '#000000', 0.55)} 0%, ${INK} 75%)`, borderRight: `6px solid ${pal.gold}` }}
    >
      <div style={{ position: 'absolute', inset: 0, background: `radial-gradient(ellipse 70% 55% at 50% 40%, ${hexA(pal.gold, 0.35)} 0%, ${hexA(pal.gold, 0)} 70%)` }} />
      {players.map((p, i) => (
        <Photo
          key={p._id ?? i}
          url={p.picUrl}
          on={on}
          delay={i * 110}
          style={{ position: 'absolute', left: -30 + i * (w / 4.4), bottom: 330 - (i % 2) * 34, width: w * 0.5, height: 560, zIndex: i % 2 ? 1 : 2 }}
        />
      ))}
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 440, background: `linear-gradient(180deg, ${hexA(INK, 0)} 0%, ${hexA(INK, 0.92)} 40%)`, zIndex: 3 }} />
      <div style={{ position: 'absolute', left: 36, bottom: 200, display: 'flex', alignItems: 'center', gap: 18, zIndex: 4 }}>
        <span style={{ fontFamily: FONT_HEAD, fontWeight: 800, fontStyle: 'italic', fontSize: 120, lineHeight: 0.8 }}>{rankLabel}</span>
        <Flag src={team?.teamFlag} w={44} h={29} />
        <div style={{ width: 2, height: 64, background: hexA(WHITE, 0.6) }} />
        <TeamLogo logo={team?.teamLogo} fallback="/def_logo.png" alt="" style={{ width: 72, height: 72, objectFit: 'contain' }} />
        <span style={{ fontFamily: FONT_HEAD, fontWeight: 800, fontSize: 64, lineHeight: 1, maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{tagOf(team)}</span>
      </div>
      <div style={{ position: 'absolute', left: 24, right: 24, bottom: 46, display: 'flex', justifyContent: 'space-around', zIndex: 4 }}>
        {stats.map((s) => <BigNum key={s.label} value={s.value} label={s.label} on={nums} pal={pal} />)}
      </div>
    </motion.div>
  );
};

export interface RankRow { key: string; rank: number; team: any; cells: (number | string)[] }

/** Red header, dark rows, red rank cell, flag · logo · tag, number columns. */
export const RankTable: React.FC<{
  pal: Theme12Palette; run?: unknown; heads: string[]; rows: RankRow[];
  left: number; top: number; w: number; rowH?: number; colW?: number[]; fullName?: boolean;
}> = ({ pal, run, heads, rows, left, top, w, rowH = 72, colW, fullName }) => {
  const RANK_W = 96, FLAG_W = 64, LOGO_W = 70;
  const widths = colW ?? heads.map(() => 150);
  const teamW = w - RANK_W - FLAG_W - LOGO_W - widths.reduce((a, b) => a + b, 0);
  const head: React.CSSProperties = { fontFamily: FONT_HEAD, fontWeight: 700, fontSize: 22, letterSpacing: '0.06em', color: WHITE, textAlign: 'center', flex: 'none' };
  return (
    <div key={String(run)} style={{ position: 'absolute', left, top, width: w }}>
      <motion.div
        initial={{ clipPath: 'inset(0 100% 0 0)' }}
        animate={{ clipPath: 'inset(0 0% 0 0)' }}
        transition={{ duration: 0.5, ease: EASE, delay: 0.2 }}
        style={{ height: 42, display: 'flex', alignItems: 'center', background: `linear-gradient(90deg, ${pal.gold} 0%, ${mix(pal.gold, '#000000', 0.35)} 100%)` }}
      >
        <span style={{ ...head, width: RANK_W }}>RANK</span>
        <span style={{ ...head, width: FLAG_W + LOGO_W + teamW, textAlign: 'left', paddingLeft: 14 }}>TEAM</span>
        {heads.map((h, i) => <span key={h} style={{ ...head, width: widths[i] }}>{h}</span>)}
      </motion.div>
      {rows.map((r, i) => {
        const last = r.cells.length - 1;
        return (
          <motion.div
            key={r.key}
            data-testid="t12-rank-row"
            initial={{ opacity: 0, x: 60 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.45, ease: EASE, delay: 0.35 + i * 0.06 }}
            style={{ height: rowH, marginTop: 4, display: 'flex', alignItems: 'stretch', background: i % 2 ? ROW_ALT : ROW, boxShadow: 'inset 0 -1px 0 rgba(255,255,255,.05)' }}
          >
            <div style={{ width: RANK_W, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', background: pal.gold, fontFamily: FONT_HEAD, fontWeight: 800, fontSize: rowH * 0.58 }}>#{r.rank}</div>
            <div style={{ width: FLAG_W, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Flag src={r.team?.teamFlag} /></div>
            <div style={{ width: LOGO_W, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 8, boxSizing: 'border-box' }}>
              <TeamLogo logo={r.team?.teamLogo} fallback="/def_logo.png" alt="" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
            </div>
            <div style={{ width: teamW, flex: 'none', display: 'flex', alignItems: 'center', paddingLeft: 12, fontFamily: FONT_HEAD, fontWeight: 800, fontSize: rowH * (fullName ? 0.46 : 0.52), whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {fullName ? String(r.team?.teamName || tagOf(r.team)).toUpperCase() : tagOf(r.team)}
            </div>
            {r.cells.map((c, k) => (
              <div key={k} style={{ width: widths[k], flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: FONT_HEAD, fontWeight: 800, fontSize: rowH * 0.5, fontVariantNumeric: 'tabular-nums', background: k === last ? hexA(pal.gold, 0.28) : 'transparent', color: WHITE }}>{c}</div>
            ))}
          </motion.div>
        );
      })}
    </div>
  );
};

/** Centered "no data" plate on the stage. */
export const NoData: React.FC<{ text: string; pal: Theme12Palette }> = ({ text, pal }) => (
  <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
    <div style={{ padding: '16px 40px', background: pal.gold, fontFamily: FONT_HEAD, fontWeight: 800, fontSize: 44, letterSpacing: '0.04em' }}>{text}</div>
  </div>
);

/** Demo teams for previews (16, ranked). */
export function demoTeams(n = 16): any[] {
  const tags = ['ULF', 'AKG', 'AG', '4T', 'S2G', 'SP', 'SOUL', 'FL', 'NOT', 'EA', 'A7', 'DK', 'GSTR', 'NS', 'NGX', 'BM'];
  return Array.from({ length: n }, (_, i) => ({
    _id: `demo${i}`, teamId: `demo${i}`, teamTag: tags[i % tags.length], teamName: `${tags[i % tags.length]} ESPORTS`, teamLogo: '/def_logo.png',
    placePoints: Math.max(0, 10 - i), totalKills: Math.max(1, 13 - i), total: Math.max(1, 23 - i * 2), totalScore: Math.max(1, 49 - i * 3),
    totalPlacePoints: Math.max(0, 20 - i), wwcd: i === 0 ? 2 : i < 3 ? 1 : 0,
    players: [1, 2, 3, 4].map((k) => ({ _id: `d${i}p${k}`, playerName: `${tags[i % tags.length]} PLAYER${k}`, killNum: Math.max(0, 5 - k - Math.floor(i / 4)), picUrl: '' })),
  }));
}
