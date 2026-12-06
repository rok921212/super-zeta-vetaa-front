import { useCallback, useEffect, useRef } from 'react';
import { RELAY_ORIGIN, isOverlayRoute } from '../../../login/api.tsx';
import {
  eliminationCredit,
  killFeedHasTeamKill,
  killFeedList,
  type EliminationCredit,
} from '../../../overlayClient/eliminatedBy.ts';
import type { KillFeedEntry } from '../../../overlayClient/detectors.ts';

export type { EliminationCredit };

// React driver for overlayClient/eliminatedBy.ts: reads the game's killfeed
// through the desktop relay (GET /local/feed/kill-info → :10086/getkillinfo).
// Local only — no cloud traffic; off an overlay route (previews, simulator)
// it never reads, and `resolve` answers null so the alert skips its
// "eliminated by" step.
const POLL_MS = 2_000;
/** How long an alert waits for the read that holds the wiping kill. */
const DEFAULT_WAIT_MS = 2_500;
const RETRY_MS = 400;

export interface EliminationCreditReader {
  /** Credit for a just-wiped team; null when the killfeed can't be read. */
  resolve: (teamId: string, maxWaitMs?: number) => Promise<EliminationCredit | null>;
}

export function useEliminationCredit(
  matchData: { _id?: any; teams?: any[] } | null | undefined,
): EliminationCreditReader {
  const on = isOverlayRoute();
  const mdRef = useRef(matchData);
  mdRef.current = matchData;
  const feedRef = useRef<KillFeedEntry[]>([]);
  const okRef = useRef(false);
  const matchIdRef = useRef<string | null>(matchData?._id?.toString() ?? null);

  // A new match: the old game's feed must not credit anyone.
  const mid = matchData?._id?.toString() ?? null;
  if (mid !== matchIdRef.current) {
    matchIdRef.current = mid;
    feedRef.current = [];
  }

  const read = useCallback(async (): Promise<boolean> => {
    try {
      const res = await fetch(`${RELAY_ORIGIN}/local/feed/kill-info`, { cache: 'no-store' });
      if (!res.ok) { okRef.current = false; return false; }
      feedRef.current = killFeedList(await res.json());
      okRef.current = true;
      return true;
    } catch {
      okRef.current = false; // relay or game feed down
      return false;
    }
  }, []);

  useEffect(() => {
    if (!on) return undefined;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const loop = async () => {
      await read();
      if (!stopped) timer = setTimeout(loop, POLL_MS);
    };
    loop();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [on, read]);

  const resolve = useCallback(async (teamId: string, maxWaitMs = DEFAULT_WAIT_MS) => {
    if (!on) return null;
    const until = Date.now() + maxWaitMs;
    // The wipe can land before the killfeed read that holds its kill.
    while (!killFeedHasTeamKill(feedRef.current, mdRef.current, teamId) && Date.now() < until) {
      await read();
      if (killFeedHasTeamKill(feedRef.current, mdRef.current, teamId)) break;
      await new Promise((r) => setTimeout(r, RETRY_MS));
    }
    if (!okRef.current) return null;
    return eliminationCredit(feedRef.current, mdRef.current, teamId);
  }, [on, read]);

  return { resolve };
}
