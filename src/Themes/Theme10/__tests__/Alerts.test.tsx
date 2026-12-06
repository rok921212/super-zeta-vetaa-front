import React from 'react';
import { act, render } from '@testing-library/react';
import Alerts from '../on-screen/Alerts';

const team = (id: string, kills: number[]) => ({
  _id: id, teamId: id, teamTag: id.toUpperCase(), teamLogo: '/l.png', placePoints: 0,
  players: kills.map((k, i) => ({ _id: `${id}${i}`, playerName: `${id}${i}`, killNum: k, liveState: 0, bHasDied: false, health: 100, healthMax: 100 })),
});
const md = (a: number[], b: number[]) => ({ _id: 'm1', teams: [team('aaa', a), team('bbb', b)] });

describe('Theme10 Alerts team streaks', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('team kills 3 → number, DOMINATION, then N ELIMS', () => {
    const t = { primaryColor: '#e3141b' };
    const view = render(<Alerts tournament={t} matchData={md([1, 1], [0, 0]) as any} deadTeamList={[]} />);
    view.rerender(<Alerts tournament={t} matchData={md([2, 1], [0, 0]) as any} deadTeamList={[]} />);
    act(() => { jest.advanceTimersByTime(1200); });
    expect(view.container.textContent).toContain('3');
    act(() => { jest.advanceTimersByTime(1500); });
    expect(view.container.textContent).toContain('DOMINATION');
    act(() => { jest.advanceTimersByTime(3200); });
    expect(view.container.textContent).toContain('3 ELIMS');
  });

  it('opening mid-game does not replay', () => {
    const t = { primaryColor: '#e3141b' };
    const view = render(<Alerts tournament={t} matchData={md([6, 5], [0, 0]) as any} deadTeamList={[]} />);
    act(() => { jest.advanceTimersByTime(5000); });
    expect(view.container.textContent).not.toMatch(/RAMPAGE|UNSTOPPABLE|ELIMS/);
  });
});
