// LiveStats order (2026-11-22): previous total + this match's kills for every
// team, alive or out, re-sorted on each kill; no placement points mid-game.

import { deriveTeams, type PriorBaselineCache } from '../unsortteams.ts';

const player = (killNum: number, dead = false) => ({ killNum, liveState: dead ? 5 : 0, bHasDied: dead }) as any;

// overall = previous total + this match's live contribution (placePoints + kills),
// the way the backend builds overallData.
function round(teams: { id: string; prior: number; kills: number[]; dead?: boolean; placePoints?: number }[], deadTeamList: any[] = []) {
  const matchData = {
    _id: 'm2',
    teams: teams.map((t) => ({
      _id: t.id, teamId: t.id, teamName: t.id, placePoints: t.placePoints ?? 0,
      players: t.kills.map((k) => player(k, t.dead)),
    })),
    deadTeamList,
  } as any;
  const overallData = {
    teams: teams.map((t) => ({ teamId: t.id, placePoints: t.prior + (t.placePoints ?? 0), players: t.kills.map((k) => ({ killNum: k })) })),
  };
  return { matchData, overallData };
}

describe('liveUntilDead standings', () => {
  test('at the start the order is the previous total', () => {
    const cache: PriorBaselineCache = new Map();
    const { matchData, overallData } = round([
      { id: 'A', prior: 10, kills: [0, 0] },
      { id: 'B', prior: 30, kills: [0, 0] },
      { id: 'C', prior: 20, kills: [0, 0] },
    ]);
    expect(deriveTeams(matchData, overallData, 'liveUntilDead', cache).map((t: any) => t.teamId)).toEqual(['B', 'C', 'A']);
  });

  test('kills add to the total and re-sort at once', () => {
    const cache: PriorBaselineCache = new Map();
    const start = round([{ id: 'A', prior: 10, kills: [0] }, { id: 'B', prior: 15, kills: [0] }]);
    deriveTeams(start.matchData, start.overallData, 'liveUntilDead', cache); // seeds the prior totals
    const later = round([{ id: 'A', prior: 10, kills: [4, 2] }, { id: 'B', prior: 15, kills: [0] }]);
    const out = deriveTeams(later.matchData, later.overallData, 'liveUntilDead', cache) as any[];
    expect(out.map((t) => [t.teamId, t.totalPoints])).toEqual([['A', 16], ['B', 15]]);
  });

  test('an eliminated team gets no placement points mid-game, and keeps its kills', () => {
    const cache: PriorBaselineCache = new Map();
    const start = round([{ id: 'A', prior: 10, kills: [0] }, { id: 'B', prior: 12, kills: [0] }]);
    deriveTeams(start.matchData, start.overallData, 'liveUntilDead', cache);
    // A is wiped with 3 kills and 1 placement point; B alive with 0 kills.
    const later = round(
      [{ id: 'A', prior: 10, kills: [3], dead: true, placePoints: 1 }, { id: 'B', prior: 12, kills: [0] }],
      [{ teamId: 'A', placePoints: 1, totalKills: 3, rank: 16 }],
    );
    const out = deriveTeams(later.matchData, later.overallData, 'liveUntilDead', cache) as any[];
    expect(out.find((t) => t.teamId === 'A').totalPoints).toBe(13);
    expect(out.map((t) => t.teamId)).toEqual(['A', 'B']);
  });
});
