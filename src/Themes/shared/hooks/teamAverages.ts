// Per-match averages of one team (and each of its players) over the round's
// PLAYED matches — the "#1 STATS" block on LiveStats (DisplayHud #1 STATS).
// Shared so every theme's version reads the same numbers.
//
//   team    wwcd count · avg elims · avg pts (place + elims) · avg damage
//   player  avg elims · avg damage · avg survival time (seconds)
//
// A player's averages are over the matches they actually appear in; a match
// the team sat out (no players) does not count for the team.
import { useMemo } from 'react';
import { isMatchPlayed, isWinningPlacement } from './officialStandings';

export interface PlayerAverages {
  key: string;
  playerName: string;
  picUrl?: string;
  matches: number;
  avgElims: number;
  avgDamage: number;
  avgSurvival: number;
}

export interface TeamAverages {
  matches: number;
  wwcd: number;
  avgElims: number;
  avgPts: number;
  avgDamage: number;
  players: PlayerAverages[];
}

const n = (v: unknown) => Number(v) || 0;
const teamKey = (t: any) => String(t?.teamId ?? t?._id ?? '');
const playerKey = (p: any) => String(p?.uId ?? p?.playerOpenId ?? p?._id ?? p?.playerName ?? '');

export function computeTeamAverages(matchDatas: any[] | null | undefined, teamId: string, rosterOrder?: any[]): TeamAverages | null {
  if (!teamId || !matchDatas?.length) return null;
  let matches = 0, wwcd = 0, elims = 0, pts = 0, damage = 0;
  const per = new Map<string, { name: string; pic?: string; m: number; k: number; d: number; s: number }>();
  for (const md of matchDatas) {
    if (!md || !isMatchPlayed(md)) continue;
    const t = (md.teams || []).find((x: any) => teamKey(x) === teamId);
    if (!t?.players?.length) continue;
    matches++;
    const kills = t.players.reduce((s: number, p: any) => s + n(p.killNum), 0);
    elims += kills;
    pts += kills + n(t.placePoints);
    damage += t.players.reduce((s: number, p: any) => s + n(p.damage), 0);
    if (isWinningPlacement(t.placePoints, t.players?.[0]?.rank)) wwcd++;
    for (const p of t.players) {
      const k = playerKey(p);
      if (!k) continue;
      const cur = per.get(k) || { name: String(p.playerName ?? ''), pic: p.picUrl, m: 0, k: 0, d: 0, s: 0 };
      cur.m++;
      cur.k += n(p.killNum);
      cur.d += n(p.damage);
      cur.s += n(p.survivalTime);
      if (p.playerName) cur.name = String(p.playerName);
      if (p.picUrl) cur.pic = p.picUrl;
      per.set(k, cur);
    }
  }
  if (!matches) return null;
  // roster order (the live match's player order) first, the rest after
  const order = (rosterOrder || []).map(playerKey);
  const players = Array.from(per.entries())
    .map(([key, v]) => ({
      key, playerName: v.name, picUrl: v.pic, matches: v.m,
      avgElims: v.k / v.m, avgDamage: v.d / v.m, avgSurvival: v.s / v.m,
    }))
    .sort((a, b) => {
      const ia = order.indexOf(a.key), ib = order.indexOf(b.key);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || b.matches - a.matches;
    });
  return { matches, wwcd, avgElims: elims / matches, avgPts: pts / matches, avgDamage: damage / matches, players };
}

export function useTeamAverages(matchDatas: any[] | null | undefined, teamId: string, rosterOrder?: any[]): TeamAverages | null {
  const rosterSig = (rosterOrder || []).map(playerKey).join('|');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => computeTeamAverages(matchDatas, teamId, rosterOrder), [matchDatas, teamId, rosterSig]);
}

/** "10.5" / "17" — one decimal only when it matters. */
export const avg1 = (v: number) => (Math.round(v * 10) / 10).toString();
