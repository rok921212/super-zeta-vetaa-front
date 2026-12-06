import { useEffect, useRef, useState } from 'react';
import { createTeamStreakDetector, type TeamStreakDetector, type TeamStreakFound } from '../../../overlayClient/teamStreaks.ts';

export type { TeamStreakFound };
export { TEAM_STREAK_THRESHOLDS } from '../../../overlayClient/teamStreaks.ts';

// React driver for overlayClient/teamStreaks.ts (team kills 3 / 5 / 10).
// Returns the streaks the MOST RECENT matchData change produced — usually an
// empty array, occasionally 1+. The theme's Alerts queues and shows them.
export function useTeamStreaks(matchData: { _id?: any; teams?: any[] } | null | undefined): TeamStreakFound[] {
  const ref = useRef<TeamStreakDetector | null>(null);
  if (!ref.current) ref.current = createTeamStreakDetector(matchData?._id?.toString() ?? null);
  const [events, setEvents] = useState<TeamStreakFound[]>([]);
  useEffect(() => {
    if (!matchData) return;
    const found = ref.current!.process(matchData);
    if (found.length) setEvents(found);
    else if (ref.current!.lastCallResetMatch) setEvents((p) => (p.length ? [] : p));
  }, [matchData]);
  return events;
}
