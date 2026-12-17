// Theme11 Manual Photo / Manual Logo picks (ManualControl.tsx → overlays).
//
// Two independent links, each { photo, logo }. The controller tab sends one
// link's change to the LOCAL desktop relay (socket event `setManualPick`); the
// relay keeps the whole state and pushes it to every local socket
// (`manualPick`, also on connect). No cloud traffic: the overlay pages already
// talk to the relay (login/api.tsx RELAY_ONLY), the controller opens its own
// relay socket (a dashboard page's SocketManager talks to the cloud).
//
// Every pick carries what the overlay draws (names + image URLs), so an
// overlay never looks anything up: the push alone repaints it.

import { useSyncExternalStore } from 'react';
import { io, Socket } from 'socket.io-client';
import SocketManager from './socketManager.tsx';
import { RELAY_ORIGIN } from '../login/api.tsx';

export type ManualLink = 1 | 2;

export interface ManualTeam {
  teamId?: string;
  teamName: string;
  teamTag?: string;
  teamLogo?: string;
  slot?: number | null;
}

export interface ManualPhoto extends ManualTeam {
  uId?: string;
  playerName: string;
  picUrl?: string;
}

export interface ManualLinkState { photo: ManualPhoto | null; logo: ManualTeam | null }
export interface ManualPickState { 1: ManualLinkState; 2: ManualLinkState; rev: number }

export interface ManualPatch { photo?: ManualPhoto | null; logo?: ManualTeam | null }

export const EMPTY_PICK: ManualPickState = { 1: { photo: null, logo: null }, 2: { photo: null, logo: null }, rev: 0 };

const CACHE_KEY = 'manualPick:v1';

export const DEFAULT_PHOTO = '/def_char.avif';
export const DEFAULT_LOGO = '/def_logo.avif';

/** A real image URL, or '' for none / a placeholder (def_char / def_logo). */
export function realImage(v: unknown): string {
  const url = typeof v === 'string' ? v.trim() : '';
  return url && !url.includes('def_char') && !url.includes('def_logo') ? url : '';
}

function readCache(): ManualPickState {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    const m = raw ? JSON.parse(raw) : null;
    if (m && typeof m === 'object' && m[1] && m[2]) return { ...EMPTY_PICK, ...m };
  } catch { /* private window / blocked storage */ }
  return EMPTY_PICK;
}

function writeCache(m: ManualPickState) {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(m)); } catch { /* ignore */ }
}

let state: ManualPickState = readCache();
const subscribers = new Set<() => void>();

function apply(raw: unknown) {
  const m = raw as ManualPickState | null;
  if (!m || typeof m !== 'object' || !m[1] || !m[2]) return;
  const rev = Number(m.rev) || 0;
  // A relay restart starts over at rev 0 with nothing picked: take it only
  // when it is newer, or when it actually holds a pick.
  if (rev < state.rev && rev !== 0) return;
  if (rev === 0 && state.rev > 0) return;
  state = { 1: m[1], 2: m[2], rev };
  writeCache(state);
  subscribers.forEach((fn) => fn());
}

let listening = false;
function listen() {
  if (listening) return;
  listening = true;
  const sock = SocketManager.getInstance().connect();
  sock.on('manualPick', apply);
  // The relay's on-connect push may have come before this (lazy) view
  // mounted: ask for the current state now and after every reconnect.
  const ask = () => sock.emit('getManualPick');
  sock.on('connect', ask);
  if (sock.connected) ask();
}

function subscribe(cb: () => void): () => void {
  listen();
  subscribers.add(cb);
  return () => { subscribers.delete(cb); };
}

const get = () => state;

/** Overlay side: the current picks, pushed by the relay. */
export function useManualPick(): ManualPickState {
  return useSyncExternalStore(subscribe, get, get);
}

// ── controller side ────────────────────────────────────────────────────────

export interface ManualController {
  /** Sends one link's change (absolute for the fields given). */
  send(link: ManualLink, patch: ManualPatch): void;
  /** Called with the relay's state on connect and on every change. */
  onState(cb: (s: ManualPickState) => void): () => void;
  onConnection(cb: (up: boolean) => void): () => void;
  close(): void;
}

/** A dedicated socket to the local relay for the controller page. */
export function connectManualController(): ManualController {
  const sock: Socket = io(RELAY_ORIGIN, {
    transports: ['websocket'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 300,
    reconnectionDelayMax: 2000,
    query: { client: 'manual-controller', userFeed: '0' },
  });
  return {
    send(link, patch) { sock.emit('setManualPick', { link, ...patch }); },
    onState(cb) {
      sock.on('manualPick', cb);
      return () => { sock.off('manualPick', cb); };
    },
    onConnection(cb) {
      const up = () => cb(true);
      const down = () => cb(false);
      sock.on('connect', up);
      sock.on('disconnect', down);
      sock.on('connect_error', down);
      if (sock.connected) cb(true);
      return () => { sock.off('connect', up); sock.off('disconnect', down); sock.off('connect_error', down); };
    },
    close() { sock.close(); },
  };
}
