// Team logo <-> team flag switcher, shared by every theme (TeamLogo /
// TeamLogoSvg) and the Designer's teamLogo element.
//
// One global clock: the phase is derived from wall time (Date.now() / the SWITCH FLAGS seconds, default 5 s),
// so every switcher on screen — and in every OBS browser source — flips at
// the same moment. A team with no real flag never subscribes and just shows
// its logo, exactly as before.
//
// The swap is a fade-through on the ONE existing element (fade out, swap src,
// fade in) using the Web Animations API. Nothing is added to the DOM and no
// inline style is written, so the caller's layout, classes and opacity
// (e.g. `opacity-40` watermarks) are untouched — the fade animates from the
// element's own computed opacity down to 0 and back.

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';

/** Default time the logo and the flag each stay (SWITCH FLAGS seconds on DisplayHud). */
export const LOGO_FLAG_DEFAULT_SECONDS = 5;
export const LOGO_FLAG_PERIOD_MS = LOGO_FLAG_DEFAULT_SECONDS * 1000;
const FADE_MS = 350;

/** 1-60 whole seconds; anything else = the default. */
export const logoFlagSeconds = (v: unknown): number => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 1 && n <= 60 ? n : LOGO_FLAG_DEFAULT_SECONDS;
};

// --- global clock ----------------------------------------------------------
// The period is the account's SWITCH FLAGS seconds (applyLogoFlagSetting).
let periodMs = LOGO_FLAG_PERIOD_MS;
const phaseNow = () => Math.floor(Date.now() / periodMs) % 2 === 1; // true = flag
let phase = phaseNow();
const subscribers = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;

function tick() {
  phase = phaseNow();
  subscribers.forEach((fn) => fn());
  schedule();
}
function schedule() {
  // Re-align to the next wall-clock boundary each time so timers never drift apart.
  timer = setTimeout(tick, periodMs - (Date.now() % periodMs) + 5);
}
function subscribe(cb: () => void) {
  subscribers.add(cb);
  if (subscribers.size === 1) { phase = phaseNow(); schedule(); }
  return () => {
    subscribers.delete(cb);
    if (!subscribers.size && timer !== undefined) { clearTimeout(timer); timer = undefined; }
  };
}
const subscribeNone = () => () => {};
const getPhase = () => phase;
const getOff = () => false;

/** New seconds: re-align the running clock at once. */
function setPeriod(seconds: number) {
  const next = logoFlagSeconds(seconds) * 1000;
  if (next === periodMs) return;
  periodMs = next;
  if (timer !== undefined) { clearTimeout(timer); timer = undefined; }
  if (subscribers.size) tick();
}

// --- SWITCH FLAGS (DisplayHud) ---------------------------------------------
// The account-wide on/off for all of the above. Off = every theme shows the
// logo only. overlaySync.ts feeds it from the overlay-sync answer and from the
// `publicDataInvalidated` push with reason 'logoFlag' (overlaySync.controller.js
// setLogoFlag); the newest `stamp` wins. Kept in localStorage so an OBS reload
// paints right on its first frame. On until told otherwise.
const SWITCH_KEY = 'logoFlagSwitch:v1';
let switchOn = true;
let switchStamp = -1;
// Two more DisplayHud switches ride the same stored setting and push
// (overlaySync.controller.js logoFlagShape): #1 STATS on LiveStats, and
// HIGHLIGHT (MVP / STATS) on HighlightSchedule's played match cards.
export type HighlightMode = 'mvp' | 'stats';
let topStatsOn = false;
let highlightMode: HighlightMode = 'mvp';
const switchSubscribers = new Set<() => void>();

try {
  const stored = JSON.parse(localStorage.getItem(SWITCH_KEY) || 'null');
  if (stored && typeof stored.on === 'boolean') {
    switchOn = stored.on;
    switchStamp = Number(stored.stamp) || 0;
    periodMs = logoFlagSeconds(stored.seconds) * 1000;
    topStatsOn = stored.topStats === true;
    highlightMode = stored.highlight === 'stats' ? 'stats' : 'mvp';
  }
} catch { /* storage unavailable */ }

/** Applies an `{ on, seconds, topStats, highlight, stamp }` answer or push; older than what is held is ignored. */
export function applyLogoFlagSetting(raw: unknown): void {
  const v = raw as { on?: unknown; seconds?: unknown; stamp?: unknown; topStats?: unknown; highlight?: unknown } | null;
  if (!v || typeof v.on !== 'boolean') return;
  const stamp = Number(v.stamp) || 0;
  if (stamp < switchStamp) return;
  switchStamp = stamp;
  const seconds = logoFlagSeconds(v.seconds);
  const nextTop = v.topStats === true;
  const nextHl: HighlightMode = v.highlight === 'stats' ? 'stats' : 'mvp';
  try {
    localStorage.setItem(SWITCH_KEY, JSON.stringify({ on: v.on, seconds, stamp, topStats: nextTop, highlight: nextHl }));
  } catch { /* storage unavailable */ }
  setPeriod(seconds);
  if (v.on === switchOn && nextTop === topStatsOn && nextHl === highlightMode) return;
  switchOn = v.on;
  topStatsOn = nextTop;
  highlightMode = nextHl;
  switchSubscribers.forEach((fn) => fn());
}

function subscribeSwitch(cb: () => void) {
  switchSubscribers.add(cb);
  return () => { switchSubscribers.delete(cb); };
}
const getSwitch = () => switchOn;
const getSwitchServer = () => true;
const getTopStats = () => topStatsOn;
const getTopStatsServer = () => false;
const getHighlight = () => highlightMode;
const getHighlightServer = (): HighlightMode => 'mvp';

/** DisplayHud #1 STATS: LiveStats shows the leading team's stats while on. */
export function useTopStatsOn(): boolean {
  return useSyncExternalStore(subscribeSwitch, getTopStats, getTopStatsServer);
}

/** DisplayHud HIGHLIGHT: played HighlightSchedule cards show the match MVP or the WWCD team's stats. */
export function useHighlightMode(): HighlightMode {
  return useSyncExternalStore(subscribeSwitch, getHighlight, getHighlightServer);
}

/** Whether SWITCH FLAGS is on (logo ↔ flag alternation allowed). */
export function useLogoFlagSwitchEnabled(): boolean {
  return useSyncExternalStore(subscribeSwitch, getSwitch, getSwitchServer);
}

/** true while the global clock is in its "show flag" half. Off (false) when disabled or SWITCH FLAGS is off. */
export function useLogoFlagPhase(enabled = true): boolean {
  const on = useLogoFlagSwitchEnabled() && enabled;
  return useSyncExternalStore(on ? subscribe : subscribeNone, on ? getPhase : getOff, getOff);
}

// --- flag filtering --------------------------------------------------------
/** The flag to alternate with, or '' — the built-in default flag placeholder counts as none. */
export function realFlag(flag: unknown): string {
  const v = typeof flag === 'string' ? flag.trim() : '';
  return v && !/(^|\/)def_flag\.\w+$/.test(v) ? v : '';
}

// --- per-element switcher --------------------------------------------------
export interface LogoFlagSwitch<T extends Element> {
  /** Attach to the rendered <img>/<image>. */
  ref: React.RefObject<T | null>;
  /** The flag URL while the flag is showing, else null (show the logo). */
  flagSrc: string | null;
  /** Call from the element's onError while flagSrc is showing: stops switching for that flag. */
  dropFlag: () => void;
}

export function useLogoFlagSwitch<T extends Element>(flagIn: unknown): LogoFlagSwitch<T> {
  const flag = realFlag(flagIn);
  const [brokenFlag, setBrokenFlag] = useState('');
  const active = !!flag && brokenFlag !== flag;
  const wantFlag = useLogoFlagPhase(active);
  const [showFlag, setShowFlag] = useState(false);
  const ref = useRef<T | null>(null);
  const fadedOut = useRef<Animation | null>(null);

  // Warm the browser cache so the swap mid-fade doesn't show a blank frame.
  useEffect(() => {
    if (!active) return;
    const img = new Image();
    img.src = flag;
  }, [active, flag]);

  // Phase changed: fade the current image out, then swap.
  useEffect(() => {
    const target = active && wantFlag;
    if (target === showFlag) return;
    const el = ref.current as (Element & { animate?: Element['animate'] }) | null;
    if (!el || typeof el.animate !== 'function') { setShowFlag(target); return; }
    const base = getComputedStyle(el).opacity || '1';
    const out = el.animate([{ opacity: base }, { opacity: 0 }], { duration: FADE_MS, easing: 'ease-in', fill: 'forwards' });
    let done = false;
    out.onfinish = () => { done = true; fadedOut.current = out; setShowFlag(target); };
    return () => { if (!done) out.cancel(); };
  }, [active, wantFlag, showFlag]);

  // Swapped: drop the held fade-out and fade the new image back in.
  useLayoutEffect(() => {
    const out = fadedOut.current;
    if (!out) return;
    fadedOut.current = null;
    out.cancel();
    const el = ref.current;
    if (!el || typeof (el as any).animate !== 'function') return;
    const base = getComputedStyle(el).opacity || '1';
    el.animate([{ opacity: 0 }, { opacity: base }], { duration: FADE_MS, easing: 'ease-out' });
  }, [showFlag]);

  return {
    ref,
    flagSrc: active && showFlag ? flag : null,
    dropFlag: () => setBrokenFlag(flag),
  };
}
