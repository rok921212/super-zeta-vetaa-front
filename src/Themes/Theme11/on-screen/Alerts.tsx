/* ============================================================================
   THEME11 · Team ELIMINATED alert (alerts.jpeg)
   ----------------------------------------------------------------------------
     ┌────┐                               ┌──────────────────┐
     │#16 │                               │  GODLIKE ESPORTS │  ← lilac→gold tag
     └┬───┴────────┬──────────────────────┴──────────┐───────┘
      │  logo      │        ELIMINATED               │   ← purple panel, gold glow
      └────────────┴─────────────────────────────────┘

   Logic kept from Theme9: a new teamId in the ordered deadTeamList prop queues
   one card; teams already dead when a match's data first arrives are skipped;
   one card at a time. The PREVIEW button sits outside the 1920×1080 canvas.
   ========================================================================== */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MatchData, DeadTeamListEntry, toAlertTeam } from '../../shared/hooks/unsortteams';
import { TeamLogo } from '../../shared/components/TeamLogo';
import { FONT, FONT_HEAD, WHITE, glowBg, palette, previewBtn, hexA, Theme11Palette } from '../kit';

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
const CARD_W = 760;
const PANEL_TOP = 30; // tags overhang the panel by this much
const PANEL_H = 190;
const LOGO_W = 200;
const TAG_H = 64;

/** The card on its own (exported for tests / the guide). `on` false = closed. */
/** pal: tournament colours (primary → purple surfaces, secondary → gold). */
export const AlertCard: React.FC<{ team: AlertView; on: boolean; pal?: Theme11Palette; still?: boolean }> = ({ team, on, pal = palette(null), still }) => {
  const { purple, deep, violet, lilac, gold, ink } = pal;
  const ease = [0.16, 1, 0.3, 1] as const;
  // still: render the open card with no entrance (previews, screenshots, tests)
  const init = (v: Record<string, unknown>): any => (still ? false : v);
  const rank = team.teamRank !== undefined && team.teamRank !== null && team.teamRank !== '' ? `#${team.teamRank}` : '';
  const name = String(team.teamName || team.teamTag || '').toUpperCase();
  return (
    <div style={{ position: 'relative', width: CARD_W, height: PANEL_TOP + PANEL_H, fontFamily: FONT, fontWeight: 700, lineHeight: 1 }}>
      {/* main panel — wipes open left → right */}
      <motion.div
        initial={init({ clipPath: 'inset(0 100% 0 0)' })}
        animate={{ clipPath: on ? 'inset(0 0% 0 0)' : 'inset(0 0 0 100%)' }}
        transition={{ duration: on ? 0.7 : 0.5, ease }}
        style={{
          position: 'absolute',
          left: 0,
          top: PANEL_TOP,
          width: CARD_W,
          height: PANEL_H,
          display: 'flex',
          boxShadow: '0 18px 40px rgba(0,0,0,.45)',
          outline: `1px solid ${hexA(lilac, 0.35)}`,
        }}
      >
        {/* logo block */}
        <div
          style={{
            width: LOGO_W,
            flex: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: `radial-gradient(circle at 50% 60%, ${violet} 0%, ${deep} 75%)`,
            padding: 26,
            boxSizing: 'border-box',
          }}
        >
          <motion.div
            initial={init({ scale: 0.6, opacity: 0 })}
            animate={{ scale: on ? 1 : 0.6, opacity: on ? 1 : 0 }}
            transition={{ duration: 0.5, delay: on ? 0.35 : 0, ease }}
            style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <TeamLogo
              logo={team.teamLogo}
              flag={team.teamFlag}
              fallback="/def_logo.png"
              alt=""
              style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
              onError={(e: React.SyntheticEvent<HTMLImageElement>) => {
                (e.target as HTMLImageElement).src = '/def_logo.png';
              }}
            />
          </motion.div>
        </div>
        {/* ELIMINATED on the glow */}
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', background: glowBg(purple, deep, gold) }}>
          <motion.span
            initial={init({ x: -30, opacity: 0 })}
            animate={{ x: on ? 0 : 30, opacity: on ? 1 : 0 }}
            transition={{ duration: 0.5, delay: on ? 0.45 : 0, ease }}
            style={{ fontFamily: FONT_HEAD, fontSize: 124, color: WHITE, letterSpacing: '0.01em', textShadow: '0 4px 14px rgba(0,0,0,.35)' }}
          >
            ELIMINATED
          </motion.span>
        </div>
      </motion.div>

      {/* #rank tag — top-left */}
      {rank && (
        <motion.div
          data-testid="t11-alert-rank"
          initial={init({ y: -24, opacity: 0 })}
          animate={{ y: on ? 0 : -24, opacity: on ? 1 : 0 }}
          transition={{ duration: 0.4, delay: on ? 0.6 : 0, ease }}
          style={{
            position: 'absolute',
            left: -26,
            top: 0,
            height: TAG_H,
            minWidth: 78,
            padding: '0 14px',
            boxSizing: 'border-box',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: lilac,
            color: ink,
            fontSize: 40,
          }}
        >
          {rank}
        </motion.div>
      )}

      {/* team name tag — top-right */}
      <motion.div
        data-testid="t11-alert-name"
        initial={init({ y: -24, opacity: 0 })}
        animate={{ y: on ? 0 : -24, opacity: on ? 1 : 0 }}
        transition={{ duration: 0.4, delay: on ? 0.7 : 0, ease }}
        style={{
          position: 'absolute',
          right: -40,
          top: 0,
          height: TAG_H,
          maxWidth: CARD_W - 120,
          padding: '0 30px',
          boxSizing: 'border-box',
          display: 'flex',
          alignItems: 'center',
          background: `linear-gradient(90deg, ${lilac} 0%, ${gold} 100%)`,
          color: ink,
          fontSize: 38,
          letterSpacing: '0.02em',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        {name}
      </motion.div>
    </div>
  );
};

/** Holds the card open, then plays it closed before the queue unmounts it. */
const AlertSequence: React.FC<{ team: AlertView; pal: Theme11Palette }> = ({ team, pal }) => {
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
            style={{ position: 'absolute', left: (1920 - CARD_W) / 2, top: 330, pointerEvents: 'none' }}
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
