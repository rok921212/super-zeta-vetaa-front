import { eliminationCredit, killFeedHasTeamKill } from '../eliminatedBy';

const md = {
  teams: [
    { teamId: 'A', teamTag: 'GXR', teamName: 'GALAXY RACERS', teamLogo: 'a.png', players: [{ uId: '11', playerName: 'A1' }, { uId: '12', playerName: 'A2' }] },
    { teamId: 'B', teamTag: 'DEOX', teamName: 'DEOX ESPORTS', teamLogo: 'b.png', players: [{ uId: '21', playerName: 'B1' }, { uId: '22', playerName: 'B2' }] },
    { teamId: 'C', teamTag: 'NMS', teamName: 'NAMELESS', teamLogo: 'c.png', players: [{ uId: '31', playerName: 'C1' }] },
  ],
};
const k = (causer: string, victim: string, status: '1' | '2', t: number) => ({
  CauserUID: causer, VictimUID: victim, ResultHealthStatus: status, CurGameTime: t, CauserName: `n${causer}`,
});

describe('eliminationCredit', () => {
  it('credits the team that made the last kill on the wiped team', () => {
    const feed = [k('31', '21', '2', 100), k('11', '22', '2', 140)];
    const c = eliminationCredit(feed, md, 'B');
    expect(c).toMatchObject({ kind: 'team', teamId: 'A', teamTag: 'GXR', playerName: 'A1' });
  });

  it('reads a newest-first feed in game order', () => {
    const feed = [k('11', '22', '2', 140), k('31', '21', '2', 100)];
    expect(eliminationCredit(feed, md, 'B')?.teamId).toBe('A');
  });

  it('several dying in the same second: the last entry wins', () => {
    const feed = [k('31', '21', '2', 140), k('11', '22', '2', 140)];
    expect(eliminationCredit(feed, md, 'B')?.teamId).toBe('A');
  });

  it('own grenade / uId 0 falls back to the last enemy knock or kill', () => {
    const feed = [k('31', '21', '1', 90), k('31', '21', '2', 95), k('22', '22', '2', 120)];
    expect(eliminationCredit(feed, md, 'B')?.teamId).toBe('C');
    const feed0 = [k('11', '21', '1', 90), k('0', '21', '2', 120), k('0', '22', '2', 121)];
    expect(eliminationCredit(feed0, md, 'B')?.teamId).toBe('A');
  });

  it('no enemy at all = the zone', () => {
    expect(eliminationCredit([k('0', '21', '2', 120)], md, 'B')).toEqual({ kind: 'zone' });
    expect(eliminationCredit([], md, 'B')).toEqual({ kind: 'zone' });
  });

  it('unknown team or no uIds: nothing to say', () => {
    expect(eliminationCredit([], md, 'Z')).toBeNull();
    expect(eliminationCredit([], { teams: [{ teamId: 'X', players: [{ playerName: 'x' }] }] }, 'X')).toBeNull();
  });

  it('killFeedHasTeamKill sees whether the wipe reached the feed', () => {
    expect(killFeedHasTeamKill([k('11', '21', '1', 10)], md, 'B')).toBe(false);
    expect(killFeedHasTeamKill([k('11', '21', '2', 10)], md, 'B')).toBe(true);
  });
});
