// "Team A eliminated Team B" — who gets the credit for a team wipe.
//
// Source: the game's killfeed (GET :10086/getkillinfo, read through the relay
// at /local/feed/kill-info). Every entry names the causer and the victim by
// uId; it has no team fields, so teams come from the overlay's own roster
// (matchData.teams[].players[].uId).
//
// Rules (checked against log-20261205.txt: 171 of 176 wipes credited to an
// enemy, 2 own-grenade / bleed-out, 3 with no kill at all = zone):
//   1. The latest KILL (ResultHealthStatus '2') on any player of the team,
//      by an enemy, wins. Several dying in the same second (knocked players
//      bleeding out together) → the last of them.
//   2. That kill was by a teammate, by uId '0' or by the victim himself →
//      the last enemy who killed OR knocked one of the team's players.
//   3. Nobody → the zone.
// Framework-free so the overlay engine can use it too; the React driver is
// Themes/shared/hooks/eliminationCredit.ts.

import { killFeedList, type KillFeedEntry } from './detectors';

export { killFeedList };

export interface EliminationCredit {
  kind: 'team' | 'zone';
  /** kind 'team' only: the eliminating team and the player with the last hit. */
  teamId?: string;
  teamTag?: string;
  teamName?: string;
  teamLogo?: string;
  teamFlag?: string;
  playerName?: string;
}

const teamKeyOf = (team: any): string => String(team?.teamId ?? team?._id ?? '');

/** Oldest-first (the live GET is newest-first; the game's POST is oldest-first). */
export function chronologicalKillFeed(list: KillFeedEntry[]): KillFeedEntry[] {
  if (list.length < 2) return list.slice();
  const a = Number(list[0]?.CurGameTime);
  const b = Number(list[list.length - 1]?.CurGameTime);
  return Number.isFinite(a) && Number.isFinite(b) && a > b ? list.slice().reverse() : list.slice();
}

/**
 * Who eliminated `teamId`, from the whole killfeed of the game.
 * null = the team or its players' uIds are unknown, so nothing can be said.
 */
export function eliminationCredit(
  killFeed: KillFeedEntry[] | null | undefined,
  matchData: { teams?: any[] } | null | undefined,
  teamId: string,
): EliminationCredit | null {
  const teams = matchData?.teams || [];
  const victimTeam = teams.find((t) => teamKeyOf(t) === String(teamId));
  if (!victimTeam) return null;

  const uidTeam = new Map<string, any>();
  const uidPlayer = new Map<string, any>();
  for (const t of teams) {
    for (const p of t.players || []) {
      if (p?.uId == null || p.uId === '') continue;
      uidTeam.set(String(p.uId), t);
      uidPlayer.set(String(p.uId), p);
    }
  }
  const victims = new Set<string>(
    (victimTeam.players || []).filter((p: any) => p?.uId != null && p.uId !== '').map((p: any) => String(p.uId)),
  );
  if (!victims.size) return null;

  const list = chronologicalKillFeed(Array.isArray(killFeed) ? killFeed : []);
  const victimKey = teamKeyOf(victimTeam);
  const enemyOf = (causer: string) => {
    if (!causer || causer === '0' || victims.has(causer)) return null;
    const t = uidTeam.get(causer);
    if (!t || teamKeyOf(t) === victimKey) return null;
    return t;
  };
  const credit = (e: KillFeedEntry, team: any): EliminationCredit => {
    const causer = String(e.CauserUID ?? '');
    return {
      kind: 'team',
      teamId: teamKeyOf(team),
      teamTag: team.teamTag ?? '',
      teamName: team.teamName ?? team.teamTag ?? '',
      teamLogo: team.teamLogo ?? '',
      teamFlag: team.teamFlag,
      playerName: String(uidPlayer.get(causer)?.playerName ?? e.CauserName ?? ''),
    };
  };

  let lastKill: KillFeedEntry | null = null;
  for (const e of list) {
    if (String(e.ResultHealthStatus ?? '') === '2' && victims.has(String(e.VictimUID ?? ''))) lastKill = e;
  }
  if (lastKill) {
    const t = enemyOf(String(lastKill.CauserUID ?? ''));
    if (t) return credit(lastKill, t);
  }
  // Own grenade / bleed-out / uId 0: the last enemy who knocked or killed one of them.
  for (let i = list.length - 1; i >= 0; i--) {
    const e = list[i];
    const status = String(e.ResultHealthStatus ?? '');
    if ((status !== '1' && status !== '2') || !victims.has(String(e.VictimUID ?? ''))) continue;
    const t = enemyOf(String(e.CauserUID ?? ''));
    if (t) return credit(e, t);
  }
  return { kind: 'zone' };
}

/** True once some kill of this team's players is in the feed (the read caught up with the wipe). */
export function killFeedHasTeamKill(
  killFeed: KillFeedEntry[] | null | undefined,
  matchData: { teams?: any[] } | null | undefined,
  teamId: string,
): boolean {
  const team = (matchData?.teams || []).find((t) => teamKeyOf(t) === String(teamId));
  if (!team) return false;
  const uids = new Set<string>((team.players || []).map((p: any) => String(p?.uId ?? '')).filter(Boolean));
  return (killFeed || []).some((e) => String(e.ResultHealthStatus ?? '') === '2' && uids.has(String(e.VictimUID ?? '')));
}
