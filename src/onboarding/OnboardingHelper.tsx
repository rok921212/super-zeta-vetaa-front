// First-login setup helper. Mounted once in App.js (inside the Router), it
// shows on the signed-in dashboard pages only (isHelperRoute) and never on
// overlays, login or the home page.
//
//   first login        -> welcome panel opens by itself (Start guide / Skip /
//                         Don't show automatically again)
//   Helper nav button  -> opens / minimizes it at any time (requestHelper)
//   minimize / Esc     -> a small "resume" chip; progress is kept
//   close (x)          -> hidden until Helper is pressed; progress is kept
//
// Non-modal on purpose: no backdrop, the page under it stays usable. The
// steps come from onboardingSteps.json (shared with the tutorial video).

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { FaCheck, FaChevronLeft, FaChevronRight, FaCompass, FaMinus, FaTimes, FaRedo } from 'react-icons/fa';
import {
  STEPS, LAST_STEP, HELPER_EVENT, HELPER_STATE_EVENT, DEFAULT_STATE,
  currentUserId, isHelperRoute, loadOnboarding, saveOnboarding,
  type HelperAction, type OnboardingPatch, type OnboardingState,
} from './onboardingStore';
import { checkApiRound, checkRelay, type CheckResult } from './diagnostics';
import { useMatchLimit } from '../dashboard/useMatchLimit';

type View = 'hidden' | 'welcome' | 'steps' | 'done';

const STYLES = `
.ob-panel, .ob-chip { font-family: 'Inter', ui-sans-serif, system-ui, sans-serif; color: #F4F2EE; }
.ob-panel *, .ob-chip * { box-sizing: border-box; }
.ob-panel { position: fixed; right: 16px; bottom: 16px; z-index: 250; width: min(392px, calc(100vw - 32px)); max-height: calc(100vh - 96px); display: flex; flex-direction: column; background: #131418; border: 1px solid #2E3036; border-top: 2px solid #E11D2E; box-shadow: 0 18px 48px rgba(0,0,0,0.55); animation: ob-in 0.18s ease-out; }
@keyframes ob-in { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
.ob-hdr { display: flex; align-items: center; gap: 8px; padding: 12px 12px 10px 16px; border-bottom: 1px solid #24262B; }
.ob-eyebrow { font-family: 'JetBrains Mono', ui-monospace, monospace; font-size: 10px; letter-spacing: 0.18em; color: #F25563; text-transform: uppercase; }
.ob-title { font-family: 'Space Grotesk', ui-sans-serif, system-ui, sans-serif; font-size: 17px; font-weight: 700; line-height: 1.25; margin: 2px 0 0; outline: none; }
.ob-hdr-text { flex: 1; min-width: 0; }
.ob-icon-btn { width: 30px; height: 30px; display: inline-flex; align-items: center; justify-content: center; background: transparent; border: 1px solid #2E3036; color: #C9CBD1; cursor: pointer; flex-shrink: 0; }
.ob-icon-btn:hover { border-color: #55565C; color: #F4F2EE; }
.ob-body { padding: 14px 16px; overflow-y: auto; font-size: 14px; line-height: 1.55; color: #D4D6DB; }
.ob-body p { margin: 0 0 10px; }
.ob-progress { height: 4px; background: #24262B; margin: 0 16px; }
.ob-progress > span { display: block; height: 100%; background: #E11D2E; transition: width 0.2s ease; }
.ob-dots { display: flex; gap: 4px; padding: 10px 16px 0; margin: 0; list-style: none; }
.ob-dot { flex: 1; }
.ob-dot button { width: 100%; height: 22px; background: #1B1C21; border: 1px solid #2E3036; color: #A8AAB0; font: 600 10px 'JetBrains Mono', monospace; cursor: pointer; padding: 0; }
.ob-dot button[aria-current="step"] { background: #E11D2E; border-color: #E11D2E; color: #fff; }
.ob-dot button.done { color: #4ADE80; }
.ob-summary { font-size: 14.5px; color: #F4F2EE; font-weight: 500; }
.ob-list { margin: 0 0 12px; padding-left: 20px; list-style: disc; }
ol.ob-list { list-style: decimal; }
.ob-list li::marker { color: #F25563; }
.ob-list li { margin-bottom: 6px; }
.ob-check { display: flex; gap: 10px; align-items: flex-start; border: 1px solid #2E3036; background: #0F1013; padding: 10px 12px; margin: 4px 0 12px; font-size: 13px; }
.ob-check-dot { width: 9px; height: 9px; border-radius: 50%; margin-top: 5px; flex-shrink: 0; background: #93959C; }
.ob-check.ok .ob-check-dot { background: #4ADE80; }
.ob-check.warn .ob-check-dot { background: #FBBF24; }
.ob-check.error .ob-check-dot { background: #F87171; }
.ob-check-title { font-weight: 600; color: #F4F2EE; }
.ob-check-detail { color: #B4B6BC; margin-top: 2px; }
.ob-check-again { margin-top: 6px; background: none; border: none; color: #F25563; font: 600 12px 'Inter', sans-serif; padding: 0; cursor: pointer; text-decoration: underline; }
.ob-actions { display: flex; flex-wrap: wrap; gap: 8px; margin: 4px 0 10px; }
.ob-btn { display: inline-flex; align-items: center; gap: 7px; min-height: 36px; padding: 0 14px; font: 600 12px 'Inter', sans-serif; letter-spacing: 0.04em; cursor: pointer; border: 1px solid #2E3036; background: #1B1C21; color: #F4F2EE; }
.ob-btn:hover { border-color: #55565C; }
.ob-btn.primary { background: #E11D2E; border-color: #E11D2E; color: #fff; }
.ob-btn.primary:hover { background: #C8172A; }
.ob-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.ob-btn:focus-visible, .ob-icon-btn:focus-visible, .ob-dot button:focus-visible, .ob-chip:focus-visible, .ob-check-again:focus-visible, .ob-opt input:focus-visible { outline: 2px solid #F4F2EE; outline-offset: 2px; }
.ob-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 16px 12px; border-top: 1px solid #24262B; }
.ob-opt { display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: #B4B6BC; cursor: pointer; padding: 8px 16px 12px; }
.ob-opt input { width: 16px; height: 16px; accent-color: #E11D2E; margin: 0; }
.ob-note { font-size: 12px; color: #FBBF24; padding: 8px 16px 0; }
.ob-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.ob-chip { position: fixed; right: 16px; bottom: 16px; z-index: 250; display: inline-flex; align-items: center; gap: 9px; min-height: 40px; padding: 0 14px; background: #131418; border: 1px solid #2E3036; border-left: 3px solid #E11D2E; box-shadow: 0 10px 28px rgba(0,0,0,0.5); cursor: pointer; font-size: 13px; font-weight: 600; }
.ob-chip small { font-family: 'JetBrains Mono', monospace; font-size: 11px; color: #A8AAB0; font-weight: 500; }
.ob-ring { position: fixed; z-index: 240; pointer-events: none; border: 2px solid #E11D2E; box-shadow: 0 0 0 4px rgba(225,29,46,0.25), 0 0 24px rgba(225,29,46,0.45); animation: ob-pulse 1.6s ease-in-out infinite; }
@keyframes ob-pulse { 50% { box-shadow: 0 0 0 7px rgba(225,29,46,0.12), 0 0 30px rgba(225,29,46,0.35); } }
@media (max-width: 560px) {
  .ob-panel { right: 0; left: 0; bottom: 0; width: 100%; max-height: 72vh; }
  .ob-chip { right: 12px; bottom: 12px; }
}
@media (prefers-reduced-motion: reduce) {
  .ob-panel, .ob-ring { animation: none; }
  .ob-progress > span { transition: none; }
}
`;

/** Outline around the real control a step talks about (data-onboarding="…"). */
function useTargetRect(target: string | null, active: boolean, pathname: string) {
  const [rect, setRect] = useState<DOMRect | null>(null);
  useLayoutEffect(() => {
    if (!active || !target) { setRect(null); return; }
    let raf = 0;
    const measure = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = document.querySelector(`[data-onboarding="${target}"]`) as HTMLElement | null;
        const r = el && el.offsetParent !== null ? el.getBoundingClientRect() : null;
        setRect(r && r.width > 0 ? r : null);
      });
    };
    measure();
    // Pages load their data after mount: look again for a few seconds.
    const poll = window.setInterval(measure, 700);
    const stop = window.setTimeout(() => window.clearInterval(poll), 6000);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(poll);
      window.clearTimeout(stop);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [target, active, pathname]);
  return rect;
}

const CheckBox: React.FC<{ result: CheckResult | null; onRetry: () => void }> = ({ result, onRetry }) => {
  const r = result || { tone: 'checking' as const, title: 'Checking…' };
  return (
    <div className={`ob-check ${r.tone}`} role="status" aria-live="polite" data-testid="ob-check">
      <span className="ob-check-dot" aria-hidden="true" />
      <div>
        <div className="ob-check-title">{r.title}</div>
        {r.detail && <div className="ob-check-detail">{r.detail}</div>}
        {r.tone !== 'checking' && (
          <button type="button" className="ob-check-again" onClick={onRetry}>Check again</button>
        )}
      </div>
    </div>
  );
};

export interface OnboardingHelperProps {
  /** Tests inject a relay probe; the app uses the real one. */
  probe?: (origin?: string) => Promise<boolean>;
}

const OnboardingHelper: React.FC<OnboardingHelperProps> = ({ probe }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const onRoute = isHelperRoute(location.pathname);
  const [userId, setUserId] = useState<string | null>(() => currentUserId());
  const [state, setState] = useState<OnboardingState>(DEFAULT_STATE);
  // Which account the loaded `state` belongs to (null = not loaded yet).
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [offline, setOffline] = useState<string | null>(null);
  const [view, setView] = useState<View>('hidden');
  const [minimized, setMinimized] = useState(false);
  const [check, setCheck] = useState<CheckResult | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const userRef = useRef(userId);
  userRef.current = userId;
  const matchLimit = useMatchLimit();

  // Who is signed in: re-read on every navigation (login/logout navigate)
  // and when another tab logs in or out.
  useEffect(() => { setUserId(currentUserId()); }, [location.pathname]);
  useEffect(() => {
    const onStorage = (e: StorageEvent) => { if (e.key === null || e.key === 'user') setUserId(currentUserId()); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // A different account (or none): forget everything shown for the last one.
  useEffect(() => {
    setState(DEFAULT_STATE);
    setLoadedFor(null);
    setOffline(null);
    setView('hidden');
    setMinimized(false);
    if (!userId) return;
    let cancelled = false;
    loadOnboarding(userId).then((res) => {
      if (cancelled || userRef.current !== userId) return;
      setState(res.state);
      setOffline(res.source === 'local' ? res.error || 'Server unavailable' : null);
      setLoadedFor(userId);
    });
    return () => { cancelled = true; };
  }, [userId]);

  // Only the newest save's answer is applied (fast Next clicks).
  const saveSeq = useRef(0);
  const persist = useCallback(async (patch: OnboardingPatch) => {
    const uid = userRef.current;
    if (!uid) return;
    const seq = ++saveSeq.current;
    const visible: OnboardingPatch = { ...patch };
    delete visible.shown;
    setState((s) => ({ ...s, ...visible }));
    const res = await saveOnboarding(uid, stateRef.current, patch);
    if (userRef.current !== uid || seq !== saveSeq.current) return; // account changed / newer save
    setState(res.state);
    setOffline(res.source === 'local' ? res.error || 'Server unavailable' : null);
  }, []);

  // First decision after loading: auto-open the welcome, or the resume chip.
  const decidedFor = useRef<string | null>(null);
  useEffect(() => {
    // Only on this account's own answer, never a previous account's state.
    if (!userId || loadedFor !== userId || decidedFor.current === userId) return;
    decidedFor.current = userId;
    if (state.shouldAutoOpen) {
      setView('welcome');
      setMinimized(false);
      persist({ shown: true });
    } else if (state.shouldShowResume) {
      setView('steps');
      setMinimized(true);
    }
  }, [loadedFor, userId, state.shouldAutoOpen, state.shouldShowResume, persist]);
  useEffect(() => { if (!userId) decidedFor.current = null; }, [userId]);

  const open = useCallback((action: HelperAction) => {
    const s = stateRef.current;
    setMinimized(false);
    if (action === 'restart') {
      setView('steps');
      persist({ status: 'in_progress', step: 0 });
      return;
    }
    if (s.status === 'completed') setView('done');
    else if (s.status === 'in_progress') setView('steps');
    else setView('welcome');
  }, [persist]);

  // The Helper nav button.
  useEffect(() => {
    const onHelper = (e: Event) => {
      const action: HelperAction = (e as CustomEvent).detail?.action || 'toggle';
      if (!userRef.current) return;
      if (action === 'toggle' && view !== 'hidden' && !minimized) {
        setMinimized(true);
        return;
      }
      open(action === 'toggle' ? 'open' : action);
    };
    window.addEventListener(HELPER_EVENT, onHelper);
    return () => window.removeEventListener(HELPER_EVENT, onHelper);
  }, [view, minimized, open]);

  const visible = onRoute && !!userId && view !== 'hidden';
  const panelOpen = visible && !minimized;
  useEffect(() => {
    try { window.dispatchEvent(new CustomEvent(HELPER_STATE_EVENT, { detail: { open: panelOpen } })); } catch { /* non-DOM */ }
  }, [panelOpen]);

  // Focus the heading whenever the panel (re)opens or the step changes.
  useEffect(() => {
    if (panelOpen) titleRef.current?.focus();
  }, [panelOpen, view, state.step]);

  const step = STEPS[state.step] || STEPS[0];

  // Live prerequisite check for the steps that have one.
  const runCheck = useCallback(async () => {
    const kind = STEPS[stateRef.current.step]?.check;
    if (kind === 'apiRound') { setCheck(null); setCheck(await checkApiRound()); }
    else if (kind === 'relay') { setCheck(null); setCheck(await checkRelay(probe)); }
    else setCheck(null);
  }, [probe]);
  useEffect(() => {
    if (panelOpen && view === 'steps') runCheck();
  }, [panelOpen, view, state.step, runCheck]);

  const targetRect = useTargetRect(step.target, panelOpen && view === 'steps', location.pathname);

  const focusHelperButton = () => {
    const btn = document.querySelector('[data-onboarding="helper-button"]') as HTMLElement | null;
    btn?.focus();
  };
  const minimize = () => { setMinimized(true); focusHelperButton(); };
  const close = () => { setView('hidden'); setMinimized(false); focusHelperButton(); };

  const goTo = (i: number) => {
    const next = Math.min(Math.max(i, 0), LAST_STEP);
    persist({ step: next, status: 'in_progress' });
  };
  const next = () => {
    if (state.step >= LAST_STEP) {
      setView('done');
      persist({ status: 'completed', step: LAST_STEP });
    } else goTo(state.step + 1);
  };
  const back = () => goTo(state.step - 1);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.stopPropagation(); minimize(); return; }
    const tag = (e.target as HTMLElement).tagName;
    if (view !== 'steps' || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
    if (e.key === 'ArrowLeft' && state.step > 0) { e.preventDefault(); back(); }
  };

  if (!visible) return null;

  if (minimized) {
    // The accessible name starts with the visible text (label-in-name).
    const label = view === 'steps'
      ? `Resume setup guide, step ${state.step + 1} of ${STEPS.length}: ${step.title}`
      : view === 'done' ? 'Setup guide (complete)' : 'Setup guide';
    return (
      <>
        <style>{STYLES}</style>
        <button type="button" className="ob-chip" onClick={() => setMinimized(false)} aria-label={label}>
          <FaCompass size={14} color="#E11D2E" aria-hidden="true" />
          <span>{view === 'steps' ? 'Resume setup guide' : 'Setup guide'}</span>
          {view === 'steps' && <small>{state.step + 1}/{STEPS.length}</small>}
        </button>
      </>
    );
  }

  const autoShowOption = (
    <label className="ob-opt">
      <input
        type="checkbox"
        checked={!state.autoShow}
        onChange={(e) => persist({ autoShow: !e.target.checked })}
      />
      Don&apos;t show automatically again
    </label>
  );

  const onTargetPage = !!(step.target && targetRect);
  const routeMatches = step.route ? location.pathname === step.route : false;

  return (
    <>
      <style>{STYLES}</style>
      {targetRect && (
        <div
          className="ob-ring"
          aria-hidden="true"
          style={{ top: targetRect.top - 6, left: targetRect.left - 6, width: targetRect.width + 12, height: targetRect.height + 12 }}
        />
      )}
      <section
        className="ob-panel"
        role="dialog"
        aria-modal="false"
        aria-labelledby="ob-title"
        onKeyDown={onKeyDown}
        data-testid="onboarding-helper"
      >
        <div className="ob-hdr">
          <div className="ob-hdr-text">
            <div className="ob-eyebrow">
              {view === 'steps' ? `Step ${state.step + 1} of ${STEPS.length}` : 'ScoreSync helper'}
            </div>
            <h2 id="ob-title" className="ob-title" tabIndex={-1} ref={titleRef}>
              {view === 'welcome' && 'Welcome to ScoreSync'}
              {view === 'steps' && step.title}
              {view === 'done' && 'You know the whole workflow'}
            </h2>
          </div>
          <button type="button" className="ob-icon-btn" onClick={minimize} aria-label="Minimize the helper (progress is kept)" title="Minimize (Esc)">
            <FaMinus size={11} />
          </button>
          <button type="button" className="ob-icon-btn" onClick={close} aria-label="Close the helper (reopen it with Helper in the navigation bar)" title="Close">
            <FaTimes size={12} />
          </button>
        </div>

        {offline && (
          <div className="ob-note" role="status">
            {offline}. Your guide progress is kept on this browser and saved to your account when the server answers.
          </div>
        )}

        {view === 'welcome' && (
          <>
            <div className="ob-body">
              <p>This short guide walks you through the {STEPS.length} steps from an empty account to a live overlay in OBS:</p>
              <ol className="ob-list">
                {STEPS.map((s) => <li key={s.id}>{s.title}</li>)}
              </ol>
              <p>It stays out of your way: minimize it any time, and reopen it with <b>Helper</b> in the navigation bar.</p>
            </div>
            {autoShowOption}
            <div className="ob-foot">
              <button type="button" className="ob-btn" onClick={() => { persist({ status: 'dismissed' }); close(); }}>
                Skip
              </button>
              <button type="button" className="ob-btn primary" onClick={() => { setView('steps'); persist({ status: 'in_progress', step: 0 }); }}>
                Start guide <FaChevronRight size={10} />
              </button>
            </div>
          </>
        )}

        {view === 'steps' && (
          <>
            <div className="ob-progress" role="progressbar" aria-label="Guide progress" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={state.step + 1} aria-valuetext={`Step ${state.step + 1} of ${STEPS.length}: ${step.title}`}>
              <span style={{ width: `${((state.step + 1) / STEPS.length) * 100}%` }} />
            </div>
            <ol className="ob-dots" aria-label="Steps">
              {STEPS.map((s, i) => (
                <li key={s.id} className="ob-dot">
                  <button
                    type="button"
                    aria-current={i === state.step ? 'step' : undefined}
                    className={i < state.step ? 'done' : ''}
                    aria-label={`Step ${i + 1}: ${s.title}`}
                    title={s.title}
                    onClick={() => goTo(i)}
                  >
                    {i + 1}
                  </button>
                </li>
              ))}
            </ol>
            <div className="ob-body">
              <p className="ob-summary">{step.summary}</p>
              <ul className="ob-list">
                {step.details.map((d) => <li key={d}>{d}</li>)}
              </ul>
              {step.id === 'login' && (
                <div className="ob-check ok" role="status">
                  <span className="ob-check-dot" aria-hidden="true" />
                  <div><div className="ob-check-title">You are signed in</div></div>
                </div>
              )}
              {(step.check === 'apiRound' || step.check === 'relay') && <CheckBox result={check} onRetry={runCheck} />}
              {step.check === 'matchLimit' && matchLimit.limitReached && (
                <div className="ob-check warn" role="status">
                  <span className="ob-check-dot" aria-hidden="true" />
                  <div>
                    <div className="ob-check-title">Match limit reached{typeof matchLimit.max === 'number' ? ` (${matchLimit.max})` : ''}</div>
                    <div className="ob-check-detail">New matches can't be created on this account. Contact an administrator to raise it.</div>
                  </div>
                </div>
              )}
              <div className="ob-actions">
                {onTargetPage && (
                  <button
                    type="button"
                    className="ob-btn"
                    onClick={() => (document.querySelector(`[data-onboarding="${step.target}"]`) as HTMLElement | null)?.scrollIntoView({ block: 'center', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}
                  >
                    Show me
                  </button>
                )}
                {!onTargetPage && step.route && !routeMatches && (
                  <button type="button" className="ob-btn" onClick={() => navigate(step.route!)}>
                    Go to {step.routeLabel || step.route}
                  </button>
                )}
              </div>
            </div>
            <div className="ob-sr" aria-live="polite">{`Step ${state.step + 1} of ${STEPS.length}: ${step.title}`}</div>
            <div className="ob-foot">
              <button type="button" className="ob-btn" onClick={back} disabled={state.step === 0}>
                <FaChevronLeft size={10} /> Back
              </button>
              <button type="button" className="ob-btn primary" onClick={next}>
                {state.step >= LAST_STEP ? <>Finish <FaCheck size={10} /></> : <>Next <FaChevronRight size={10} /></>}
              </button>
            </div>
          </>
        )}

        {view === 'done' && (
          <>
            <div className="ob-body">
              <p>Your checklist for every broadcast:</p>
              <ol className="ob-list">
                {STEPS.map((s) => <li key={s.id}>{s.title}</li>)}
              </ol>
              <p>The guide won&apos;t open by itself again. <b>Helper</b> in the navigation bar brings it back.</p>
            </div>
            <div className="ob-foot">
              <button type="button" className="ob-btn" onClick={() => open('restart')}>
                <FaRedo size={10} /> Restart guide
              </button>
              <button type="button" className="ob-btn primary" onClick={close}>Close</button>
            </div>
          </>
        )}
        {view === 'steps' && autoShowOption}
      </section>
    </>
  );
};

export default OnboardingHelper;
