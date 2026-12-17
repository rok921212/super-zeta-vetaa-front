import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router-dom';

// The app's axios instance: every call is a jest mock (no network).
jest.mock('../../login/api.tsx', () => {
  const m = { get: jest.fn(), post: jest.fn(), put: jest.fn(), patch: jest.fn(), delete: jest.fn() };
  return {
    __esModule: true,
    default: m,
    probeRelay: jest.fn(async () => false),
    RELAY_ORIGIN: 'http://127.0.0.1:8787',
  };
});
jest.mock('../../dashboard/isPolling.tsx', () => ({ __esModule: true, default: () => null, stopAllPolling: jest.fn() }));
jest.mock('../../dashboard/socketManager', () => ({ __esModule: true, default: { getInstance: () => ({ connect: () => ({ on() {}, off() {}, emit() {}, connected: false }), updateAuthToken() {}, forceDisconnect() {} }) } }));
jest.mock('../../dashboard/TeamEditBell', () => ({ __esModule: true, default: () => null }));

// eslint-disable-next-line import/first
import api from '../../login/api.tsx';
// eslint-disable-next-line import/first
import OnboardingHelper from '../OnboardingHelper.tsx';
// eslint-disable-next-line import/first
import Navbar from '../../dashboard/Navbar';
// eslint-disable-next-line import/first
import { STEPS, isHelperRoute, readLocal } from '../onboardingStore';

const mockApi = api as unknown as Record<'get' | 'put' | 'post', jest.Mock>;
const ALICE = 'a11ce000000000000000000a';
const BOB = 'b0b00000000000000000000b';

type Server = {
  state: any;
  rounds?: any[] | Error;
  getFails?: boolean;
  putFails?: boolean;
};
let server: Server;

function serverState(over: any = {}) {
  return { status: 'new', autoShow: true, step: 0, firstLogin: false, shouldAutoOpen: false, shouldShowResume: false, ...over };
}

function applyServerPatch(patch: any) {
  const s = { ...server.state };
  if ('status' in patch) s.status = patch.status;
  if ('autoShow' in patch) s.autoShow = patch.autoShow;
  if ('step' in patch) s.step = patch.step;
  s.shouldAutoOpen = s.autoShow && s.status === 'new' && server.state.shouldAutoOpen;
  s.shouldShowResume = s.autoShow && s.status === 'in_progress';
  server.state = s;
  return s;
}

function signIn(id: string | null) {
  if (id) localStorage.setItem('user', JSON.stringify({ _id: id, username: id.slice(0, 4), token: 't' }));
  else localStorage.removeItem('user');
}

let goto: (path: string) => void = () => {};
const NavProbe = () => { goto = useNavigate(); return null; };

function renderHelper(path = '/dashboard', opts: { withNav?: boolean; probe?: () => Promise<boolean> } = {}) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <NavProbe />
      {opts.withNav && <Navbar active="tournaments" brandText="TEST" />}
      <OnboardingHelper probe={opts.probe} />
    </MemoryRouter>,
  );
}

// Lets pending promises (mocked API answers) and their state updates finish.
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

const putCalls = () => mockApi.put.mock.calls.filter((c) => c[0] === '/users/me/onboarding').map((c) => c[1]);

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  server = { state: serverState() };
  mockApi.get.mockReset();
  mockApi.put.mockReset();
  mockApi.get.mockImplementation(async (url: string) => {
    if (url === '/users/me/onboarding') {
      if (server.getFails) throw Object.assign(new Error('Network Error'), { request: {} });
      return { data: server.state };
    }
    if (url === '/user/rounds') {
      if (server.rounds instanceof Error) throw server.rounds;
      return { data: server.rounds || [] };
    }
    if (url === '/matches/usage') return { data: { used: 0, max: null, unlimited: true, limitReached: false } };
    return { data: [] };
  });
  mockApi.put.mockImplementation(async (url: string, body: any) => {
    if (url !== '/users/me/onboarding') return { data: {} };
    if (server.putFails) throw Object.assign(new Error('Network Error'), { request: {} });
    return { data: applyServerPatch(body) };
  });
});

describe('first-login auto-show', () => {
  test('a first-time user gets the welcome panel by itself, and it is recorded as shown', async () => {
    signIn(ALICE);
    server.state = serverState({ shouldAutoOpen: true, firstLogin: true });
    renderHelper();
    expect(await screen.findByRole('heading', { name: 'Welcome to ScoreSync' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Start guide/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Skip' })).toBeInTheDocument();
    expect(screen.getByLabelText(/Don't show automatically again/)).not.toBeChecked();
    await waitFor(() => expect(putCalls()).toContainEqual({ shown: true }));
    // Non-modal: the page stays usable.
    expect(screen.getByTestId('onboarding-helper')).toHaveAttribute('aria-modal', 'false');
  });

  test('an existing user is not interrupted', async () => {
    signIn(ALICE);
    renderHelper();
    await waitFor(() => expect(mockApi.get).toHaveBeenCalledWith('/users/me/onboarding'));
    await settle();
    expect(screen.queryByTestId('onboarding-helper')).toBeNull();
  });

  test('never on overlays, login or the home page', () => {
    expect(isHelperRoute('/dashboard')).toBe(true);
    expect(isHelperRoute('/tournaments/t1/rounds')).toBe(true);
    expect(isHelperRoute('/tournaments/t1/rounds/r1/matches')).toBe(true);
    expect(isHelperRoute('/displayhud')).toBe(true);
    expect(isHelperRoute('/login')).toBe(false);
    expect(isHelperRoute('/')).toBe(false);
    expect(isHelperRoute('/public/live/abc')).toBe(false);
    expect(isHelperRoute('/o/xyz')).toBe(false);
    expect(isHelperRoute('/designer/123')).toBe(false);
  });

  test('a signed-out visitor never sees it', async () => {
    signIn(null);
    server.state = serverState({ shouldAutoOpen: true });
    renderHelper();
    await settle();
    expect(mockApi.get).not.toHaveBeenCalledWith('/users/me/onboarding');
    expect(screen.queryByTestId('onboarding-helper')).toBeNull();
  });
});

describe('persistence of opt-out and completion', () => {
  test('"Don\'t show automatically again" + Skip are saved and survive a reload', async () => {
    signIn(ALICE);
    server.state = serverState({ shouldAutoOpen: true });
    const view = renderHelper();
    fireEvent.click(await screen.findByLabelText(/Don't show automatically again/));
    await waitFor(() => expect(putCalls()).toContainEqual({ autoShow: false }));
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    await waitFor(() => expect(putCalls()).toContainEqual({ status: 'dismissed' }));
    expect(screen.queryByTestId('onboarding-helper')).toBeNull();
    expect(readLocal(ALICE)?.state).toMatchObject({ status: 'dismissed', autoShow: false });
    view.unmount();

    // "Refresh / relogin": a fresh mount reads the server again.
    renderHelper();
    await waitFor(() => expect(mockApi.get).toHaveBeenCalledTimes(2 + mockApi.get.mock.calls.filter((c) => c[0] !== '/users/me/onboarding').length));
    await settle();
    expect(screen.queryByTestId('onboarding-helper')).toBeNull();
  });

  test('finishing marks the guide completed; it does not auto-open again', async () => {
    signIn(ALICE);
    server.state = serverState({ status: 'in_progress', step: STEPS.length - 1, shouldShowResume: true });
    const view = renderHelper('/dashboard', { probe: async () => true });
    fireEvent.click(await screen.findByRole('button', { name: /Resume setup guide/ }));
    fireEvent.click(screen.getByRole('button', { name: /Finish/ }));
    expect(await screen.findByRole('heading', { name: 'You know the whole workflow' })).toBeInTheDocument();
    await waitFor(() => expect(putCalls()).toContainEqual({ status: 'completed', step: STEPS.length - 1 }));
    view.unmount();
    renderHelper();
    await settle();
    expect(screen.queryByTestId('onboarding-helper')).toBeNull();
    expect(screen.queryByRole('button', { name: /Resume setup guide/ })).toBeNull();
  });

  test('a change made while the server is unreachable is kept and sent later', async () => {
    signIn(ALICE);
    server.state = serverState({ shouldAutoOpen: true });
    server.putFails = true;
    const view = renderHelper();
    fireEvent.click(await screen.findByLabelText(/Don't show automatically again/));
    expect(await screen.findByText(/kept on this browser/)).toBeInTheDocument();
    expect(readLocal(ALICE)?.pending).toMatchObject({ autoShow: false });
    view.unmount();

    server.putFails = false;
    mockApi.put.mockClear();
    renderHelper();
    await waitFor(() => expect(putCalls()).toContainEqual({ autoShow: false }));
    expect(server.state.autoShow).toBe(false);
    await waitFor(() => expect(readLocal(ALICE)?.pending).toBeNull());
  });

  test('server down on load: no guessing, no auto-open, but Helper still works', async () => {
    signIn(ALICE);
    server.getFails = true;
    renderHelper('/dashboard', { withNav: true });
    await settle();
    expect(screen.queryByTestId('onboarding-helper')).toBeNull();
    fireEvent.click(screen.getAllByRole('button', { name: /HELPER/ })[0]);
    expect(await screen.findByRole('heading', { name: 'Welcome to ScoreSync' })).toBeInTheDocument();
    expect(screen.getByText(/No answer from the ScoreSync server/)).toBeInTheDocument();
  });
});

describe('manual reopen from the navigation bar', () => {
  test('Helper opens, minimizes and reopens the guide without losing the step', async () => {
    signIn(ALICE);
    server.state = serverState({ status: 'dismissed' });
    renderHelper('/dashboard', { withNav: true });
    await waitFor(() => expect(mockApi.get).toHaveBeenCalledWith('/users/me/onboarding'));
    await settle();
    const helperBtn = screen.getAllByRole('button', { name: /HELPER/ })[0];
    expect(helperBtn).toHaveAttribute('data-onboarding', 'helper-button');

    fireEvent.click(helperBtn);
    fireEvent.click(await screen.findByRole('button', { name: /Start guide/ }));
    fireEvent.click(screen.getByRole('button', { name: /Next/ }));
    expect(await screen.findByRole('heading', { name: STEPS[1].title })).toBeInTheDocument();
    expect(helperBtn).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(helperBtn); // minimize
    expect(screen.queryByTestId('onboarding-helper')).toBeNull();
    expect(screen.getByRole('button', { name: /Resume setup guide/ })).toHaveTextContent(`2/${STEPS.length}`);
    expect(helperBtn).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(helperBtn); // reopen at the same step
    expect(await screen.findByRole('heading', { name: STEPS[1].title })).toBeInTheDocument();

    // Close (x) hides it completely; Helper brings it back.
    fireEvent.click(screen.getByRole('button', { name: /Close the helper/ }));
    expect(screen.queryByTestId('onboarding-helper')).toBeNull();
    expect(screen.queryByRole('button', { name: /Resume setup guide/ })).toBeNull();
    fireEvent.click(helperBtn);
    expect(await screen.findByRole('heading', { name: STEPS[1].title })).toBeInTheDocument();
  });

  test('Escape minimizes; a completed guide reopens on its checklist and can restart', async () => {
    signIn(ALICE);
    server.state = serverState({ status: 'completed', step: STEPS.length - 1 });
    renderHelper('/dashboard', { withNav: true });
    await settle();
    fireEvent.click(screen.getAllByRole('button', { name: /HELPER/ })[0]);
    expect(await screen.findByRole('heading', { name: 'You know the whole workflow' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Restart guide/ }));
    expect(await screen.findByRole('heading', { name: STEPS[0].title })).toBeInTheDocument();
    await waitFor(() => expect(putCalls()).toContainEqual({ status: 'in_progress', step: 0 }));
    fireEvent.keyDown(screen.getByTestId('onboarding-helper'), { key: 'Escape' });
    expect(screen.queryByTestId('onboarding-helper')).toBeNull();
  });
});

describe('step navigation and progress', () => {
  test('Back/Next, arrow keys, the step dots and the progress bar', async () => {
    signIn(ALICE);
    server.state = serverState({ shouldAutoOpen: true });
    renderHelper('/dashboard', { probe: async () => false });
    fireEvent.click(await screen.findByRole('button', { name: /Start guide/ }));

    const bar = () => screen.getByRole('progressbar');
    expect(bar()).toHaveAttribute('aria-valuenow', '1');
    expect(bar()).toHaveAttribute('aria-valuemax', String(STEPS.length));
    expect(screen.getByRole('button', { name: /Back/ })).toBeDisabled();
    expect(screen.getByText(`Step 1 of ${STEPS.length}`)).toBeInTheDocument();
    // Focus moves to the step heading.
    expect(screen.getByRole('heading', { name: STEPS[0].title })).toHaveFocus();

    fireEvent.click(screen.getByRole('button', { name: /Next/ }));
    expect(await screen.findByRole('heading', { name: STEPS[1].title })).toBeInTheDocument();
    expect(bar()).toHaveAttribute('aria-valuenow', '2');
    await waitFor(() => expect(putCalls()).toContainEqual({ step: 1, status: 'in_progress' }));

    fireEvent.keyDown(screen.getByTestId('onboarding-helper'), { key: 'ArrowRight' });
    expect(await screen.findByRole('heading', { name: STEPS[2].title })).toBeInTheDocument();
    fireEvent.keyDown(screen.getByTestId('onboarding-helper'), { key: 'ArrowLeft' });
    expect(await screen.findByRole('heading', { name: STEPS[1].title })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Back/ }));
    expect(await screen.findByRole('heading', { name: STEPS[0].title })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: `Step ${STEPS.length}: ${STEPS[STEPS.length - 1].title}` }));
    expect(await screen.findByRole('heading', { name: STEPS[STEPS.length - 1].title })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: `Step ${STEPS.length}: ${STEPS[STEPS.length - 1].title}` })).toHaveAttribute('aria-current', 'step');
    expect(screen.getByRole('button', { name: /Finish/ })).toBeInTheDocument();
  });

  test('all nine canonical steps, in order', () => {
    expect(STEPS.map((s) => s.id)).toEqual(['login', 'tournament', 'group', 'teams', 'round', 'match', 'hud', 'obs', 'desktop']);
    for (const s of STEPS) {
      expect(s.title).toBeTruthy();
      expect(s.summary).toBeTruthy();
      expect(s.video.length).toBeGreaterThan(0);
    }
  });

  test('a step whose control is on another page offers to go there', async () => {
    signIn(ALICE);
    server.state = serverState({ status: 'in_progress', step: 3, shouldShowResume: true });
    renderHelper('/dashboard');
    fireEvent.click(await screen.findByRole('button', { name: /Resume setup guide/ }));
    expect(screen.getByRole('heading', { name: STEPS[3].title })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Go to Teams' })).toBeInTheDocument();
  });
});

describe('account switching and logout', () => {
  test('switching account reloads that account\'s own state', async () => {
    signIn(ALICE);
    server.state = serverState({ status: 'in_progress', step: 4, shouldShowResume: true });
    renderHelper();
    expect(await screen.findByRole('button', { name: /Resume setup guide/ })).toHaveTextContent(`5/${STEPS.length}`);

    // Bob logs in from another tab.
    server.state = serverState({ status: 'dismissed' });
    signIn(BOB);
    await act(async () => { window.dispatchEvent(new StorageEvent('storage', { key: 'user' })); });
    await waitFor(() => expect(screen.queryByRole('button', { name: /Resume setup guide/ })).toBeNull());
    expect(screen.queryByTestId('onboarding-helper')).toBeNull();
    // Each account has its own local copy.
    expect(readLocal(ALICE)?.state.step).toBe(4);
    expect(readLocal(BOB)?.state.status).toBe('dismissed');
  });

  test('logout hides the helper and forgets the account', async () => {
    signIn(ALICE);
    server.state = serverState({ shouldAutoOpen: true });
    renderHelper();
    expect(await screen.findByRole('heading', { name: 'Welcome to ScoreSync' })).toBeInTheDocument();
    signIn(null);
    await act(async () => { goto('/login'); });
    expect(screen.queryByTestId('onboarding-helper')).toBeNull();
    // Back on a dashboard page while signed out: still nothing.
    await act(async () => { goto('/dashboard'); });
    expect(screen.queryByTestId('onboarding-helper')).toBeNull();
  });
});

describe('API and desktop-app prerequisite messages', () => {
  async function openStep(index: number, probe?: () => Promise<boolean>) {
    signIn(ALICE);
    server.state = serverState({ status: 'in_progress', step: index, shouldShowResume: true });
    renderHelper('/dashboard', { probe });
    fireEvent.click(await screen.findByRole('button', { name: /Resume setup guide/ }));
    expect(screen.getByRole('heading', { name: STEPS[index].title })).toBeInTheDocument();
  }
  const ROUND = STEPS.findIndex((s) => s.id === 'round');
  const DESKTOP = STEPS.findIndex((s) => s.id === 'desktop');

  test('no API round yet', async () => {
    server.rounds = [{ _id: 'r1', roundName: 'Finals', apiEnable: false }];
    await openStep(ROUND);
    expect(await screen.findByText('No round has the API enabled yet')).toBeInTheDocument();
    expect(screen.getByTestId('ob-check')).toHaveTextContent(/tick ENABLE API FOR THIS ROUND/);
  });

  test('an API round is found', async () => {
    server.rounds = [{ _id: 'r1', roundName: 'Finals', apiEnable: true }];
    await openStep(ROUND);
    expect(await screen.findByText('API is on for "Finals"')).toBeInTheDocument();
  });

  test('server unreachable is reported, not hidden', async () => {
    server.rounds = Object.assign(new Error('Network Error'), { request: {} });
    await openStep(ROUND);
    expect(await screen.findByText('Could not reach the ScoreSync server')).toBeInTheDocument();
  });

  test('desktop app missing, then found after Check again', async () => {
    let up = false;
    await openStep(DESKTOP, async () => up);
    expect(await screen.findByText('Desktop app not detected on this PC')).toBeInTheDocument();
    expect(screen.getByTestId('ob-check')).toHaveTextContent('127.0.0.1:8787');
    up = true;
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
    expect(await screen.findByText('Desktop app connected')).toBeInTheDocument();
  });
});
