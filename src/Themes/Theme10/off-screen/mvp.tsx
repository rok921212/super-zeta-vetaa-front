// THEME10 MVP — the match MVP, big.
// NOTE: PublicThemeRenderer owns the single socket. The MVP is the shared
// fragger score's #1 for this match (buildFraggerPool + computeFraggerScores);
// the most used weapon comes from the game's weapon feed through the relay
// (useLocalWeaponDetails → shared/weapons.ts mostUsedWeapon). No feed (preview,
// cloud link) → the weapon line is hidden.
//
//   ░ M V P ░ (huge letters drifting in the background, theme colour outline)
//   [team logo, big and faded]          ███ player photo ███ ▌theme-colour
//   8      760     21:58     1          ███   (big)      ███ ▌ slab
//   ELIMS  DAMAGE  SURV.TIME ASSISTS                         PLAYER NAME
//   MOST USED WEAPON  AUG                       [ROUND DAY n][MATCH n / N]
import React, { useMemo, useState } from 'react';
import { buildFraggerPool, computeFraggerScores, compareFraggerScore } from '../../shared/hooks/fraggerScore';
import { useLocalWeaponDetails } from '../../shared/hooks/useLocalWeaponDetails';
import { mostUsedWeapon } from '../../shared/weapons';
import { TeamLogo } from '../../shared/components/TeamLogo';
import { usePalette } from '../shell';
import {
  Backdrop, Photo, Stage, useAfter, useCountUp, demoTeams, mmss, num, roundLabel, matchLabel,
  FONT, Squeeze, fit, TEXT_SHADOW, EASE, DEF_LOGO, type RoundLike, type MatchLike,
} from '../kit';

interface Props {
  tournament: { primaryColor?: string; secondaryColor?: string };
  round?: RoundLike | null;
  match?: MatchLike | null;
  matchData?: { _id?: string; teams?: any[] } | null;
  matches?: unknown[];
}

const KEYFRAMES = `
@keyframes t10MvpIn { from { opacity: 0; transform: translateX(-120px) skewX(-12deg) } to { opacity: 1; transform: none } }
@keyframes t10MvpDrift { from { transform: translateX(0) } to { transform: translateX(-80px) } }
`;

const StatCol = ({ value, label, pal, on, delay }: { value: string; label: string; pal: ReturnType<typeof usePalette>; on: boolean; delay: number }) => (
  <div
    style={{
      display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 8,
      opacity: on ? 1 : 0, transform: on ? 'none' : 'translateY(24px)', transition: `opacity 500ms ${EASE} ${delay}ms, transform 500ms ${EASE} ${delay}ms`,
    }}
  >
    <span style={{ fontSize: 112, lineHeight: 0.85, color: '#fff', textShadow: TEXT_SHADOW, fontVariantNumeric: 'tabular-nums' }}>{value}</span>
    <span style={{ fontSize: 26, lineHeight: 1, color: '#fff', background: pal.block, padding: '5px 14px', letterSpacing: '0.05em' }}>{label}</span>
  </div>
);

const Mvp: React.FC<Props> = ({ tournament, round, match, matchData, matches }) => {
  const pal = usePalette(tournament?.primaryColor, tournament?.secondaryColor);
  const [run, setRun] = useState(0);
  const [demo, setDemo] = useState(false);

  const real = useMemo(() => {
    if (!matchData?.teams?.length) return null;
    const top: any = computeFraggerScores(buildFraggerPool([matchData] as any)).sort(compareFraggerScore)[0];
    return top ? { ...(top.latestPlayerRaw || {}), ...top } : null;
  }, [matchData]);
  const demoP = useMemo(() => {
    const t = demoTeams(1)[0];
    return { ...t.players[0], teamTag: t.teamTag, teamLogo: t.teamLogo, totalKills: 8, totalDamage: 760, totalAssists: 1, survivalTime: 1318 };
  }, []);
  const p: any = real ?? (demo ? demoP : null);

  // Alive players read survivalTime 0 until they die: use the match's longest as the floor.
  const matchSurvival = useMemo(() => {
    let max = 0;
    matchData?.teams?.forEach((t: any) => t.players?.forEach((pl: any) => { max = Math.max(max, num(pl.survivalTime)); }));
    return max;
  }, [matchData]);

  const details = useLocalWeaponDetails(true);
  const weapon = real ? mostUsedWeapon(details, real.uId) : demo ? 'AUG' : '';

  const key = `${run}-${p?.key ?? p?._id ?? ''}`;
  const bg = useAfter(60, key);
  const slab = useAfter(300, key);
  const photo = useAfter(650, key);
  const stats = useAfter(1000, key);
  const name = useAfter(1250, key);

  const elims = useCountUp(num(p?.totalKills ?? p?.killNum), stats, 900);
  const damage = useCountUp(num(p?.totalDamage ?? p?.damage), stats, 1100);
  const surv = Math.max(num(p?.survivalTime), real && num(p?.survivalTime) === 0 ? matchSurvival : 0);
  const playerName = String(p?.playerName ?? '');
  const r = roundLabel(round);
  const m = matchLabel(match, matches?.length);

  return (
    <Stage pal={pal} onPreview={() => { if (!real) setDemo(true); setRun((x) => x + 1); }}>
      <style>{KEYFRAMES}</style>
      <Backdrop pal={pal} on={bg} />
      {p && (
        <div key={key} style={{ position: 'absolute', inset: 0, fontFamily: FONT }}>
          {/* huge MVP letters drifting behind everything */}
          <div
            style={{
              position: 'absolute', left: 40, top: 70, fontSize: 620, lineHeight: 0.8, letterSpacing: '-0.02em',
              color: 'transparent', WebkitTextStroke: `4px ${pal.block}`, opacity: bg ? 0.38 : 0,
              animation: 't10MvpIn 900ms cubic-bezier(.2,.8,.2,1) both, t10MvpDrift 14s linear 900ms infinite alternate', whiteSpace: 'nowrap',
            }}
          >
            MVP
          </div>
          {/* the team logo, big and faded */}
          <div style={{ position: 'absolute', left: 130, top: 120, width: 560, height: 560, opacity: bg ? 0.22 : 0, transition: 'opacity 900ms ease', filter: 'grayscale(.3)' }}>
            <TeamLogo logo={p.teamLogo} flag={p.teamFlag} fallback={DEF_LOGO} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
          </div>

          {/* theme-colour slab on the right */}
          <div
            style={{
              position: 'absolute', right: 0, top: 0, width: 760, height: 1080, background: `linear-gradient(160deg, ${pal.block}, ${pal.dark})`,
              clipPath: slab ? 'polygon(38% 0, 100% 0, 100% 100%, 0 100%)' : 'polygon(100% 0, 100% 0, 100% 100%, 100% 100%)',
              transition: `clip-path 700ms ${EASE}`,
            }}
          />
          <div
            style={{
              position: 'absolute', right: 0, top: 0, width: 360, height: 1080, background: '#000', opacity: 0.35,
              clipPath: slab ? 'polygon(55% 0, 100% 0, 100% 100%, 0 100%)' : 'polygon(100% 0, 100% 0, 100% 100%, 100% 100%)',
              transition: `clip-path 700ms ${EASE} 150ms`,
            }}
          />

          {/* the player, big */}
          <Photo url={p.picUrl} on={photo} dim={0.75} style={{ position: 'absolute', left: 820, bottom: 0, width: 720, height: 1000 }} />

          {/* stats */}
          <div style={{ position: 'absolute', left: 110, top: 640, display: 'flex', gap: 56, alignItems: 'flex-end' }}>
            <StatCol pal={pal} on={stats} delay={0} value={String(Math.round(elims))} label="ELIMS" />
            <StatCol pal={pal} on={stats} delay={90} value={Math.round(damage).toLocaleString('en-US')} label="DAMAGE" />
            <StatCol pal={pal} on={stats} delay={180} value={mmss(surv)} label="SURV.TIME" />
            <StatCol pal={pal} on={stats} delay={270} value={String(num(p.totalAssists ?? p.assists))} label="ASSISTS" />
          </div>
          {weapon && (
            <div style={{ position: 'absolute', left: 110, top: 880, display: 'flex', alignItems: 'baseline', gap: 18, opacity: stats ? 1 : 0, transition: 'opacity 500ms ease 400ms' }}>
              <span style={{ fontSize: 34, color: '#fff', borderBottom: `4px solid ${pal.block}`, letterSpacing: '0.05em' }}>MOST USED WEAPON</span>
              <span style={{ fontSize: 92, lineHeight: 0.9, color: '#fff', textShadow: TEXT_SHADOW }}>{weapon}</span>
            </div>
          )}

          {/* name + tags */}
          <div
            style={{
              position: 'absolute', right: 70, top: 760, width: 680, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 14,
              opacity: name ? 1 : 0, transform: name ? 'none' : 'translateX(60px)', transition: `opacity 600ms ${EASE}, transform 600ms ${EASE}`,
            }}
          >
            <div style={{ width: '100%', display: 'flex', justifyContent: 'flex-end', overflow: 'hidden' }}>
              <Squeeze origin="right" style={{ fontSize: fit(playerName, 120, 10), color: '#fff', lineHeight: 0.9, textShadow: TEXT_SHADOW }}>{playerName}</Squeeze>
            </div>
            {(r || m) && (
              <div style={{ display: 'flex', gap: 6 }}>
                {r && <span style={{ background: '#000', color: '#fff', fontSize: 34, padding: '6px 16px' }}>{r}</span>}
                {m && <span style={{ background: '#fff', color: pal.onWhite, fontSize: 34, padding: '6px 16px' }}>{m}</span>}
              </div>
            )}
          </div>
        </div>
      )}
    </Stage>
  );
};

export default Mvp;
