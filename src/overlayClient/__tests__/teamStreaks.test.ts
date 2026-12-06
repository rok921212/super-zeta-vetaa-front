import { createTeamStreakDetector } from '../teamStreaks';

const md = (id: string, kills: number[][]) => ({
  _id: id,
  teams: kills.map((ks, i) => ({
    teamId: `t${i}`, teamTag: `T${i}`, teamLogo: '', players: ks.map((k, j) => ({ playerName: `p${i}${j}`, killNum: k })),
  })),
});

describe('team streaks', () => {
  it('3 / 5 / 10 team kills → DOMINATION / RAMPAGE / UNSTOPPABLE, once each', () => {
    const d = createTeamStreakDetector('m');
    expect(d.process(md('m', [[0, 0]]))).toEqual([]);
    expect(d.process(md('m', [[2, 1]])).map((f) => f.label)).toEqual(['DOMINATION']);
    expect(d.process(md('m', [[2, 1]]))).toEqual([]);
    expect(d.process(md('m', [[3, 2]])).map((f) => [f.label, f.kills])).toEqual([['RAMPAGE', 5]]);
    expect(d.process(md('m', [[6, 3]]))).toEqual([]);
    expect(d.process(md('m', [[6, 4]])).map((f) => f.label)).toEqual(['UNSTOPPABLE']);
    expect(d.process(md('m', [[9, 4]]))).toEqual([]);
  });

  it('a jump over several thresholds gives only the highest', () => {
    const d = createTeamStreakDetector('m');
    d.process(md('m', [[1]]));
    expect(d.process(md('m', [[6]])).map((f) => f.label)).toEqual(['RAMPAGE']);
  });

  it('first payload (mid-game open) and a new match only record', () => {
    const d = createTeamStreakDetector('m');
    expect(d.process(md('m', [[4, 4]]))).toEqual([]);
    expect(d.process(md('n', [[3, 0]]))).toEqual([]);
    expect(d.process(md('n', [[3, 2]])).map((f) => f.label)).toEqual(['RAMPAGE']);
  });

  it('several teams in one change each get theirs', () => {
    const d = createTeamStreakDetector('m');
    d.process(md('m', [[2], [4]]));
    expect(d.process(md('m', [[3], [5]])).map((f) => [f.teamId, f.label])).toEqual([['t0', 'DOMINATION'], ['t1', 'RAMPAGE']]);
  });
});
