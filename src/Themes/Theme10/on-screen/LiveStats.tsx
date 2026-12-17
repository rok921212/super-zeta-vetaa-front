// THEME10 LIVE STATS — the slot list, right side of the screen.
// NOTE: SocketManager import removed — PublicThemeRenderer owns the single
// socket and passes matchData / overallData as props. Order, totals, death
// and recall state all come from the shared hooks (useSortedTeams
// 'liveUntilDead' = previous total + this game's kills, like every theme).
//
//   ┌──────────────────────────────────────┐
//   │ #1      [players of the #1 team]     │  HERO (theme colour, 45° stripes)
//   │ [logo]  TEAM NAME              PTS   │
//   ├──────────────────────────────────────┤
//   │ RANK  TEAM        ALIVE [RECALL] PTS ELIMS │  white header
//   │  1  [logo] RoW       ▌▌▌▌          3    3  │  rows (▸ = firing)
//   │ 📷  [logo] 4k        ▌▌▌▌          3    3  │  ← the team on camera
//   └──────────────────────────────────────┘
//   ALIVE · KNOCKED · ELIMINATED [· RECALL]
//
// One logo cell per team: TeamLogo switches logo ↔ flag on the shared clock
// (DisplayHud SWITCH FLAGS), so there is no separate flag column.
// Bullet + zone: the rank number becomes a bullet while the team is firing,
// and the row gets a blue wash while it is outside the zone.
// Camera: the game's observing player (relay /local/feed/observing-player)
// → its team's rank number turns into a camera and the row is outlined.
// Motion (shell.tsx): the panel opens in the three slanted steps; rows slide
// to their new place; ELIMINATED sweeps a row on the slant; RECALLED (Rondo)
// via the shared RecalledOverlay.
import React, { createContext, memo, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  useSortedTeams,
  isPlayerDead,
  isRondoMap,
  type Player,
  type MatchData,
  type SortedTeam,
} from '../../shared/hooks/unsortteams';
import { useRecallEvents, useRecallsUsed, useRecallBanner, type RecallEvent } from '../../shared/hooks/recallEvents';
import { useObservedTeamId } from '../../shared/hooks/observedPlayer';
import RecalledOverlay from '../../shared/components/RecalledOverlay';
import SmashPointBar from '../../shared/components/SmashPointBar';
import { TeamLogo } from '../../shared/components/TeamLogo';
import { playerPhoto } from '../../shared/playerPhoto.ts';
import { HelmetHealth, HelmetSwatch, HELMET_RATIO } from '../helmet';
import { useTopStatsOn } from '../../shared/hooks/logoFlagSwitch';
import { useTeamAverages, avg1, type TeamAverages } from '../../shared/hooks/teamAverages';
import { mmss, thousands } from '../kit';
import {
  FONT, MIN_TEXT, DEF_CHAR, DEF_LOGO, usePalette, fit, Squeeze, TEXT_SHADOW,
  SlantLayer, useThreeStep, useMounted, WIPE_MS, EASE, type Palette,
} from '../shell';

interface Tournament { _id?: string; primaryColor?: string; secondaryColor?: string; }
interface Round { _id?: string; apiEnable?: boolean; }
interface Match { _id?: string; map?: string; }

interface LiveStatsProps {
  tournament: Tournament;
  round?: Round | null;
  match?: Match | null;
  matchData?: MatchData | null;
  overallData?: any;
  /** Every match of the round (the #1 STATS averages). */
  matchDatas?: any[];
}

/** Points shown in PTS (same helper as Theme9). */
const teamPoints = (t: any): number =>
  Number(t?.totalPoints ?? t?.points ?? t?.matchPoints ?? Number(t?.placePoints ?? 0) + Number(t?.totalKills ?? 0)) || 0;

/* ---------------- colours ---------------- */
const WHITE = '#FFFFFF';
const DEAD_TXT = '#A4A4AC';
const ALIVE = '#2BD47D';
const KNOCK = '#F0443A';
const TRACK = '#3A3A40';
const ZONE = '#3B8BFF';
const RECALL = '#7DE3FF';
const ROW_A = 'rgba(14,14,16,.92)';
const ROW_B = 'rgba(26,26,30,.92)';
const ROW_DEAD = 'rgba(10,10,12,.80)';

/* ---------------- geometry (1920×1080) ---------------- */
const PANEL_W = 580;
const PANEL_RIGHT = 16;
const PANEL_TOP = 24;
const HERO_H = 138;
const HERO_BAR_H = 56;
const HEADER_H = 40;
const LEGEND_H = 42;
const BOTTOM_RESERVE = 96; // legend + Smash Point bar + margin
// big readable rows (user: "text in theme10 livestats is very small")
const COL = { rank: 60, logo: 70, alive: 168, recall: 66, pts: 72, elims: 76 };
const REORDER_MS = 600;

/* ---------------- recall (Rondo) ---------------- */
const RECALLS_PER_PLAYER = 1;
const recallKey = (p: any): string => String(p?.uId ?? p?._id ?? p?.playerName ?? '');
interface RecallLeftInfo { on: boolean; used: Record<string, number>; }
const RecallLeftContext = createContext<RecallLeftInfo>({ on: false, used: {} });

interface Ctx { pal: Palette; observedId: string; apiEnabled: boolean; }
const T10Context = createContext<Ctx>({ pal: {} as Palette, observedId: '', apiEnabled: false });

const KEYFRAMES = `
@keyframes t10Tick { from { transform: translateY(-60%); opacity: 0 } to { transform: none; opacity: 1 } }
.t10-tick { display: inline-block; animation: t10Tick 380ms ${EASE}; }
@keyframes t10Cam { 0%,100% { opacity: 1 } 50% { opacity: .55 } }
.t10-cam { animation: t10Cam 1.4s ease-in-out infinite; }
@keyframes t10Elim {
  0% { clip-path: polygon(-60px 0, -60px 0, -120px 100%, -120px 100%) }
  18%, 82% { clip-path: polygon(-60px 0, calc(100% + 60px) 0, 100% 100%, -120px 100%) }
  100% { clip-path: polygon(calc(100% + 60px) 0, calc(100% + 60px) 0, 100% 100%, 100% 100%) }
}
.t10-elim { animation: t10Elim 2600ms ${EASE} forwards; }
@keyframes t10Slab { from { clip-path: polygon(0 0, 0 0, -60px 100%, -60px 100%) } to { clip-path: polygon(0 0, calc(100% + 60px) 0, 100% 100%, -60px 100%) } }
.t10-slab { animation: t10Slab 520ms ${EASE} both; }
@keyframes t10Stat { from { opacity: 0; transform: translateY(18px) scale(.9) } to { opacity: 1; transform: none } }
.t10-stat { animation: t10Stat 460ms ${EASE} both; }
@keyframes t10Shine { 0% { transform: translateX(-120%) skewX(-45deg) } 60%, 100% { transform: translateX(520%) skewX(-45deg) } }
.t10-shine { animation: t10Shine 5.5s ease-in-out infinite; }
`;

/* ---------------- small pieces ---------------- */
const CameraIcon = ({ size, color }: { size: number; color: string }) => (
  <svg width={size} height={size * 0.72} viewBox="0 0 36 26" aria-label="on camera" style={{ display: 'block' }}>
    <rect x="0" y="3" width="24" height="20" rx="3" fill={color} />
    <path d="M25 9 L36 3 V23 L25 17 Z" fill={color} />
    <circle cx="12" cy="13" r="5" fill="rgba(0,0,0,.45)" />
  </svg>
);

const BulletIcon = ({ size, color }: { size: number; color: string }) => (
  <svg viewBox="0 0 40 16" width={size} height={size * 0.4} aria-label="firing" style={{ display: 'block', flex: 'none' }}>
    <rect x="0" y="5" width="6" height="2" fill={color} opacity="0.5" />
    <rect x="0" y="9" width="9" height="2" fill={color} opacity="0.5" />
    <path d="M12 3 H30 C35 3 39 6 40 8 C39 10 35 13 30 13 H12 Z" fill={color} />
  </svg>
);

const RecallBolt = ({ available, width, height }: { available: boolean; width: number; height: number }) => (
  <svg width={width} height={height} viewBox="0 0 16 32" preserveAspectRatio="none" style={{ display: 'block', flex: 'none' }} aria-hidden>
    <path
      d="M7 0 H16 L11.5 12 H16 L4 32 L6.5 17 H0.5 Z"
      fill={available ? RECALL : 'rgba(255,255,255,0.08)'}
      stroke={available ? '#1B7FA6' : 'rgba(255,255,255,0.3)'}
      strokeWidth={1.2}
      vectorEffect="non-scaling-stroke"
    />
  </svg>
);


/** Blue wash while the team is outside the zone. */
const ZoneWash = () => (
  <div
    style={{
      position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 2,
      background: 'linear-gradient(90deg, rgba(59,139,255,.34), rgba(59,139,255,.08) 65%)',
      boxShadow: `inset 4px 0 0 ${ZONE}`,
    }}
  />
);

/** ELIMINATED sweeping across the row on the slant (one shot). */
const EliminatedSweep = memo(({ rowHeight, onDone }: { rowHeight: number; onDone: () => void }) => {
  const { pal } = useContext(T10Context);
  useEffect(() => {
    const t = setTimeout(onDone, 2700);
    return () => clearTimeout(t);
  }, [onDone]);
  return (
    <div
      className="t10-elim"
      style={{
        position: 'absolute', inset: 0, zIndex: 4, display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: `linear-gradient(90deg, #000, ${pal.block})`, pointerEvents: 'none',
      }}
    >
      <span style={{ fontFamily: FONT, fontSize: Math.max(MIN_TEXT, Math.round(rowHeight * 0.66)), color: WHITE, letterSpacing: '0.12em', lineHeight: 1 }}>
        ELIMINATED
      </span>
    </div>
  );
});
EliminatedSweep.displayName = 'EliminatedSweep';

/* ---------------- cells: rank/icon | logo | tag | alive | [recall] | pts | elims ---------------- */
/** Crisp dark edge + soft drop: white text reads on any row or theme colour. */
const STRONG_SHADOW = '0 0 2px rgba(0,0,0,.95), 0 2px 3px rgba(0,0,0,.7)';
const TeamCellsBase = ({ team, rank, rowHeight }: { team: SortedTeam; rank: number; rowHeight: number }) => {
  const { pal, observedId, apiEnabled } = useContext(T10Context);
  const recall = useContext(RecallLeftContext);
  const dead = !!team.isAllDead;
  const onCam = !!observedId && String(team.teamId ?? team._id) === observedId;
  const firing = !dead && !!team.hasFiring;
  const players: Player[] = team.players || [];
  const pts = teamPoints(team);
  const tag = String(team.teamTag ?? '').toUpperCase();

  const numFont = Math.max(MIN_TEXT + 6, Math.round(rowHeight * 0.84));
  const tagFont = Math.max(MIN_TEXT + 6, Math.round(rowHeight * 0.86));
  const barH = Math.round(rowHeight * 0.64);
  // helmets: as tall as the row allows, narrowed only when the players don't fit
  const helmetGap = 3;
  const helmetW = Math.min(Math.round(rowHeight * 0.74 * HELMET_RATIO), Math.floor((COL.alive - 8 - (Math.max(1, players.length) - 1) * helmetGap) / Math.max(1, players.length)));
  const helmetH = Math.round(helmetW / HELMET_RATIO);
  const n = Math.max(1, players.length);
    const boltW = Math.max(9, Math.min(13, Math.floor((COL.recall - 8 - (n - 1)) / n)));
  const txt = dead ? DEAD_TXT : WHITE;
  const shadow = dead ? '0 1px 2px rgba(0,0,0,.8)' : STRONG_SHADOW;
  const iconSize = Math.min(40, COL.rank - 12);
  const cell: React.CSSProperties = { flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center' };

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', display: 'flex', alignItems: 'stretch', fontFamily: FONT, lineHeight: 1 }}>
      {/* rank cell — the number gives way to an icon:
          firing → bullet, on camera → camera (white cell while on camera) */}
      <div
        style={{
          ...cell, width: COL.rank, background: dead ? '#2a2a2e' : onCam ? WHITE : pal.block,
          color: dead ? DEAD_TXT : WHITE, fontSize: numFont, fontVariantNumeric: 'tabular-nums', textShadow: onCam ? 'none' : shadow,
        }}
      >
        {firing ? (
          <BulletIcon size={iconSize} color={onCam ? KNOCK : WHITE} />
        ) : onCam ? (
          <span className="t10-cam"><CameraIcon size={iconSize} color={pal.onWhite} /></span>
        ) : (
          rank
        )}
      </div>

      {/* one logo cell — logo ↔ flag switch */}
      <div style={{ ...cell, width: COL.logo, padding: '2px 4px', boxSizing: 'border-box', filter: dead ? 'grayscale(1)' : 'none', opacity: dead ? 0.45 : 1 }}>
        <TeamLogo
          logo={team.teamLogo}
          flag={team.teamFlag}
          fallback={DEF_LOGO}
          alt=""
          style={{ maxWidth: '100%', maxHeight: rowHeight - 4, objectFit: 'contain' }}
        />
      </div>

      {/* tag — big; a long tag is squeezed, never cut */}
      <div style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', padding: '0 6px 0 4px', overflow: 'hidden' }}>
        <Squeeze style={{ fontSize: fit(tag, tagFont, 8), color: txt, letterSpacing: '0.03em', lineHeight: 1, textShadow: shadow }}>{tag}</Squeeze>
      </div>

      {/* alive bars */}
      <div style={{ ...cell, width: COL.alive, gap: helmetGap, background: 'rgba(0,0,0,.22)' }}>
        {players.length === 0 ? (
          <span style={{ fontSize: MIN_TEXT + 4, color: DEAD_TXT, letterSpacing: '0.12em' }}>MISS</span>
        ) : (
          players.map((p) => <HelmetHealth key={p._id} player={p} apiEnabled={apiEnabled} height={helmetH} width={helmetW} />)
        )}
      </div>

      {/* recall (Rondo) */}
      {recall.on && (
        <div style={{ ...cell, width: COL.recall, gap: 1, opacity: dead ? 0.4 : 1 }}>
          {players.map((p) => (
            <RecallBolt key={p._id} available={(recall.used[recallKey(p)] || 0) < RECALLS_PER_PLAYER} width={boltW} height={barH} />
          ))}
        </div>
      )}

      {/* PTS */}
      <div style={{ ...cell, width: COL.pts, color: txt, textShadow: shadow, fontSize: numFont, fontVariantNumeric: 'tabular-nums', overflow: 'hidden' }}>
        <span key={pts} className="t10-tick">{pts}</span>
      </div>

      {/* ELIMS */}
      <div style={{ ...cell, width: COL.elims, color: txt, textShadow: shadow, fontSize: numFont, fontVariantNumeric: 'tabular-nums', background: 'rgba(255,255,255,.06)', overflow: 'hidden' }}>
        <span key={team.totalKills} className="t10-tick">{team.totalKills}</span>
      </div>
    </div>
  );
};
const TeamCells = memo(TeamCellsBase);

/* ---------------- a row ---------------- */
interface RowProps {
  team: SortedTeam;
  index: number;
  rowHeight: number;
  transitionReady: boolean;
  recallEvents: RecallEvent[];
}

const TeamRowBase = ({ team, index, rowHeight, transitionReady, recallEvents }: RowProps) => {
  const { pal, observedId } = useContext(T10Context);
  const wasDeadRef = useRef(team.isAllDead);
  const [sweepKey, setSweepKey] = useState(0);
  const [sweep, setSweep] = useState(false);
  const sweepDone = useCallback(() => setSweep(false), []);

  // ELIMINATED re-fires on every wipe (a Rondo recall can bring them back).
  useEffect(() => {
    if (team.isAllDead && !wasDeadRef.current) {
      setSweepKey((k) => k + 1);
      setSweep(true);
    }
    if (!team.isAllDead && wasDeadRef.current) setSweep(false);
    wasDeadRef.current = team.isAllDead;
  }, [team.isAllDead]);

  const teamKey = String(team._id ?? team.teamId ?? '');
  const rowRecalls = useMemo(() => recallEvents.filter((e) => e.teamId === teamKey), [recallEvents, teamKey]);
  const { current: recallNow, onDone: recallDone } = useRecallBanner(rowRecalls);

  const dead = !!team.isAllDead;
  const onCam = !!observedId && String(team.teamId ?? team._id) === observedId;

  return (
    <div
      style={{
        position: 'absolute', left: 0, right: 0, top: index * rowHeight, height: rowHeight,
        transition: transitionReady ? `top ${REORDER_MS}ms ${EASE}` : 'none',
        zIndex: onCam ? 3 : 1,
      }}
    >
      <div
        style={{
          position: 'relative', width: '100%', height: rowHeight,
          background: dead ? ROW_DEAD : onCam ? `linear-gradient(90deg, ${pal.dark}, ${ROW_B})` : index % 2 ? ROW_B : ROW_A,
          boxShadow: onCam ? `inset 0 0 0 2px ${pal.onBlack}` : 'inset 0 -1px 0 rgba(255,255,255,.06)',
          opacity: dead ? 0.85 : 1,
        }}
      >
        {team.hasOutsideBlueCircle && !dead && <ZoneWash />}
        <TeamCells team={team} rank={index + 1} rowHeight={rowHeight} />
        {sweep && <EliminatedSweep key={sweepKey} rowHeight={rowHeight} onDone={sweepDone} />}
        {recallNow && (
          <RecalledOverlay key={recallNow.bannerKey} playerName={recallNow.playerName} rowHeight={rowHeight} fontSize={Math.max(MIN_TEXT, Math.round(rowHeight * 0.6))} onDone={recallDone} />
        )}
      </div>
    </div>
  );
};
const TeamRow = memo(TeamRowBase);

/* ---------------- hero: the #1 team ---------------- */
const HERO_PLAYER_W = 140;

const Hero = ({ team }: { team: SortedTeam }) => {
  const { pal } = useContext(T10Context);
  const players: Player[] = (team.players || []).slice(0, 4);
  const n = Math.max(1, players.length);
  const areaL = 96; // "#1" sits left of the players
  const areaW = PANEL_W - areaL - 8;
  const spread = n > 1 ? (areaW - HERO_PLAYER_W) / (n - 1) : 0;
  const startX = n > 1 ? areaL : areaL + (areaW - HERO_PLAYER_W) / 2;
  const dead = !!team.isAllDead;
  const name = String(team.teamName || team.teamTag || '').toUpperCase();
  const pts = teamPoints(team);

  return (
    <div style={{ position: 'relative', width: PANEL_W }}>
      <div style={{ position: 'relative', height: HERO_H, overflow: 'hidden', background: pal.panel }}>
        {/* 45° stripes, the theme's slant */}
        <div
          style={{
            position: 'absolute', inset: 0,
            background: 'repeating-linear-gradient(135deg, rgba(255,255,255,.07) 0 26px, rgba(255,255,255,0) 26px 70px)',
          }}
        />
        <div style={{ position: 'absolute', right: -40, top: 0, bottom: 0, width: 200, background: 'linear-gradient(90deg, rgba(0,0,0,0), rgba(0,0,0,.35))', transform: 'skewX(-45deg)' }} />
        <span style={{ position: 'absolute', left: 14, top: 8, fontFamily: FONT, fontSize: 92, lineHeight: 1, color: WHITE, textShadow: '0 4px 10px rgba(0,0,0,.4)' }}>#1</span>
        {players.map((p, i) => (
          <img
            key={p._id}
            src={playerPhoto(p.picUrl) || DEF_CHAR}
            alt=""
            decoding="async"
            onError={(e) => { (e.target as HTMLImageElement).src = DEF_CHAR; }}
            style={{
              position: 'absolute', bottom: 0, left: startX + i * spread, width: HERO_PLAYER_W, height: HERO_H - 6,
              objectFit: 'cover', objectPosition: 'top',
              filter: dead || isPlayerDead(p) ? 'grayscale(1) brightness(.65)' : 'drop-shadow(0 6px 10px rgba(0,0,0,.5))',
            }}
          />
        ))}
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 40, background: 'linear-gradient(180deg, rgba(0,0,0,0), rgba(0,0,0,.55))' }} />
        <div className="t10-shine" style={{ position: 'absolute', top: -20, bottom: -20, left: 0, width: 90, background: 'linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,.22), rgba(255,255,255,0))', pointerEvents: 'none' }} />
      </div>
      {/* name bar */}
      <div
        style={{
          position: 'relative', height: HERO_BAR_H, display: 'flex', alignItems: 'center', gap: 12, padding: '0 14px',
          background: `linear-gradient(90deg, ${pal.block}, ${pal.dark})`, boxShadow: 'inset 0 2px 0 rgba(255,255,255,.35)',
        }}
      >
        {team.hasOutsideBlueCircle && !dead && <ZoneWash />}
        <TeamLogo logo={team.teamLogo} flag={team.teamFlag} fallback={DEF_LOGO} alt="" style={{ width: 46, height: 46, objectFit: 'contain', flex: 'none' }} />
        <div style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
          <Squeeze style={{ fontFamily: FONT, fontSize: fit(name, 44, 18), color: WHITE, lineHeight: 1, textShadow: TEXT_SHADOW }}>{name}</Squeeze>
        </div>
        <span style={{ fontFamily: FONT, fontSize: 42, color: WHITE, lineHeight: 1, flex: 'none' }}>
          {pts} <span style={{ fontSize: 26, opacity: 0.85 }}>PTS</span>
        </span>
      </div>
    </div>
  );
};

/* ---------------- #1 STATS (DisplayHud switch) ---------------- */
// Reference: TEAM STATS (WWCD · AVG.ELIMS · AVG.PTS · AVG.DAMAGE), then one
// block per player (name bar + AVG.ELIMS · AVG.DAMAGE · AVG.SURV.TIME).
// Averages over the round's played matches (shared/hooks/teamAverages).
const STATS_TITLE_H = 44;
const TEAM_STATS_H = 112;
const PLAYER_NAME_H = 40;
const PLAYER_STATS_H = 76;
export const topStatsHeight = (players: number) =>
  STATS_TITLE_H + TEAM_STATS_H + Math.max(0, players) * (PLAYER_NAME_H + PLAYER_STATS_H);

const StatCell = ({ value, label, size, delay, pal }: { value: string; label: string; size: number; delay: number; pal: Palette }) => (
  <div
    className="t10-stat"
    style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, animationDelay: `${delay}ms` }}
  >
    <span style={{ fontSize: size, lineHeight: 0.9, color: WHITE, textShadow: STRONG_SHADOW, fontVariantNumeric: 'tabular-nums' }}>{value}</span>
    <span style={{ fontSize: MIN_TEXT + 2, lineHeight: 1, color: pal.onBlack, letterSpacing: '0.05em' }}>{label}</span>
  </div>
);

const Divider = () => <div style={{ width: 2, alignSelf: 'stretch', margin: '14px 0', background: 'rgba(255,255,255,.22)', transform: 'skewX(-12deg)' }} />;

const TopStatsBlock = ({ stats }: { stats: TeamAverages }) => {
  const { pal } = useContext(T10Context);
  const players = stats.players.slice(0, 4);
  return (
    <div style={{ fontFamily: FONT, lineHeight: 1 }}>
      <div
        className="t10-slab"
        style={{
          height: STATS_TITLE_H, display: 'flex', alignItems: 'center', padding: '0 16px', fontSize: 32, color: WHITE,
          background: `linear-gradient(90deg, ${pal.block}, ${pal.dark})`, letterSpacing: '0.04em',
        }}
      >
        TEAM STATS
        <span style={{ marginLeft: 'auto', fontSize: MIN_TEXT + 2, opacity: 0.85 }}>{stats.matches} {stats.matches === 1 ? 'MATCH' : 'MATCHES'}</span>
      </div>
      <div style={{ height: TEAM_STATS_H, display: 'flex', alignItems: 'stretch', background: 'linear-gradient(180deg, rgba(10,10,14,.94), rgba(30,8,10,.94))' }}>
        <StatCell pal={pal} value={String(stats.wwcd)} label="WWCD" size={58} delay={120} />
        <Divider />
        <StatCell pal={pal} value={avg1(stats.avgElims)} label="AVG.ELIMS" size={58} delay={190} />
        <Divider />
        <StatCell pal={pal} value={avg1(stats.avgPts)} label="AVG.PTS" size={58} delay={260} />
        <Divider />
        <StatCell pal={pal} value={thousands(stats.avgDamage)} label="AVG.DAMAGE" size={58} delay={330} />
      </div>
      {players.map((p, i) => (
        <div key={p.key}>
          <div
            className="t10-slab"
            style={{
              height: PLAYER_NAME_H, display: 'flex', alignItems: 'center', padding: '0 16px', animationDelay: `${380 + i * 120}ms`,
              background: `linear-gradient(90deg, ${pal.block} 0%, ${pal.blockEdge} 70%, rgba(0,0,0,0) 100%)`,
            }}
          >
            <div style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
              <Squeeze style={{ fontSize: fit(p.playerName.toUpperCase(), 32, 16), color: WHITE, textShadow: STRONG_SHADOW }}>{p.playerName.toUpperCase()}</Squeeze>
            </div>
          </div>
          <div style={{ height: PLAYER_STATS_H, display: 'flex', alignItems: 'stretch', background: i % 2 ? ROW_B : ROW_A }}>
            <StatCell pal={pal} value={avg1(p.avgElims)} label="AVG.ELIMS" size={46} delay={440 + i * 120} />
            <Divider />
            <StatCell pal={pal} value={thousands(p.avgDamage)} label="AVG.DAMAGE" size={46} delay={480 + i * 120} />
            <Divider />
            <StatCell pal={pal} value={mmss(p.avgSurvival)} label="AVG.SURV.TIME" size={46} delay={520 + i * 120} />
          </div>
        </div>
      ))}
    </div>
  );
};

/* ---------------- legend ---------------- */
const Key = ({ swatch, label }: { swatch: React.ReactNode; label: string }) => (
  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
    {swatch}
    {label}
  </span>
);

/* ---------------- main ---------------- */
const LiveStats: React.FC<LiveStatsProps> = ({ tournament, round, match, matchData, overallData, matchDatas }) => {
  const sortedTeams: SortedTeam[] = useSortedTeams(matchData, overallData, 'liveUntilDead');
  const recallEvents = useRecallEvents(matchData, match);
  const recallInfo = useRecallsUsed(matchData, match, recallEvents);
  const observedId = useObservedTeamId(matchData?.teams);
  const pal = usePalette(tournament?.primaryColor);
  const apiEnabled = round?.apiEnable === true;
  const isRondo = isRondoMap(match?.map);
  const ctx = useMemo<Ctx>(() => ({ pal, observedId, apiEnabled }), [pal, observedId, apiEnabled]);
  // #1 STATS: the leader's row only, then its team + player averages
  const topStatsOn = useTopStatsOn();
  const leader = sortedTeams[0];
  // No finished match yet (first game) → average over this match so the switch still shows the 4 players.
  const statsSource = useMemo(() => {
    const played = (matchDatas || []).filter(Boolean);
    const curId = String((matchData as any)?._id ?? '');
    const hasCurrent = played.some((m: any) => String(m?._id ?? '') === curId);
    return matchData && !hasCurrent ? [...played, matchData] : played;
  }, [matchDatas, matchData]);
  const leaderStats = useTeamAverages(statsSource, String(leader?.teamId ?? leader?._id ?? ''), leader?.players);
  const showTop = topStatsOn && !!leaderStats;

  const listTop = PANEL_TOP + HERO_H + HERO_BAR_H + HEADER_H;
  const rowHeight = useMemo(() => {
    const avail = 1080 - listTop - BOTTOM_RESERVE;
    return Math.max(34, Math.min(58, Math.floor(avail / Math.max(1, sortedTeams.length))));
  }, [listTop, sortedTeams.length]);

  const [transitionReady, setTransitionReady] = useState(false);
  useEffect(() => {
    const r = requestAnimationFrame(() => setTransitionReady(true));
    return () => cancelAnimationFrame(r);
  }, []);

  const [, s2, s3] = useThreeStep(useMounted());

  if (!matchData) {
    return (
      <div style={{ width: 1920, height: 1080, position: 'relative' }}>
        <span style={{ position: 'absolute', right: 40, top: 340, fontFamily: FONT, fontSize: 24, color: WHITE }}>No match data</span>
      </div>
    );
  }

  const topTeam = sortedTeams[0];
  const listTeams = showTop ? sortedTeams.slice(0, 1) : sortedTeams;
  const listRowH = showTop ? 58 : rowHeight;
  const statsH = showTop ? topStatsHeight(Math.min(4, leaderStats!.players.length)) : 0;
  const panelH = HERO_H + HERO_BAR_H + HEADER_H + listTeams.length * listRowH + statsH + LEGEND_H;
  const head: React.CSSProperties = { fontFamily: FONT, fontSize: 27, color: '#111', letterSpacing: '0.06em', textAlign: 'center', flex: 'none', lineHeight: 1 };

  return (
    <T10Context.Provider value={ctx}>
      <RecallLeftContext.Provider value={recallInfo}>
        <div style={{ width: 1920, height: 1080, position: 'relative' }}>
          <style>{KEYFRAMES}</style>
          <div style={{ position: 'absolute', right: PANEL_RIGHT, top: PANEL_TOP, width: PANEL_W, height: panelH }}>
            {/* the panel wipes in on the slant, then the rows fade in (no black backdrop) */}
            <SlantLayer open={s2} w={PANEL_W} h={panelH} style={{ boxShadow: '0 12px 26px rgba(0,0,0,.4)' }}>
              {topTeam && <Hero team={topTeam} />}
              <div style={{ height: HEADER_H, display: 'flex', alignItems: 'center', background: WHITE }}>
                <span style={{ ...head, width: COL.rank }}>RANK</span>
                <span style={{ ...head, width: COL.logo, textAlign: 'left', paddingLeft: 8 }}>TEAM</span>
                <span style={{ ...head, flex: 1 }} />
                <span style={{ ...head, width: COL.alive }}>ALIVE</span>
                {isRondo && <span style={{ ...head, width: COL.recall }}>RECALL</span>}
                <span style={{ ...head, width: COL.pts }}>PTS</span>
                <span style={{ ...head, width: COL.elims }}>ELIMS</span>
              </div>
              <div style={{ position: 'relative', height: listTeams.length * listRowH, opacity: s3 ? 1 : 0, transition: `opacity ${WIPE_MS}ms ${EASE}` }}>
                {listTeams.map((team, i) => (
                  <TeamRow
                    // matchId in the key: rows remount on a match switch, no state leaks
                    key={`${matchData._id ?? 'nomatch'}:${team._id}`}
                    team={team}
                    index={i}
                    rowHeight={listRowH}
                    transitionReady={transitionReady}
                    recallEvents={recallEvents}
                  />
                ))}
              </div>
              {showTop && <TopStatsBlock key={String(leader?.teamId ?? leader?._id)} stats={leaderStats!} />}
              <div
                style={{
                  height: LEGEND_H, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: isRondo ? 14 : 20,
                  background: '#000', color: WHITE, fontFamily: FONT, fontSize: MIN_TEXT + 4, letterSpacing: '0.06em', lineHeight: 1,
                  boxShadow: `inset 0 3px 0 ${pal.block}`,
                }}
              >
                <Key swatch={<HelmetSwatch color={ALIVE} />} label="ALIVE" />
                <Key swatch={<HelmetSwatch color={KNOCK} />} label="KNOCKED" />
                <Key swatch={<HelmetSwatch color={TRACK} />} label="ELIMINATED" />
                {isRondo && <Key swatch={<RecallBolt available width={9} height={18} />} label="RECALL" />}
              </div>
            </SlantLayer>
            {/* Smash Point under the legend: only when set for this match */}
            <div style={{ position: 'absolute', top: panelH + 14, right: 0, width: 480 }}>
              <SmashPointBar match={match} tournament={tournament} height={38} />
            </div>
          </div>
        </div>
      </RecallLeftContext.Provider>
    </T10Context.Provider>
  );
};

export default LiveStats;
