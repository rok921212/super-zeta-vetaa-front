import React from 'react';
import { act, render } from '@testing-library/react';
import Dom from '../on-screen/Dom';

// Drives the real Theme10 Dom with match payloads, the way PublicThemeRenderer
// does, and checks which card ends up on screen.

const player = (id: string, over: Record<string, any> = {}) => ({
  _id: id, uId: `9${id}`, playerName: `P_${id}`, killNum: 0, damage: 0, gotAirDropNum: 0,
  killNumByGrenade: 0, killNumInVehicle: 0, liveState: 0, bHasDied: false, health: 100, healthMax: 100, ...over,
});
const md = (a: Record<string, any>[], b: Record<string, any>[] = [player('b1'), player('b2')]) => ({
  _id: 'm1',
  teams: [
    { _id: 'tA', teamId: 'tA', teamTag: 'AAA', teamLogo: '/a.png', placePoints: 0, players: a },
    { _id: 'tB', teamId: 'tB', teamTag: 'BBB', teamLogo: '/b.png', placePoints: 0, players: b },
  ],
});
const tournament = { primaryColor: '#e3141b' };

function setup(map = 'Erangel') {
  const match = { _id: 'match1', map };
  const view = render(<Dom tournament={tournament} match={match} matchData={md([player('a1'), player('a2')]) as any} />);
  const push = (data: any) => view.rerender(<Dom tournament={tournament} match={match} matchData={data} />);
  const text = () => view.container.textContent || '';
  const advance = (ms: number) => act(() => { jest.advanceTimersByTime(ms); });
  return { push, text, advance };
}

describe('Theme10 Dom milestones', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it.each([
    [3, 'DOMINATION', '3 KILLS'],
    [5, 'RAMPAGE', '5 KILLS'],
    [8, 'UNSTOPPABLE', '8 KILLS'],
  ])('%i kills → %s', (kills, big, small) => {
    const { push, text, advance } = setup();
    push(md([player('a1', { killNum: kills - 1 }), player('a2')]));
    advance(20_000);
    push(md([player('a1', { killNum: kills }), player('a2')]));
    advance(1500);
    expect(text()).toContain(big);
    expect(text()).toContain(small);
    expect(text()).toContain('P_a1');
  });

  it('airdrop looted', () => {
    const { push, text, advance } = setup();
    push(md([player('a1', { gotAirDropNum: 1 }), player('a2')]));
    advance(1500);
    expect(text()).toContain('AIRDROP');
    expect(text()).toContain('LOOTED');
  });

  it('damage over 500 shows the real number', () => {
    const { push, text, advance } = setup();
    push(md([player('a1', { damage: 612 }), player('a2')]));
    advance(1500);
    expect(text()).toContain('612');
    expect(text()).toContain('DAMAGE');
  });

  it('first blood', () => {
    const { push, text, advance } = setup();
    push(md([player('a1', { killNum: 1 }), player('a2')]));
    advance(1500);
    expect(text()).toContain('FIRST');
    expect(text()).toContain('BLOOD');
  });

  it('RECALLED on Rondo (server recall count goes up)', () => {
    const { push, text, advance } = setup('Rondo');
    push(md([player('a1', { recallsUsed: 0 }), player('a2', { recallsUsed: 0 })]));
    advance(100);
    push(md([player('a1', { recallsUsed: 1 }), player('a2', { recallsUsed: 0 })]));
    advance(1500);
    expect(text()).toContain('RECALLED');
    expect(text()).toContain('P_a1');
  });

  it('RECALLED on Rondo (dead → alive, no server count)', () => {
    const { push, text, advance } = setup('Rondo');
    push(md([player('a1', { liveState: 5, bHasDied: true, health: 0 }), player('a2')]));
    advance(100);
    push(md([player('a1', { liveState: 0, health: 100 }), player('a2')]));
    advance(1500);
    expect(text()).toContain('RECALLED');
  });

  it('no RECALLED off Rondo', () => {
    const { push, text, advance } = setup('Erangel');
    push(md([player('a1', { recallsUsed: 0 }), player('a2')]));
    push(md([player('a1', { recallsUsed: 1 }), player('a2')]));
    advance(1500);
    expect(text()).not.toContain('RECALLED');
  });

  it('several at once: shown one after another, none lost', () => {
    const { push, text, advance } = setup();
    push(md([player('a1', { killNum: 2 }), player('a2')]));
    advance(20_000);
    push(md([player('a1', { killNum: 3 }), player('a2', { gotAirDropNum: 1 })]));
    advance(1500);
    const first = text();
    advance(8_000);
    const second = text();
    expect([first, second].join(' ')).toContain('DOMINATION');
    expect([first, second].join(' ')).toContain('AIRDROP');
  });

  it('opening the overlay mid-game does not replay old milestones', () => {
    const match = { _id: 'match1', map: 'Erangel' };
    const view = render(<Dom tournament={tournament} match={match} matchData={md([player('a1', { killNum: 6, damage: 900, gotAirDropNum: 2 }), player('a2')]) as any} />);
    act(() => { jest.advanceTimersByTime(1500); });
    expect(view.container.textContent).not.toMatch(/RAMPAGE|DAMAGE|AIRDROP|FIRST/);
  });
});
