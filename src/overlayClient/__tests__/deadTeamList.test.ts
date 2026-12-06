// Client-side elimination tracker: a wipe is stamped once, and a "dead" team
// that keeps reporting live players (wrong roster on its slot) is undone.
import { computeDeadTeamList, newDeathTracker } from '../deadTeamList.ts';

const p = (uId: string, dead: boolean) => ({ uId, liveState: dead ? 5 : 0, bHasDied: dead });
const team = (id: string, dead: boolean[]) => ({
  teamId: id, teamTag: id, teamName: id, teamLogo: '', placePoints: dead.every(Boolean) ? 6 : 0, rank: 0,
  players: dead.map((d, i) => p(`${id}${i}`, d)),
});

describe('computeDeadTeamList', () => {
  let now = 1_000_000;
  beforeEach(() => { now = 1_000_000; jest.spyOn(Date, 'now').mockImplementation(() => now); });
  afterEach(() => { (Date.now as jest.Mock).mockRestore(); });

  test('a wipe is recorded once and keeps its first stats', () => {
    const ref = { current: newDeathTracker() };
    expect(computeDeadTeamList('m1', [team('a', [true, true])], ref)).toHaveLength(1);
    now += 1000;
    const again = computeDeadTeamList('m1', [team('a', [true, true])], ref);
    expect(again).toHaveLength(1);
    expect(again[0].deadAt).toBe(new Date(1_000_000).toISOString());
  });

  test('a one-payload flicker back to alive does not undo the elimination', () => {
    const ref = { current: newDeathTracker() };
    computeDeadTeamList('m1', [team('a', [true, true])], ref);
    now += 100;
    expect(computeDeadTeamList('m1', [team('a', [false, true])], ref)).toHaveLength(1);
    now += 100;
    expect(computeDeadTeamList('m1', [team('a', [true, true])], ref)).toHaveLength(1);
  });

  test('a team that keeps reporting live players is no longer eliminated', () => {
    const ref = { current: newDeathTracker() };
    computeDeadTeamList('m1', [team('a', [true, true])], ref);
    let list: any[] = [];
    for (let i = 0; i < 4; i++) {
      now += 2000;
      list = computeDeadTeamList('m1', [team('a', [false, false])], ref);
    }
    expect(list).toHaveLength(0);
  });

  test('an empty player list says nothing either way', () => {
    const ref = { current: newDeathTracker() };
    computeDeadTeamList('m1', [team('a', [true, true])], ref);
    for (let i = 0; i < 5; i++) {
      now += 2000;
      expect(computeDeadTeamList('m1', [{ ...team('a', []), players: [] }], ref)).toHaveLength(1);
    }
  });
});

describe('dead team rank (alerts showed #0)', () => {
  const t = (id: string, dead: boolean, rank = 0) => ({ teamId: id, teamTag: id, teamName: id, teamLogo: '', placePoints: 0, rank,
    players: [{ uId: id + '1', liveState: dead ? 5 : 0, bHasDied: dead }] });

  test('rank 0 at the wipe falls back to teams still in the game', () => {
    const ref = { current: newDeathTracker() };
    const list = computeDeadTeamList('m1', [t('a', true), t('b', false), t('c', false), t('d', false)], ref);
    expect(list[0].rank).toBe(4);
    const list2 = computeDeadTeamList('m1', [t('a', true), t('b', true), t('c', false), t('d', false)], ref);
    expect(list2.find(e => e.teamTag === 'b')!.rank).toBe(3);
  });

  test('the game rank replaces the fallback once it arrives', () => {
    const ref = { current: newDeathTracker() };
    computeDeadTeamList('m1', [t('a', true), t('b', false), t('c', false)], ref);
    const list = computeDeadTeamList('m1', [t('a', true, 14), t('b', false), t('c', false)], ref);
    expect(list[0].rank).toBe(14);
  });

  test('a real game rank at the wipe is kept', () => {
    const ref = { current: newDeathTracker() };
    expect(computeDeadTeamList('m1', [t('a', true, 9), t('b', false)], ref)[0].rank).toBe(9);
  });

  test('teams wiped in the same payload share the placement', () => {
    const ref = { current: newDeathTracker() };
    const list = computeDeadTeamList('m1', [t('a', true), t('b', true), t('c', false)], ref);
    expect(list.map(e => e.rank)).toEqual([3, 3]);
  });
});
