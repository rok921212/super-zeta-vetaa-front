// THEME10 HIGHLIGHT SCHEDULE — one strip along the bottom (reference: the
// "09:07 NEXT MATCH | MVP | MVP | MVP | ERANGEL MATCH 4 | MIRAMAR …" bar).
// NOTE: PublicThemeRenderer owns the single socket; matches / matchDatas come
// as props. matchDatas are paired to matches by matchId (position only for
// entries without one), the picks are DisplayHud's schedule selection.
//
//   [ 09:07     ][ MVP  (photo) ][ MVP …][ ERANGEL  ][ MIRAMAR ]
//   [ NEXT MATCH][ TAG  NAME    ][      ][ MATCH 4  ][ MATCH 5 ]
//
// Played match cards follow DisplayHud's HIGHLIGHT switch:
//   MVP    the match MVP (shared fragger score #1): photo, name, kills
//   STATS  the WWCD team: logo, tag, kills + place, total points
// The countdown runs to the next match's scheduled time (match.time); without
// a readable time it shows that text. Motion: tiles open in the theme's
// slanted steps one after another, the photo rises, a light sweeps across the
// next match now and then. W×H boxes under the canvas set the strip's real
// size (shared fillGrid — the tiles stretch, they don't zoom).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { computeMatchStandings, isMatchPlayed } from '../../shared/hooks/officialStandings';
import { buildFraggerPool, computeFraggerScores, compareFraggerScore } from '../../shared/hooks/fraggerScore';
import { useHighlightMode } from '../../shared/hooks/logoFlagSwitch';
import { useScheduleBoxSize, fillGrid, fillGridStyle, FillCell, FloatingScheduleControls, type FillFit } from '../../shared/scheduleBox';
import { TeamLogo } from '../../shared/components/TeamLogo';
import { playerPhoto } from '../../shared/playerPhoto.ts';
import { usePalette, type Palette } from '../shell';
import {
  Stage, Slab, useSteps, useAfter, demoTeams, num, FONT, MIN_TEXT, Squeeze, fit, TEXT_SHADOW, EASE, DEF_CHAR, DEF_LOGO,
} from '../kit';

interface Match { _id: string; matchNo?: number; _matchNo?: number; map?: string; time?: string; matchName?: string }
interface Props {
  tournament: { primaryColor?: string; secondaryColor?: string };
  round?: { roundName?: string } | null;
  matches?: Match[];
  matchDatas?: any[];
  selectedScheduleMatches?: string[];
}

const TILE_W = 270;
const TILE_H = 220;
const GAP = 8;
const LEFT = 40;
const BOTTOM = 40;
const STEP = 140; // ms between tiles opening

const MAPS: Record<string, string> = {
  erangel: '/theme4assets/eragnel.png',
  miramar: '/theme4assets/mirmar.png',
  sanhok: '/theme4assets/sanhok.png',
  rondo: '/theme4assets/rondo.png',
  bermuda: 'https://res.cloudinary.com/dqckienxj/image/upload/f_auto,q_auto/v1761360885/bermuda_axt2w0.jpg',
  alpine: 'https://res.cloudinary.com/dqckienxj/image/upload/f_auto,q_auto/v1761361515/alpine_wfchbf.jpg',
  nexterra: 'https://res.cloudinary.com/dqckienxj/image/upload/f_auto,q_auto/v1761361420/nexterra_v0ivox.jpg',
  purgatory: 'https://res.cloudinary.com/dqckienxj/image/upload/f_auto,q_auto/v1761361420/purgatory1_frijhy.jpg',
  kalahari: 'https://res.cloudinary.com/dqckienxj/image/upload/f_auto,q_auto/v1761361420/kalahari_jrhc4o.jpg',
};
const mapImage = (m?: string) => MAPS[String(m ?? '').toLowerCase()] || '';
const matchNo = (m: Match, i: number) => num(m.matchNo ?? m._matchNo) || i + 1;

const KEYFRAMES = `
@keyframes t10HsSweep { 0%, 70% { transform: translateX(-160%) skewX(-45deg) } 100% { transform: translateX(420%) skewX(-45deg) } }
@keyframes t10HsPulse { 0%, 100% { box-shadow: inset 0 0 0 3px var(--hs-edge), 0 0 0 rgba(0,0,0,0) } 50% { box-shadow: inset 0 0 0 3px var(--hs-edge), 0 0 26px var(--hs-edge) } }
@keyframes t10HsMvp { from { transform: translateX(-40px); opacity: 0 } to { transform: none; opacity: .95 } }
@keyframes t10HsTick { from { transform: translateY(-40%); opacity: .2 } to { transform: none; opacity: 1 } }
`;

/* ---------------- countdown ---------------- */
/** Next occurrence of "19:30" / "7:30 PM" / "7 PM" from now (ms), or null. */
export function parseMatchTime(text: string | undefined, now = new Date()): number | null {
  const m = String(text ?? '').trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  const ap = m[3]?.toLowerCase();
  if (ap === 'pm' && h < 12) h += 12;
  if (ap === 'am' && h === 12) h = 0;
  if (h > 23 || min > 59) return null;
  const t = new Date(now);
  t.setHours(h, min, 0, 0);
  // a time more than 6 h in the past means tomorrow's slot
  if (t.getTime() < now.getTime() - 6 * 3600_000) t.setDate(t.getDate() + 1);
  return t.getTime();
}

const clock = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
};

function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return undefined;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

/* ---------------- a tile ---------------- */
const Tile = ({ order, run, pal, w, h, bg, children, glow }: {
  order: number; run: unknown; pal: Palette; w: number; h: number; bg: string; children: React.ReactNode; glow?: boolean;
}) => {
  const s = useSteps(120 + order * STEP, run);
  return (
    <div style={{ position: 'relative', width: w, height: h }}>
      <Slab w={w} h={h} s={s} bg={bg} offset={6} style={{ left: 0, top: 0 }}>
        <div
          style={{
            position: 'absolute', inset: 0, overflow: 'hidden', fontFamily: FONT, lineHeight: 1,
            ['--hs-edge' as any]: pal.onBlack, animation: glow ? 't10HsPulse 2.4s ease-in-out infinite' : undefined,
          }}
        >
          {children}
          {glow && (
            <div style={{ position: 'absolute', top: -30, bottom: -30, left: 0, width: 80, background: 'linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,.35), rgba(255,255,255,0))', animation: 't10HsSweep 4.5s ease-in-out infinite' }} />
          )}
        </div>
      </Slab>
    </div>
  );
};

const NextTile = ({ next, pal, run, w, h }: { next: Match | null; pal: Palette; run: unknown; w: number; h: number }) => {
  const target = parseMatchTime(next?.time);
  const now = useNow(target != null);
  const big = target != null ? clock(target - now) : next?.time ? String(next.time).toUpperCase() : next ? 'SOON' : 'DONE';
  return (
    <Tile order={0} run={run} pal={pal} w={w} h={h} bg={`linear-gradient(135deg, ${pal.block} 0%, ${pal.accent} 130%)`}>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, padding: '0 14px' }}>
        <div style={{ width: '100%', overflow: 'hidden', display: 'flex', justifyContent: 'center' }}>
          <Squeeze origin="center" style={{ fontSize: fit(big, Math.round(h * 0.42), 5), color: '#fff', textShadow: TEXT_SHADOW, fontVariantNumeric: 'tabular-nums' }}>
            <span key={big} style={{ display: 'inline-block', animation: target != null ? 't10HsTick 300ms ease' : undefined }}>{big}</span>
          </Squeeze>
        </div>
        <span style={{ fontSize: Math.max(MIN_TEXT + 4, Math.round(h * 0.15)), color: '#fff', letterSpacing: '0.05em' }}>
          {next ? 'NEXT MATCH' : 'ALL MATCHES PLAYED'}
        </span>
      </div>
    </Tile>
  );
};

const MvpTile = ({ order, run, pal, w, h, mvp, no }: { order: number; run: unknown; pal: Palette; w: number; h: number; mvp: any; no: number }) => {
  const photoOn = useAfter(120 + order * STEP + 700, run);
  const name = `${String(mvp.teamTag ?? '').toUpperCase()} ${mvp.playerName ?? ''}`.trim();
  return (
    <Tile order={order} run={run} pal={pal} w={w} h={h} bg={`linear-gradient(160deg, ${pal.accent} -20%, ${pal.block} 55%, ${pal.dark} 100%)`}>
      <span style={{ position: 'absolute', left: 12, top: 8, fontSize: Math.round(h * 0.4), color: '#fff', fontStyle: 'italic', letterSpacing: '-0.02em', textShadow: '0 4px 12px rgba(0,0,0,.35)', animation: 't10HsMvp 600ms ease both', animationDelay: `${order * STEP + 500}ms` }}>
        MVP
      </span>
      <TeamLogo logo={mvp.teamLogo} flag={mvp.teamFlag} fallback={DEF_LOGO} alt="" style={{ position: 'absolute', left: 12, bottom: Math.round(h * 0.2) + 6, width: Math.round(h * 0.2), height: Math.round(h * 0.2), objectFit: 'contain', opacity: 0.9 }} />
      <img
        src={playerPhoto(mvp.picUrl) || DEF_CHAR}
        alt=""
        decoding="async"
        onError={(e) => { (e.target as HTMLImageElement).src = DEF_CHAR; }}
        style={{
          position: 'absolute', right: -6, bottom: Math.round(h * 0.18), height: Math.round(h * 0.86), width: Math.round(w * 0.62), objectFit: 'cover', objectPosition: 'top',
          opacity: photoOn ? 1 : 0, transform: photoOn ? 'none' : 'translateY(30px)', transition: `opacity 500ms ${EASE}, transform 600ms ${EASE}`,
          filter: 'drop-shadow(0 6px 10px rgba(0,0,0,.45))',
        }}
      />
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: Math.round(h * 0.2), display: 'flex', alignItems: 'center', gap: 8, padding: '0 10px', background: 'linear-gradient(90deg, rgba(0,0,0,.85), rgba(0,0,0,.55))' }}>
        <div style={{ flex: 1, minWidth: 0, overflow: 'hidden', display: 'flex', justifyContent: 'center' }}>
          <Squeeze origin="center" style={{ fontSize: fit(name, Math.max(MIN_TEXT + 2, Math.round(h * 0.13)), 14), color: '#fff' }}>{name}</Squeeze>
        </div>
        <span style={{ fontSize: Math.max(MIN_TEXT, Math.round(h * 0.1)), color: pal.onBlack, flex: 'none' }}>M{no}</span>
      </div>
    </Tile>
  );
};

const WwcdTile = ({ order, run, pal, w, h, team, no }: { order: number; run: unknown; pal: Palette; w: number; h: number; team: any; no: number }) => {
  const tag = String(team.teamTag || team.teamName || '').toUpperCase();
  return (
    <Tile order={order} run={run} pal={pal} w={w} h={h} bg={`linear-gradient(160deg, ${pal.block} 0%, ${pal.dark} 100%)`}>
      <div style={{ position: 'absolute', inset: 0, background: 'repeating-linear-gradient(135deg, rgba(255,255,255,.06) 0 18px, rgba(255,255,255,0) 18px 52px)' }} />
      <span style={{ position: 'absolute', left: 10, top: 10, fontSize: Math.max(MIN_TEXT, Math.round(h * 0.11)), color: '#111', background: '#fff', padding: '4px 10px' }}>WWCD · M{no}</span>
      <TeamLogo logo={team.teamLogo} flag={team.teamFlag} fallback={DEF_LOGO} alt="" style={{ position: 'absolute', left: 12, top: Math.round(h * 0.24), width: Math.round(h * 0.46), height: Math.round(h * 0.46), objectFit: 'contain', filter: 'drop-shadow(0 6px 10px rgba(0,0,0,.45))' }} />
      <div style={{ position: 'absolute', right: 14, top: Math.round(h * 0.22), display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
        <span style={{ fontSize: Math.round(h * 0.36), color: '#fff', textShadow: TEXT_SHADOW, fontVariantNumeric: 'tabular-nums' }}>{num(team.total)}</span>
        <span style={{ fontSize: Math.max(MIN_TEXT, Math.round(h * 0.11)), color: pal.onBlack }}>PTS</span>
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: Math.round(h * 0.2), display: 'flex', alignItems: 'center', gap: 8, padding: '0 10px', background: 'rgba(0,0,0,.7)' }}>
        <div style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
          <Squeeze style={{ fontSize: fit(tag, Math.max(MIN_TEXT + 2, Math.round(h * 0.14)), 8), color: '#fff' }}>{tag}</Squeeze>
        </div>
        <span style={{ fontSize: Math.max(MIN_TEXT, Math.round(h * 0.1)), color: '#fff', opacity: 0.85, flex: 'none' }}>
          {num(team.totalKills)} ELIMS · {num(team.placePoints)} PL
        </span>
      </div>
    </Tile>
  );
};

const MapTile = ({ order, run, pal, w, h, m, no, isNext }: { order: number; run: unknown; pal: Palette; w: number; h: number; m: Match; no: number; isNext: boolean }) => {
  const img = mapImage(m.map);
  const map = String(m.map || 'TBD').toUpperCase();
  return (
    <Tile order={order} run={run} pal={pal} w={w} h={h} bg="#0b0d16" glow={isNext}>
      {img && <img src={img} alt="" decoding="async" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', filter: isNext ? 'none' : 'saturate(.8)' }} />}
      <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(180deg, ${isNext ? pal.block : 'rgba(0,0,0,.75)'} 0%, rgba(0,0,0,.15) 55%, rgba(0,0,0,.55) 100%)`, opacity: 0.85 }} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: 12, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: '0 10px' }}>
        <div style={{ width: '100%', overflow: 'hidden', display: 'flex', justifyContent: 'center' }}>
          <Squeeze origin="center" style={{ fontSize: fit(map, Math.round(h * 0.3), 8), color: '#fff', textShadow: '0 3px 8px rgba(0,0,0,.6)' }}>{map}</Squeeze>
        </div>
        <span style={{ fontSize: Math.max(MIN_TEXT + 2, Math.round(h * 0.15)), color: '#fff', textShadow: '0 2px 6px rgba(0,0,0,.6)' }}>MATCH {no}</span>
      </div>
      {m.time && (
        <span style={{ position: 'absolute', left: 10, bottom: 10, fontSize: Math.max(MIN_TEXT, Math.round(h * 0.1)), color: '#111', background: '#fff', padding: '4px 10px' }}>
          {String(m.time).toUpperCase()}
        </span>
      )}
    </Tile>
  );
};

/* ---------------- the strip ---------------- */
const HighlightSchedule: React.FC<Props> = ({ tournament, matches: propMatches, matchDatas: propDatas, selectedScheduleMatches }) => {
  const pal = usePalette(tournament?.primaryColor, tournament?.secondaryColor);
  const mode = useHighlightMode();
  const box = useScheduleBoxSize();
  const canvasRef = useRef<HTMLDivElement>(null);
  const [run, setRun] = useState(0);
  const [demo, setDemo] = useState(false);

  const real = useMemo(() => {
    const datas = propDatas || [];
    const byId = new Map(datas.filter((d) => d?.matchId != null).map((d) => [String(d.matchId), d]));
    const merged = (propMatches || []).map((m, i) => ({ m, md: byId.get(String(m._id)) ?? (datas[i]?.matchId == null ? datas[i] : undefined) }));
    const picked = selectedScheduleMatches?.length ? merged.filter((x) => selectedScheduleMatches.includes(String(x.m._id))) : merged;
    return picked.sort((a, b) => matchNo(a.m, 0) - matchNo(b.m, 0));
  }, [propMatches, propDatas, selectedScheduleMatches]);

  const demoList = useMemo(() => {
    const maps = ['Erangel', 'Miramar', 'Sanhok', 'Erangel', 'Miramar', 'Rondo'];
    return maps.map((map, i) => ({
      m: { _id: `demo${i}`, matchNo: i + 1, map, time: i === 3 ? '' : undefined } as Match,
      md: i < 3 ? { teams: demoTeams(16).map((t, k) => ({ ...t, placePoints: k === i ? 10 : t.placePoints - (k === 0 ? 0 : 1) })) } : undefined,
    }));
  }, []);

  const list = real.length ? real : demo ? demoList : [];

  const cards = useMemo(() => list.map(({ m, md }, i) => {
    const played = !!md && (md.teams?.length ?? 0) > 0 && (demo && !real.length ? true : isMatchPlayed(md));
    if (!played) return { m, no: matchNo(m, i), played: false as const };
    const wwcd = computeMatchStandings({ teams: md.teams }).find((t: any) => t.wwcd) ?? computeMatchStandings({ teams: md.teams })[0];
    const top: any = computeFraggerScores(buildFraggerPool([md] as any)).sort(compareFraggerScore)[0];
    const mvp = top ? { ...(top.latestPlayerRaw || {}), ...top } : null;
    return { m, no: matchNo(m, i), played: true as const, wwcd, mvp };
  }), [list, demo, real.length]);

  const nextIdx = cards.findIndex((c) => !c.played);
  const next = nextIdx >= 0 ? cards[nextIdx].m : null;
  const count = cards.length + 1; // + the countdown tile
  const fitBox: FillFit | null = box && cards.length ? fillGrid(count, TILE_W, TILE_H, GAP, box, 'horizontal') : null;
  const w = fitBox ? fitBox.innerW : TILE_W;
  const h = fitBox ? fitBox.innerH : TILE_H;
  // no box: one row along the bottom, shrunk as a whole if it is wider than the canvas
  const rowW = count * TILE_W + (count - 1) * GAP;
  const scale = Math.min(1, (1920 - LEFT * 2) / rowW);
  const runKey = `${run}-${mode}`;

  const tiles = [
    <NextTile key="next" next={next} pal={pal} run={runKey} w={w} h={h} />,
    ...cards.map((c, i) => {
      const order = i + 1;
      if (!c.played) return <MapTile key={c.m._id} order={order} run={runKey} pal={pal} w={w} h={h} m={c.m} no={c.no} isNext={i === nextIdx} />;
      if (mode === 'stats' || !c.mvp) return <WwcdTile key={c.m._id} order={order} run={runKey} pal={pal} w={w} h={h} team={c.wwcd} no={c.no} />;
      return <MvpTile key={c.m._id} order={order} run={runKey} pal={pal} w={w} h={h} mvp={c.mvp} no={c.no} />;
    }),
  ];

  return (
    <div ref={canvasRef} style={{ position: 'relative', width: 1920, height: 1080 }}>
      <Stage pal={pal} label="▶ PREVIEW SCHEDULE" onPreview={() => { if (!real.length) setDemo(true); setRun((r) => r + 1); }}>
        <style>{KEYFRAMES}</style>
        {cards.length > 0 && (
          fitBox ? (
            <div style={{ position: 'absolute', left: LEFT, bottom: BOTTOM, ...fillGridStyle(fitBox, 'horizontal') }}>
              {tiles.map((t) => <FillCell key={t.key as string} fit={fitBox}>{t}</FillCell>)}
            </div>
          ) : (
            <div style={{ position: 'absolute', left: LEFT, bottom: BOTTOM, display: 'flex', gap: GAP, transform: `scale(${scale})`, transformOrigin: 'bottom left' }}>
              {tiles}
            </div>
          )
        )}
        {!cards.length && (
          <span style={{ position: 'absolute', left: LEFT, bottom: BOTTOM, fontSize: 28, color: '#fff' }}>No matches scheduled</span>
        )}
      </Stage>
      <FloatingScheduleControls anchorRef={canvasRef} primary={pal.block} />
    </div>
  );
};

export default HighlightSchedule;
