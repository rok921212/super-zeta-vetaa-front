// Dom cards (2026-11-22): every milestone of an update is found, and the
// cards come one after another — the next waits until the one on screen has
// played out (cardMs), never cutting it.

import React from 'react';
import { act, render } from '@testing-library/react';
import { createMilestoneDetector } from '../../../../overlayClient/detectors.ts';
import { useKillMilestones, type MilestoneEvent } from '../killMilestones.ts';

jest.mock('../../../../login/api.tsx', () => ({ RELAY_ORIGIN: 'http://127.0.0.1:8787', isOverlayRoute: () => false }));

const md = (kills: Record<string, number>, id = 'm1') => ({
  _id: id,
  teams: [
    { teamId: 'A', teamTag: 'AAA', teamLogo: '', players: [{ _id: 'a1', playerName: 'a1', killNum: kills.a1 ?? 0 }, { _id: 'a2', playerName: 'a2', killNum: kills.a2 ?? 0 }] },
    { teamId: 'B', teamTag: 'BBB', teamLogo: '', players: [{ _id: 'b1', playerName: 'b1', killNum: kills.b1 ?? 0 }] },
  ],
});

describe('milestone detector', () => {
  test('two players reaching a streak in one update both count', () => {
    const d = createMilestoneDetector({ types: ['streak3', 'streak5'] });
    d.processAll(md({ a1: 2, b1: 2 }));
    const found = d.processAll(md({ a1: 3, b1: 3 }));
    expect(found.map((f) => [f.type, f.player.playerName]).sort()).toEqual([['streak3', 'a1'], ['streak3', 'b1']]);
  });

  test('one card per player per update: the highest it reached', () => {
    const d = createMilestoneDetector({ types: ['streak3', 'streak5'] });
    d.processAll(md({ a1: 2 }));
    expect(d.processAll(md({ a1: 5 })).map((f) => f.type)).toEqual(['streak5']);
  });

  test('process() still gives the first one', () => {
    const d = createMilestoneDetector({ types: ['streak3'] });
    d.process(md({}));
    expect(d.process(md({ a1: 3 }))?.type).toBe('streak3');
  });
});

describe('useKillMilestones queue', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('a second milestone waits for the first card to finish', () => {
    const seen: (MilestoneEvent | null)[] = [];
    const Probe: React.FC<{ data: any }> = ({ data }) => {
      seen.push(useKillMilestones(data, { _id: 'm1' }, { types: ['streak3'], cardMs: 5000 }));
      return null;
    };
    const { rerender } = render(<Probe data={md({ a1: 2, b1: 2 })} />);
    rerender(<Probe data={md({ a1: 3, b1: 3 })} />);
    const last = () => seen[seen.length - 1];
    const first = last();
    expect(first?.type).toBe('streak3');

    act(() => { jest.advanceTimersByTime(4000); });
    expect(last()?.nonce).toBe(first?.nonce); // still the first card

    act(() => { jest.advanceTimersByTime(1400); }); // 5000 card + 300 gap passed
    expect(last()?.nonce).not.toBe(first?.nonce);
    expect(last()?.player.playerName).not.toBe(first?.player.playerName);
  });
});
