import React from 'react';
import { act, render, screen } from '@testing-library/react';

// The overlay side listens on the shared relay socket: a fake one here.
const handlers: Record<string, (m: any) => void> = {};
jest.mock('../../../dashboard/socketManager.tsx', () => ({
  __esModule: true,
  default: { getInstance: () => ({ connect: () => ({ on: (ev: string, cb: any) => { handlers[ev] = cb; }, off: () => {}, emit: () => {} }) }) },
}));

/* eslint-disable import/first */
import ManualPhoto from '../on-screen/ManualPhoto';
import ManualLogo from '../on-screen/ManualLogo';
import { renderThemeView } from '../../../dashboard/themeViews';
import { VIEW_GROUPS, VIEW_OPTIONS } from '../../../dashboard/overlayViews';
import { setThemeRegistryForTests } from '../../registry';
/* eslint-enable import/first */

const team = { teamId: 't7', teamName: 'Unrated Esports', teamTag: 'UR', teamLogo: '', slot: 7 };
const push = (m: any) => act(() => { handlers.manualPick?.(m); });
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

beforeEach(() => { try { localStorage.clear(); } catch { /* ignore */ } });

test('nothing is drawn until something is picked', () => {
  const { container } = render(<><ManualPhoto link={1} /><ManualLogo link={1} /></>);
  expect(container.querySelector('[data-testid="manual-photo"]')).toBeNull();
  expect(container.querySelector('[data-testid="manual-logo"]')).toBeNull();
});

test('link 1 and link 2 follow their own pick; a missing photo / logo shows the default', async () => {
  render(<><ManualPhoto link={1} /><ManualPhoto link={2} /><ManualLogo link={1} /><ManualLogo link={2} /></>);
  push({ 1: { photo: { ...team, uId: '5', playerName: 'JUNKsOG', picUrl: '' }, logo: team }, 2: { photo: null, logo: null }, rev: 10 });
  await flush();
  const photos = screen.getAllByTestId('manual-photo');
  expect(photos).toHaveLength(1);
  expect(photos[0].querySelector('img')!.getAttribute('src')).toBe('/def_char.avif');
  const logos = screen.getAllByTestId('manual-logo');
  expect(logos).toHaveLength(1);
  expect(logos[0].querySelector('img')!.getAttribute('src')).toBe('/def_logo.avif');
  expect(screen.getByTestId('manual-logo-name').textContent).toBe('UNRATED ESPORTS');
});

test('an older push is ignored', async () => {
  render(<ManualLogo link={2} />);
  push({ 1: { photo: null, logo: null }, 2: { photo: null, logo: { ...team, teamName: 'New' } }, rev: 50 });
  await flush();
  push({ 1: { photo: null, logo: null }, 2: { photo: null, logo: { ...team, teamName: 'Old' } }, rev: 40 });
  await flush();
  expect(screen.getByTestId('manual-logo-name').textContent).toBe('NEW');
});

test('the logo box takes the tournament primary colour', async () => {
  render(<ManualLogo link={1} tournament={{ primaryColor: '#123456' }} />);
  push({ 1: { photo: null, logo: team }, 2: { photo: null, logo: null }, rev: 100 });
  await flush();
  const box = screen.getByTestId('manual-logo').firstElementChild as HTMLElement;
  expect(box.style.background).toMatch(/#123456|rgb\(18, 52, 86\)/);
});

test('the manual views are Theme11 tiles, not Designer slots, and all render', () => {
  const group = VIEW_GROUPS.find((g) => g.id === 'manual')!;
  expect(group.views.map((v) => v.key)).toEqual(['ManualPhoto1', 'ManualPhoto2', 'ManualLogo1', 'ManualLogo2']);
  expect(group.views.every((v) => v.themes?.join() === 'Theme11')).toBe(true);
  expect(VIEW_OPTIONS.some((v) => v.key.startsWith('Manual'))).toBe(false);
  const data: any = { tournament: {}, round: {}, match: {}, matchData: { teams: [] }, matches: [], matchDatas: [], overallData: null, deadTeamList: [], backpackInfo: null, selectedScheduleMatchIds: [] };
  const seen: Record<string, any> = {};
  const stub = (k: string) => (props: any) => { seen[k] = props; return <div>{k}</div>; };
  setThemeRegistryForTests({ Theme11: { manualphoto: stub('photo'), manuallogo: stub('logo') } as any });
  const links: Record<string, number> = {};
  for (const v of group.views) {
    const { container, unmount } = render(<>{renderThemeView(v.key, 'Theme11', data)}</>);
    expect(container.textContent).not.toMatch(/not implemented|isn't available/);
    links[v.key] = (v.key.startsWith('ManualPhoto') ? seen.photo : seen.logo).link;
    unmount();
  }
  expect(links).toEqual({ ManualPhoto1: 1, ManualPhoto2: 2, ManualLogo1: 1, ManualLogo2: 2 });
});
