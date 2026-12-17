/* ============================================================================
   THEME11 · Live table (stats.jpeg) — shared by LiveStats and LiveData
   ----------------------------------------------------------------------------
   Layout (right side of the screen):
     HEADER  #  | TEAMS | STATUS | ELIMS | TOTAL      (lilac → gold bar)
     ROWS    gold rank · logo block · tag · 4 status bars · numbers
     LEGEND  ALIVE ■  [KNOCKOUT ■]  ELIMINATED ■     (+ RECALL on Rondo)

   mode 'stats' (Live Stats): ranked by previous total + this game's kills
     (useSortedTeams 'liveUntilDead'), TOTAL = that number.
   mode 'data'  (Live Data):  this match only — ranked by match kills, no TOTAL.

   Manual events (round.apiEnable off): nobody can know who is knocked, so the
   KNOCKOUT key is left out of the legend and the bars only show alive (gold)
   or eliminated (dark). With the API on, bars show health and knocked = red.

   Logic kept from Theme9: sorting hooks, recall pips + RECALLED banner (Rondo),
   ELIMINATED sweep on a wipe, matchId remount key, Smash Point bar, row reorder.
   ========================================================================== */

import React, { memo, useCallback, useEffect, useMemo, useRef, useState, createContext, useContext } from 'react';
import { useSortedTeams, isPlayerDead, isRondoMap, Player, MatchData, SortedTeam } from '../shared/hooks/unsortteams';
import { useRecallEvents, useRecallsUsed, useRecallBanner, RecallEvent, RecallsUsed } from '../shared/hooks/recallEvents';
import RecalledOverlay from '../shared/components/RecalledOverlay';
import SmashPointBar from '../shared/components/SmashPointBar';
import { TeamLogo } from '../shared/components/TeamLogo';
import { EASE_STEP, DUR_REORDER } from './shell';
import { FONT, FONT_HEAD, GOLD, KNOCK, DEAD, WHITE, DIM_TEXT, apiOn, palette, rowBg, hexA, mix, Theme11Palette } from './kit';

export interface TableProps {
  tournament: { primaryColor?: string; secondaryColor?: string; [k: string]: any };
  round?: { apiEnable?: boolean; [k: string]: any } | null;
  match?: { _id?: string; map?: string; [k: string]: any } | null;
  matchData?: MatchData | null;
  overallData?: any;
}

export type TableMode = 'stats' | 'data';

/* ── geometry (1920×1080 canvas) ── */
export const PANEL_W = 440;
const PANEL_RIGHT = 28;
const HEADER_H = 40;
const LEGEND_H = 36;
const TOP = 150;
const BOTTOM_ROOM = 90; // smash point bar under the legend
const ROW_GAP = 2; // the thin line between rows
const COL = { rank: 44, logo: 54, status: 96, recall: 70, elims: 62, total: 66 };

const LOW = '#F08A24';

/* points for 'stats' mode: previous total + this match (useSortedTeams fills totalPoints) */
const teamPoints = (t: any): number =>
  Number(t?.totalPoints ?? t?.points ?? Number(t?.placePoints ?? 0) + Number(t?.totalKills ?? 0)) || 0;

const recallKey = (p: any): string => String(p?.uId ?? p?._id ?? p?.playerName ?? '');

interface Ctx {
  pal: Theme11Palette;
  mode: TableMode;
  api: boolean;
  recall: RecallsUsed;
}
const TableCtx = createContext<Ctx>({
  pal: palette(null),
  mode: 'stats',
  api: false,
  recall: { on: false, used: {} },
});

const KEYFRAMES = `
@keyframes t11-row { from { opacity: 0; transform: translateX(40px); } to { opacity: 1; transform: none; } }
@keyframes t11-tick { 0% { transform: translateY(60%); opacity: 0; } 100% { transform: none; opacity: 1; } }
@keyframes t11-panel { from { opacity: 0; transform: translateX(60px); } to { opacity: 1; transform: none; } }
.t11-row { animation: t11-row 420ms cubic-bezier(.16,1,.3,1) both; }
.t11-tick { display: inline-block; animation: t11-tick 260ms cubic-bezier(.16,1,.3,1) both; }
.t11-panel { animation: t11-panel 480ms cubic-bezier(.16,1,.3,1) both; }
`;

/* ── one status bar per player ── */
interface BarProps {
  player: Player;
  api: boolean;
  height: number;
  width: number;
  /** alive colour: the tournament secondary colour (gold by default) */
  alive?: string;
}

export const StatusBar = memo(
  ({ player, api, height, width, alive = GOLD }: BarProps) => {
    const dead = isPlayerDead(player);
    // Knocked / health only exist when the game API feeds the round.
    const knocked = api && player.liveState === 4;
    const ratio = dead ? 0 : api ? Math.max(0, Math.min(1, (player.health ?? 100) / (player.healthMax || 100))) : 1;
    const color = dead ? 'transparent' : knocked ? KNOCK : api && ratio < 0.3 ? LOW : alive;
    return (
      <div
        data-bar={dead ? 'dead' : knocked ? 'knocked' : 'alive'}
        style={{ position: 'relative', width, height, background: DEAD, overflow: 'hidden', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.06)' }}
      >
        <div
          style={{
            position: 'absolute',
            left: 0,
            bottom: 0,
            width: '100%',
            height: `${(knocked ? 1 : ratio) * 100}%`,
            background: color,
            transition: 'height 300ms ease, background-color 300ms ease',
          }}
        />
      </div>
    );
  },
  (a, b) =>
    a.player.health === b.player.health &&
    a.player.healthMax === b.player.healthMax &&
    a.player.liveState === b.player.liveState &&
    a.player.bHasDied === b.player.bHasDied &&
    a.api === b.api &&
    a.height === b.height &&
    a.width === b.width &&
    a.alive === b.alive
);
StatusBar.displayName = 'StatusBar';

const Bolt = ({ available, height, color = GOLD }: { available: boolean; height: number; color?: string }) => (
  <svg width={height * 0.5} height={height} viewBox="0 0 16 32" style={{ display: 'block', flex: 'none' }} aria-hidden>
    <path
      d="M7 0 H16 L11.5 12 H16 L4 32 L6.5 17 H0.5 Z"
      fill={available ? color : 'rgba(255,255,255,0.08)'}
      stroke={available ? color : 'rgba(255,255,255,0.3)'}
      strokeWidth={1.2}
    />
  </svg>
);

/* ── the cells of one row ── */
const Cells = memo(({ team, rank, rowH }: { team: any; rank: number; rowH: number }) => {
  const { mode, api, recall, pal } = useContext(TableCtx);
  const dead = !!team.isAllDead;
  const players: Player[] = team.players || [];
  const txt = dead ? DIM_TEXT : WHITE;
  const numSize = Math.round(rowH * 0.66);
  const barH = Math.round(rowH * 0.66);
  const n = Math.max(1, players.length);
  const barW = Math.max(6, Math.min(12, Math.floor((COL.status - 18 - (n - 1) * 4) / n)));
  const cell: React.CSSProperties = { flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: FONT, fontWeight: 700, lineHeight: 1 };
  const firing = api && players.some((p: any) => p.isFiring);
  const pts = teamPoints(team);

  return (
    <div style={{ display: 'flex', alignItems: 'stretch', height: '100%', width: '100%' }}>
      {/* rank — gold number on the dark edge */}
      <div style={{ ...cell, width: COL.rank, background: 'rgba(0,0,0,.28)', color: dead ? DIM_TEXT : pal.gold, fontSize: numSize, fontVariantNumeric: 'tabular-nums' }}>
        {firing ? <span style={{ color: KNOCK, fontSize: Math.round(rowH * 0.5) }}>●</span> : rank}
      </div>

      {/* logo block — the lighter square */}
      <div
        style={{
          ...cell,
          width: COL.logo,
          background: 'rgba(255,255,255,.07)',
          padding: Math.round(rowH * 0.1),
          boxSizing: 'border-box',
          filter: dead ? 'grayscale(1)' : 'none',
          opacity: dead ? 0.45 : 1,
        }}
      >
        <TeamLogo
          logo={team.teamLogo}
          flag={team.teamFlag}
          fallback="/def_logo.png"
          alt=""
          style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
          onError={(e: React.SyntheticEvent<HTMLImageElement>) => {
            (e.target as HTMLImageElement).src = '/def_logo.png';
          }}
        />
      </div>

      {/* team tag */}
      <div
        style={{
          ...cell,
          flex: 1,
          minWidth: 0,
          justifyContent: 'flex-start',
          paddingLeft: 12,
          color: txt,
          fontSize: Math.round(rowH * 0.62),
          letterSpacing: '0.03em',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        {String(team.teamTag ?? team.teamName ?? '').toUpperCase()}
      </div>

      {/* status bars */}
      <div style={{ ...cell, width: COL.status, gap: 4 }}>
        {players.length === 0 ? (
          <span style={{ color: DIM_TEXT, fontSize: Math.round(rowH * 0.45), letterSpacing: '0.12em' }}>MISS</span>
        ) : (
          players.map((p) => <StatusBar key={p._id} player={p} api={api} height={barH} width={barW} alive={pal.gold} />)
        )}
      </div>

      {/* recall pips (Rondo only) */}
      {recall.on && (
        <div style={{ ...cell, width: COL.recall, gap: 2, opacity: dead ? 0.4 : 1 }}>
          {players.map((p) => (
            <Bolt key={p._id} available={(recall.used[recallKey(p)] || 0) < 1} height={Math.round(barH * 0.9)} color={pal.gold} />
          ))}
        </div>
      )}

      {/* ELIMS */}
      <div style={{ ...cell, width: COL.elims, color: txt, fontSize: numSize, fontVariantNumeric: 'tabular-nums', overflow: 'hidden' }}>
        <span key={team.totalKills} className="t11-tick">{team.totalKills ?? 0}</span>
      </div>

      {/* TOTAL (Live Stats only) */}
      {mode === 'stats' && (
        <div style={{ ...cell, width: COL.total, color: dead ? DIM_TEXT : pal.gold, fontSize: numSize, fontVariantNumeric: 'tabular-nums', background: 'rgba(0,0,0,.18)', overflow: 'hidden' }}>
          <span key={pts} className="t11-tick">{pts}</span>
        </div>
      )}
    </div>
  );
});
Cells.displayName = 'Cells';

/* ── ELIMINATED sweep on a wipe (same 2.5s / 3.3s lifecycle as Theme9) ── */
const EliminatedSweep = memo(({ rowH, onDone }: { rowH: number; onDone: () => void }) => {
  const { pal } = useContext(TableCtx);
  const [phase, setPhase] = useState<'in' | 'out'>('in');
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const raf = requestAnimationFrame(() => setOpen(true));
    const t1 = setTimeout(() => setPhase('out'), 2500);
    const t2 = setTimeout(onDone, 3300);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [onDone]);
  const shown = phase === 'in' && open;
  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 20, overflow: 'hidden', pointerEvents: 'none' }}>
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          height: '100%',
          width: shown ? '100%' : '0%',
          background: `linear-gradient(90deg, ${DEAD} 0%, ${mix(pal.deep, DEAD, 0.4)} 60%, ${hexA(pal.gold, 0.5)} 100%)`,
          transition: phase === 'in' ? 'width 1.2s cubic-bezier(.22,1,.36,1)' : 'width .6s cubic-bezier(.55,0,1,.45)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <span
          style={{
            fontFamily: FONT_HEAD,
            fontWeight: 700,
            fontSize: Math.round(rowH * 0.62),
            letterSpacing: '0.25em',
            color: WHITE,
            opacity: shown ? 1 : 0,
            transition: 'opacity .3s ease .5s',
            whiteSpace: 'nowrap',
          }}
        >
          ELIMINATED
        </span>
      </div>
    </div>
  );
});
EliminatedSweep.displayName = 'EliminatedSweep';

/* ── one positioned row ── */
const Row = memo(
  ({ team, index, rowH, ready, recallEvents }: { team: any; index: number; rowH: number; ready: boolean; recallEvents: RecallEvent[] }) => {
    const { pal } = useContext(TableCtx);
    const wasDead = useRef(team.isAllDead);
    const [sweepKey, setSweepKey] = useState(0);
    const [sweep, setSweep] = useState(false);
    const delay = useRef(Math.min(index, 20) * 30).current;
    const done = useCallback(() => setSweep(false), []);

    useEffect(() => {
      if (team.isAllDead && !wasDead.current) {
        setSweepKey((k) => k + 1);
        setSweep(true);
      }
      if (!team.isAllDead && wasDead.current) setSweep(false);
      wasDead.current = team.isAllDead;
    }, [team.isAllDead]);

    const teamKey = String(team._id ?? team.teamId ?? '');
    const rowRecalls = useMemo(() => recallEvents.filter((e) => e.teamId === teamKey), [recallEvents, teamKey]);
    const { current: recalled, onDone: recallDone } = useRecallBanner(rowRecalls);
    const dead = !!team.isAllDead;

    return (
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: index * (rowH + ROW_GAP),
          height: rowH,
          transition: ready ? `top ${DUR_REORDER}ms ${EASE_STEP}` : 'none',
        }}
      >
        <div
          className="t11-row"
          style={{
            animationDelay: `${delay}ms`,
            position: 'relative',
            height: '100%',
            background: dead ? `linear-gradient(90deg, ${DEAD}, ${mix(pal.deep, DEAD, 0.5)})` : rowBg(pal.purple, pal.deep, pal.gold),
          }}
        >
          {team.hasOutsideBlueCircle && !dead && (
            <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg, rgba(59,139,255,.32), rgba(59,139,255,0) 70%)', pointerEvents: 'none' }} />
          )}
          <Cells team={team} rank={index + 1} rowH={rowH} />
          {sweep && <EliminatedSweep key={sweepKey} rowH={rowH} onDone={done} />}
          {recalled && <RecalledOverlay key={recalled.bannerKey} playerName={recalled.playerName} rowHeight={rowH} onDone={recallDone} />}
        </div>
      </div>
    );
  }
);
Row.displayName = 'Row';

const Swatch = ({ color }: { color: string }) => (
  <span style={{ display: 'inline-block', width: 14, height: 14, background: color, boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.25)' }} />
);
const Key = ({ color, label }: { color: React.ReactNode; label: string }) => (
  <span data-key={label} style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
    {label}
    {typeof color === 'string' ? <Swatch color={color} /> : color}
  </span>
);

/* ── the table ── */
export const StatusTable: React.FC<TableProps & { mode: TableMode }> = ({ mode, tournament, round, match, matchData, overallData }) => {
  const sorted: SortedTeam[] = useSortedTeams(matchData, overallData, mode === 'stats' ? 'liveUntilDead' : 'live');
  // Live Data = this match only: most kills first.
  const teams = useMemo(
    () => (mode === 'data' ? [...sorted].sort((a, b) => (b.totalKills || 0) - (a.totalKills || 0)) : sorted),
    [sorted, mode]
  );
  const recallEvents = useRecallEvents(matchData, match as any);
  const recall = useRecallsUsed(matchData, match as any, recallEvents);
  const api = apiOn(round);
  const isRondo = isRondoMap(match?.map);
  const pal = useMemo(() => palette(tournament), [tournament]);
  const ctx = useMemo<Ctx>(() => ({ pal, mode, api, recall }), [pal, mode, api, recall]);

  const [ready, setReady] = useState(false);
  useEffect(() => {
    const raf = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  // whole-pixel rows that fit between the header and the smash point bar
  const rowH = useMemo(() => {
    const avail = 1080 - TOP - HEADER_H - LEGEND_H - BOTTOM_ROOM;
    const n = Math.max(1, teams.length);
    return Math.max(24, Math.min(44, Math.floor(avail / n) - ROW_GAP));
  }, [teams.length]);

  if (!matchData) {
    return (
      <div style={{ width: 1920, height: 1080, position: 'relative' }}>
        <div style={{ position: 'absolute', right: PANEL_RIGHT, top: TOP, color: WHITE, fontFamily: FONT, fontSize: 26 }}>No match data</div>
      </div>
    );
  }

  const head: React.CSSProperties = {
    flex: 'none',
    textAlign: 'center',
    fontFamily: FONT_HEAD,
    fontWeight: 700,
    fontSize: 22,
    letterSpacing: '0.04em',
    color: pal.ink,
    lineHeight: 1,
  };
  const listH = teams.length * (rowH + ROW_GAP);

  return (
    <TableCtx.Provider value={ctx}>
      <div style={{ width: 1920, height: 1080, position: 'relative' }}>
        <style>{KEYFRAMES}</style>
        <div className="t11-panel" style={{ position: 'absolute', right: PANEL_RIGHT, top: TOP, width: PANEL_W }}>
          {/* header */}
          <div style={{ height: HEADER_H, display: 'flex', alignItems: 'center', background: pal.header }}>
            <span style={{ ...head, width: COL.rank }}>#</span>
            <span style={{ ...head, width: COL.logo }} />
            <span style={{ ...head, flex: 1, textAlign: 'left', paddingLeft: 12 }}>TEAMS</span>
            <span style={{ ...head, width: COL.status }}>STATUS</span>
            {recall.on && <span style={{ ...head, width: COL.recall }}>RECALL</span>}
            <span style={{ ...head, width: COL.elims }}>ELIMS</span>
            {mode === 'stats' && <span style={{ ...head, width: COL.total }}>TOTAL</span>}
          </div>

          {/* rows (a 2px line of the panel colour shows between them) */}
          <div style={{ position: 'relative', height: listH, background: hexA(pal.gold, 0.25), marginTop: ROW_GAP }}>
            {teams.map((team, i) => (
              <Row key={`${matchData?._id ?? 'nomatch'}:${team._id}`} team={team} index={i} rowH={rowH} ready={ready} recallEvents={recallEvents} />
            ))}
          </div>

          {/* legend — KNOCKOUT only when the API can see knocks */}
          <div
            data-testid="t11-legend"
            style={{
              height: LEGEND_H,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: isRondo ? 18 : 30,
              background: pal.deep,
              fontFamily: FONT,
              fontWeight: 700,
              fontSize: 19,
              letterSpacing: '0.06em',
              color: WHITE,
            }}
          >
            <Key color={pal.gold} label="ALIVE" />
            {api && <Key color={KNOCK} label="KNOCKOUT" />}
            <Key color={DEAD} label="ELIMINATED" />
            {isRondo && (
              <Key
                label="RECALL"
                color={
                  <span style={{ display: 'inline-flex', gap: 2 }}>
                    <Bolt available height={16} color={pal.gold} />
                  </span>
                }
              />
            )}
          </div>

          <div style={{ marginTop: 16, marginLeft: PANEL_W - 420, width: 420 }}>
            <SmashPointBar match={match as any} tournament={tournament as any} height={36} />
          </div>
        </div>
      </div>
    </TableCtx.Provider>
  );
};

export default StatusTable;
