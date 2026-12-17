// THEME12 MATCH MVP (PMGC style, ref 08_match_mvp.jpg).
// Data pipeline as in Theme9/11: top fragger by the single-match Fragger
// Score, alive-MVP survival floor, weapon-detail feed from the local relay
// (most used weapon), demo numbers off an overlay route.
//
//   [team logo, huge, faded]        (player cut-out)      ▐ M ▌  ← giant tilted
//                                                          ▐ V ▌     accent letters
//   6       1,008     22:49     1                          ▐ P ▌
//   ELIMS   DAMAGE    SURV.TIME ASSISTS                [logo] TAG NAME
//   MOST USED WEAPON  AUG                          [ROUND DAY │ MATCH n/N]
//
// Manual event (round API off): KILLS · TEAM KILLS · KILL SHARE · PLACE PTS.
import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { buildFraggerPool, computeFraggerScores, compareFraggerScore } from '../../shared/hooks/fraggerScore';
import { PlayerWeaponDetailEntry, formatDuration } from '../../shared/hooks/Weapondetailstats ';
import { useLocalWeaponDetails } from '../../shared/hooks/useLocalWeaponDetails';
import { mostUsedWeapon } from '../../shared/weapons';
import { TeamLogo } from '../../shared/components/TeamLogo';
import { isPlayerDead } from '../../shared/hooks/unsortteams';
import { manualMode, teamKills, WHITE, FONT_HEAD, hexA, mix } from '../kit';
import { Stage, ContextPill, Photo, NoData, usePal, useAfter, useCountUp, EASE } from '../screen';

interface Props {
  tournament: { primaryColor?: string; secondaryColor?: string; torLogo?: string };
  round?: any;
  match?: any;
  matchData?: { _id?: string; teams?: any[] } | null;
  matches?: unknown[];
  weaponDetails?: PlayerWeaponDetailEntry[];
}

const DEMO_PLAYER = { _id: 'demo', playerName: 'LOST', teamTag: 'S2G', teamLogo: '/def_logo.png', killNum: 6, numericDamage: 1008, survivalTime: 1369, assists: 1, picUrl: '' };

const Stat: React.FC<{ value: number | string; label: string; on: boolean; delay: number }> = ({ value, label, on, delay }) => {
  const isNum = typeof value === 'number';
  const v = useCountUp(isNum ? (value as number) : 0, on, 900);
  return (
    <motion.div initial={{ opacity: 0, y: 24 }} animate={on ? { opacity: 1, y: 0 } : {}} transition={{ duration: 0.5, ease: EASE, delay }} style={{ minWidth: 150 }}>
      <div style={{ fontFamily: FONT_HEAD, fontWeight: 800, fontSize: 96, lineHeight: 0.85, fontVariantNumeric: 'tabular-nums' }}>{isNum ? Math.round(v).toLocaleString('en-US') : value}</div>
      <div style={{ fontFamily: FONT_HEAD, fontWeight: 700, fontSize: 22, letterSpacing: '0.08em', marginTop: 8, color: 'rgba(255,255,255,.85)' }}>{label}</div>
    </motion.div>
  );
};

const Mvp: React.FC<Props> = ({ tournament, round, match, matchData, matches, weaponDetails }) => {
  const pal = usePal(tournament);
  const manual = manualMode(round);
  const [run, setRun] = useState(0);
  const [preview, setPreview] = useState(false);

  const top = useMemo(() => {
    if (!matchData?.teams) return null;
    const scored = computeFraggerScores(buildFraggerPool([matchData] as any)).sort(compareFraggerScore);
    const p: any = scored[0];
    return p ? { ...(p.latestPlayerRaw as any), ...p, killNum: p.totalKills, numericDamage: p.totalDamage } : null;
  }, [matchData]);
  const player: any = top ?? (preview ? DEMO_PLAYER : null);

  const matchSurvival = useMemo(() => {
    let max = 0;
    matchData?.teams?.forEach((t: any) => t.players?.forEach((p: any) => { max = Math.max(max, Number(p.survivalTime) || 0); }));
    return max;
  }, [matchData]);

  const localDetails = useLocalWeaponDetails(!weaponDetails && !manual);
  const details = weaponDetails ?? localDetails;
  const weapon = useMemo(() => (top && details?.length ? mostUsedWeapon(details as any, top.uId ?? top._id) : ''), [details, top]);

  const team = useMemo(() => {
    if (!player || !top) return null;
    return (matchData?.teams || []).find((x: any) => (player.teamId && String(x.teamId) === String(player.teamId)) || x.teamTag === player.teamTag) || null;
  }, [player, top, matchData]);

  const playKey = `${run}-${player?.uId ?? player?._id ?? ''}`;
  const on = useAfter(150, playKey);
  const nums = useAfter(900, playKey);

  const cells = useMemo(() => {
    if (!player) return [];
    if (manual) {
      const tk = team ? teamKills(team) : 0;
      return [
        { label: 'KILLS', value: Number(player.killNum) || 0 },
        { label: 'TEAM KILLS', value: tk },
        { label: 'KILL SHARE', value: `${tk > 0 ? Math.round(((Number(player.killNum) || 0) / tk) * 100) : 0}%` },
        { label: 'PLACE PTS', value: Number(team?.placePoints) || 0 },
      ];
    }
    const alive = !isPlayerDead(player);
    const own = Number(player.survivalTime) || 0;
    const surv = alive ? Math.max(own, matchSurvival) : own;
    return [
      { label: 'ELIMS', value: Number(player.killNum) || 0 },
      { label: 'DAMAGE', value: Math.round(Number(player.numericDamage) || 0) },
      { label: 'SURV.TIME', value: formatDuration(surv) },
      { label: 'ASSISTS', value: Number(player.assists) || 0 },
    ];
  }, [player, manual, team, matchSurvival]);

  const teamLogo = team?.teamLogo || player?.teamLogo;
  const name = `${String(player?.teamTag || team?.teamTag || '').toUpperCase()} ${String(player?.playerName || '').toUpperCase()}`.trim();

  return (
    <Stage tournament={tournament} pal={pal} previewLabel="▶ PREVIEW MVP" onPreview={() => { setPreview(true); setRun((r) => r + 1); }}>
      {!player ? (
        <NoData text="NO MATCH DATA" pal={pal} />
      ) : (
        <div key={playKey} style={{ position: 'absolute', inset: 0 }}>
          {/* team logo watermark */}
          <motion.div initial={{ opacity: 0, scale: 1.1 }} animate={{ opacity: on ? 0.28 : 0, scale: 1 }} transition={{ duration: 1, ease: EASE }} style={{ position: 'absolute', left: 40, top: 60, width: 820, height: 620 }}>
            <TeamLogo logo={teamLogo} fallback="/def_logo.png" alt="" style={{ width: '100%', height: '100%', objectFit: 'contain', filter: 'saturate(1.3)' }} />
          </motion.div>

          {/* giant tilted MVP letters on an accent slab, right */}
          <motion.div
            initial={{ x: 400 }}
            animate={{ x: on ? 0 : 400 }}
            transition={{ duration: 0.7, ease: EASE }}
            style={{ position: 'absolute', right: -60, top: -40, width: 560, height: 1160, transform: 'skewX(-10deg)', background: `linear-gradient(180deg, ${pal.gold} 0%, ${mix(pal.gold, '#000000', 0.35)} 100%)`, overflow: 'hidden' }}
          >
            <div style={{ position: 'absolute', left: 60, top: 40, transform: 'skewX(10deg) rotate(90deg)', transformOrigin: 'left top', marginLeft: 330, fontFamily: FONT_HEAD, fontWeight: 800, fontStyle: 'italic', fontSize: 470, lineHeight: 0.8, color: hexA('#000000', 0.18), whiteSpace: 'nowrap', letterSpacing: '-0.02em' }}>MVP</div>
          </motion.div>

          {/* the player */}
          <Photo url={player.picUrl} on={on} delay={250} style={{ position: 'absolute', left: 900, bottom: 0, width: 640, height: 1000, zIndex: 2 }} />

          {/* MVP word + name, right */}
          <motion.div initial={{ opacity: 0, x: 60 }} animate={{ opacity: on ? 1 : 0, x: on ? 0 : 60 }} transition={{ duration: 0.6, ease: EASE, delay: 0.5 }} style={{ position: 'absolute', right: 70, bottom: 150, textAlign: 'right', zIndex: 3 }}>
            <div style={{ fontFamily: FONT_HEAD, fontWeight: 800, fontStyle: 'italic', fontSize: 150, lineHeight: 0.85, color: WHITE, textShadow: '0 8px 30px rgba(0,0,0,.4)' }}>MVP</div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 14, marginTop: 10 }}>
              <TeamLogo logo={teamLogo} fallback="/def_logo.png" alt="" style={{ width: 64, height: 64, objectFit: 'contain' }} />
              <span style={{ fontFamily: FONT_HEAD, fontWeight: 800, fontSize: 64, lineHeight: 1, whiteSpace: 'nowrap' }}>{name}</span>
            </div>
          </motion.div>
          <div style={{ position: 'absolute', right: 70, bottom: 86, zIndex: 3 }}>
            <ContextPill round={round} match={match} total={matches?.length} pal={pal} on={on} size={24} />
          </div>

          {/* numbers, lower left */}
          <div style={{ position: 'absolute', left: 90, bottom: 210, display: 'flex', gap: 50, zIndex: 3 }}>
            {cells.map((c, i) => <Stat key={c.label} value={c.value} label={c.label} on={nums} delay={i * 0.08} />)}
          </div>
          {!manual && weapon && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: nums ? 1 : 0 }} transition={{ duration: 0.5, delay: 0.5 }} style={{ position: 'absolute', left: 90, bottom: 120, display: 'flex', alignItems: 'baseline', gap: 18, zIndex: 3 }}>
              <span style={{ fontFamily: FONT_HEAD, fontWeight: 700, fontSize: 24, letterSpacing: '0.08em', color: 'rgba(255,255,255,.8)' }}>MOST USED WEAPON</span>
              <span style={{ fontFamily: FONT_HEAD, fontWeight: 800, fontSize: 56, lineHeight: 1 }}>{weapon.toUpperCase()}</span>
            </motion.div>
          )}
        </div>
      )}
    </Stage>
  );
};

export default Mvp;
