/* ============================================================================
   THEME11 · OVERALL STANDING (overall stats.jpeg)
   ----------------------------------------------------------------------------
                       OVERALL STANDING                        [tournament logo]
     RANK  TEAM NAME   WWCD POS PTS ELIMS TOTAL   RANK  TEAM NAME   WWCD …
     [ 1 ][logo] ……                               [11 ][logo] ……
     … 10 rows                                    … 10 rows

   20 teams a page (two columns of 10). More than 20 → pages flip every 12s,
   or the page picked on DisplayHud (useRankingPager, rankingPageCount 20).
   Standings: shared buildOverallStandings (official tie-break), same as every
   other theme. PREVIEW button below the canvas shows demo rows.
   ========================================================================== */

import React, { useMemo, useState } from 'react';
import { buildOverallStandings } from '../../shared/hooks/officialStandings';
import { rankingPageCount, useRankingPager } from '../../shared/hooks/rankingPager';
import { TeamLogo } from '../../shared/components/TeamLogo';
import { FONT, FONT_HEAD, WHITE, palette, rowBg, previewBtn, Theme11Palette } from '../kit';

interface Props {
  tournament: { primaryColor?: string; secondaryColor?: string; torLogo?: string; [k: string]: any };
  round?: { roundName?: string } | null;
  overallData?: any;
  matchDatas?: any[];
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

export const PER_PAGE = 20;
const PER_COL = 10;
const PAGE_MS = 12_000;

/* geometry from the reference, scaled to 1920 wide */
const COLS_X = [165, 1048];
const COL_W = 838;
const HEAD_Y = 292;
const HEAD_H = 56;
const ROW_Y = HEAD_Y + HEAD_H + 10;
const ROW_H = 56;
const ROW_GAP = 6;
const C = { rank: 74, logo: 74, wwcd: 96, pos: 112, elims: 100, total: 110 };

const num = (v: unknown) => Number(v) || 0;

const KEYFRAMES = `
@keyframes t11o-row { from { opacity: 0; transform: translateX(-50px); } to { opacity: 1; transform: none; } }
@keyframes t11o-title { from { opacity: 0; transform: translateY(-30px); } to { opacity: 1; transform: none; } }
@keyframes t11o-head { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(0 0 0 0); } }
.t11o-row { animation: t11o-row 520ms cubic-bezier(.16,1,.3,1) both; }
.t11o-title { animation: t11o-title 600ms cubic-bezier(.16,1,.3,1) both; }
.t11o-head { animation: t11o-head 600ms cubic-bezier(.16,1,.3,1) both; }
`;

const DEMO: StandingRow[] = Array.from({ length: 20 }, (_, i) => ({
  teamId: `demo${i}`,
  teamName: ['GODLIKE ESPORTS', 'SOUL', 'TEAM XSPARK', 'BLIND ESPORTS', 'ORANGUTAN', 'GLOBAL ESPORTS', 'REVENANT', 'MED ESPORTS', 'ENTITY', 'TEAM INSANE'][i % 10] + (i >= 10 ? ' II' : ''),
  teamLogo: '/def_logo.png',
  wwcd: Math.max(0, 3 - Math.floor(i / 4)),
  totalPlacePoints: Math.max(2, 40 - i * 2),
  totalKills: Math.max(3, 52 - i * 2),
  totalScore: Math.max(5, 92 - i * 4),
  rank: i + 1,
}));

const Header: React.FC<{ x: number; pal: Theme11Palette }> = ({ x, pal }) => {
  const header = pal.header;
  // column headers: bold Tungsten
  const h: React.CSSProperties = { flex: 'none', textAlign: 'center', fontFamily: FONT_HEAD, fontWeight: 700, fontSize: 30, color: pal.ink, lineHeight: 1 };
  return (
    <div className="t11o-head" style={{ position: 'absolute', left: x, top: HEAD_Y, width: COL_W, height: HEAD_H, display: 'flex', alignItems: 'center', background: header, animationDelay: '200ms' }}>
      <span style={{ ...h, width: C.rank }}>RANK</span>
      <span style={{ ...h, width: C.logo }} />
      <span style={{ ...h, flex: 1, textAlign: 'left', paddingLeft: 12 }}>TEAM NAME</span>
      <span style={{ ...h, width: C.wwcd }}>WWCD</span>
      <span style={{ ...h, width: C.pos }}>POS PTS</span>
      <span style={{ ...h, width: C.elims }}>ELIMS</span>
      <span style={{ ...h, width: C.total }}>TOTAL</span>
    </div>
  );
};

const RowView: React.FC<{ row: StandingRow; rank: number; x: number; i: number; delay: number; pal: Theme11Palette }> = ({ row, rank, x, i, delay, pal }) => {
  const { purple, deep, gold, violet, ink } = pal;
  const cell: React.CSSProperties = { flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: FONT, fontWeight: 700, lineHeight: 1, fontSize: 34, color: WHITE, fontVariantNumeric: 'tabular-nums' };
  return (
    <div
      className="t11o-row"
      data-testid="t11-standing-row"
      style={{ position: 'absolute', left: x, top: ROW_Y + i * (ROW_H + ROW_GAP), width: COL_W, height: ROW_H, display: 'flex', animationDelay: `${delay}ms` }}
    >
      <div style={{ ...cell, width: C.rank, background: gold, color: ink }}>{rank}</div>
      <div style={{ ...cell, width: C.logo, background: violet, padding: 7, boxSizing: 'border-box' }}>
        <TeamLogo
          logo={row.teamLogo}
          flag={row.teamFlag}
          fallback="/def_logo.png"
          alt=""
          style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
          onError={(e: React.SyntheticEvent<HTMLImageElement>) => {
            (e.target as HTMLImageElement).src = '/def_logo.png';
          }}
        />
      </div>
      <div style={{ flex: 1, display: 'flex', background: rowBg(purple, deep, gold) }}>
        <div style={{ ...cell, flex: 1, minWidth: 0, justifyContent: 'flex-start', paddingLeft: 12, fontSize: 30, letterSpacing: '0.02em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'block', lineHeight: `${ROW_H}px` }}>
          {String(row.teamName || row.teamTag || '').toUpperCase()}
        </div>
        <div style={{ ...cell, width: C.wwcd }}>{num(row.wwcd)}</div>
        <div style={{ ...cell, width: C.pos }}>{num(row.totalPlacePoints)}</div>
        <div style={{ ...cell, width: C.elims }}>{num(row.totalKills)}</div>
        <div style={{ ...cell, width: C.total, color: gold }}>{num(row.totalScore)}</div>
      </div>
    </div>
  );
};

const OverAllData: React.FC<Props> = ({ tournament, overallData, matchDatas = [] }) => {
  const pal = useMemo(() => palette(tournament), [tournament]);
  const [run, setRun] = useState(0);
  const [demo, setDemo] = useState(false);

  const real = useMemo(() => buildOverallStandings(matchDatas as any, overallData) as unknown as StandingRow[], [matchDatas, overallData]);
  const rows = real.length ? real : demo ? DEMO : [];

  const pages = rankingPageCount('Theme11', 'OverAllData', rows.length);
  const page = useRankingPager('OverAllData', pages, PAGE_MS);
  const slice = rows.slice(page * PER_PAGE, page * PER_PAGE + PER_PAGE);
  // a short page is split evenly across the two columns
  const split = slice.length < PER_PAGE ? Math.ceil(slice.length / 2) : PER_COL;
  const cols = [slice.slice(0, split), slice.slice(split)];

  return (
    <div style={{ width: 1920, height: 1080, position: 'relative', overflow: 'visible', fontFamily: FONT, fontWeight: 700 }}>
      <style>{KEYFRAMES}</style>

      {rows.length === 0 ? (
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ padding: '18px 44px', background: pal.header, color: pal.ink, fontFamily: FONT_HEAD, fontSize: 44, letterSpacing: '0.06em' }}>NO OVERALL DATA AVAILABLE</div>
        </div>
      ) : (
        <div key={`run-${run}-p${page}`} style={{ position: 'absolute', inset: 0 }}>
          {/* title */}
          <div className="t11o-title" style={{ position: 'absolute', left: 0, right: 0, top: 50, textAlign: 'center', fontFamily: FONT_HEAD, fontSize: 168, lineHeight: 1, letterSpacing: '0.01em' }}>
            <span style={{ color: WHITE }}>OVERALL </span>
            <span style={{ color: pal.gold }}>STANDING</span>
          </div>
          {pages > 1 && (
            <div style={{ position: 'absolute', right: 34, top: 238, fontSize: 26, color: WHITE, letterSpacing: '0.1em' }}>
              PAGE {page + 1}/{pages}
            </div>
          )}

          {/* tournament logo, top-right */}
          {tournament.torLogo && (
            <img src={tournament.torLogo} alt="" style={{ position: 'absolute', right: 30, top: 40, width: 150, height: 170, objectFit: 'contain' }} />
          )}

          {COLS_X.map((x, c) => (
            <React.Fragment key={c}>
              {(cols[c].length > 0 || c === 0) && <Header x={x} pal={pal} />}
              {cols[c].map((row, i) => (
                <RowView
                  key={row.teamId}
                  row={row}
                  rank={page * PER_PAGE + (c === 0 ? 0 : split) + i + 1}
                  x={x}
                  i={i}
                  delay={350 + (i + c * 2) * 60}
                  pal={pal}
                />
              ))}
            </React.Fragment>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={() => {
          if (!real.length) setDemo(true);
          setRun((r) => r + 1);
        }}
        style={previewBtn(20, 1100)}
      >
        ▶ PREVIEW STANDINGS
      </button>
    </div>
  );
};

export default React.memo(OverAllData);
