// Team kill streaks: a team's total kills this game reaching 3 / 5 / 10 →
// DOMINATION / RAMPAGE / UNSTOPPABLE (the team alert, Themes/ThemeN/on-screen/Alerts.tsx).
// Framework-free (the overlay engine can use it too); the React driver is
// Themes/shared/hooks/teamStreaks.ts.
//
// - One event per team per change: the highest threshold crossed (a team
//   going 2 → 6 in one payload gets RAMPAGE, not DOMINATION + RAMPAGE).
// - The first payload of a match only records (overlay opened mid-game must
//   not replay old streaks). A new matchData._id resets everything.

export type TeamStreakType = 'teamDomination' | 'teamRampage' | 'teamUnstoppable';

export const TEAM_STREAK_THRESHOLDS: { type: TeamStreakType; kills: number; label: string }[] = [
  { type: 'teamUnstoppable', kills: 10, label: 'UNSTOPPABLE' },
  { type: 'teamRampage', kills: 5, label: 'RAMPAGE' },
  { type: 'teamDomination', kills: 3, label: 'DOMINATION' },
];

export interface TeamStreakFound {
  type: TeamStreakType;
  label: string;
  /** The threshold reached (3 / 5 / 10). */
  threshold: number;
  /** The team's kills right now. */
  kills: number;
  teamId: string;
  teamTag: string;
  teamName: string;
  teamLogo: string;
  teamFlag?: string;
}

export interface TeamStreakDetector {
  process(matchData: { _id?: any; teams?: any[] } | null | undefined): TeamStreakFound[];
  readonly lastCallResetMatch: boolean;
}

const teamKills = (team: any): number =>
  (team?.players || []).reduce((sum: number, p: any) => sum + (Number(p?.killNum) || 0), 0);

export function createTeamStreakDetector(initialMatchId: string | null = null): TeamStreakDetector {
  let matchId = initialMatchId;
  let prev = new Map<string, number>();
  let primed = false;
  let resetMatch = false;
  return {
    get lastCallResetMatch() { return resetMatch; },
    process(md) {
      resetMatch = false;
      if (!md) return [];
      const id = md._id?.toString() ?? null;
      if (id !== matchId) {
        matchId = id;
        prev = new Map();
        primed = false;
        resetMatch = true;
      }
      const found: TeamStreakFound[] = [];
      for (const team of md.teams || []) {
        const key = String(team.teamId ?? team._id ?? '');
        if (!key) continue;
        const now = teamKills(team);
        const before = prev.get(key);
        prev.set(key, now);
        if (!primed || before === undefined || now <= before) continue;
        const hit = TEAM_STREAK_THRESHOLDS.find((t) => now >= t.kills && before < t.kills);
        if (!hit) continue;
        found.push({
          type: hit.type,
          label: hit.label,
          threshold: hit.kills,
          kills: now,
          teamId: key,
          teamTag: team.teamTag ?? '',
          teamName: team.teamName ?? team.teamTag ?? '',
          teamLogo: team.teamLogo ?? '',
          teamFlag: team.teamFlag,
        });
      }
      primed = true;
      return found;
    },
  };
}
