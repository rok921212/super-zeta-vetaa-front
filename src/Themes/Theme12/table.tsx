/* ============================================================================
   THEME12 · Live team list (PMGC style) — shared by LiveStats and LiveData
   ----------------------------------------------------------------------------
   Right edge of the screen, under the game minimap (ref 02_hud_full.jpg):
     LEADER CARD  big "#1", the leading team's player photos, red band with
                  flag · logo · tag
     HEADER       RANK | TEAM | ALIVE | PTS | ELIMS
     ROWS         red rank cell · flag · logo · tag · 4 alive bars · numbers
     LEGEND       ■ ALIVE  ■ KNOCKED  ■ ELIMINATED   (+ RECALL on Rondo)

   mode 'stats' (Live Stats): previous total + this game's kills
     (useSortedTeams 'liveUntilDead'); PTS = that number.
   mode 'data'  (Live Data):  this match only, most kills first, no PTS.

   Logic kept from Theme11/Theme9: sorting hooks, recall pips + RECALLED banner
   (Rondo), ELIMINATED sweep on a wipe, matchId remount key, Smash Point bar,
   animated re-order. Manual events (round API off): no knocks, no health.
   ========================================================================== */

import React, { memo, useCallback, useEffect, useMemo, useRef, useState, createContext, useContext } from 'react';
import { useSortedTeams, isPlayerDead, isRondoMap, Player, MatchData, SortedTeam } from '../shared/hooks/unsortteams';
import { useRecallEvents, useRecallsUsed, useRecallBanner, RecallEvent, RecallsUsed } from '../shared/hooks/recallEvents';
import RecalledOverlay from '../shared/components/RecalledOverlay';
import SmashPointBar from '../shared/components/SmashPointBar';
import { TeamLogo } from '../shared/components/TeamLogo';
import { playerPhoto } from '../shared/playerPhoto';
import { EASE_STEP, DUR_REORDER } from './shell';
import { FONT, FONT_HEAD, ALIVE, KNOCK, DEAD, WHITE, DIM_TEXT, INK, ROW, ROW_ALT, apiOn, palette, hexA, mix, Theme12Palette } from './kit';

export interface TableProps {
  tournament: { primaryColor?: string; secondaryColor?: string; [k: string]: any };
  round?: { apiEnable?: boolean; [k: string]: any } | null;
  match?: { _id?: string; map?: string; [k: string]: any } | null;
  matchData?: MatchData | null;
  overallData?: any;
}

export type TableMode = 'stats' | 'data';

/* ── geometry (1920×1080 canvas) ── */
export const PANEL_W = 300;
const PANEL_RIGHT = 10;
const TOP = 244; // below the game's minimap
const CARD_H = 150;
const HEADER_H = 24;
const LEGEND_H = 26;
const BOTTOM_ROOM = 64;
const ROW_GAP = 1;
const COL = { rank: 30, flag: 30, logo: 32, alive: 50, recall: 44, pts: 30, elims: 34 };
const LOW = '#F08A24';
const DEF_CHAR = '/def_char.avif';

const teamPoints = (t: any): number =>
  Number(t?.totalPoints ?? t?.points ?? Number(t?.placePoints ?? 0) + Number(t?.totalKills ?? 0)) || 0;
const recallKey = (p: any): string => String(p?.uId ?? p?._id ?? p?.playerName ?? '');
const tagOf = (t: any): string => String(t?.teamTag ?? t?.teamName ?? '').toUpperCase();

interface Ctx { pal: Theme12Palette; mode: TableMode; api: boolean; recall: RecallsUsed }
const TableCtx = createContext<Ctx>({ pal: palette(null), mode: 'stats', api: false, recall: { on: false, used: {} } });

const KEYFRAMES = `
@keyframes t12-row { from { opacity: 0; transform: translateX(36px); } to { opacity: 1; transform: none; } }
@keyframes t12-tick { 0% { transform: translateY(70%); opacity: 0; } 100% { transform: none; opacity: 1; } }
@keyframes t12-panel { from { clip-path: inset(0 0 0 100%); } to { clip-path: inset(0 0 0 0); } }
@keyframes t12-card { from { opacity: 0; transform: translateX(40px); } to { opacity: 1; transform: none; } }
@keyframes t12-flash { 0% { background: rgba(255,255,255,.85); } 100% { background: transparent; } }
.t12-row { animation: t12-row 380ms cubic-bezier(.16,1,.3,1) both; }
.t12-tick { display: inline-block; animation: t12-tick 240ms cubic-bezier(.16,1,.3,1) both; }
.t12-panel { animation: t12-panel 520ms cubic-bezier(.16,1,.3,1) both; }
.t12-card { animation: t12-card 460ms cubic-bezier(.16,1,.3,1) both; }
.t12-flash { animation: t12-flash 500ms ease-out both; }
`;

/* ── one alive bar per player (green alive, red knocked, grey eliminated) ── */
export const StatusBar = memo(
  ({ player, api, height, width }: { player: Player; api: boolean; height: number; width: number; alive?: string }) => {
    const dead = isPlayerDead(player);
    const knocked = api && player.liveState === 4;
    const ratio = dead ? 0 : api ? Math.max(0, Math.min(1, (player.health ?? 100) / (player.healthMax || 100))) : 1;
    const color = knocked ? KNOCK : api && ratio < 0.3 ? LOW : ALIVE;
    return (
      <div data-bar={dead ? 'dead' : knocked ? 'knocked' : 'alive'} style={{ position: 'relative', width, height, background: dead ? DEAD : 'rgba(255,255,255,.1)' }}>
        {!dead && (
          <div style={{ position: 'absolute', left: 0, bottom: 0, width: '100%', height: `${(knocked ? 1 : ratio) * 100}%`, background: color, transition: 'height 300ms ease, background-color 300ms ease' }} />
        )}
      </div>
    );
  },
  (a, b) =>
    a.player.health === b.player.health && a.player.healthMax === b.player.healthMax && a.player.liveState === b.player.liveState &&
    a.player.bHasDied === b.player.bHasDied && a.api === b.api && a.height === b.height && a.width === b.width
);
StatusBar.displayName = 'StatusBar';

const Bolt = ({ available, height, color }: { available: boolean; height: number; color: string }) => (
  <svg width={height * 0.5} height={height} viewBox="0 0 16 32" style={{ display: 'block', flex: 'none' }} aria-hidden>
    <path d="M7 0 H16 L11.5 12 H16 L4 32 L6.5 17 H0.5 Z" fill={available ? color : 'rgba(255,255,255,0.08)'} stroke={available ? color : 'rgba(255,255,255,0.3)'} strokeWidth={1.2} />
  </svg>
);

/* ── leader card: "#1", the leading team's players, red band with flag/logo/tag ── */
const LeaderCard = memo(({ team }: { team: SortedTeam | undefined }) => {
  const { pal } = useContext(TableCtx);
  if (!team) return null;
  const players = (team.players || []).slice(0, 4);
  const id = String(team._id ?? team.teamId ?? '');
  return (
    <div key={id} className="t12-card" style={{ position: 'relative', height: CARD_H, overflow: 'hidden', background: `linear-gradient(160deg, ${mix(pal.gold, '#ffffff', 0.08)} 0%, ${pal.gold} 45%, ${mix(pal.gold, '#000000', 0.45)} 100%)` }}>
      {/* players, standing behind the band */}
      <div style={{ position: 'absolute', left: 54, right: 0, top: 6, bottom: 34, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
        {players.map((p, i) => (
          <img
            key={p._id || i}
            src={playerPhoto(p.picUrl) || DEF_CHAR}
            alt=""
            onError={(e) => { (e.target as HTMLImageElement).src = DEF_CHAR; }}
            style={{ height: '112%', width: `${100 / Math.max(players.length, 1)}%`, objectFit: 'cover', objectPosition: 'top center', marginLeft: i ? -10 : 0, filter: isPlayerDead(p) ? 'grayscale(1) brightness(.6)' : 'none' }}
          />
        ))}
      </div>
      <div style={{ position: 'absolute', left: 8, top: 2, fontFamily: FONT_HEAD, fontWeight: 800, fontStyle: 'italic', fontSize: 62, lineHeight: 1, color: WHITE, textShadow: '0 3px 10px rgba(0,0,0,.45)' }}>#1</div>
      {/* band */}
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 34, display: 'flex', alignItems: 'center', gap: 8, padding: '0 10px', background: `linear-gradient(90deg, ${mix(pal.gold, '#000000', 0.35)} 0%, ${pal.gold} 100%)` }}>
        {team.teamFlag && <img src={team.teamFlag} alt="" style={{ height: 18, width: 26, objectFit: 'cover' }} onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />}
        <TeamLogo logo={team.teamLogo} fallback="/def_logo.png" alt="" style={{ height: 26, width: 26, objectFit: 'contain' }} />
        <span style={{ fontFamily: FONT_HEAD, fontWeight: 800, fontSize: 26, color: WHITE, letterSpacing: '0.02em', lineHeight: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{tagOf(team)}</span>
      </div>
    </div>
  );
});
LeaderCard.displayName = 'LeaderCard';

/* ── the cells of one row ── */
const Cells = memo(({ team, rank, rowH }: { team: any; rank: number; rowH: number }) => {
  const { mode, api, recall, pal } = useContext(TableCtx);
  const dead = !!team.isAllDead;
  const players: Player[] = team.players || [];
  const txt = dead ? DIM_TEXT : WHITE;
  const num = Math.round(rowH * 0.66);
  const barH = Math.round(rowH * 0.62);
  const n = Math.max(1, players.length);
  const barW = Math.max(4, Math.min(8, Math.floor((COL.alive - 8 - (n - 1) * 3) / n)));
  const cell: React.CSSProperties = { flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: FONT, fontWeight: 800, lineHeight: 1 };
  const firing = api && players.some((p: any) => p.isFiring);
  const pts = teamPoints(team);

  return (
    <div style={{ display: 'flex', alignItems: 'stretch', height: '100%', width: '100%' }}>
      <div style={{ ...cell, width: COL.rank, background: dead ? DEAD : pal.gold, color: WHITE, fontSize: num, fontVariantNumeric: 'tabular-nums' }}>
        {firing ? <span style={{ fontSize: Math.round(rowH * 0.45) }}>●</span> : rank}
      </div>
      <div style={{ ...cell, width: COL.flag, opacity: dead ? 0.4 : 1 }}>
        {team.teamFlag ? <img src={team.teamFlag} alt="" style={{ width: 20, height: 13, objectFit: 'cover' }} onError={(e) => { (e.target as HTMLImageElement).style.visibility = 'hidden'; }} /> : null}
      </div>
      <div style={{ ...cell, width: COL.logo, padding: 3, boxSizing: 'border-box', filter: dead ? 'grayscale(1)' : 'none', opacity: dead ? 0.45 : 1 }}>
        <TeamLogo logo={team.teamLogo} fallback="/def_logo.png" alt="" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
      </div>
      <div style={{ ...cell, flex: 1, minWidth: 0, justifyContent: 'flex-start', paddingLeft: 6, color: txt, fontSize: Math.round(rowH * 0.64), letterSpacing: '0.01em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {tagOf(team)}
      </div>
      <div style={{ ...cell, width: COL.alive, gap: 3 }}>
        {players.length === 0
          ? <span style={{ color: DIM_TEXT, fontSize: Math.round(rowH * 0.42), letterSpacing: '0.1em' }}>MISS</span>
          : players.map((p) => <StatusBar key={p._id} player={p} api={api} height={barH} width={barW} />)}
      </div>
      {recall.on && (
        <div style={{ ...cell, width: COL.recall, gap: 1, opacity: dead ? 0.4 : 1 }}>
          {players.map((p) => <Bolt key={p._id} available={(recall.used[recallKey(p)] || 0) < 1} height={Math.round(barH * 0.95)} color={pal.gold} />)}
        </div>
      )}
      {mode === 'stats' && (
        <div style={{ ...cell, width: COL.pts, color: txt, fontSize: num, fontVariantNumeric: 'tabular-nums', overflow: 'hidden' }}>
          <span key={pts} className="t12-tick">{pts}</span>
        </div>
      )}
      <div style={{ ...cell, width: COL.elims, color: txt, fontSize: num, fontVariantNumeric: 'tabular-nums', overflow: 'hidden' }}>
        <span key={team.totalKills} className="t12-tick">{team.totalKills ?? 0}</span>
      </div>
    </div>
  );
});
Cells.displayName = 'Cells';

/* ── ELIMINATED sweep on a wipe (same 2.5 s / 3.3 s lifecycle as Theme9/11) ── */
const EliminatedSweep = memo(({ rowH, onDone }: { rowH: number; onDone: () => void }) => {
  const { pal } = useContext(TableCtx);
  const [phase, setPhase] = useState<'in' | 'out'>('in');
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const raf = requestAnimationFrame(() => setOpen(true));
    const t1 = setTimeout(() => setPhase('out'), 2500);
    const t2 = setTimeout(onDone, 3300);
    return () => { cancelAnimationFrame(raf); clearTimeout(t1); clearTimeout(t2); };
  }, [onDone]);
  const shown = phase === 'in' && open;
  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 20, overflow: 'hidden', pointerEvents: 'none' }}>
      <div
        style={{
          position: 'absolute', top: 0, left: 0, height: '100%', width: shown ? '100%' : '0%',
          background: `linear-gradient(90deg, ${pal.gold} 0%, ${mix(pal.gold, '#000000', 0.5)} 100%)`,
          transition: phase === 'in' ? 'width 1s cubic-bezier(.22,1,.36,1)' : 'width .5s cubic-bezier(.55,0,1,.45)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', transform: 'skewX(-12deg)', transformOrigin: 'left',
        }}
      >
        <span style={{ transform: 'skewX(12deg)', fontFamily: FONT_HEAD, fontWeight: 800, fontStyle: 'italic', fontSize: Math.round(rowH * 0.66), letterSpacing: '0.14em', color: WHITE, opacity: shown ? 1 : 0, transition: 'opacity .25s ease .4s', whiteSpace: 'nowrap' }}>
          ELIMINATED
        </span>
      </div>
    </div>
  );
});
EliminatedSweep.displayName = 'EliminatedSweep';

/* ── one positioned row ── */
const Row = memo(({ team, index, rowH, ready, recallEvents }: { team: any; index: number; rowH: number; ready: boolean; recallEvents: RecallEvent[] }) => {
  const wasDead = useRef(team.isAllDead);
  const [sweepKey, setSweepKey] = useState(0);
  const [sweep, setSweep] = useState(false);
  const delay = useRef(Math.min(index, 20) * 28).current;
  const done = useCallback(() => setSweep(false), []);
  useEffect(() => {
    if (team.isAllDead && !wasDead.current) { setSweepKey((k) => k + 1); setSweep(true); }
    if (!team.isAllDead && wasDead.current) setSweep(false);
    wasDead.current = team.isAllDead;
  }, [team.isAllDead]);
  const teamKey = String(team._id ?? team.teamId ?? '');
  const rowRecalls = useMemo(() => recallEvents.filter((e) => e.teamId === teamKey), [recallEvents, teamKey]);
  const { current: recalled, onDone: recallDone } = useRecallBanner(rowRecalls);
  const dead = !!team.isAllDead;
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: index * (rowH + ROW_GAP), height: rowH, transition: ready ? `top ${DUR_REORDER}ms ${EASE_STEP}` : 'none' }}>
      <div className="t12-row" style={{ animationDelay: `${delay}ms`, position: 'relative', height: '100%', background: dead ? 'rgba(20,16,17,.92)' : index % 2 ? ROW_ALT : ROW }}>
        {team.hasOutsideBlueCircle && !dead && (
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg, rgba(59,139,255,0) 30%, rgba(59,139,255,.35))', pointerEvents: 'none' }} />
        )}
        <Cells team={team} rank={index + 1} rowH={rowH} />
        {sweep && <EliminatedSweep key={sweepKey} rowH={rowH} onDone={done} />}
        {recalled && <RecalledOverlay key={recalled.bannerKey} playerName={recalled.playerName} rowHeight={rowH} onDone={recallDone} />}
      </div>
    </div>
  );
});
Row.displayName = 'Row';

const Swatch = ({ color }: { color: string }) => <span style={{ display: 'inline-block', width: 10, height: 10, background: color }} />;
const Key = ({ color, label }: { color: React.ReactNode; label: string }) => (
  <span data-key={label} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
    {typeof color === 'string' ? <Swatch color={color} /> : color}
    {label}
  </span>
);

/* ── the table ── */
export const StatusTable: React.FC<TableProps & { mode: TableMode }> = ({ mode, tournament, round, match, matchData, overallData }) => {
  const sorted: SortedTeam[] = useSortedTeams(matchData, overallData, mode === 'stats' ? 'liveUntilDead' : 'live');
  const teams = useMemo(() => (mode === 'data' ? [...sorted].sort((a, b) => (b.totalKills || 0) - (a.totalKills || 0)) : sorted), [sorted, mode]);
  const recallEvents = useRecallEvents(matchData, match as any);
  const recall = useRecallsUsed(matchData, match as any, recallEvents);
  const api = apiOn(round);
  const isRondo = isRondoMap(match?.map);
  const pal = useMemo(() => palette(tournament), [tournament]);
  const ctx = useMemo<Ctx>(() => ({ pal, mode, api, recall }), [pal, mode, api, recall]);

  const [ready, setReady] = useState(false);
  useEffect(() => { const raf = requestAnimationFrame(() => setReady(true)); return () => cancelAnimationFrame(raf); }, []);

  const rowH = useMemo(() => {
    const avail = 1080 - TOP - CARD_H - HEADER_H - LEGEND_H - BOTTOM_ROOM;
    const n = Math.max(1, teams.length);
    return Math.max(18, Math.min(36, Math.floor(avail / n) - ROW_GAP));
  }, [teams.length]);

  if (!matchData) {
    return (
      <div style={{ width: 1920, height: 1080, position: 'relative' }}>
        <div style={{ position: 'absolute', right: PANEL_RIGHT, top: TOP, color: WHITE, fontFamily: FONT, fontSize: 24 }}>No match data</div>
      </div>
    );
  }

  const head: React.CSSProperties = { flex: 'none', textAlign: 'center', fontFamily: FONT_HEAD, fontWeight: 700, fontSize: 13, letterSpacing: '0.08em', color: WHITE, lineHeight: 1 };
  const listH = teams.length * (rowH + ROW_GAP);

  return (
    <TableCtx.Provider value={ctx}>
      <div style={{ width: 1920, height: 1080, position: 'relative' }}>
        <style>{KEYFRAMES}</style>
        <div className="t12-panel" style={{ position: 'absolute', right: PANEL_RIGHT, top: TOP, width: PANEL_W, boxShadow: '0 10px 30px rgba(0,0,0,.45)' }}>
          {mode === 'stats' && <LeaderCard team={teams[0]} />}
          <div style={{ height: HEADER_H, display: 'flex', alignItems: 'center', background: INK, borderBottom: `2px solid ${pal.gold}` }}>
            <span style={{ ...head, width: COL.rank }}>RANK</span>
            <span style={{ ...head, flex: 1, textAlign: 'left', paddingLeft: COL.flag + COL.logo + 6 }}>TEAM</span>
            <span style={{ ...head, width: COL.alive }}>ALIVE</span>
            {recall.on && <span style={{ ...head, width: COL.recall }}>RECALL</span>}
            {mode === 'stats' && <span style={{ ...head, width: COL.pts }}>PTS</span>}
            <span style={{ ...head, width: COL.elims }}>ELIMS</span>
          </div>
          <div style={{ position: 'relative', height: listH, background: hexA('#000000', 0.6) }}>
            {teams.map((team, i) => (
              <Row key={`${matchData?._id ?? 'nomatch'}:${team._id}`} team={team} index={i} rowH={rowH} ready={ready} recallEvents={recallEvents} />
            ))}
          </div>
          <div data-testid="t12-legend" style={{ height: LEGEND_H, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: isRondo ? 10 : 16, background: INK, fontFamily: FONT, fontWeight: 700, fontSize: 14, letterSpacing: '0.06em', color: WHITE }}>
            <Key color={ALIVE} label="ALIVE" />
            {api && <Key color={KNOCK} label="KNOCKED" />}
            <Key color={DEAD} label="ELIMINATED" />
            {isRondo && <Key label="RECALL" color={<Bolt available height={13} color={pal.gold} />} />}
          </div>
          <div style={{ marginTop: 10, width: PANEL_W }}>
            <SmashPointBar match={match as any} tournament={tournament as any} height={30} />
          </div>
        </div>
      </div>
    </TableCtx.Provider>
  );
};

export default StatusTable;
