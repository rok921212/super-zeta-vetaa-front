// THEME12 OVERALL STANDINGS (PMGC style) — same layout as Match Rankings:
// the overall leader on the left, 8 teams a page on the right.
// Standings: shared buildOverallStandings (official tie-break, Total Score
// first), the leader's roster from pickStandingTeam. Pages: useRankingPager
// (rankingPageCount default 8 for OverAllData), DisplayHud page buttons work.
import React, { useMemo, useState } from 'react';
import { buildOverallStandings, pickStandingTeam } from '../../shared/hooks/officialStandings';
import { rankingPageCount, useRankingPager } from '../../shared/hooks/rankingPager';
import { Stage, TwoTone, ContextPill, WinnerPanel, RankTable, NoData, usePal, useAfter, demoTeams, num } from '../screen';

interface Props {
  tournament: { primaryColor?: string; secondaryColor?: string; torLogo?: string; [k: string]: any };
  round?: any;
  match?: any;
  overallData?: any;
  matchDatas?: any[];
  matches?: unknown[];
}

export interface StandingRow {
  teamId: string;
  teamName?: string;
  teamTag?: string;
  teamLogo?: string;
  teamFlag?: string;
  totalKills?: number;
  totalPlacePoints?: number;
  totalScore?: number;
  wwcd?: number;
  rank?: number;
}

export const PER_PAGE = 8;
const PAGE_MS = 12_000;

const OverAllData: React.FC<Props> = ({ tournament, round, match, overallData, matchDatas = [], matches }) => {
  const pal = usePal(tournament);
  const [run, setRun] = useState(0);
  const [demo, setDemo] = useState(false);

  const real = useMemo(() => buildOverallStandings(matchDatas as any, overallData) as unknown as StandingRow[], [matchDatas, overallData]);
  const demoRows = useMemo(() => demoTeams(16).map((t, i) => ({ ...t, teamId: t._id, rank: i + 1 })), []);
  const rows: any[] = real.length ? real : demo ? demoRows : [];
  const leader = useMemo(() => {
    if (!real.length) return demo ? demoRows[0] : null;
    const picked = pickStandingTeam(matchDatas as any, overallData, 0);
    if (picked?.players?.length) return picked;
    // no roster in the overall snapshot: take it from the latest match that has this team
    const id = String(real[0].teamId);
    for (let i = (matchDatas || []).length - 1; i >= 0; i--) {
      const t = (matchDatas[i]?.teams || []).find((x: any) => String(x.teamId ?? x._id) === id);
      if (t?.players?.length) return { ...real[0], players: t.players };
    }
    return real[0];
  }, [real, demo, demoRows, matchDatas, overallData]);

  const pages = rankingPageCount('Theme12', 'OverAllData', rows.length);
  const page = useRankingPager('OverAllData', pages, PAGE_MS);
  const slice = rows.slice(page * PER_PAGE, page * PER_PAGE + PER_PAGE);
  const key = `${run}-${page}`;
  const head = useAfter(150, key);

  return (
    <Stage tournament={tournament} pal={pal} previewLabel="▶ PREVIEW STANDINGS" onPreview={() => { if (!real.length) setDemo(true); setRun((r) => r + 1); }}>
      {rows.length === 0 ? (
        <NoData text="NO OVERALL DATA AVAILABLE" pal={pal} />
      ) : (
        <>
          {leader && (
            <WinnerPanel
              team={leader}
              pal={pal}
              run={run}
              stats={[
                { label: 'WWCD', value: num((leader as any).wwcd) },
                { label: 'ELIMS', value: num((leader as any).totalKills) },
                { label: 'TOTAL PTS', value: num((leader as any).totalScore ?? (leader as any).total) },
              ]}
            />
          )}
          <div style={{ position: 'absolute', left: 640, top: 70 }}>
            <TwoTone white="OVERALL" colour="STANDINGS" pal={pal} size={130} on={head} />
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
            heads={['WWCD', 'PLACE PTS', 'ELIMS', 'TOTAL PTS']}
            colW={[110, 150, 130, 170]}
            rows={slice.map((t, i) => ({
              key: String(t.teamId ?? t._id),
              rank: page * PER_PAGE + i + 1,
              team: t,
              cells: [num(t.wwcd), num(t.totalPlacePoints ?? t.placePoints), num(t.totalKills), num(t.totalScore ?? t.total)],
            }))}
          />
        </>
      )}
    </Stage>
  );
};

export default React.memo(OverAllData);
