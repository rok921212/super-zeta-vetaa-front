import { computeTeamAverages, avg1 } from '../teamAverages';

const player = (uId: string, killNum: number, damage: number, survivalTime: number) => ({ uId, playerName: `P${uId}`, killNum, damage, survivalTime, rank: 0 });
const match = (teams: any[]) => ({ teams });

describe('computeTeamAverages (#1 STATS)', () => {
  const md1 = match([
    { teamId: 'A', placePoints: 10, players: [{ ...player('1', 5, 800, 1500), rank: 1 }, player('2', 3, 400, 1400)] },
    { teamId: 'B', placePoints: 6, players: [player('9', 1, 100, 900)] },
  ]);
  const md2 = match([
    { teamId: 'A', placePoints: 2, players: [player('1', 1, 200, 600), player('2', 2, 300, 700)] },
    { teamId: 'B', placePoints: 10, players: [{ ...player('9', 4, 500, 1600), rank: 1 }] },
  ]);
  const notPlayed = match([{ teamId: 'A', placePoints: 0, players: [] }]);

  it('averages per played match and counts WWCDs', () => {
    const a = computeTeamAverages([md1, md2, notPlayed], 'A')!;
    expect(a.matches).toBe(2);
    expect(a.wwcd).toBe(1);
    expect(a.avgElims).toBe(5.5); // (8 + 3) / 2
    expect(a.avgPts).toBe(11.5); // (10 + 8) and (2 + 3) → 23 / 2
    expect(a.avgDamage).toBe(850); // (1200 + 500) / 2
  });

  it('per player over the matches they played, roster order first', () => {
    const a = computeTeamAverages([md1, md2], 'A', [{ uId: '2' }, { uId: '1' }])!;
    expect(a.players.map((p) => p.key)).toEqual(['2', '1']);
    const p1 = a.players[1];
    expect(p1.avgElims).toBe(3);
    expect(p1.avgDamage).toBe(500);
    expect(p1.avgSurvival).toBe(1050);
  });

  it('null without a played match', () => {
    expect(computeTeamAverages([notPlayed], 'A')).toBeNull();
    expect(computeTeamAverages([], 'A')).toBeNull();
  });

  it('avg1 keeps one decimal only when needed', () => {
    expect(avg1(10.5)).toBe('10.5');
    expect(avg1(17)).toBe('17');
  });
});
