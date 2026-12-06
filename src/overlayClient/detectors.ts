// Framework-free live-event detectors.
//
// These ARE the detection logic of the theme hooks useKillMilestones /
// useRecallEvents (Themes/shared/hooks) — the hooks now hold one of these in a
// ref and call process() per matchData change, and the overlay engine runs the
// same code for its event stream. One implementation, two drivers.

import { isPlayerDead, isRondoMap } from '../Themes/shared/hooks/unsortteams.ts';

type AnyPlayer = any;
type AnyMatchData = { _id?: any; teams: any[] };

// ── Kill milestones ─────────────────────────────────────────────────────────
export type MilestoneType =
  | 'firstBlood'
  | 'streak3'
  | 'streak5'
  | 'streak8'
  | 'grenadeKill'
  | 'vehicleKill'
  | 'damage'
  | 'airdrop'
  | 'distanceKill'
  /** A player finished a knock another TEAM made (from the :10086 killfeed, not matchData). */
  | 'killSteal';

/** The words the theme Dom cards show for each milestone (ThemeN/on-screen/Dom.tsx LABELS). */
export const MILESTONE_LABELS: Record<MilestoneType, string> = {
  firstBlood: 'FIRST BLOOD',
  streak3: 'DOMINATION',
  streak5: 'RAMPAGE',
  streak8: 'UNSTOPPABLE',
  grenadeKill: 'GRENADE KILL',
  vehicleKill: 'VEHICLE KILL',
  damage: '500+ DAMAGE',
  airdrop: 'AIRDROP LOOTED',
  distanceKill: 'LONG SHOT',
  killSteal: 'KILL STOLEN',
};

export interface MilestoneFound {
  type: MilestoneType;
  player: AnyPlayer;
  teamId: string;
  teamTag: string;
  teamLogo: string;
  teamFlag?: string;
  value?: number;
}

export interface MilestoneOptions {
  types?: MilestoneType[];
  damageThreshold?: number;
  /** metres; a kill from >= this far latches a 'distanceKill'. 0 = never. */
  distanceThreshold?: number;
}

const ALL_MILESTONE_TYPES: MilestoneType[] = [
  'firstBlood',
  'streak8',
  'streak5',
  'streak3',
  'grenadeKill',
  'vehicleKill',
  'damage',
  'airdrop',
];

export interface MilestoneDetector {
  /** Every milestone this change produced, in priority order (at most one per player). */
  processAll(matchData: AnyMatchData): MilestoneFound[];
  /** The first (highest priority) of processAll, or null. */
  process(matchData: AnyMatchData): MilestoneFound | null;
  /** True when process() just crossed into a different matchData._id (trackers were reset). */
  readonly lastCallResetMatch: boolean;
}

export function createMilestoneDetector(options?: MilestoneOptions, initialMatchId: string | null = null): MilestoneDetector {
  const damageThreshold = options?.damageThreshold ?? 500;
  const distanceThreshold = options?.distanceThreshold ?? 0;
  const enabled = new Set(options?.types ?? ALL_MILESTONE_TYPES);
  if (!options?.types && distanceThreshold > 0) enabled.add('distanceKill');

  let matchId: string | null = initialMatchId;
  let prevKills: Record<string, number> = {};
  let prevGrenade: Record<string, number> = {};
  let prevVehicle: Record<string, number> = {};
  let prevDamage: Record<string, number> = {};
  let prevAirdrop: Record<string, number> = {};
  let prevDistance: Record<string, number> = {};
  let firstBloodDone = false;
  let damageDone: Record<string, boolean> = {};
  let distanceDone: Record<string, boolean> = {};
  let prevSig = '';
  let resetMatch = false;
  /** False until the first payload of the match has been recorded. */
  let primed = false;

  const detector: MilestoneDetector = {
    get lastCallResetMatch() { return resetMatch; },
    process(md) {
      return detector.processAll(md)[0] ?? null;
    },
    processAll(md) {
      resetMatch = false;
      const newId = md._id?.toString() ?? null;
      if (newId !== matchId) {
        matchId = newId;
        prevKills = {};
        prevGrenade = {};
        prevVehicle = {};
        prevDamage = {};
        prevAirdrop = {};
        prevDistance = {};
        damageDone = {};
        distanceDone = {};
        firstBloodDone = false;
        prevSig = '';
        resetMatch = true;
        primed = false;
      }

      // Change gate: skip when no tracked counter moved.
      const sig = JSON.stringify(
        md.teams
          .flatMap((t: any) =>
            t.players.map((p: any) => ({
              _id: p._id,
              k: p.killNum || 0,
              g: p.killNumByGrenade || 0,
              v: p.killNumInVehicle || 0,
              d: p.damage || 0,
              a: p.gotAirDropNum || 0,
              m: p.maxKillDistance || 0,
            }))
          )
          .sort((x: any, y: any) => String(x._id).localeCompare(String(y._id)))
      );
      if (sig === prevSig) return [];
      prevSig = sig;

      // Every milestone this change produced, in priority order: first blood,
      // streaks (highest threshold per player), grenade, vehicle, damage,
      // airdrop, distance. At most ONE per player per change (its highest),
      // so a player whose 3rd kill was a grenade gets one card, not two.
      // It used to stop at the first hit and record every counter, so a
      // second player's DOMINATION in the same update was lost for good.
      const found: MilestoneFound[] = [];
      const taken = new Set<string>();
      const add = (type: MilestoneType, team: any, p: any, value: number) => {
        const who = String(p.playerName ?? p._id ?? '');
        if (taken.has(who)) return false;
        taken.add(who);
        found.push({ type, player: p, teamId: String(team.teamId ?? team._id ?? ''), teamTag: team.teamTag, teamLogo: team.teamLogo, teamFlag: team.teamFlag, value });
        return true;
      };
      // Most recent first, as before (last team / last player in the list).
      const eachPlayer = (fn: (team: any, p: any) => void) => {
        for (let ti = md.teams.length - 1; ti >= 0; ti--) {
          const team = md.teams[ti];
          for (let pi = team.players.length - 1; pi >= 0; pi--) fn(team, team.players[pi]);
        }
      };

      // First blood (latched): the first player of the match on 1 kill.
      if (enabled.has('firstBlood') && !firstBloodDone) {
        outer: for (const team of md.teams) {
          for (const p of team.players) {
            if ((p.killNum || 0) === 1 && (prevKills[p.playerName] || 0) === 0) {
              add('firstBlood', team, p, 1);
              firstBloodDone = true;
              break outer;
            }
          }
        }
      }

      // Kill streaks — highest threshold crossed wins, per player.
      eachPlayer((team, p) => {
        const cur = p.killNum || 0;
        const prev = prevKills[p.playerName] || 0;
        if (cur <= prev) return;
        let type: MilestoneType | null = null;
        if (cur >= 8 && prev < 8 && enabled.has('streak8')) type = 'streak8';
        else if (cur >= 5 && prev < 5 && enabled.has('streak5')) type = 'streak5';
        else if (cur >= 3 && prev < 3 && enabled.has('streak3')) type = 'streak3';
        if (type) add(type, team, p, cur);
      });

      const incMilestone = (type: MilestoneType, field: string, tracker: Record<string, number>) => {
        if (!enabled.has(type)) return;
        eachPlayer((team, p) => {
          const cur = p[field] || 0;
          if (cur > (tracker[p.playerName] || 0)) add(type, team, p, cur);
        });
      };
      incMilestone('grenadeKill', 'killNumByGrenade', prevGrenade);
      incMilestone('vehicleKill', 'killNumInVehicle', prevVehicle);

      // Damage threshold — latched per player
      if (enabled.has('damage')) {
        eachPlayer((team, p) => {
          const cur = p.damage || 0;
          const prev = prevDamage[p.playerName] || 0;
          if (cur >= damageThreshold && prev < damageThreshold && !damageDone[p.playerName]) {
            damageDone[p.playerName] = true;
            add('damage', team, p, cur);
          }
        });
      }

      incMilestone('airdrop', 'gotAirDropNum', prevAirdrop);

      // Distance kill — latched per player, only when a threshold is set
      if (enabled.has('distanceKill') && distanceThreshold > 0) {
        eachPlayer((team, p) => {
          const cur = p.maxKillDistance || 0;
          const prev = prevDistance[p.playerName] || 0;
          if (cur >= distanceThreshold && prev < distanceThreshold && !distanceDone[p.playerName]) {
            distanceDone[p.playerName] = true;
            add('distanceKill', team, p, cur);
          }
        });
      }

      // Update all trackers
      for (const team of md.teams) {
        for (const p of team.players) {
          prevKills[p.playerName] = p.killNum || 0;
          prevGrenade[p.playerName] = p.killNumByGrenade || 0;
          prevVehicle[p.playerName] = p.killNumInVehicle || 0;
          prevDamage[p.playerName] = p.damage || 0;
          prevAirdrop[p.playerName] = p.gotAirDropNum || 0;
          prevDistance[p.playerName] = p.maxKillDistance || 0;
        }
      }

      // The first payload of a match (overlay opened / OBS refreshed mid-game)
      // only records the counters: its milestones already happened on air.
      if (!primed) { primed = true; return []; }
      return found;
    },
  };
  return detector;
}

// ── Kill steals (from the game's killfeed, GET :10086/getkillinfo) ──────────
//
// The killfeed is the whole match so far, re-sent on every read:
//   { killInfo: [{ CauserUID, VictimUID, CauserName, VictimName, ItemID,
//                  ResultHealthStatus: '1' knock | '2' kill, CurGameTime, Distance }] }
// The live GET lists it NEWEST-FIRST (server.exe log: CurGameTime 902, 894, …),
// while the game's own POST /setkillinfo lines arrive oldest-first. The
// detector puts every read into chronological order before using it; reading
// it newest-first re-scanned the whole history on every new entry and paired
// old kills with later knocks, so a "steal" showed on nearly every kill.
// A steal = the victim was knocked by one team and killed by a DIFFERENT team.
// A teammate finishing the knock is ordinary play and is not reported.

export interface KillFeedEntry {
  CauserUID?: string | number;
  VictimUID?: string | number;
  CauserName?: string;
  VictimName?: string;
  ItemID?: string | number;
  ResultHealthStatus?: string | number;
  CurGameTime?: string | number;
  Distance?: string | number;
}

export interface KillStealFound extends MilestoneFound {
  type: 'killSteal';
  /** The stealer (finisher) is `player`; these describe who lost the kill. */
  knockerName: string;
  knockerTeamTag: string;
  victimName: string;
  weaponId: string;
  gameTime: number;
}

export interface KillStealDetector {
  /**
   * Steals in the killfeed entries this call has not seen before. The first
   * call after a reset (new detector, match switch, new game) only records
   * knocks, so opening an overlay mid-match doesn't replay old steals.
   */
  process(killInfo: KillFeedEntry[] | null | undefined, matchData: AnyMatchData | null | undefined): KillStealFound[];
  readonly lastCallResetMatch: boolean;
}

/**
 * Window event the simulators fire to show a KILL STOLEN card without a live
 * killfeed (graphics/editor/simulation.ts -> Themes/shared/hooks/killMilestones.ts).
 */
export const SIM_KILLSTEAL_EVENT = 'scoresync:sim-killsteal';

/** Window event the home simulator fires to land the next demo airdrop now (Themes/ThemeN/on-screen/airdrop.tsx). */
export const SIM_AIRDROP_EVENT = 'scoresync:sim-airdrop';

/** Pull the list out of a /getkillinfo body (tolerates the key's casing, or a bare array). */
export function killFeedList(body: any): KillFeedEntry[] {
  const list = body?.killInfo ?? body?.KillInfo ?? body;
  return Array.isArray(list) ? list : [];
}

const entryKey = (e: KillFeedEntry) =>
  `${e.CauserUID}|${e.VictimUID}|${e.ResultHealthStatus}|${e.CurGameTime}|${e.ItemID}`;

export function createKillStealDetector(initialMatchId: string | null = null): KillStealDetector {
  let matchId: string | null = initialMatchId;
  let seen = 0; // entries of the cumulative list already handled
  let firstKey = ''; // identity of the list (its first entry) — changes on a new game
  let primed = false;
  /** victim uId -> knocker uId, for knocks not yet finished or revived. */
  let knocks = new Map<string, string>();
  /** Victims the player list has shown as knocked since their last knock entry. */
  let sawKnocked = new Set<string>();
  let resetMatch = false;
  /** Last order a read could prove (first vs last CurGameTime); the live GET is newest-first. */
  let newestFirst = true;

  /** The list oldest-first, so new entries land at the end and the first entry is stable. */
  const chronological = (list: KillFeedEntry[]): KillFeedEntry[] => {
    if (list.length > 1) {
      const a = Number(list[0]?.CurGameTime);
      const b = Number(list[list.length - 1]?.CurGameTime);
      if (Number.isFinite(a) && Number.isFinite(b) && a !== b) newestFirst = a > b;
    }
    return newestFirst ? list.slice().reverse() : list;
  };

  const reset = (silent: boolean) => {
    seen = 0;
    firstKey = '';
    primed = !silent;
    knocks = new Map();
    sawKnocked = new Set();
  };

  return {
    get lastCallResetMatch() { return resetMatch; },
    process(killInfo, md) {
      resetMatch = false;
      const newId = md?._id?.toString() ?? null;
      if (newId !== matchId) {
        matchId = newId;
        reset(true);
        resetMatch = true;
      }
      const list = chronological(Array.isArray(killInfo) ? killInfo : []);
      const key0 = list.length ? entryKey(list[0]) : '';
      // A shorter list or a different first entry = the game started a new
      // killfeed while we were watching: its entries are new, so report them.
      if (list.length < seen || (seen > 0 && key0 !== firstKey)) reset(!primed);
      firstKey = key0;

      // uId -> { player, team } from the overlay's own roster (server teams).
      const roster = new Map<string, { p: AnyPlayer; team: any }>();
      for (const team of md?.teams || []) {
        for (const p of team.players || []) {
          if (p?.uId != null) roster.set(String(p.uId), { p, team });
        }
      }
      const teamKey = (team: any) => String(team?.teamId ?? team?._id ?? team?.slot ?? '');

      // A knocked victim the roster later shows alive again was revived.
      for (const victim of Array.from(knocks.keys())) {
        const r = roster.get(victim);
        if (!r) continue;
        const state = playerLifeState(r.p);
        if (state === 'knocked') sawKnocked.add(victim);
        else if (state === 'alive' && sawKnocked.has(victim)) {
          knocks.delete(victim);
          sawKnocked.delete(victim);
        }
      }

      const found: KillStealFound[] = [];
      for (let i = seen; i < list.length; i++) {
        const e = list[i] || {};
        const causer = String(e.CauserUID ?? '');
        const victim = String(e.VictimUID ?? '');
        const status = String(e.ResultHealthStatus ?? '');
        if (!victim) continue;
        if (status === '1') {
          knocks.set(victim, causer);
          sawKnocked.delete(victim);
          continue;
        }
        if (status !== '2') continue;
        const knocker = knocks.get(victim);
        knocks.delete(victim);
        sawKnocked.delete(victim);
        if (!primed || !knocker || !causer || causer === '0' || causer === knocker || causer === victim) continue;
        const fin = roster.get(causer);
        const kno = roster.get(knocker);
        if (!fin || !kno) continue; // can't tell the teams apart: say nothing
        if (teamKey(fin.team) === teamKey(kno.team)) continue; // teammate finish
        found.push({
          type: 'killSteal',
          player: fin.p,
          teamId: teamKey(fin.team),
          teamTag: fin.team.teamTag,
          teamLogo: fin.team.teamLogo,
          teamFlag: fin.team.teamFlag,
          value: Number(e.Distance) || 0,
          knockerName: String(kno.p.playerName ?? e.CauserName ?? ''),
          knockerTeamTag: kno.team.teamTag ?? '',
          victimName: String(roster.get(victim)?.p.playerName ?? e.VictimName ?? ''),
          weaponId: String(e.ItemID ?? ''),
          gameTime: Number(e.CurGameTime) || 0,
        });
      }
      seen = list.length;
      primed = true;
      return found;
    },
  };
}

// ── Recall (Rondo dead → alive) ─────────────────────────────────────────────
//
// The game has no recall field. A recall is: health drops to 0 and liveState
// turns dead, later health is back and liveState is alive (0 foot, 1 plane,
// 2 parachute — the recalled player drops back in — 3 vehicle). Nothing
// counts before the player is in play (on foot / vehicle / knocked with
// health): at game start health goes 0 → 100 and a player left dead from the
// last game comes back alive, and neither is a recall.
//
// The server counts recalls the same way and sends `recallsUsed` per player
// (Render_hosted/test-back/utils/recallTracker.js). When the field is there it
// is the source; the rule below only runs for data without it.

/** The server's recall count for this player, or null when the data has none. */
export const serverRecallsUsed = (p: AnyPlayer): number | null =>
  typeof p?.recallsUsed === 'number' && Number.isFinite(p.recallsUsed) ? p.recallsUsed : null;

/**
 * Recalls used for the pip: the higher of the server's count and the recalls
 * this overlay saw itself. The server count survives a reload; a recall the
 * overlay swiped must never leave the pip lit because the server said 0.
 */
export const recallsUsedCount = (fromServer: number | null | undefined, seen: number | null | undefined): number =>
  Math.max(fromServer ?? 0, seen ?? 0);

const liveStateOf = (p: AnyPlayer) => Number(p?.liveState);
/** Health when the data has it; a payload without health never blocks the rule. */
const hasHealth = (p: AnyPlayer) => p?.health == null || Number(p.health) > 0;
const noHealth = (p: AnyPlayer) => p?.health == null || Number(p.health) <= 0;
const recallDown = (p: AnyPlayer) => isPlayerDead(p) && noHealth(p);
const recallInPlay = (p: AnyPlayer) => [0, 3, 4].includes(liveStateOf(p)) && !isPlayerDead(p) && hasHealth(p);
const recallBackAlive = (p: AnyPlayer) => [0, 1, 2, 3].includes(liveStateOf(p)) && !isPlayerDead(p) && hasHealth(p);

export interface RecallFound {
  /** Stable identity — uId (a recalled player gets a fresh subdoc _id). */
  id: string;
  playerName: string;
  teamId: string;
  teamTag: string;
  teamLogo: string;
  teamFlag?: string;
  player: AnyPlayer;
}

const stableId = (p: AnyPlayer): string => String(p?.uId ?? p?._id ?? p?.playerName ?? '');

export interface RecallDetector {
  /**
   * Recall transitions in this change (usually []). First sight of a player
   * only records state. Nothing is emitted unless `map` is a recall map, but
   * state is still tracked so a later map flip can't retro-fire.
   */
  process(matchData: AnyMatchData, map: string | null | undefined): RecallFound[];
  readonly lastCallResetMatch: boolean;
}

export function createRecallDetector(initialMatchId: string | null = null): RecallDetector {
  // 'out' = not seen in play yet, 'in' = in play, 'down' = dead with health 0.
  let prevState: Record<string, 'out' | 'in' | 'down'> = {};
  // Last server count seen per player (first sight only records it).
  let prevUsed: Record<string, number> = {};
  let matchId: string | null = initialMatchId;
  let resetMatch = false;
  return {
    get lastCallResetMatch() { return resetMatch; },
    process(md, map) {
      resetMatch = false;
      const newId = md._id?.toString() ?? null;
      if (newId !== matchId) {
        matchId = newId;
        prevState = {};
        prevUsed = {};
        resetMatch = true;
      }
      const supportsRecall = isRondoMap(map);
      const found: RecallFound[] = [];
      // Most-recent-first, same ordering the old per-theme loops used.
      for (let ti = md.teams.length - 1; ti >= 0; ti--) {
        const team = md.teams[ti];
        const players: AnyPlayer[] = team.players || [];
        for (let pi = players.length - 1; pi >= 0; pi--) {
          const player = players[pi];
          const id = stableId(player);
          if (!id) continue;
          let recalled = false;
          const used = serverRecallsUsed(player);
          if (used !== null) {
            // The server's count went up: that is the recall.
            const before = prevUsed[id];
            recalled = before !== undefined && used > before;
            prevUsed[id] = used;
          } else {
            const prev = prevState[id] ?? 'out';
            let next = prev;
            if (prev === 'down') {
              if (recallBackAlive(player)) { recalled = true; next = 'in'; }
            } else if (prev === 'in') {
              if (recallDown(player)) next = 'down';
            } else if (recallInPlay(player)) {
              next = 'in';
            }
            prevState[id] = next;
          }
          if (recalled && supportsRecall) {
            found.push({
              id,
              playerName: player.playerName,
              teamId: String(team._id ?? team.teamId ?? ''),
              teamTag: team.teamTag,
              teamLogo: team.teamLogo,
              teamFlag: team.teamFlag,
              player,
            });
          }
        }
      }
      return found;
    },
  };
}

// ── Kills (one event per kill increment) ────────────────────────────────────
export interface KillFound {
  playerId: string;
  teamId: string;
  killNum: number;
  player: AnyPlayer;
  teamTag: string;
  teamLogo: string;
  teamFlag?: string;
}

export interface KillDetector {
  /** First sight of a player only records. A correction downward just re-bases. */
  process(matchData: AnyMatchData): KillFound[];
}

export function createKillDetector(): KillDetector {
  let matchId: string | null = null;
  let prev: Record<string, number> = {};
  return {
    process(md) {
      const newId = md._id?.toString() ?? (md as any).matchId?.toString() ?? null;
      if (newId !== matchId) {
        matchId = newId;
        prev = {};
      }
      const found: KillFound[] = [];
      for (const team of md.teams) {
        for (const p of team.players || []) {
          const id = stableId(p);
          if (!id) continue;
          const cur = p.killNum || 0;
          const before = prev[id];
          prev[id] = cur;
          if (before === undefined || cur <= before) continue;
          for (let k = before + 1; k <= cur; k++) {
            found.push({
              playerId: id,
              teamId: String(team.teamId ?? team._id ?? ''),
              killNum: k,
              player: p,
              teamTag: team.teamTag,
              teamLogo: team.teamLogo,
              teamFlag: team.teamFlag,
            });
          }
        }
      }
      return found;
    },
  };
}

// ── Player state (alive / knocked / dead transitions) ───────────────────────
export type PlayerLifeState = 'alive' | 'knocked' | 'dead';

/** liveState 4 = knocked down; dead follows the shared isPlayerDead predicate. */
export const playerLifeState = (p: AnyPlayer): PlayerLifeState =>
  isPlayerDead(p) ? 'dead' : Number(p?.liveState) === 4 ? 'knocked' : 'alive';

export interface PlayerStateFound {
  kind: 'knock' | 'revive' | 'playerDeath';
  playerId: string;
  teamId: string;
  from: PlayerLifeState;
  to: PlayerLifeState;
  player: AnyPlayer;
  teamTag: string;
  teamLogo: string;
  teamFlag?: string;
}

export interface PlayerStateDetector {
  /**
   * Transitions in this change (usually []): alive -> knocked = knock,
   * knocked -> alive = revive, anything -> dead = playerDeath. First sight of
   * a player only records. dead -> alive is the recall detector's business.
   */
  process(matchData: AnyMatchData): PlayerStateFound[];
}

export function createPlayerStateDetector(): PlayerStateDetector {
  let matchId: string | null = null;
  let prev: Record<string, PlayerLifeState> = {};
  return {
    process(md) {
      const newId = md._id?.toString() ?? (md as any).matchId?.toString() ?? null;
      if (newId !== matchId) {
        matchId = newId;
        prev = {};
      }
      const found: PlayerStateFound[] = [];
      for (const team of md.teams) {
        for (const p of team.players || []) {
          const id = stableId(p);
          if (!id) continue;
          const to = playerLifeState(p);
          const from = prev[id];
          prev[id] = to;
          if (from === undefined || from === to) continue;
          const kind = to === 'dead' ? 'playerDeath' : to === 'knocked' && from === 'alive' ? 'knock' : to === 'alive' && from === 'knocked' ? 'revive' : null;
          if (!kind) continue;
          found.push({
            kind,
            playerId: id,
            teamId: String(team.teamId ?? team._id ?? ''),
            from,
            to,
            player: p,
            teamTag: team.teamTag,
            teamLogo: team.teamLogo,
            teamFlag: team.teamFlag,
          });
        }
      }
      return found;
    },
  };
}
