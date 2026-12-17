// THEME10 kit — the building blocks every Theme10 full-screen overlay uses,
// so they all read as one set (references: WWCD TEAM STATS, MATCH RANKINGS,
// TOTAL POINTS RANKING, MVP). Presentation only: data comes from the shared
// hooks (Themes/shared), as Themes/shared/ARCHITECTURE_AUDIT.md requires.
//
//   (no built-in backdrop: every full-screen overlay is transparent, the
//    producer puts their own background behind it in OBS)
//   Title      "WWCD TEAM" white + "STATS" in the theme colour, and under it
//              the [ROUND · DAY n] / [MATCH n / total] tags
//   Photo      player photo with the dimmed black fade at its foot
//   Stat       big number + small label in the theme colour
//   Slab       a panel that opens in the three slanted steps (shell.tsx)
import React, { useEffect, useRef, useState } from 'react';
import { TeamLogo } from '../shared/components/TeamLogo';
import { playerPhoto } from '../shared/playerPhoto.ts';
import {
  FONT, MIN_TEXT, DEF_CHAR, DEF_LOGO, Squeeze, FitText, fit, TEXT_SHADOW, SlantLayer, SlantContent,
  useThreeStep, WIPE_MS, EASE, PreviewButton, type Palette,
} from './shell';

export { FONT, MIN_TEXT, DEF_CHAR, DEF_LOGO, Squeeze, FitText, fit, TEXT_SHADOW, WIPE_MS, EASE };

/* ---------------- labels ---------------- */
export interface RoundLike { roundName?: string; day?: string | number }
export interface MatchLike { _id?: string; matchNo?: number; _matchNo?: number; map?: string }

/** "LAST CHANCE DAY 1" (day hidden when 0 / empty). */
export function roundLabel(round?: RoundLike | null): string {
  const name = String(round?.roundName ?? '').toUpperCase();
  const d = String(round?.day ?? '').trim().replace(/^day\s*/i, '');
  const n = Number(d);
  const day = d !== '' && (isNaN(n) || n > 0) ? `DAY ${d.toUpperCase()}` : '';
  return [name, day].filter(Boolean).join(' ');
}

/** "MATCH 3 / 12" ('' without a match). */
export function matchLabel(match?: MatchLike | null, total?: number): string {
  const no = match?.matchNo ?? match?._matchNo;
  if (no == null) return '';
  return total ? `MATCH ${no} / ${total}` : `MATCH ${no}`;
}

export const num = (v: unknown) => Number(v) || 0;

/** "15:47" from seconds. */
export const mmss = (sec: unknown) => {
  const s = Math.max(0, Math.round(num(sec)));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** "1,880" */
export const thousands = (v: unknown) => Math.round(num(v)).toLocaleString('en-US');

/* ---------------- motion helpers ---------------- */
/** true `ms` after `key` last changed (replays on a new key). */
export function useAfter(ms: number, key: unknown): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    setOn(false);
    const t = setTimeout(() => setOn(true), ms);
    return () => clearTimeout(t);
  }, [ms, key]);
  return on;
}

/** Counts up to `target` once `active`. */
export function useCountUp(target: number, active: boolean, ms = 900): number {
  const [v, setV] = useState(active ? 0 : target);
  const raf = useRef(0);
  useEffect(() => {
    if (!active) { setV(0); return undefined; }
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / ms);
      setV(target * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
  }, [target, active, ms]);
  return v;
}

/** The three slanted steps, starting `at` ms after `run` changed. */
export function useSteps(at: number, run: unknown): [boolean, boolean, boolean] {
  return useThreeStep(useAfter(at, run));
}

/* ---------------- pieces ---------------- */
export const KIT_KEYFRAMES = `
@keyframes t10Rise { from { opacity: 0; transform: translateY(40px) } to { opacity: 1; transform: none } }
@keyframes t10Fade { from { opacity: 0 } to { opacity: 1 } }
@keyframes t10Drift { from { transform: translateX(-60px) } to { transform: translateX(60px) } }
@keyframes t10Glow { 0%,100% { opacity: .55 } 50% { opacity: .85 } }
.t10-rise { animation: t10Rise 620ms ${EASE} both; }
.t10-fade { animation: t10Fade 520ms ease both; }
@keyframes t10Shine { 0%, 62% { transform: translateX(-160%) skewX(-45deg) } 100% { transform: translateX(1200%) skewX(-45deg) } }
.t10-shine { animation: t10Shine 6.5s ease-in-out infinite; }
@keyframes t10Bar { from { transform: scaleX(0) } to { transform: scaleX(1) } }
@keyframes t10Letter { from { opacity: 0; transform: translateY(-30px) skewX(-12deg) } to { opacity: 1; transform: none } }
`;

/** Titles sit straight on the stream (no backdrop): a deeper shadow keeps them readable. */
const TITLE_SHADOW = '0 4px 0 rgba(0,0,0,.35), 0 0 24px rgba(0,0,0,.55)';

/** Big two-part heading + the round / match tags under it. */
export function Title({
  white, colour, pal, round, match, total, on, align = 'center', size = 128,
}: {
  white: string; colour: string; pal: Palette; round?: RoundLike | null; match?: MatchLike | null; total?: number;
  on: boolean; align?: 'center' | 'right' | 'left'; size?: number;
}) {
  const r = roundLabel(round);
  const m = matchLabel(match, total);
  const justify = align === 'center' ? 'center' : align === 'right' ? 'flex-end' : 'flex-start';
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: justify, fontFamily: FONT }}>
      <div
        style={{
          fontSize: size, lineHeight: 0.86, whiteSpace: 'nowrap', letterSpacing: '0.005em',
          opacity: on ? 1 : 0, transform: on ? 'none' : 'translateY(-24px) skewX(-6deg)', transition: `opacity ${WIPE_MS}ms ${EASE}, transform ${WIPE_MS}ms ${EASE}`,
        }}
      >
        <span style={{ color: '#fff', textShadow: TITLE_SHADOW, display: 'inline-block', animation: on ? `t10Letter 520ms ${EASE} both` : undefined }}>{white}&nbsp;</span>
        <span style={{ color: pal.onBlack, textShadow: TITLE_SHADOW, display: 'inline-block', animation: on ? `t10Letter 520ms ${EASE} 140ms both` : undefined }}>{colour}</span>
      </div>
      <div
        style={{
          height: 6, width: '62%', marginTop: 8, background: `linear-gradient(90deg, ${pal.block}, ${pal.accent})`,
          transformOrigin: align === 'right' ? 'right center' : align === 'left' ? 'left center' : 'center',
          transform: on ? 'scaleX(1)' : 'scaleX(0)', transition: `transform 700ms ${EASE} 260ms`,
        }}
      />
      {(r || m) && (
        <div style={{ display: 'flex', gap: 6, marginTop: 10, opacity: on ? 1 : 0, transition: `opacity ${WIPE_MS}ms ease 200ms` }}>
          {r && <span style={{ background: pal.block, color: '#fff', fontSize: 30, lineHeight: 1, padding: '6px 14px' }}>{r}</span>}
          {m && <span style={{ background: '#fff', color: '#111', fontSize: 30, lineHeight: 1, padding: '6px 14px' }}>{m}</span>}
        </div>
      )}
    </div>
  );
}

/** Player photo with the dimmed black fade over its lower part. */
export function Photo({ url, dim = 0.85, style, on = true, delay = 0, grey = false }: {
  url?: string; dim?: number; style?: React.CSSProperties; on?: boolean; delay?: number; grey?: boolean;
}) {
  return (
    <div style={{ position: 'relative', overflow: 'hidden', ...style }}>
      <img
        src={playerPhoto(url) || DEF_CHAR}
        alt=""
        decoding="async"
        onError={(e) => { (e.target as HTMLImageElement).src = DEF_CHAR; }}
        style={{
          position: 'absolute', left: 0, bottom: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top center',
          filter: grey ? 'grayscale(1) brightness(.6)' : 'none',
          opacity: on ? 1 : 0, transform: on ? 'none' : 'translateY(36px)',
          transition: `opacity ${WIPE_MS}ms ${EASE} ${delay}ms, transform ${WIPE_MS + 160}ms ${EASE} ${delay}ms`,
        }}
      />
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '55%', background: `linear-gradient(180deg, rgba(0,0,0,0), rgba(0,0,0,${dim}))`, pointerEvents: 'none' }} />
    </div>
  );
}

/** Big number + small label in the theme colour. */
export function Stat({ value, label, pal, size = 58, align = 'flex-start', on = true }: {
  value: React.ReactNode; label: string; pal: Palette; size?: number; align?: 'flex-start' | 'center' | 'flex-end'; on?: boolean;
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: align, fontFamily: FONT, opacity: on ? 1 : 0, transition: 'opacity 400ms ease' }}>
      <span style={{ fontSize: size, lineHeight: 0.92, color: '#fff', textShadow: TEXT_SHADOW, fontVariantNumeric: 'tabular-nums' }}>{value}</span>
      <span style={{ fontSize: Math.max(MIN_TEXT, Math.round(size * 0.36)), lineHeight: 1, color: pal.onBlack, letterSpacing: '0.04em' }}>{label}</span>
    </div>
  );
}

/** Team logo (switching logo ↔ flag) + tag — or, with `name`, the full team
 *  name, whose font shrinks (measured) to stop `gapRight` px short of the
 *  next column instead of running into it. */
export function TeamMark({ logo, flag, tag, name, size = 56, font = 44, color = '#fff', gapRight = 24 }: {
  logo?: string; flag?: string; tag?: string; name?: string; size?: number; font?: number; color?: string; gapRight?: number;
}) {
  const t = String(tag ?? '').toUpperCase();
  const full = String(name ?? '').trim().toUpperCase();
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, fontFamily: FONT }}>
      <TeamLogo logo={logo} flag={flag} fallback={DEF_LOGO} alt="" style={{ width: size, height: size, objectFit: 'contain', flex: 'none' }} />
      {full ? (
        <div style={{ flex: 1, minWidth: 0, overflow: 'hidden', paddingRight: gapRight }}>
          <FitText text={full} base={font} style={{ color, lineHeight: 1, textShadow: TEXT_SHADOW }} />
        </div>
      ) : t && (
        <div style={{ minWidth: 0, overflow: 'hidden' }}>
          <Squeeze style={{ fontSize: fit(t, font, 8), color, lineHeight: 1, textShadow: TEXT_SHADOW }}>{t}</Squeeze>
        </div>
      )}
    </div>
  );
}

/** A panel that opens in the three slanted steps: black slab → `bg` → content. */
export function Slab({ w, h, s, bg, children, style, offset = 10, shine = true }: {
  w: number; h: number; s: [boolean, boolean, boolean]; bg: string; children?: React.ReactNode; style?: React.CSSProperties; offset?: number;
  /** A soft light sweeping across the panel every few seconds once it is open. */
  shine?: boolean;
}) {
  return (
    <div style={{ position: 'absolute', width: w, height: h, ...style }}>
      {offset > 0 && (
        <div style={{ position: 'absolute', left: -offset, top: offset, width: w, height: h }}>
          <SlantLayer open={s[0]} w={w} h={h} style={{ background: '#000' }} />
        </div>
      )}
      <SlantLayer open={s[1]} w={w} h={h} style={{ background: bg }}>
        <SlantContent open={s[2]}>{children}</SlantContent>
        {shine && s[2] && (
          <div
            className="t10-shine"
            style={{ position: 'absolute', top: -20, bottom: -20, left: 0, width: Math.max(60, Math.round(h * 0.6)), background: 'linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,.16), rgba(255,255,255,0))', pointerEvents: 'none' }}
          />
        )}
      </SlantLayer>
    </div>
  );
}

/** Stage: the 1920×1080 canvas with the kit keyframes and a preview button below it. */
export function Stage({ children, onPreview, pal, label = '▶ PREVIEW' }: {
  children: React.ReactNode; onPreview?: () => void; pal: Palette; label?: string;
}) {
  return (
    <div style={{ position: 'relative', width: 1920, height: 1080, overflow: 'visible', fontFamily: FONT }}>
      <style>{KIT_KEYFRAMES}</style>
      <div style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>{children}</div>
      {onPreview && <PreviewButton top={20} label={label} onClick={onPreview} color={pal.block} />}
    </div>
  );
}

/* ---------------- demo data (preview without a match) ---------------- */
const DEMO_TAGS = ['RoW', 'BTR', 'LGD', 'MGLZ', '4K', 'WOL', 'NGX', 'NS', 'AUR', 'BM', 'RJC', 'VL', 'T2K', 'SLB', 'FURIA', 'DX'];
const DEMO_NAMES = ['VIPER', 'KRYPTO', 'NEXUS', 'SHADOW'];

/** A deterministic demo team list in the match-data shape. */
export function demoTeams(count = 16): any[] {
  return DEMO_TAGS.slice(0, count).map((tag, i) => ({
    _id: `demo${i}`, teamId: `demo${i}`, teamTag: tag, teamName: `${tag} ESPORTS`, teamLogo: DEF_LOGO, slot: i + 1,
    placePoints: Math.max(0, 10 - i),
    players: DEMO_NAMES.map((n, j) => ({
      _id: `demo${i}-${j}`, uId: `9${i}${j}`, playerName: `${tag} ${n}`, picUrl: '',
      killNum: Math.max(0, 6 - i - j + (j % 2) * 2), damage: Math.max(80, 900 - i * 50 - j * 120), knockouts: Math.max(0, 4 - j),
      assists: (i + j) % 4, survivalTime: 1500 - i * 40 - j * 30, heal: 300 - j * 40, headShotNum: (i + j) % 3,
      liveState: 0, bHasDied: false, health: 100, healthMax: 100, rank: i + 1,
    })),
  }));
}
