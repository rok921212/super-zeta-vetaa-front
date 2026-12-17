// THEME10 MATCH RANKINGS — this match's standings.
// NOTE: PublicThemeRenderer owns the single socket. Rows come from the shared
// computeMatchStandings (official tie-break); pages from useRankingPager
// (DisplayHud page buttons, 8 rows a page — rankingPageCount 'Theme10').
//
//   ┌───────────────────────┐          MATCH RANKINGS
//   │ #1 team's players,    │     [ROUND DAY n][MATCH n / N]
//   │ in roster order       │  RANK  TEAM          PLACE  ELIMS  TOTAL
//   │                       │  #1   [logo] RoW      10     12     22
//   │ #1 [logo] RoW         │  #2   …
//   │ 10     12     22      │
//   │ PLACE  ELIMS  TOTAL   │
//   └───────────────────────┘
import React, { useMemo, useState } from 'react';
import { computeMatchStandings } from '../../shared/hooks/officialStandings';
import { rankingPageCount, useRankingPager } from '../../shared/hooks/rankingPager';
import { usePalette, type Palette } from '../shell';
import {
  Title, Photo, Stage, Slab, TeamMark, useAfter, useSteps, useCountUp, demoTeams, num,
  FONT, TEXT_SHADOW, EASE, type RoundLike, type MatchLike,
} from '../kit';

interface Props {
  tournament: { primaryColor?: string; secondaryColor?: string };
  round?: RoundLike | null;
  match?: MatchLike | null;
  matchData?: { _id?: string; teams?: any[] } | null;
  matches?: unknown[];
}

const PER_PAGE = 8;
const LEFT_W = 800;
const TABLE = { left: 870, top: 330, w: 980, rowH: 74, headH: 44 };
const COLS = { rank: 110, place: 170, elims: 150, total: 170 };

export const BigStat = ({ value, label, pal, on }: { value: number; label: string; pal: Palette; on: boolean }) => {
  const v = useCountUp(value, on, 900);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, minWidth: 150 }}>
      <span style={{ fontSize: 104, lineHeight: 0.85, color: '#fff', textShadow: TEXT_SHADOW, fontVariantNumeric: 'tabular-nums' }}>{Math.round(v)}</span>
      <span style={{ fontSize: 26, color: '#fff', background: pal.block, padding: '4px 14px', letterSpacing: '0.05em' }}>{label}</span>
    </div>
  );
};

/** The left column: the leader's players + its numbers. */
export const LeaderPanel = ({ team, stats, pal, run }: { team: any; stats: { label: string; value: number }[]; pal: Palette; run: unknown }) => {
  const s = useSteps(150, run);
  const nums = useAfter(1100, run);
  const players: any[] = (team?.players || []).slice(0, 4);
  return (
    <Slab w={LEFT_W} h={1080} s={s} offset={0} bg={`linear-gradient(170deg, #0b0d18 0%, ${pal.dark} 70%, ${pal.block} 130%)`} style={{ left: 0, top: 0 }}>
      {/* roster order, staggered like a team photo */}
      {players.map((p, i) => (
        <Photo
          key={p._id ?? i}
          url={p.picUrl}
          on={s[2]}
          delay={i * 110}
          dim={0.7}
          style={{ position: 'absolute', left: 20 + i * 180, bottom: 330 - (i % 2) * 40, width: 300, height: 600, zIndex: i % 2 ? 1 : 2 }}
        />
      ))}
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 420, background: 'linear-gradient(180deg, rgba(0,0,0,0), rgba(0,0,0,.85) 45%)' }} />
      <div style={{ position: 'absolute', left: 60, bottom: 220, display: 'flex', alignItems: 'center', gap: 26 }}>
        <span style={{ fontSize: 150, lineHeight: 0.8, color: '#fff', textShadow: TEXT_SHADOW, fontStyle: 'italic' }}>#1</span>
        <TeamMark logo={team?.teamLogo} flag={team?.teamFlag} tag={team?.teamTag} size={96} font={84} />
      </div>
      <div style={{ position: 'absolute', left: 50, right: 50, bottom: 50, display: 'flex', justifyContent: 'space-around' }}>
        {stats.map((st) => <BigStat key={st.label} value={st.value} label={st.label} pal={pal} on={nums} />)}
      </div>
    </Slab>
  );
};

const MatchData: React.FC<Props> = ({ tournament, round, match, matchData, matches }) => {
  const pal = usePalette(tournament?.primaryColor, tournament?.secondaryColor);
  const [run, setRun] = useState(0);
  const [demo, setDemo] = useState(false);

  const real = useMemo(() => computeMatchStandings(matchData as any) as any[], [matchData]);
  const rows: any[] = real.length ? real : demo ? computeMatchStandings({ teams: demoTeams(16) }) : [];
  const pages = rankingPageCount('Theme10', 'MatchData', rows.length);
  const page = useRankingPager('MatchData', pages, 10_000);
  const pageRows = rows.slice(page * PER_PAGE, page * PER_PAGE + PER_PAGE);
  const leader = rows[0];
  const key = `${run}-${page}`;
  const head = useAfter(300, key);

  return (
    <Stage pal={pal} onPreview={() => { if (!real.length) setDemo(true); setRun((r) => r + 1); }}>
      {leader && (
        <LeaderPanel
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
      <div style={{ position: 'absolute', right: 70, top: 70 }}>
        <Title white="MATCH" colour="RANKINGS" pal={pal} round={round} match={match} total={matches?.length} on={head} align="right" size={140} />
      </div>
      {rows.length > 0 && (
        <RankTable
          pal={pal}
          run={key}
          heads={['PLACE PTS', 'ELIMS', 'TOTAL PTS']}
          rows={pageRows.map((t, i) => ({
            key: String(t.teamId ?? t._id),
            rank: page * PER_PAGE + i + 1,
            team: t,
            cells: [num(t.placePoints), num(t.totalKills), num(t.total)],
          }))}
        />
      )}
    </Stage>
  );
};

/* ---------------- the table (also used by OverAllData) ---------------- */
export interface RankRowData { key: string; rank: number; team: any; cells: (number | string)[]; change?: number | null }

export const RankTable = ({ pal, run, heads, rows, left = TABLE.left, top = TABLE.top, w = TABLE.w, rowH = TABLE.rowH, colW, teamW, showChange, fullName }: {
  pal: Palette; run: unknown; heads: string[]; rows: RankRowData[];
  left?: number; top?: number; w?: number; rowH?: number; colW?: number[]; teamW?: number; showChange?: boolean;
  /** Full team name (shrinks to stop short of the first number column) instead of the tag. */
  fullName?: boolean;
}) => {
  const widths = colW ?? [COLS.place, COLS.elims, COLS.total];
  const tw = teamW ?? w - COLS.rank - widths.reduce((a, b) => a + b, 0);
  const head: React.CSSProperties = { fontSize: 24, color: '#fff', letterSpacing: '0.05em', textAlign: 'center', flex: 'none' };
  return (
    <div style={{ position: 'absolute', left, top, width: w, fontFamily: FONT }}>
      <div style={{ height: TABLE.headH, display: 'flex', alignItems: 'center', background: pal.block }}>
        <span style={{ ...head, width: COLS.rank }}>RANK</span>
        <span style={{ ...head, width: tw, textAlign: 'left', paddingLeft: 16, boxSizing: 'border-box' }}>TEAM</span>
        {heads.map((h, i) => <span key={h} style={{ ...head, width: widths[i] }}>{h}</span>)}
      </div>
      {rows.map((r, i) => <RankRow key={r.key} r={r} i={i} pal={pal} run={run} rowH={rowH} widths={widths} tw={tw} showChange={showChange} fullName={fullName} />)}
    </div>
  );
};

const RankRow = ({ r, i, pal, run, rowH, widths, tw, showChange, fullName }: {
  r: RankRowData; i: number; pal: Palette; run: unknown; rowH: number; widths: number[]; tw: number; showChange?: boolean; fullName?: boolean;
}) => {
  const on = useAfter(450 + i * 90, run);
  const cell: React.CSSProperties = { flex: 'none', textAlign: 'center', fontSize: Math.round(rowH * 0.62), color: '#fff', fontVariantNumeric: 'tabular-nums', textShadow: TEXT_SHADOW };
  const ch = r.change ?? null;
  return (
    <div
      style={{
        height: rowH, marginTop: 4, display: 'flex', alignItems: 'center',
        background: i % 2 ? 'rgba(20,22,34,.88)' : 'rgba(10,12,22,.88)',
        opacity: on ? 1 : 0, transform: on ? 'none' : 'translateX(60px)', transition: `opacity 420ms ${EASE}, transform 420ms ${EASE}`,
      }}
    >
      <span style={{ ...cell, width: COLS.rank, alignSelf: 'stretch', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, background: `linear-gradient(90deg, ${pal.block}, ${pal.blockEdge})` }}>
        {showChange && (
          <span style={{ fontSize: 22, color: ch == null || ch === 0 ? '#ccc' : ch > 0 ? '#2BD47D' : '#ffb3b3' }}>
            {ch == null || ch === 0 ? '–' : ch > 0 ? '▲' : '▼'}
          </span>
        )}
        #{r.rank}
      </span>
      <div style={{ width: tw, flex: 'none', padding: '0 16px', boxSizing: 'border-box', overflow: 'hidden' }}>
        <TeamMark
          logo={r.team.teamLogo}
          flag={r.team.teamFlag}
          tag={r.team.teamTag}
          name={fullName ? (r.team.teamName || r.team.teamTag) : undefined}
          size={Math.round(rowH * 0.72)}
          font={Math.round(rowH * 0.6)}
        />
      </div>
      {r.cells.map((c, k) => (
        <span key={k} style={{ ...cell, width: widths[k], color: k === r.cells.length - 1 ? '#fff' : 'rgba(255,255,255,.92)' }}>{c}</span>
      ))}
    </div>
  );
};

export default MatchData;
