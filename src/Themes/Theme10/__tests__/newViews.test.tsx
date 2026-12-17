import React from 'react';
import { act, render } from '@testing-library/react';
import HighlightSchedule from '../off-screen/HighlightSchedule';
import { parseMatchTime } from '../off-screen/HighlightSchedule';
import MatchFragrs from '../off-screen/MatchFragrs';
import OverAllData from '../off-screen/OverAllData';
import LiveStats from '../on-screen/LiveStats';
import { applyLogoFlagSetting } from '../../shared/hooks/logoFlagSwitch';
import { demoTeams } from '../kit';

// Smoke tests: the new / changed Theme10 views render with real-shaped data.
const tournament = { primaryColor: '#e3141b', secondaryColor: '#ff7a00' };
const teams = demoTeams(8).map((t, i) => ({ ...t, teamName: `${t.teamTag} VERY LONG FULL TEAM NAME ${i}`, players: t.players.map((p: any) => ({ ...p, rank: i + 1 })) }));
const md = (id: string) => ({ _id: `md${id}`, matchId: id, teams });
const matches = [
  { _id: '1', matchNo: 1, map: 'Erangel' },
  { _id: '2', matchNo: 2, map: 'Miramar', time: '7:30 PM' },
  { _id: '3', matchNo: 3, map: 'Sanhok' },
];

// Switch settings older than the last one are ignored, and fake timers move Date.now() between
// tests — so stamps must only ever go up.
let stampSeq = Date.now() + 1e9;
const nextStamp = () => ++stampSeq;

beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { jest.useRealTimers(); });

test('HighlightSchedule: MVP tiles for played, map tiles for the rest, a countdown', () => {
  const { container } = render(<HighlightSchedule tournament={tournament} matches={matches} matchDatas={[md('1')]} />);
  act(() => { jest.advanceTimersByTime(3000); });
  const text = container.textContent || '';
  expect(text).toContain('MVP');
  expect(text).toContain('MIRAMAR');
  expect(text).toContain('NEXT MATCH');
});

test('HighlightSchedule: HIGHLIGHT = STATS shows the WWCD team instead of the MVP', () => {
  act(() => { applyLogoFlagSetting({ on: true, seconds: 5, highlight: 'stats', stamp: nextStamp() }); });
  const { container } = render(<HighlightSchedule tournament={tournament} matches={matches} matchDatas={[md('1')]} />);
  act(() => { jest.advanceTimersByTime(3000); });
  expect(container.textContent).toContain('WWCD');
  act(() => { applyLogoFlagSetting({ on: true, seconds: 5, highlight: 'mvp', stamp: nextStamp() }); });
});

test('parseMatchTime reads 24h and am/pm times', () => {
  const now = new Date(2026, 11, 6, 18, 0, 0);
  expect(new Date(parseMatchTime('19:30', now)!).getHours()).toBe(19);
  expect(new Date(parseMatchTime('7:30 PM', now)!).getMinutes()).toBe(30);
  expect(parseMatchTime('soon', now)).toBeNull();
});

test('MatchFragrs: five fraggers', () => {
  const { container } = render(<MatchFragrs tournament={tournament} matchData={md('1')} />);
  act(() => { jest.advanceTimersByTime(4000); });
  expect(container.textContent).toContain('#5');
  expect(container.textContent).toContain('FRAGGERS');
});

test('OverAllData: full team names', () => {
  const { container } = render(<OverAllData tournament={tournament} matches={matches as any} matchDatas={[md('1')]} />);
  act(() => { jest.advanceTimersByTime(3000); });
  expect(container.textContent).toContain('VERY LONG FULL TEAM NAME');
});

test('LiveStats: #1 STATS shows the leader averages', () => {
  act(() => { applyLogoFlagSetting({ on: true, seconds: 5, topStats: true, stamp: nextStamp() }); });
  const { container } = render(<LiveStats tournament={tournament} matchData={md('1') as any} matchDatas={[md('1')]} />);
  act(() => { jest.advanceTimersByTime(2000); });
  expect(container.textContent).toContain('TEAM STATS');
  expect(container.textContent).toContain('AVG.SURV.TIME');
  act(() => { applyLogoFlagSetting({ on: true, seconds: 5, topStats: false, stamp: nextStamp() }); });
});
