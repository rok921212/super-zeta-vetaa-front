// THEME10 WWCD TEAM STATS — the match winner and its four players.
// NOTE: PublicThemeRenderer owns the single socket; the winner comes from the
// shared computeMatchStandings(matchData).filter(t => t.wwcd).
//
//            WWCD TEAM STATS
//        [ROUND DAY n][MATCH n / N]
//   ┌──────┬─────────┬─────────┬─────────┬─────────┐
//   │[logo]│ 5  ELIMS│ 3       │ 3       │ 1       │  stats on the left of each
//   │      │ 884 DMG │ …  photo│ …  photo│ …  photo│  column, the photo on the right
//   │ TAG  │ 5  KNOCK│         │         │         │  with the dimmed black fade
//   │      │ 2  ASST │         │         │         │
//   └──────┴[ NAME  ]┴[ NAME  ]┴[ NAME  ]┴[ NAME  ]┘
// "DMG TAKEN" in the reference is not in the game feed any more, so the
// fourth line is ASSISTS.
import React, { useMemo, useState } from 'react';
import { computeMatchStandings } from '../../shared/hooks/officialStandings';
import { usePalette } from '../shell';
import {
  Backdrop, Title, Photo, Stat, Stage, Slab, TeamMark, useAfter, useSteps, demoTeams, thousands, num,
  FONT, Squeeze, fit, TEXT_SHADOW, type RoundLike, type MatchLike,
} from '../kit';

interface Props {
  tournament: { primaryColor?: string; secondaryColor?: string };
  round?: RoundLike | null;
  match?: MatchLike | null;
  matchData?: { _id?: string; teams?: any[] } | null;
  matches?: unknown[];
}

const PANEL = { left: 110, top: 300, w: 1700, h: 600 };
const TEAM_W = 330;
const NAME_H = 64;

const WwcdStats: React.FC<Props> = ({ tournament, round, match, matchData, matches }) => {
  const pal = usePalette(tournament?.primaryColor, tournament?.secondaryColor);
  const [run, setRun] = useState(0);
  const [demo, setDemo] = useState(false);

  const real = useMemo(() => computeMatchStandings(matchData as any).filter((t: any) => t.wwcd)[0] as any, [matchData]);
  const team = real ?? (demo ? demoTeams(1)[0] : null);
  const players: any[] = (team?.players ?? []).slice(0, 4);
  const playKey = `${run}-${team?.teamId ?? ''}`;

  const head = useAfter(80, playKey);
  const s = useSteps(350, playKey);
  const colW = (PANEL.w - TEAM_W) / 4;

  return (
    <Stage pal={pal} onPreview={() => { if (!real) setDemo(true); setRun((r) => r + 1); }}>
      <Backdrop pal={pal} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: 54, display: 'flex', justifyContent: 'center' }}>
        <Title white="WWCD TEAM" colour="STATS" pal={pal} round={round} match={match} total={matches?.length} on={head} />
      </div>

      {team && (
        <Slab w={PANEL.w} h={PANEL.h} s={s} bg="rgba(6,8,16,.55)" style={{ left: PANEL.left, top: PANEL.top }}>
          {/* team block */}
          <div
            style={{
              position: 'absolute', left: 0, top: 0, width: TEAM_W, height: PANEL.h,
              background: `linear-gradient(160deg, ${pal.dark} 0%, ${pal.block} 70%)`, display: 'flex', flexDirection: 'column',
              alignItems: 'center', justifyContent: 'center', gap: 26,
            }}
          >
            <TeamMark logo={team.teamLogo} flag={team.teamFlag} size={200} />
            <div style={{ width: TEAM_W - 40, display: 'flex', justifyContent: 'center', overflow: 'hidden' }}>
              <Squeeze origin="center" style={{ fontSize: fit(String(team.teamTag ?? ''), 96, 5), color: '#fff', lineHeight: 1, textShadow: TEXT_SHADOW }}>
                {String(team.teamTag ?? '')}
              </Squeeze>
            </div>
          </div>

          {/* player columns */}
          {players.map((p, i) => {
            const left = TEAM_W + i * colW;
            return (
              <div key={p._id ?? i} style={{ position: 'absolute', left, top: 0, width: colW, height: PANEL.h, borderLeft: '1px solid rgba(255,255,255,.08)' }}>
                <Photo url={p.picUrl} on={s[2]} delay={120 + i * 110} style={{ position: 'absolute', right: -10, bottom: NAME_H, width: colW * 0.72, height: PANEL.h - NAME_H - 20 }} />
                <div style={{ position: 'absolute', left: 22, top: 30, bottom: NAME_H + 20, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                  <Stat pal={pal} value={num(p.killNum)} label="ELIMS" />
                  <Stat pal={pal} value={thousands(p.damage)} label="DAMAGE" />
                  <Stat pal={pal} value={num(p.knockouts)} label="KNOCKOUTS" />
                  <Stat pal={pal} value={num(p.assists)} label="ASSISTS" />
                </div>
                <div
                  style={{
                    position: 'absolute', left: 10, right: 10, bottom: 0, height: NAME_H,
                    background: `linear-gradient(90deg, ${pal.block}, ${pal.dark})`, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 14px',
                  }}
                >
                  <Squeeze origin="center" style={{ fontFamily: FONT, fontSize: fit(String(p.playerName ?? ''), 38, 14), color: '#fff', lineHeight: 1 }}>{p.playerName}</Squeeze>
                </div>
              </div>
            );
          })}
        </Slab>
      )}
    </Stage>
  );
};

export default WwcdStats;
