import { useEffect, useMemo, useState } from 'react';
import { RELAY_ORIGIN, isOverlayRoute } from '../../../login/api.tsx';

// The player the in-game observer camera is on, from the game's
// GET :10086/getobservingplayer read through the desktop relay
// (/local/feed/observing-player). Local only, no cloud traffic; off an
// overlay route it never reads and answers ''.
//
// The body is { "<ob id>": "<uid>", GunADS: … }. The key is usually "0" but
// not fixed (desktop ObservingPlayer.tsx / director feed.rs), so fall back to
// the first value that looks like a uid.
const POLL_MS = 1_000;

export function observedUidOf(data: any): string {
  const norm = (v: any) => (v == null ? '' : String(v).trim());
  const first = norm(data?.['0']);
  if (first) return first;
  if (!data || typeof data !== 'object') return norm(data);
  for (const v of Object.values(data)) {
    const uid = norm(v);
    if (/^\d{5,}$/.test(uid)) return uid;
  }
  return '';
}

/** uId of the spectated player ('' when unknown). */
export function useObservedPlayerUid(enabled = true): string {
  const on = enabled && isOverlayRoute();
  const [uid, setUid] = useState('');
  useEffect(() => {
    if (!on) { setUid(''); return undefined; }
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      try {
        const res = await fetch(`${RELAY_ORIGIN}/local/feed/observing-player`, { cache: 'no-store' });
        if (res.ok && !stopped) setUid(observedUidOf(await res.json()));
      } catch {
        // relay or game down: keep the last answer, try again
      }
      if (!stopped) timer = setTimeout(poll, POLL_MS);
    };
    poll();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [on]);
  return uid;
}

/** teamId (team.teamId ?? team._id) of the team the camera is on, or ''. */
export function useObservedTeamId(teams: any[] | null | undefined, enabled = true): string {
  const uid = useObservedPlayerUid(enabled);
  return useMemo(() => {
    if (!uid) return '';
    for (const t of teams || []) {
      if ((t.players || []).some((p: any) => String(p?.uId ?? '') === uid)) return String(t.teamId ?? t._id ?? '');
    }
    return '';
  }, [uid, teams]);
}
