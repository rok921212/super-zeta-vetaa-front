// First-login helper state: where the signed-in user is in the setup guide
// and whether it may open by itself.
//
// The server (GET/PUT /api/users/me/onboarding, backend
// services/onboarding.js) is the source of truth, so the state follows the
// account to any browser. Every answer is mirrored into localStorage under a
// per-user key (same pattern as `tournaments_<userId>`), which is what keeps
// an opt-out or a step when the server can't be reached; that pending change
// is sent the next time the server answers.

import api from '../login/api';
import stepsFile from './onboardingSteps.json';

export type OnboardingStatus = 'new' | 'in_progress' | 'dismissed' | 'completed';

export interface OnboardingState {
  status: OnboardingStatus;
  autoShow: boolean;
  step: number;
  /** Open the welcome panel by itself (first login, not answered yet). */
  shouldAutoOpen: boolean;
  /** A guide left part-way: show the small resume chip. */
  shouldShowResume: boolean;
}

export type OnboardingPatch = Partial<Pick<OnboardingState, 'status' | 'autoShow' | 'step'>> & { shown?: boolean };

export interface OnboardingStep {
  id: string;
  title: string;
  summary: string;
  details: string[];
  route: string | null;
  routeLabel: string | null;
  target: string | null;
  check?: 'apiRound' | 'relay' | 'matchLimit';
  video: string[];
}

export const STEPS: OnboardingStep[] = (stepsFile as { steps: OnboardingStep[] }).steps;
export const LAST_STEP = STEPS.length - 1;

/** Fired by the Helper nav button; OnboardingHelper listens. */
export const HELPER_EVENT = 'scoresync:helper';
export type HelperAction = 'toggle' | 'open' | 'restart';

export function requestHelper(action: HelperAction = 'toggle'): void {
  try {
    window.dispatchEvent(new CustomEvent(HELPER_EVENT, { detail: { action } }));
  } catch {
    /* non-DOM */
  }
}

/** Fired whenever the helper opens/closes, so the nav button can show it. */
export const HELPER_STATE_EVENT = 'scoresync:helper-state';

const STATUSES: OnboardingStatus[] = ['new', 'in_progress', 'dismissed', 'completed'];

export const DEFAULT_STATE: OnboardingState = {
  status: 'new',
  autoShow: true,
  step: 0,
  shouldAutoOpen: false,
  shouldShowResume: false,
};

const localKey = (userId: string) => `onboarding_v1_${userId}`;

interface LocalRecord {
  state: OnboardingState;
  /** Changes the server has not confirmed yet. */
  pending?: OnboardingPatch | null;
}

function clampStep(n: unknown): number {
  const v = Number.isInteger(n) ? (n as number) : 0;
  return Math.min(Math.max(v, 0), LAST_STEP);
}

/** Normalises whatever the server (or an old local copy) sent. */
export function normalizeState(raw: any): OnboardingState {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_STATE };
  const status: OnboardingStatus = STATUSES.includes(raw.status) ? raw.status : 'new';
  const autoShow = raw.autoShow !== false;
  return {
    status,
    autoShow,
    step: clampStep(raw.step),
    shouldAutoOpen: !!raw.shouldAutoOpen && autoShow && status === 'new',
    shouldShowResume: autoShow && status === 'in_progress',
  };
}

/** What a patch does to the state, the same way the server applies it. */
export function applyPatch(state: OnboardingState, patch: OnboardingPatch): OnboardingState {
  const next = normalizeState({ ...state, ...patch });
  // Once answered (Start / Skip / opt out / finish) the welcome never auto-opens again.
  if (patch.status && patch.status !== 'new') next.shouldAutoOpen = false;
  if (patch.autoShow === false) next.shouldAutoOpen = false;
  return next;
}

export function readLocal(userId: string): LocalRecord | null {
  try {
    const raw = localStorage.getItem(localKey(userId));
    if (!raw) return null;
    const p = JSON.parse(raw);
    if (!p || typeof p !== 'object' || !p.state) return null;
    return { state: normalizeState(p.state), pending: p.pending || null };
  } catch {
    return null;
  }
}

function writeLocal(userId: string, rec: LocalRecord): void {
  try {
    localStorage.setItem(localKey(userId), JSON.stringify(rec));
  } catch {
    /* private mode / quota — the server copy still holds it */
  }
}

/** The signed-in account id, from the login answer cached by login/page.tsx. */
export function currentUserId(): string | null {
  try {
    const raw = localStorage.getItem('user');
    if (!raw) return null;
    const u = JSON.parse(raw);
    return u && typeof u._id === 'string' && u._id ? u._id : null;
  } catch {
    return null;
  }
}

export interface LoadResult {
  state: OnboardingState;
  /** 'server' = confirmed; 'local' = server unreachable, this browser's copy. */
  source: 'server' | 'local';
  error?: string;
}

function describeError(err: any): string {
  if (err?.response) return `The server answered ${err.response.status}${err.response.data?.message ? `: ${err.response.data.message}` : ''}`;
  return 'No answer from the ScoreSync server';
}

export async function loadOnboarding(userId: string): Promise<LoadResult> {
  const local = readLocal(userId);
  try {
    const { data } = await api.get('/users/me/onboarding');
    if (!data || typeof data !== 'object' || !('status' in data)) throw new Error('Unexpected answer');
    let state = normalizeState(data);
    // A change made while the server was away: send it now.
    if (local?.pending && Object.keys(local.pending).length) {
      try {
        const res = await api.put('/users/me/onboarding', local.pending);
        state = normalizeState(res.data);
      } catch {
        state = applyPatch(state, local.pending);
        writeLocal(userId, { state, pending: local.pending });
        return { state, source: 'local' };
      }
    }
    writeLocal(userId, { state, pending: null });
    return { state, source: 'server' };
  } catch (err: any) {
    // Never auto-open from a guess: without the server we can't tell a new
    // account from an old one, so only a stored copy is trusted.
    const state = local ? { ...local.state, shouldAutoOpen: false } : { ...DEFAULT_STATE };
    return { state, source: 'local', error: describeError(err) };
  }
}

/**
 * Applies `patch` locally at once and sends it to the server. Resolves with
 * the state to show; `source: 'local'` when the server did not take it (it is
 * kept as pending and retried on the next load).
 */
export async function saveOnboarding(userId: string, current: OnboardingState, patch: OnboardingPatch): Promise<LoadResult> {
  const optimistic = applyPatch(current, patch);
  const prev = readLocal(userId);
  const mergedPending = { ...(prev?.pending || {}), ...patch };
  delete (mergedPending as any).shown;
  writeLocal(userId, { state: optimistic, pending: Object.keys(mergedPending).length ? mergedPending : null });
  try {
    const { data } = await api.put('/users/me/onboarding', patch);
    const state = data && typeof data === 'object' && 'status' in data ? normalizeState(data) : optimistic;
    // The server answered: the open panel keeps its own view of auto-open.
    const shown = { ...state, shouldAutoOpen: optimistic.shouldAutoOpen && state.shouldAutoOpen };
    writeLocal(userId, { state: shown, pending: null });
    return { state: shown, source: 'server' };
  } catch (err: any) {
    return { state: optimistic, source: 'local', error: describeError(err) };
  }
}

export { isHelperRoute } from './routes';
