// THEME12 MATCH RANKINGS (PMGC style, refs 10/11) — this match's standings.
// Rows: computeMatchStandings (official tie-break). Pages: useRankingPager,
// 8 rows a page (rankingPageCount 'Theme12'), DisplayHud page buttons work.
//
//   ┌──────────────┐               MATCH RANKINGS        [logo]
//   │ #1 team's    │     [ROUND DAY │ MATCH n/N]
//   │ players      │  RANK  TEAM            PLACE PTS  ELIMS  TOTAL PTS
//   │ #1 ▭ ◯ TAG   │  #1   ▭ ◯ TAG          10         12     22
//   │ 6  13  19    │  …   (8 a page: 1–8, then 9–16)
//   └──────────────┘
import React, { useMemo, useState } from 'react';
import { computeMatchStandings } from '../../shared/hooks/officialStandings';
import { rankingPageCount, useRankingPager } from '../../shared/hooks/rankingPager';
import { Stage, TwoTone, ContextPill, WinnerPanel, RankTable, NoData, usePal, useAfter, demoTeams, num } from '../screen';

interface Props {
  tournament: { primaryColor?: string; secondaryColor?: string; torLogo?: string };
  round?: any;
  match?: any;
  matchData?: { _id?: string; teams?: any[] } | null;
  matches?: unknown[];
}

const PER_PAGE = 8;

const MatchData: React.FC<Props> = ({ tournament, round, match, matchData, matches }) => {
  const pal = usePal(tournament);
  const [run, setRun] = useState(0);
  const [demo, setDemo] = useState(false);

  const real = useMemo(() => computeMatchStandings(matchData as any) as any[], [matchData]);
  const rows: any[] = real.length ? real : demo ? (computeMatchStandings({ teams: demoTeams(16) } as any) as any[]) : [];
  const pages = rankingPageCount('Theme12', 'MatchData', rows.length);
  const page = useRankingPager('MatchData', pages, 10_000);
  const pageRows = rows.slice(page * PER_PAGE, page * PER_PAGE + PER_PAGE);
  const leader = rows[0];
  const key = `${run}-${page}`;
  const head = useAfter(150, key);

  return (
    <Stage tournament={tournament} pal={pal} previewLabel="▶ PREVIEW RANKINGS" onPreview={() => { if (!real.length) setDemo(true); setRun((r) => r + 1); }}>
      {rows.length === 0 ? (
        <NoData text="NO MATCH DATA" pal={pal} />
      ) : (
        <>
          {leader && (
            <WinnerPanel
              team={leader}
              pal={pal}
              run={run}
              stats={[
                { label: 'PLACE PTS', value: num(leader.placePoints) },
                { label: 'ELIMS', value: num(leader.totalKills) },
                { label: 'TOTAL PTS', value: num(leader.total) },
              ]}
            />
          )}
          <div style={{ position: 'absolute', left: 640, top: 70 }}>
            <TwoTone white="MATCH" colour="RANKINGS" pal={pal} size={130} on={head} />
            <div style={{ marginTop: 14 }}><ContextPill round={round} match={match} total={matches?.length} pal={pal} on={head} /></div>
          </div>
          {pages > 1 && (
            <div style={{ position: 'absolute', right: 60, top: 230, fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: 24, letterSpacing: '0.1em' }}>PAGE {page + 1}/{pages}</div>
          )}
          <RankTable
            pal={pal}
            run={key}
            left={640}
            top={280}
            w={1220}
            rowH={78}
            heads={['PLACE PTS', 'ELIMS', 'TOTAL PTS']}
            colW={[170, 150, 180]}
            rows={pageRows.map((t, i) => ({
              key: String(t.teamId ?? t._id),
              rank: page * PER_PAGE + i + 1,
              team: t,
              cells: [num(t.placePoints), num(t.totalKills), num(t.total)],
            }))}
          />
        </>
      )}
    </Stage>
  );
};

export default MatchData;
