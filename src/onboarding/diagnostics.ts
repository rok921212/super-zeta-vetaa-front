// Live prerequisite checks shown inside the helper. Each one reports what it
// actually found; nothing here claims a setup step is done without asking.

import api, { probeRelay, RELAY_ORIGIN } from '../login/api';

export type CheckTone = 'ok' | 'warn' | 'error' | 'checking';

export interface CheckResult {
  tone: CheckTone;
  title: string;
  detail?: string;
}

/** Is a round of this account API-enabled? (Same call DisplayHud makes.) */
export async function checkApiRound(): Promise<CheckResult> {
  try {
    const { data } = await api.get('/user/rounds');
    const rounds = Array.isArray(data) ? data : [];
    const active = rounds.find((r: any) => r && r.apiEnable);
    if (active) {
      return { tone: 'ok', title: `API is on for "${active.roundName}"`, detail: 'Live game data from the desktop app goes into this round.' };
    }
    return {
      tone: 'warn',
      title: 'No round has the API enabled yet',
      detail: rounds.length
        ? 'Edit the round you broadcast and tick ENABLE API FOR THIS ROUND.'
        : 'Create a round first, then tick ENABLE API FOR THIS ROUND.',
    };
  } catch (err: any) {
    return {
      tone: 'error',
      title: 'Could not reach the ScoreSync server',
      detail: err?.response ? `The server answered ${err.response.status}.` : 'Check your internet connection, then press Check again.',
    };
  }
}

/** Is the desktop app's local relay answering on this PC? */
export async function checkRelay(probe: (origin?: string) => Promise<boolean> = probeRelay): Promise<CheckResult> {
  const up = await probe(RELAY_ORIGIN);
  if (up) {
    return { tone: 'ok', title: 'Desktop app connected', detail: `The local relay answers at ${RELAY_ORIGIN}. Overlays will load through it.` };
  }
  return {
    tone: 'warn',
    title: 'Desktop app not detected on this PC',
    detail: `Nothing answers at ${RELAY_ORIGIN}. Open the ScoreSync desktop app and sign in. If it is open, restart it; a firewall or another program on port 8787 can also block it.`,
  };
}
