// Pause an overlay page's animations while nobody can see it, and resume them
// exactly where they would have been.
//
// OBS keeps every Browser Source running and painting even when its scene is
// on neither program nor preview (unless "Shutdown source when not visible"
// is ticked, which reloads the page and loses its state). With many sources
// that is most of the PC's load for frames nobody sees. "Hidden" here means:
//   • OBS says the source is not visible anywhere (obsSourceVisibleChanged), or
//   • the desktop app's hide hotkey has faded the page out (overlayHidden.ts), or
//   • the document itself is hidden (a background browser tab).
//
// While hidden: CSS animations are paused (one class on <html>), SVG SMIL
// timelines are paused, and requestAnimationFrame callbacks are held, which
// stops framer-motion and the requestAnimationFrame count-ups. Data keeps flowing (socket, engine, React)
// so the page is current the moment it shows again.
//
// On show, every paused animation is moved on by the time it was hidden,
// so a loop is at the same phase it would have reached anyway.
// requestAnimationFrame-driven animations work from timestamps, so they land
// in the right place by themselves.
// Only overlay routes (/public/…, /o/…) install any of this.

type Reason = 'obs' | 'hotkey' | 'document';

const PAUSE_CLASS = 'ss-paused';
const STYLE_ID = 'ss-paused-style';

const reasons = new Set<Reason>();
let installed = false;
let paused = false;
let pausedAt = 0;
/** CSS animations running when the pause started, and their time then. */
let heldAnims: { anim: Animation; at: number }[] = [];
let heldSvgs: SVGSVGElement[] = [];

// ── requestAnimationFrame gate ──────────────────────────────────────────────
// Installed before any library captures requestAnimationFrame (framer-motion
// keeps its own reference from module load), so this must be the first thing
// the overlay bundle runs: index.js imports it first.
const nativeRaf: typeof window.requestAnimationFrame | null =
  typeof window !== 'undefined' && window.requestAnimationFrame ? window.requestAnimationFrame.bind(window) : null;
const nativeCaf: typeof window.cancelAnimationFrame | null =
  typeof window !== 'undefined' && window.cancelAnimationFrame ? window.cancelAnimationFrame.bind(window) : null;
let heldFrames = new Map<number, FrameRequestCallback>();
let nextHeldId = -1; // negative ids never clash with the browser's

function gatedRaf(cb: FrameRequestCallback): number {
  if (!paused) return nativeRaf!(cb);
  const id = nextHeldId--;
  heldFrames.set(id, cb);
  return id;
}

function gatedCaf(id: number): void {
  if (id < 0) heldFrames.delete(id);
  else nativeCaf!(id);
}

export function isOverlayPath(pathname: string = typeof window !== 'undefined' ? window.location.pathname : ''): boolean {
  return pathname.startsWith('/public/') || pathname.startsWith('/o/');
}

/** Called once, first thing, from index.js. A no-op off overlay routes. */
export function installVisibilityGate(): void {
  if (installed || typeof window === 'undefined' || !nativeRaf || !nativeCaf || !isOverlayPath()) return;
  installed = true;
  window.requestAnimationFrame = gatedRaf;
  window.cancelAnimationFrame = gatedCaf;

  // OBS Browser Source: shown/hidden anywhere (program, preview, projector).
  window.addEventListener('obsSourceVisibleChanged', (e: Event) => {
    const visible = (e as CustomEvent<{ visible?: boolean }>).detail?.visible;
    if (typeof visible === 'boolean') setHiddenReason('obs', !visible);
  });
  const onDoc = () => setHiddenReason('document', document.visibilityState === 'hidden');
  document.addEventListener('visibilitychange', onDoc);
  onDoc();
}

/** The hide hotkey: true once the fade-out is done, false before the fade-in starts. */
export function setHotkeyHidden(hidden: boolean): void {
  setHiddenReason('hotkey', hidden);
}

export function isPaused(): boolean {
  return paused;
}

function setHiddenReason(reason: Reason, hidden: boolean): void {
  if (!installed) return;
  if (hidden) reasons.add(reason);
  else reasons.delete(reason);
  const want = reasons.size > 0;
  if (want && !paused) pause();
  else if (!want && paused) resume();
}

function ensureStyle(): void {
  if (document.getElementById(STYLE_ID)) return;
  const st = document.createElement('style');
  st.id = STYLE_ID;
  st.textContent = `html.${PAUSE_CLASS} *, html.${PAUSE_CLASS} *::before, html.${PAUSE_CLASS} *::after { animation-play-state: paused !important; }`;
  document.head.appendChild(st);
}

const isCssAnimation = (a: Animation): boolean =>
  typeof CSSAnimation !== 'undefined' && a instanceof CSSAnimation;

function pause(): void {
  paused = true;
  pausedAt = performance.now();
  heldAnims = [];
  try {
    for (const anim of document.getAnimations()) {
      if (isCssAnimation(anim) && anim.playState === 'running' && typeof anim.currentTime === 'number') {
        heldAnims.push({ anim, at: anim.currentTime });
      }
    }
  } catch {
    // getAnimations unsupported: the class still pauses them, just not re-synced on show.
  }
  ensureStyle();
  document.documentElement.classList.add(PAUSE_CLASS);
  heldSvgs = [];
  document.querySelectorAll('svg').forEach((svg) => {
    const s = svg as SVGSVGElement;
    if (typeof s.pauseAnimations === 'function' && !s.animationsPaused()) {
      s.pauseAnimations();
      heldSvgs.push(s);
    }
  });
}

function resume(): void {
  const hiddenFor = Math.max(0, performance.now() - pausedAt);
  // Move every held animation on by the hidden time BEFORE un-pausing, so the
  // first frame shown is the one it would have drawn anyway.
  for (const { anim, at } of heldAnims) {
    try {
      if (anim.playState !== 'idle') anim.currentTime = at + hiddenFor;
    } catch {
      // Removed / cancelled while hidden.
    }
  }
  heldAnims = [];
  for (const svg of heldSvgs) {
    try {
      if (svg.isConnected) {
        svg.setCurrentTime(svg.getCurrentTime() + hiddenFor / 1000);
        svg.unpauseAnimations();
      }
    } catch {
      // Detached.
    }
  }
  heldSvgs = [];
  document.documentElement.classList.remove(PAUSE_CLASS);
  paused = false;
  // Held frame callbacks run on the next real frame, with its timestamp.
  const frames = heldFrames;
  heldFrames = new Map();
  frames.forEach((cb) => nativeRaf!(cb));
}
