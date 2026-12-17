/* ============================================================================
   THEME12 · Team ELIMINATED alert (PMGC style, ref 04/05 frames)
   ----------------------------------------------------------------------------
   A slanted red banner at the top centre of the screen:

        ╱▔▔▔▔▔▔╱▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔╱
       ╱ logo ╱  7 ELIMS          ELIMINATED    ╱   ← red, skewed -14°
      ╱ #16  ╱   TEAM NAME                     ╱
      ▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔

   Logic kept from Theme9/11: a new teamId in the ordered deadTeamList prop
   queues one card; teams already dead when a match's data first arrives are
   skipped; one card at a time. PREVIEW sits outside the 1920×1080 canvas.
   ========================================================================== */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MatchData, DeadTeamListEntry, toAlertTeam } from '../../shared/hooks/unsortteams';
import { TeamLogo } from '../../shared/components/TeamLogo';
import { FONT, FONT_HEAD, WHITE, INK, palette, previewBtn, mix, Theme12Palette } from '../kit';


interface AlertsProps {
  tournament: { primaryColor?: string; secondaryColor?: string; torLogo?: string; [k: string]: any };
  round?: { apiEnable?: boolean } | null;
  match?: { _id: string } | null;
  matchData?: MatchData | null;
  deadTeamList?: DeadTeamListEntry[];
}

export interface AlertView {
  teamName: string;
  teamTag?: string;
  teamLogo?: string;
  teamFlag?: string;
  totalKills: number;
  teamRank: number | string;
}

type QueueItem = { kind: 'real'; entry: DeadTeamListEntry } | { kind: 'demo'; team: AlertView };

const ALERT_DISPLAY_MS = 6000;

const DEMO_TEAM: AlertView = {
  teamName: 'GODLIKE ESPORTS',
  teamTag: 'GODL',
  teamLogo: '/def_logo.png',
  totalKills: 7,
  teamRank: 16,
};

/* ── geometry (card-local) ── */
const CARD_W = 720;
const CARD_H = 96;
const SKEW = -14;
const LOGO_W = 120;

/** The card on its own (exported for tests / the guide). `on` false = closed. */
export const AlertCard: React.FC<{ team: AlertView; on: boolean; pal?: Theme12Palette; still?: boolean }> = ({ team, on, pal = palette(null), still }) => {
  const ease = [0.16, 1, 0.3, 1] as const;
  const init = (v: Record<string, unknown>): any => (still ? false : v);
  const rank = team.teamRank !== undefined && team.teamRank !== null && team.teamRank !== '' ? `#${team.teamRank}` : '';
  const name = String(team.teamName || team.teamTag || '').toUpperCase();
  const kills = Number(team.totalKills) || 0;
  return (
    <div style={{ position: 'relative', width: CARD_W, height: CARD_H, fontFamily: FONT, lineHeight: 1 }}>
      {/* white flash edge that runs ahead of the wipe */}
      <motion.div
        initial={init({ left: 0, opacity: 1 })}
        animate={{ left: on ? CARD_W : 0, opacity: on ? 0 : 0 }}
        transition={{ duration: 0.55, ease }}
        style={{ position: 'absolute', top: -4, width: 10, height: CARD_H + 8, background: WHITE, transform: `skewX(${SKEW}deg)`, boxShadow: '0 0 24px 6px rgba(255,255,255,.7)', zIndex: 3 }}
      />
      <motion.div
        initial={init({ clipPath: 'inset(0 100% 0 0)' })}
        animate={{ clipPath: on ? 'inset(0 0% 0 0)' : 'inset(0 0 0 100%)' }}
        transition={{ duration: on ? 0.55 : 0.4, ease }}
        style={{ position: 'absolute', inset: 0, transform: `skewX(${SKEW}deg)`, display: 'flex', boxShadow: '0 16px 36px rgba(0,0,0,.5)' }}
      >
        {/* logo block (dark) */}
        <div style={{ width: LOGO_W, height: '100%', background: INK, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
          <div style={{ transform: `skewX(${-SKEW}deg)`, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
            <TeamLogo logo={team.teamLogo} flag={team.teamFlag} fallback="/def_logo.png" alt="" style={{ width: 56, height: 56, objectFit: 'contain' }} />
            {rank && <span data-testid="t12-alert-rank" style={{ fontFamily: FONT_HEAD, fontWeight: 800, fontSize: 20, color: WHITE, letterSpacing: '0.04em' }}>{rank}</span>}
          </div>
        </div>
        {/* red body */}
        <div style={{ flex: 1, height: '100%', background: `linear-gradient(90deg, ${pal.gold} 0%, ${pal.gold} 55%, ${mix(pal.gold, '#000000', 0.4)} 100%)`, position: 'relative', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', inset: 0, background: 'repeating-linear-gradient(90deg, rgba(255,255,255,0) 0 38px, rgba(255,255,255,.06) 38px 40px)' }} />
          <div style={{ position: 'absolute', left: 26, top: 12, transform: `skewX(${-SKEW}deg)`, transformOrigin: 'left top' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
              <span style={{ fontFamily: FONT_HEAD, fontWeight: 800, fontStyle: 'italic', fontSize: 52, color: WHITE }}>{kills}</span>
              <span style={{ fontFamily: FONT_HEAD, fontWeight: 800, fontStyle: 'italic', fontSize: 40, color: WHITE }}>ELIMS</span>
            </div>
            <div data-testid="t12-alert-name" style={{ marginTop: 4, fontFamily: FONT, fontWeight: 700, fontSize: 20, letterSpacing: '0.06em', color: 'rgba(255,255,255,.88)', whiteSpace: 'nowrap', maxWidth: 300, overflow: 'hidden', textOverflow: 'ellipsis' }}>{name}</div>
          </div>
          <div style={{ position: 'absolute', right: 34, top: 0, bottom: 0, display: 'flex', alignItems: 'center', transform: `skewX(${-SKEW}deg)` }}>
            <span style={{ fontFamily: FONT_HEAD, fontWeight: 800, fontStyle: 'italic', fontSize: 46, color: WHITE, letterSpacing: '0.04em', textShadow: '0 3px 12px rgba(0,0,0,.35)' }}>ELIMINATED</span>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

/** Holds the card open, then plays it closed before the queue unmounts it. */
const AlertSequence: React.FC<{ team: AlertView; pal: Theme12Palette }> = ({ team, pal }) => {
  const [on, setOn] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setOn(false), ALERT_DISPLAY_MS - 700);
    return () => clearTimeout(t);
  }, []);
  return <AlertCard team={team} on={on} pal={pal} />;
};

const Alerts: React.FC<AlertsProps> = ({ tournament, matchData, deadTeamList }) => {
  const matchDataIdRef = useRef<string | null>(matchData?._id?.toString() ?? null);
  const shownTeamsRef = useRef<Set<string>>(new Set());
  const queueRef = useRef<QueueItem[]>([]);
  const isShowingRef = useRef(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alertIdRef = useRef(0);

  const [current, setCurrent] = useState<QueueItem | null>(null);

  const processQueue = useCallback(() => {
    if (isShowingRef.current || queueRef.current.length === 0) return;
    const next = queueRef.current.shift();
    if (!next) return;
    isShowingRef.current = true;
    alertIdRef.current += 1;
    setCurrent(next);
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      setCurrent(null);
      timeoutRef.current = null;
      isShowingRef.current = false;
      setTimeout(processQueue, 300);
    }, ALERT_DISPLAY_MS);
  }, []);

  // New match → reset, and don't alert teams already dead when it arrives.
  useEffect(() => {
    const incomingId = matchData?._id?.toString() ?? null;
    if (incomingId === matchDataIdRef.current) return;
    matchDataIdRef.current = incomingId;
    shownTeamsRef.current.clear();
    queueRef.current = [];
    isShowingRef.current = false;
    setCurrent(null);
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    (deadTeamList || []).forEach((t) => shownTeamsRef.current.add(t.teamId));
  }, [matchData?._id, deadTeamList]);

  // A new teamId in deadTeamList = that team was just eliminated.
  useEffect(() => {
    if (!deadTeamList || deadTeamList.length === 0) return;
    let queued = false;
    deadTeamList.forEach((t) => {
      if (!shownTeamsRef.current.has(t.teamId)) {
        shownTeamsRef.current.add(t.teamId);
        queueRef.current.push({ kind: 'real', entry: t });
        queued = true;
      }
    });
    if (queued) processQueue();
  }, [deadTeamList, processQueue]);

  useEffect(
    () => () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    },
    []
  );

  const triggerDemo = useCallback(() => {
    queueRef.current.push({ kind: 'demo', team: DEMO_TEAM });
    processQueue();
  }, [processQueue]);

  const pal = useMemo(() => palette(tournament), [tournament]);

  let team: AlertView | null = null;
  if (current?.kind === 'demo') team = current.team;
  else if (current?.kind === 'real' && matchData) team = (toAlertTeam(current.entry, matchData) as any) || null;

  return (
    <div style={{ width: 1920, height: 1080, position: 'relative', overflow: 'visible' }}>
      <AnimatePresence>
        {team && (
          <motion.div
            key={`alert-${alertIdRef.current}`}
            initial={{ opacity: 1 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            style={{ position: 'absolute', left: (1920 - CARD_W) / 2, top: 150, pointerEvents: 'none' }}
          >
            <AlertSequence team={team} pal={pal} />
          </motion.div>
        )}
      </AnimatePresence>

      <button type="button" onClick={triggerDemo} style={previewBtn(1940, 20)}>
        ▶ PREVIEW ALERT
      </button>
    </div>
  );
};

export default Alerts;
