// THEME10 TOP 5 FRAGGERS — shared by off-screen/MatchFragrs (this match) and
// off-screen/OverallFrags (the round). Ranking is the shared Fragger Score
// (buildFraggerPool + computeFraggerScores, official tie-break), like every
// theme. Each card also names the player's MOST USED WEAPON from the game's
// weapon feed through the relay (useLocalWeaponDetails → mostUsedWeapon);
// the feed only covers the game on now, so the line is left out for anyone
// it has nothing on (a cloud link, a player from an earlier match).
//
//                   TOP 5 FRAGGERS  [ROUND DAY n][MATCH n / N]
//   ┌──#1 (big)──┐ ┌──#2──┐ ┌──#3──┐ ┌──#4──┐ ┌──#5──┐
//   │   photo    │ │photo │ │photo │ │photo │ │photo │
//   │ [logo] NAME│ │ NAME │ …
//   │ 8   760  3 │ │ ELIMS DAMAGE KNOCKS (overall: + AVG DAMAGE / MATCHES)
//   │ MOST USED  AUG
//   └────────────┘
// Motion: cards open on the slant one after another (#5 → #1 build-up, the
// #1 card last and biggest), photos rise, numbers count up, a light sweeps.
import React, { useMemo, useState } from 'react';
import { buildFraggerPool, computeFraggerScores, compareFraggerScore } from '../shared/hooks/fraggerScore';
import { useLocalWeaponDetails } from '../shared/hooks/useLocalWeaponDetails';
import { mostUsedWeapon } from '../shared/weapons';
import { TeamLogo } from '../shared/components/TeamLogo';
import { usePalette, type Palette } from './shell';
import {
  Title, Photo, Stage, Slab, useAfter, useSteps, useCountUp, demoTeams, num, thousands,
  FONT, MIN_TEXT, Squeeze, fit, TEXT_SHADOW, DEF_LOGO, type RoundLike, type MatchLike,
} from './kit';

export interface FraggersProps {
  tournament: { primaryColor?: string; secondaryColor?: string };
  round?: RoundLike | null;
  match?: MatchLike | null;
  /** The pool: [this match] or every match of the round. */
  pool: any[];
  matches?: unknown[];
  overall: boolean;
}

const TOP = 300;
const HERO = { w: 470, h: 690 };
const CARD = { w: 330, h: 600 };
const GAP = 22;

const Count = ({ value, on, ms = 900, format = (v: number) => String(Math.round(v)) }: { value: number; on: boolean; ms?: number; format?: (v: number) => string }) => {
  const v = useCountUp(value, on, ms);
  return <>{format(v)}</>;
};

const FraggerCard = ({ p, rank, order, run, pal, overall, weapon }: {
  p: any; rank: number; order: number; run: unknown; pal: Palette; overall: boolean; weapon: string;
}) => {
  const hero = rank === 1;
  const { w, h } = hero ? HERO : CARD;
  const s = useSteps(300 + order * 220, run);
  const numsOn = useAfter(300 + order * 220 + 900, run);
  const name = String(p.playerName ?? '').toUpperCase();
  const statFont = hero ? 70 : 52;
  const labelFont = hero ? 24 : MIN_TEXT + 1;
  const stats: { label: string; value: number; format?: (v: number) => string }[] = overall
    ? [
        { label: 'ELIMS', value: num(p.totalKills) },
        { label: 'AVG DMG', value: num(p.avgDamage), format: (v) => thousands(v) },
        { label: 'KNOCKS', value: num(p.totalKnockouts) },
      ]
    : [
        { label: 'ELIMS', value: num(p.totalKills) },
        { label: 'DAMAGE', value: num(p.totalDamage), format: (v) => thousands(v) },
        { label: 'KNOCKS', value: num(p.totalKnockouts) },
      ];
  const statsH = hero ? 120 : 98;
  const nameH = hero ? 64 : 52;
  const weaponH = weapon ? (hero ? 50 : 44) : 0;
  return (
    <div style={{ position: 'relative', width: w, height: h, flex: 'none', alignSelf: 'flex-end' }}>
      <Slab w={w} h={h} s={s} bg={`linear-gradient(180deg, ${hero ? pal.block : pal.dark} 0%, rgba(8,9,16,.95) 72%)`} style={{ left: 0, top: 0 }}>
        <div style={{ position: 'absolute', inset: 0, background: 'repeating-linear-gradient(135deg, rgba(255,255,255,.05) 0 20px, rgba(255,255,255,0) 20px 60px)' }} />
        <span style={{ position: 'absolute', left: 16, top: 10, fontFamily: FONT, fontSize: hero ? 120 : 84, lineHeight: 1, color: '#fff', fontStyle: 'italic', textShadow: '0 4px 14px rgba(0,0,0,.45)', zIndex: 2 }}>
          #{rank}
        </span>
        <TeamLogo logo={p.teamLogo} flag={p.teamFlag} fallback={DEF_LOGO} alt="" style={{ position: 'absolute', right: 14, top: 14, width: hero ? 84 : 64, height: hero ? 84 : 64, objectFit: 'contain', zIndex: 2 }} />
        <Photo
          url={p.picUrl}
          on={s[2]}
          delay={120}
          dim={0.9}
          style={{ position: 'absolute', left: 0, right: 0, top: hero ? 40 : 30, bottom: statsH + nameH + weaponH }}
        />
        {/* name bar */}
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: statsH + weaponH, height: nameH, display: 'flex', alignItems: 'center', padding: '0 16px', background: `linear-gradient(90deg, ${pal.block}, ${pal.blockEdge} 70%, rgba(0,0,0,.4))` }}>
          <div style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
            <Squeeze style={{ fontFamily: FONT, fontSize: fit(name, hero ? 46 : 36, hero ? 14 : 12), color: '#fff', lineHeight: 1, textShadow: TEXT_SHADOW }}>{name}</Squeeze>
          </div>
        </div>
        {/* stats */}
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: weaponH, height: statsH, display: 'flex', alignItems: 'center', background: 'rgba(6,7,12,.92)' }}>
          {stats.map((st, i) => (
            <React.Fragment key={st.label}>
              {i > 0 && <div style={{ width: 2, alignSelf: 'stretch', margin: '16px 0', background: 'rgba(255,255,255,.2)', transform: 'skewX(-12deg)' }} />}
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, fontFamily: FONT }}>
                <span style={{ fontSize: statFont, lineHeight: 0.9, color: '#fff', fontVariantNumeric: 'tabular-nums', textShadow: TEXT_SHADOW }}>
                  <Count value={st.value} on={numsOn} format={st.format} />
                </span>
                <span style={{ fontSize: labelFont, lineHeight: 1, color: pal.onBlack, letterSpacing: '0.05em' }}>{st.label}</span>
              </div>
            </React.Fragment>
          ))}
        </div>
        {/* most used weapon */}
        {weapon && (
          <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: weaponH, display: 'flex', alignItems: 'center', gap: 12, padding: '0 16px', background: '#fff', fontFamily: FONT, lineHeight: 1 }}>
            <span style={{ fontSize: MIN_TEXT + 1, color: '#333', letterSpacing: '0.04em', borderBottom: `3px solid ${pal.block}`, paddingBottom: 2 }}>MOST USED WEAPON</span>
            <span style={{ marginLeft: 'auto', fontSize: hero ? 40 : 32, color: '#111' }}>{weapon}</span>
          </div>
        )}
      </Slab>
    </div>
  );
};

export default function Fraggers({ tournament, round, match, pool, matches, overall }: FraggersProps) {
  const pal = usePalette(tournament?.primaryColor, tournament?.secondaryColor);
  const [run, setRun] = useState(0);
  const [demo, setDemo] = useState(false);

  const real = useMemo(() => {
    const md = (pool || []).filter((m) => m?.teams?.length);
    if (!md.length) return [];
    return computeFraggerScores(buildFraggerPool(md as any)).sort(compareFraggerScore).slice(0, 5)
      .map((p: any) => ({ ...(p.latestPlayerRaw || {}), ...p }));
  }, [pool]);
  const demoList = useMemo(
    () => computeFraggerScores(buildFraggerPool([{ teams: demoTeams(8) }] as any)).sort(compareFraggerScore).slice(0, 5),
    []
  );
  const list: any[] = real.length ? real : demo ? demoList : [];
  const details = useLocalWeaponDetails(real.length > 0);
  const DEMO_WEAPONS = ['AUG', 'M416', 'BERYL M762', 'UMP45', 'AKM'];

  const key = `${run}-${list.map((p) => p.key).join(',')}`;
  const head = useAfter(80, key);

  // visual order: 2 4 1 3 5 would hide #1 in the middle of a flat row; the
  // reference reads left to right, #1 first and biggest
  return (
    <Stage pal={pal} onPreview={() => { if (!real.length) setDemo(true); setRun((r) => r + 1); }}>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 50, display: 'flex', justifyContent: 'center' }}>
        <Title white={overall ? 'TOP 5' : 'MATCH TOP'} colour="FRAGGERS" pal={pal} round={round} match={overall ? null : match} total={matches?.length} on={head} size={120} />
      </div>
      {list.length > 0 && (
        <div style={{ position: 'absolute', left: 0, right: 0, top: TOP, bottom: 40, display: 'flex', justifyContent: 'center', alignItems: 'flex-end', gap: GAP }}>
          {list.map((p, i) => (
            <FraggerCard
              key={`${key}-${p.key}`}
              p={p}
              rank={i + 1}
              order={list.length - 1 - i}
              run={key}
              pal={pal}
              overall={overall}
              weapon={real.length ? mostUsedWeapon(details, p.uId) : DEMO_WEAPONS[i]}
            />
          ))}
        </div>
      )}
    </Stage>
  );
}
