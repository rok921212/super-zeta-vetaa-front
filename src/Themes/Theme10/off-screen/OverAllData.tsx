// THEME10 TOTAL POINTS RANKING — overall standings with a column per match.
// NOTE: PublicThemeRenderer owns the single socket. Standings are the shared
// buildOverallStandings (official tie-break, real rank change); pages from
// useRankingPager (8 rows a page).
//
// The match columns (M1, M2, …) are the matches picked in DisplayHud's
// schedule selection, the same picks Schedule / HighlightSchedule use; with
// none picked, every match of the round (up to 8). A match not played yet
// shows "-".
//
//                      TOTAL POINTS RANKING
//                  [ROUND DAY n][MATCH n / N]
//   ┌ #1  [players]   [logo] RoW          TOTAL PTS 34 ┐
//   RANK  TEAM     M1  M2  M3 …  PLACE  ELIMS  TOTAL PTS
//   ▲ #9  [logo] AUR  1  13  -     5      9      14
import React, { useMemo, useState } from 'react';
import { buildOverallStandings, isMatchPlayed } from '../../shared/hooks/officialStandings';
import { rankingPageCount, useRankingPager } from '../../shared/hooks/rankingPager';
import { usePalette } from '../shell';
import {
  Backdrop, Title, Photo, Stage, Slab, TeamMark, useAfter, useSteps, useCountUp, demoTeams, num,
  TEXT_SHADOW, type RoundLike, type MatchLike,
} from '../kit';
import { RankTable } from './MatchData';

interface Props {
  tournament: { primaryColor?: string; secondaryColor?: string };
  round?: RoundLike | null;
  match?: MatchLike | null;
  overallData?: any;
  matches?: MatchLike[];
  matchDatas?: any[];
  selectedScheduleMatches?: string[];
}

const PER_PAGE = 8;
const MAX_COLS = 8;
const BAND = { left: 120, top: 270, w: 1680, h: 200 };

const keyOf = (t: any) => String(t?.teamId ?? t?._id ?? '');

const OverAllData: React.FC<Props> = ({ tournament, round, match, overallData, matches = [], matchDatas = [], selectedScheduleMatches }) => {
  const pal = usePalette(tournament?.primaryColor, tournament?.secondaryColor);
  const [run, setRun] = useState(0);
  const [demo, setDemo] = useState(false);

  // matches + their match data (zipped by index, as the schedules do), in match order
  const columns = useMemo(() => {
    const zipped = matches.map((m, i) => ({ m, md: matchDatas[i] }));
    const picked = selectedScheduleMatches?.length ? zipped.filter((z) => selectedScheduleMatches.includes(String(z.m._id))) : zipped;
    return picked
      .sort((a, b) => num(a.m.matchNo ?? a.m._matchNo) - num(b.m.matchNo ?? b.m._matchNo))
      .slice(0, MAX_COLS);
  }, [matches, matchDatas, selectedScheduleMatches]);

  const real = useMemo(() => buildOverallStandings(matchDatas as any, overallData) as any[], [matchDatas, overallData]);
  const demoMds = useMemo(() => [demoTeams(16), demoTeams(16).reverse()].map((teams, i) => ({ _id: `dm${i}`, matchNo: i + 1, teams })), []);
  const rows: any[] = real.length ? real : demo ? (buildOverallStandings(demoMds as any) as any[]) : [];
  const cols = real.length ? columns : demo ? demoMds.map((md) => ({ m: { matchNo: md.matchNo }, md })) : [];

  const pages = rankingPageCount('Theme10', 'OverAllData', rows.length);
  const page = useRankingPager('OverAllData', pages, 10_000);
  const pageRows = rows.slice(page * PER_PAGE, page * PER_PAGE + PER_PAGE);
  const leader = rows[0];

  /** This team's points in one match ('-' when not played / not in it). */
  const pointsIn = (md: any, teamId: string): number | string => {
    if (!md || !isMatchPlayed(md)) return '-';
    const t = (md.teams || []).find((x: any) => keyOf(x) === teamId);
    if (!t) return '-';
    return num(t.placePoints) + (t.players || []).reduce((s: number, p: any) => s + num(p.killNum), 0);
  };

  // the leader's roster (photos) from the latest match it played
  const leaderTeam = useMemo(() => {
    if (!leader) return null;
    const id = keyOf(leader);
    const src = real.length ? matchDatas : demoMds;
    for (let i = src.length - 1; i >= 0; i--) {
      const t = (src[i]?.teams || []).find((x: any) => keyOf(x) === id && x.players?.length);
      if (t) return t;
    }
    return null;
  }, [leader, real.length, matchDatas, demoMds]);

  const key = `${run}-${page}`;
  const head = useAfter(80, key);
  const s = useSteps(300, key);
  const totalOn = useAfter(1100, key);
  const total = useCountUp(num(leader?.totalScore), totalOn, 1100);

  const colW = Math.max(62, Math.min(100, Math.floor(620 / Math.max(1, cols.length))));
  const widths = [...cols.map(() => colW), 120, 120, 160];
  const heads = [...cols.map((c: any) => `M${num(c.m.matchNo ?? c.m._matchNo)}`), 'PLACE', 'ELIMS', 'TOTAL PTS'];

  return (
    <Stage pal={pal} onPreview={() => { if (!real.length) setDemo(true); setRun((r) => r + 1); }}>
      <Backdrop pal={pal} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: 40, display: 'flex', justifyContent: 'center' }}>
        <Title white="TOTAL POINTS" colour="RANKING" pal={pal} round={round} match={match} total={matches.length} on={head} size={120} />
      </div>

      {leader && (
        <Slab w={BAND.w} h={BAND.h} s={s} bg={`linear-gradient(90deg, ${pal.dark} 0%, ${pal.block} 55%, ${pal.dark} 100%)`} style={{ left: BAND.left, top: BAND.top }}>
          <span style={{ position: 'absolute', left: 40, top: 40, fontSize: 130, lineHeight: 1, color: '#fff', fontStyle: 'italic', textShadow: TEXT_SHADOW }}>#1</span>
          {(leaderTeam?.players || []).slice(0, 4).map((p: any, i: number) => (
            <Photo key={p._id ?? i} url={p.picUrl} on={s[2]} delay={i * 100} dim={0.6} style={{ position: 'absolute', left: 220 + i * 120, bottom: 0, width: 170, height: BAND.h + 30 }} />
          ))}
          <div style={{ position: 'absolute', left: 760, top: 0, bottom: 0, display: 'flex', alignItems: 'center' }}>
            <TeamMark logo={leader.teamLogo} flag={leader.teamFlag} tag={leader.teamTag} size={110} font={100} />
          </div>
          <div style={{ position: 'absolute', right: 50, top: 0, bottom: 0, display: 'flex', alignItems: 'center', gap: 22, color: '#fff', textShadow: TEXT_SHADOW }}>
            <span style={{ fontSize: 76, lineHeight: 1 }}>TOTAL PTS</span>
            <span style={{ fontSize: 110, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>{Math.round(total)}</span>
          </div>
        </Slab>
      )}

      {rows.length > 0 && (
        <RankTable
          pal={pal}
          run={key}
          left={BAND.left}
          top={BAND.top + BAND.h + 30}
          w={BAND.w}
          rowH={60}
          heads={heads}
          colW={widths}
          showChange
          rows={pageRows.map((t) => ({
            key: keyOf(t),
            rank: num(t.rank),
            change: t.rankChange ?? null,
            team: t,
            cells: [...cols.map((c: any) => pointsIn(c.md, keyOf(t))), num(t.totalPlacePoints), num(t.totalKills), num(t.totalScore)],
          }))}
        />
      )}
    </Stage>
  );
};

export default OverAllData;
