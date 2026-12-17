// THEME12 WWCD TEAM STATS (PMGC style, ref 07_wwcd_team_stats.jpg).
// The winner comes from computeMatchStandings(matchData).filter(t => t.wwcd),
// as in every other theme.
//
//              WWCD TEAM STATS
//        [ROUND DAY │ MATCH n/N]
//   ┌──────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐
//   │ logo │ │ 4 ELIMS  │ │ …        │ │ …        │ │ …        │
//   │ flag │ │ 1,190 DMG│ │  photo   │ │  photo   │ │  photo   │
//   │ TAG  │ │ 5 KNOCKS │ │          │ │          │ │          │
//   │      │ │ 189 TAKEN│ │          │ │          │ │          │
//   └──────┘ └[ NAME   ]┘ └[ NAME   ]┘ └[ NAME   ]┘ └[ NAME   ]┘
//
// Manual event (round API off): only ELIMS per player and PLACE PTS / ELIMS
// on the team block (no damage, knocks or damage taken).
import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { computeMatchStandings } from '../../shared/hooks/officialStandings';
import { TeamLogo } from '../../shared/components/TeamLogo';
import { manualMode, WHITE, INK, FONT_HEAD, mix, hexA } from '../kit';
import { Stage, TwoTone, ContextPill, Photo, Flag, NoData, usePal, useAfter, useCountUp, demoTeams, num, tagOf, EASE } from '../screen';

interface Props {
  tournament: { primaryColor?: string; secondaryColor?: string; torLogo?: string; day?: string };
  round?: any;
  match?: any;
  matchData?: { _id?: string; teams?: any[] } | null;
  matches?: unknown[];
}

const TEAM_W = 300;
const COL_W = 360;
const GAP = 14;
const TOP = 330;
const H = 640;

const Stat: React.FC<{ value: number; label: string; on: boolean }> = ({ value, label, on }) => {
  const v = useCountUp(value, on, 800);
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ fontFamily: FONT_HEAD, fontWeight: 800, fontSize: 48, lineHeight: 0.9, fontVariantNumeric: 'tabular-nums', textShadow: '0 2px 8px rgba(0,0,0,.6)' }}>{Math.round(v).toLocaleString('en-US')}</div>
      <div style={{ fontFamily: FONT_HEAD, fontWeight: 700, fontSize: 16, letterSpacing: '0.08em', color: 'rgba(255,255,255,.8)' }}>{label}</div>
    </div>
  );
};

const WwcdStats: React.FC<Props> = ({ tournament, round, match, matchData, matches }) => {
  const pal = usePal(tournament);
  const manual = manualMode(round);
  const [run, setRun] = useState(0);
  const [demo, setDemo] = useState(false);
  const winners = useMemo(() => computeMatchStandings(matchData as any).filter((t: any) => t.wwcd), [matchData]);
  const demoTeam = useMemo(() => {
    const t = demoTeams(1)[0];
    t.players = t.players.map((p: any, i: number) => ({ ...p, killNum: [4, 1, 1, 0][i], damage: [1190, 385, 280, 127][i], knockouts: [5, 2, 2, 0][i], inDamage: [189, 241, 157, 433][i] }));
    return t;
  }, []);
  const team: any = winners[0] ?? (demo ? demoTeam : undefined);
  const players: any[] = (team?.players || []).slice(0, 4);
  const playKey = `${run}-${team?._id ?? team?.teamId ?? ''}`;
  const head = useAfter(150, playKey);
  const nums = useAfter(1000, playKey);
  const totalW = TEAM_W + players.length * (COL_W + GAP);
  const left = (1920 - totalW) / 2;

  return (
    <Stage tournament={tournament} pal={pal} previewLabel="▶ PREVIEW WWCD STATS" onPreview={() => { setDemo(true); setRun((r) => r + 1); }}>
      {!team ? (
        <NoData text="WAITING FOR THE WINNER" pal={pal} />
      ) : (
        <>
          <div style={{ position: 'absolute', left: 0, right: 0, top: 70, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <TwoTone white="WWCD TEAM" colour="STATS" pal={pal} size={130} on={head} align="center" />
            <div style={{ marginTop: 14 }}><ContextPill round={round} match={match} total={matches?.length} pal={pal} on={head} /></div>
          </div>

          {/* team block */}
          <motion.div
            key={`t-${playKey}`}
            initial={{ clipPath: 'inset(100% 0 0 0)' }}
            animate={{ clipPath: 'inset(0% 0 0 0)' }}
            transition={{ duration: 0.6, ease: EASE, delay: 0.25 }}
            style={{ position: 'absolute', left, top: TOP, width: TEAM_W, height: H, background: `linear-gradient(180deg, ${pal.gold} 0%, ${mix(pal.gold, '#000000', 0.45)} 100%)`, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 22 }}
          >
            <TeamLogo logo={team.teamLogo} fallback="/def_logo.png" alt="" style={{ width: 180, height: 180, objectFit: 'contain', filter: 'drop-shadow(0 8px 18px rgba(0,0,0,.4))' }} />
            <Flag src={team.teamFlag} w={60} h={40} />
            <div style={{ fontFamily: FONT_HEAD, fontWeight: 800, fontSize: 72, lineHeight: 1, maxWidth: TEAM_W - 30, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{tagOf(team)}</div>
            <div style={{ display: 'flex', gap: 26 }}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontFamily: FONT_HEAD, fontWeight: 800, fontSize: 44, lineHeight: 1 }}>{num(team.placePoints)}</div>
                <div style={{ fontFamily: FONT_HEAD, fontWeight: 700, fontSize: 16, letterSpacing: '0.08em' }}>PLACE PTS</div>
              </div>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontFamily: FONT_HEAD, fontWeight: 800, fontSize: 44, lineHeight: 1 }}>{num(team.totalKills ?? players.reduce((s, p) => s + num(p.killNum), 0))}</div>
                <div style={{ fontFamily: FONT_HEAD, fontWeight: 700, fontSize: 16, letterSpacing: '0.08em' }}>ELIMS</div>
              </div>
            </div>
          </motion.div>

          {/* player columns */}
          {players.map((p, i) => (
            <motion.div
              key={`p-${playKey}-${p._id ?? i}`}
              initial={{ opacity: 0, y: 60 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: EASE, delay: 0.45 + i * 0.12 }}
              style={{ position: 'absolute', left: left + TEAM_W + GAP + i * (COL_W + GAP), top: TOP, width: COL_W, height: H, overflow: 'hidden', background: `linear-gradient(180deg, ${hexA(pal.gold, 0.22)} 0%, ${hexA(INK, 0.9)} 70%)`, boxShadow: `inset 0 0 0 1px ${hexA(WHITE, 0.08)}` }}
            >
              <Photo url={p.picUrl} on={head} delay={500 + i * 120} style={{ position: 'absolute', right: -30, bottom: 54, width: 300, height: 520 }} />
              <div style={{ position: 'absolute', left: 22, top: 24, zIndex: 2 }}>
                <Stat value={num(p.killNum)} label="ELIMS" on={nums} />
                {!manual && <Stat value={num(p.damage)} label="DAMAGE" on={nums} />}
                {!manual && <Stat value={num(p.knockouts)} label="KNOCKOUTS" on={nums} />}
                {!manual && <Stat value={num(p.inDamage)} label="DMG TAKEN" on={nums} />}
              </div>
              <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 54, background: pal.gold, display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 3 }}>
                <span style={{ fontFamily: FONT_HEAD, fontWeight: 800, fontSize: 30, color: WHITE, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: COL_W - 20 }}>{String(p.playerName || '').toUpperCase()}</span>
              </div>
            </motion.div>
          ))}
        </>
      )}
    </Stage>
  );
};

export default WwcdStats;
