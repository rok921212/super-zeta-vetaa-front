// THEME10 ALERTS — team elimination (two phases) and team kill streaks
// (three phases), one at a time, top centre.
// NOTE: SocketManager import removed — PublicThemeRenderer owns the single
// socket and passes matchData / deadTeamList as props. "Who just died" is the
// deadTeamList prop; team streaks come from the shared useTeamStreaks.
//
//   ELIMINATION (reference: "ELIMINATED / AM #1 ▸▸▸ AFRICA #1", "1 ELIMS")
//   phase 1 — who did it (needs the killfeed via the desktop relay):
//            ┌────────────────────────▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄┐ theme-colour step
//     /[KILLER LOGO]  ELIMINATED          [VICTIM]   /
//    /           KILLER ▸ ▸ ▸ VICTIM                /
//   ▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀ black base     ( BY PLAYER tab )
//   zone death: zone mark + "ZONE ▸▸▸ VICTIM"; no killfeed: phase 1 skipped.
//   phase 2 — the eliminated team's numbers: logo · "3 ELIMS  ELIMINATED",
//            "#13" in the raised step, team name tab under the left end.
//
//   TEAM STREAK (reference: "10" → "UNSTOPPABLE" → "10 ELIMS"), team kills
//   reaching 3 DOMINATION / 5 RAMPAGE / 10 UNSTOPPABLE:
//   phase 1 — the number, huge;  phase 2 — the word;
//   phase 3 — [logo box] "10 ELIMS" with the word under it. Secondary-colour
//   underline under the banner.
//
// Motion (shell.tsx): 1) black slab, 2) theme panel, 3) content — each on a
// 45° slant; between phases the content slants out and the next slants in;
// closing runs the three steps in reverse.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { TeamLogo } from '../../shared/components/TeamLogo';
import { realFlag } from '../../shared/hooks/logoFlagSwitch';
import { toAlertTeam, type AlertTeamView, type DeadTeamListEntry, type MatchData } from '../../shared/hooks/unsortteams';
import { useEliminationCredit, type EliminationCredit } from '../../shared/hooks/eliminationCredit';
import { useTeamStreaks, type TeamStreakFound } from '../../shared/hooks/teamStreaks';
import {
  FONT, MIN_TEXT, DEF_LOGO, usePalette, fit, Squeeze, TEXT_SHADOW,
  SlantLayer, SlantContent, useThreeStep, CLOSE_MS, OPEN_MS, PreviewButton, type Palette,
} from '../shell';

interface Tournament { _id?: string; tournamentName?: string; primaryColor?: string; secondaryColor?: string; }

interface AlertsProps {
  tournament: Tournament;
  matchData?: MatchData | null;
  deadTeamList?: DeadTeamListEntry[];
}

/* ---------------- timing (ms) ---------------- */
const PHASE1_MS = 3200; // elimination: "ELIMINATED" hold
const PHASE2_MS = 3800; // elimination: stats hold
const NUM_MS = 1300; //    streak: the number
const WORD_MS = 2000; //   streak: the word
const ELIMS_MS = 3200; //  streak: logo + N ELIMS
const SWAP_MS = 420; //    content out → in between the phases
const GAP_MS = 300; //     between two alerts

/* ---------------- geometry (1920×1080) ---------------- */
const W = 880;
const H = 160;
const LEFT = (1920 - W) / 2;
const TOP = 130;
const CUT = 46; // the slanted ends
const SHAPE = `polygon(${CUT}px 0, 100% 0, calc(100% - ${CUT}px) 100%, 0 100%)`;
const STEP_X = 0.46; // where the raised theme-colour step starts on the top edge
const LOGO = 112;
const STATS_LEFT = 330; // elimination phase 2: the logo + team-name column

export type AlertPhase = 'killer' | 'stats' | 'num' | 'word' | 'elims';

export type AlertCardData =
  | { key: number; kind: 'elim'; team: AlertTeamView; credit: EliminationCredit | null }
  | { key: number; kind: 'streak'; streak: TeamStreakFound };

/* ---------------- small pieces ---------------- */
const Arrows = ({ color }: { color: string }) => (
  <span style={{ display: 'inline-flex', gap: 4, margin: '0 16px', alignItems: 'center' }}>
    {[0, 1, 2].map((i) => (
      <svg key={i} width="18" height="22" viewBox="0 0 18 22" className="t10-arrow" style={{ animationDelay: `${i * 0.14}s` }} aria-hidden>
        <path d="M0 0 L18 11 L0 22 L5 11 Z" fill={color} />
      </svg>
    ))}
  </span>
);

const ZoneMark = () => (
  <svg width={LOGO} height={LOGO} viewBox="0 0 100 100" aria-hidden>
    <circle cx="50" cy="50" r="40" fill="rgba(59,139,255,.25)" stroke="#3B8BFF" strokeWidth="6" />
    <circle cx="50" cy="50" r="22" fill="none" stroke="#fff" strokeWidth="4" strokeDasharray="8 6" />
  </svg>
);

/** Logo with its flag tucked top-right (both shown, like the reference). */
const LogoFlag = ({ logo, flag, size = LOGO }: { logo?: string; flag?: string; size?: number }) => {
  const f = realFlag(flag);
  return (
    <div style={{ position: 'relative', width: size, height: size, flex: 'none' }}>
      <TeamLogo logo={logo} fallback={DEF_LOGO} alt="" style={{ width: size, height: size, objectFit: 'contain', display: 'block', filter: 'drop-shadow(0 4px 8px rgba(0,0,0,.5))' }} />
      {f && (
        <img
          src={f}
          alt=""
          onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
          style={{ position: 'absolute', right: -Math.round(size * 0.28), top: -4, width: Math.round(size * 0.36), height: Math.round(size * 0.24), objectFit: 'cover', boxShadow: '0 1px 3px rgba(0,0,0,.6)' }}
        />
      )}
    </div>
  );
};

const KEYFRAMES = `
@keyframes t10Arrow { 0%,100% { opacity:.35; transform:translateX(0) } 50% { opacity:1; transform:translateX(5px) } }
.t10-arrow { animation: t10Arrow 0.9s ease-in-out infinite; }
@keyframes t10Num { 0% { transform: scale(1.6) skewX(-10deg); opacity: 0; filter: blur(6px) } 55% { transform: scale(.96) skewX(-10deg); opacity: 1; filter: blur(0) } 100% { transform: scale(1) skewX(-10deg) } }
.t10-num { animation: t10Num 520ms cubic-bezier(.2,.8,.2,1) both; }
`;

/* ---------------- the card (presentation only) ---------------- */
export function AlertCard({
  card, phase, s1, s2, s3, contentOn, pal,
}: { card: AlertCardData; phase: AlertPhase; s1: boolean; s2: boolean; s3: boolean; contentOn: boolean; pal: Palette }) {
  const on = s3 && contentOn;
  const fade = (dy = 0): React.CSSProperties => ({
    opacity: on ? 1 : 0, transform: on ? 'none' : `translateY(${dy}px)`, transition: 'opacity 300ms ease, transform 300ms ease',
  });
  const streak = card.kind === 'streak' ? card.streak : null;
  const team = card.kind === 'elim' ? card.team : null;
  const credit = card.kind === 'elim' ? card.credit : null;

  const victimTag = (team?.teamTag || team?.teamName || '').toUpperCase();
  const victimName = (team?.teamName || team?.teamTag || '').toUpperCase();
  const killerTag = credit?.kind === 'team' ? (credit.teamTag || credit.teamName || '').toUpperCase() : 'ZONE';
  const by = credit?.kind === 'team' && credit.playerName ? `BY ${credit.playerName.toUpperCase()}` : '';
  const kills = team?.totalKills ?? 0;

  // streak banner: black → theme colour; elimination: theme colour dominant
  const panelBg = streak
    ? `linear-gradient(90deg, #050505 0%, #160404 45%, ${pal.dark} 75%, ${pal.block} 100%)`
    : `linear-gradient(180deg, rgba(0,0,0,.35) 0%, rgba(0,0,0,0) 45%), linear-gradient(90deg, ${pal.dark} 0%, ${pal.block} 55%, ${pal.block} 100%)`;

  let content: React.ReactNode = null;
  if (team && phase === 'killer') {
    content = (
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', padding: `0 ${CUT + 40}px 0 ${CUT + 36}px`, gap: 24 }}>
        {credit?.kind === 'team' ? <LogoFlag logo={credit.teamLogo} flag={credit.teamFlag} /> : <ZoneMark />}
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
          <span style={{ fontSize: 100, lineHeight: 0.9, color: '#fff', fontStyle: 'italic', textShadow: TEXT_SHADOW }}>ELIMINATED</span>
          <div style={{ display: 'flex', alignItems: 'center', maxWidth: '100%', overflow: 'hidden' }}>
            <div style={{ flex: '0 1 auto', minWidth: 0, overflow: 'hidden' }}>
              <Squeeze origin="right" style={{ fontSize: fit(killerTag, 40, 10), color: '#fff', lineHeight: 1, textShadow: TEXT_SHADOW }}>{killerTag}</Squeeze>
            </div>
            <Arrows color="#fff" />
            <div style={{ flex: '0 1 auto', minWidth: 0, overflow: 'hidden' }}>
              <Squeeze style={{ fontSize: fit(victimTag, 40, 10), color: '#fff', lineHeight: 1, textShadow: TEXT_SHADOW }}>{victimTag}</Squeeze>
            </div>
          </div>
        </div>
        <LogoFlag logo={team.teamLogo} flag={team.teamFlag} size={LOGO - 16} />
      </div>
    );
  } else if (team) {
    // logo up in the left end (the team name tab sits under it), numbers to the right
    content = (
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', padding: `0 ${CUT + 50}px 0 0` }}>
        <div style={{ width: STATS_LEFT, alignSelf: 'stretch', display: 'flex', justifyContent: 'center', paddingTop: 14, paddingLeft: CUT }}>
          <LogoFlag logo={team.teamLogo} flag={team.teamFlag} size={84} />
        </div>
        <div style={{ flex: 1, display: 'flex', alignItems: 'baseline', justifyContent: 'center', gap: 18, paddingLeft: 24, color: '#fff', textShadow: TEXT_SHADOW, whiteSpace: 'nowrap' }}>
          <span style={{ fontSize: 120, lineHeight: 0.9, fontStyle: 'italic' }}>{kills} ELIMS</span>
          <span style={{ fontSize: 46, lineHeight: 1, letterSpacing: '0.02em' }}>ELIMINATED</span>
        </div>
      </div>
    );
  } else if (streak && phase === 'num') {
    content = (
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <span
          key="num"
          className="t10-num"
          style={{ fontSize: 230, lineHeight: 0.8, color: '#fff', textShadow: `0 0 26px ${pal.block}, 0 0 60px ${pal.block}, 0 6px 0 rgba(0,0,0,.35)` }}
        >
          {streak.kills}
        </span>
      </div>
    );
  } else if (streak && phase === 'word') {
    content = (
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: `0 ${CUT + 70}px` }}>
        <Squeeze origin="center" style={{ fontSize: 128, lineHeight: 0.9, color: '#fff', fontStyle: 'italic', letterSpacing: '0.01em', textShadow: TEXT_SHADOW }}>
          {streak.label}
        </Squeeze>
      </div>
    );
  } else if (streak) {
    content = (
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', paddingLeft: 300, paddingRight: CUT + 50 }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
          <span style={{ fontSize: 140, lineHeight: 0.84, color: '#fff', fontStyle: 'italic', textShadow: TEXT_SHADOW, whiteSpace: 'nowrap' }}>{streak.kills} ELIMS</span>
          <span style={{ fontSize: 40, lineHeight: 1, color: pal.onBlack, fontStyle: 'italic', letterSpacing: '0.03em', marginTop: 2 }}>{streak.label}</span>
        </div>
      </div>
    );
  }

  return (
    <div style={{ position: 'absolute', left: LEFT, top: TOP, width: W, height: H, fontFamily: FONT }}>
      {/* step 1 — black slab, dropped below the panel (the black base) */}
      <div style={{ position: 'absolute', left: -16, top: 12, width: W + 4, height: H + 2, clipPath: SHAPE }}>
        <SlantLayer open={s1} w={W + 4} h={H + 2} style={{ background: '#000' }} />
      </div>
      {/* raised theme-colour step on the top edge, right part */}
      <div
        style={{
          position: 'absolute', left: W * STEP_X, top: -10, width: W * (1 - STEP_X) - 2, height: 24,
          clipPath: `polygon(14px 0, 100% 0, calc(100% - 4px) 100%, 0 100%)`,
          background: streak ? pal.block : `linear-gradient(90deg, ${pal.block}, ${pal.onBlack})`,
          transform: s1 ? 'none' : 'scaleX(0)', transformOrigin: 'left', transition: 'transform 420ms cubic-bezier(.7,0,.2,1)',
        }}
      />
      {/* step 2 — the panel; step 3 — its content */}
      <div style={{ position: 'absolute', inset: 0, clipPath: SHAPE }}>
        <SlantLayer open={s2} w={W} h={H} style={{ background: panelBg }}>
          {/* streak: theme-colour wedge on the left end */}
          {streak && phase !== 'elims' && (
            <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: CUT + 40, background: pal.block, clipPath: `polygon(${CUT}px 0, 100% 0, ${40}px 100%, 0 100%)` }} />
          )}
          {/* streak phase 3: theme-colour box holding the logo */}
          {streak && phase === 'elims' && (
            <div
              style={{
                position: 'absolute', left: 0, top: 0, bottom: 0, width: 270, background: pal.block,
                clipPath: `polygon(${CUT}px 0, 100% 0, calc(100% - ${CUT}px) 100%, 0 100%)`,
                display: 'flex', alignItems: 'center', justifyContent: 'center', paddingRight: 10,
                opacity: on ? 1 : 0, transition: 'opacity 300ms ease',
              }}
            >
              <LogoFlag logo={streak.teamLogo} flag={streak.teamFlag} size={118} />
            </div>
          )}
          <SlantContent open={on}>{content}</SlantContent>
        </SlantLayer>
      </div>

      {/* streak: secondary-colour underline, offset right */}
      {streak && (
        <div
          style={{
            position: 'absolute', left: CUT + 40, top: H + 4, width: W - CUT - 120, height: 14, background: pal.accent,
            clipPath: 'polygon(14px 0, 100% 0, calc(100% - 14px) 100%, 0 100%)',
            transform: s2 ? 'none' : 'scaleX(0)', transformOrigin: 'left', transition: 'transform 420ms cubic-bezier(.7,0,.2,1) 120ms',
          }}
        />
      )}

      {/* elimination phase 1: the finishing player, black tab under the right end */}
      {team && phase === 'killer' && by && (
        <div
          style={{
            position: 'absolute', right: CUT + 10, top: H + 2, height: 42, maxWidth: 440, padding: '0 26px',
            background: '#000', display: 'flex', alignItems: 'center',
            clipPath: 'polygon(0 0, 100% 0, calc(100% - 18px) 100%, 18px 100%)', ...fade(-8),
          }}
        >
          <Squeeze style={{ fontSize: 28, color: pal.onBlack, lineHeight: 1, letterSpacing: '0.04em' }}>{by}</Squeeze>
        </div>
      )}

      {/* elimination phase 2: placement in the raised step, team name under the left end */}
      {team && phase === 'stats' && (
        <>
          {(team.teamRank ?? 0) > 0 && (
            <div
              style={{
                position: 'absolute', right: CUT - 8, top: -40, height: 52, minWidth: 120, padding: '0 26px',
                background: pal.block, display: 'flex', alignItems: 'center', justifyContent: 'center',
                clipPath: 'polygon(16px 0, 100% 0, calc(100% - 16px) 100%, 0 100%)', boxShadow: 'inset 0 -3px 0 rgba(0,0,0,.25)', ...fade(12),
              }}
            >
              <span style={{ fontSize: 50, lineHeight: 1, color: '#fff', textShadow: TEXT_SHADOW }}>#{team.teamRank}</span>
            </div>
          )}
          <div
            style={{
              position: 'absolute', left: 6, top: H - 50, height: 50, width: STATS_LEFT - 20, padding: '0 26px 0 30px', boxSizing: 'border-box',
              background: 'rgba(0,0,0,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center',
              clipPath: 'polygon(18px 0, 100% 0, calc(100% - 18px) 100%, 0 100%)', ...fade(0),
            }}
          >
            <Squeeze origin="center" style={{ fontSize: Math.max(MIN_TEXT, fit(victimName, 34, 15)), color: '#fff', lineHeight: 1, letterSpacing: '0.03em' }}>{victimName}</Squeeze>
          </div>
        </>
      )}
    </div>
  );
}

/* ---------------- the overlay ---------------- */
type Queued = { kind: 'elim'; entry: DeadTeamListEntry; demo?: AlertCardData } | { kind: 'streak'; streak: TeamStreakFound };

const Alerts: React.FC<AlertsProps> = ({ tournament, matchData, deadTeamList }) => {
  const pal = usePalette(tournament?.primaryColor, tournament?.secondaryColor);
  const credits = useEliminationCredit(matchData);
  const resolveRef = useRef(credits.resolve);
  resolveRef.current = credits.resolve;
  const mdRef = useRef(matchData);
  mdRef.current = matchData;
  const streaks = useTeamStreaks(matchData);

  const [card, setCard] = useState<AlertCardData | null>(null);
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<AlertPhase>('stats');
  const [contentOn, setContentOn] = useState(true);
  const [s1, s2, s3] = useThreeStep(open);

  const shownRef = useRef<Set<string>>(new Set());
  const queueRef = useRef<Queued[]>([]);
  const busyRef = useRef(false);
  const genRef = useRef(0); // bumps on a match switch: stale async work stops
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const keyRef = useRef(0);
  const matchIdRef = useRef<string | null>(matchData?._id?.toString() ?? null);

  const clearTimers = () => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
  };
  const later = (ms: number, fn: () => void) => timersRef.current.push(setTimeout(fn, ms));

  const pumpRef = useRef<() => void>(() => {});

  /** Plays a card through its phases, then frees the queue. */
  const play = useCallback((c: AlertCardData) => {
    clearTimers();
    const phases: [AlertPhase, number][] = c.kind === 'streak'
      ? [['num', NUM_MS], ['word', WORD_MS], ['elims', ELIMS_MS]]
      : c.credit ? [['killer', PHASE1_MS], ['stats', PHASE2_MS]] : [['stats', PHASE2_MS + 700]];
    setCard(c);
    setPhase(phases[0][0]);
    setContentOn(true);
    setOpen(true);
    let t = OPEN_MS;
    phases.forEach(([, hold], i) => {
      t += hold;
      const next = phases[i + 1];
      if (next) {
        later(t, () => setContentOn(false));
        later(t + SWAP_MS, () => { setPhase(next[0]); setContentOn(true); });
        t += SWAP_MS * 2;
      }
    });
    later(t, () => setOpen(false));
    later(t + CLOSE_MS, () => {
      setCard(null);
      busyRef.current = false;
      later(GAP_MS, () => pumpRef.current());
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  pumpRef.current = async () => {
    if (busyRef.current) return;
    const next = queueRef.current.shift();
    if (!next) return;
    busyRef.current = true;
    keyRef.current += 1;
    if (next.kind === 'streak') { play({ key: keyRef.current, kind: 'streak', streak: next.streak }); return; }
    if (next.demo) { play({ ...next.demo, key: keyRef.current }); return; }
    const gen = genRef.current;
    const credit = await resolveRef.current(String(next.entry.teamId));
    if (gen !== genRef.current) return; // match switched meanwhile
    const team = toAlertTeam(next.entry, mdRef.current);
    if (!team) { busyRef.current = false; pumpRef.current(); return; }
    play({ key: keyRef.current, kind: 'elim', team, credit });
  };

  // New match: forget everything; teams already dead on arrival never alert.
  useEffect(() => {
    const id = matchData?._id?.toString() ?? null;
    if (id === matchIdRef.current) return;
    matchIdRef.current = id;
    genRef.current += 1;
    clearTimers();
    queueRef.current = [];
    busyRef.current = false;
    setOpen(false);
    setCard(null);
    shownRef.current = new Set((deadTeamList || []).map((t) => String(t.teamId)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchData?._id]);

  // First list seen for this match (mount mid-game): already-dead teams are history.
  const seededRef = useRef(false);
  useEffect(() => {
    if (!deadTeamList) return;
    if (!seededRef.current) {
      seededRef.current = true;
      deadTeamList.forEach((t) => shownRef.current.add(String(t.teamId)));
      return;
    }
    let queued = false;
    for (const entry of deadTeamList) {
      const id = String(entry.teamId);
      if (shownRef.current.has(id)) continue;
      shownRef.current.add(id);
      queueRef.current.push({ kind: 'elim', entry });
      queued = true;
    }
    if (queued) pumpRef.current();
  }, [deadTeamList]);

  // Team streaks (3 / 5 / 10 team kills).
  useEffect(() => {
    if (!streaks.length) return;
    streaks.forEach((s) => queueRef.current.push({ kind: 'streak', streak: s }));
    while (queueRef.current.length > 8) queueRef.current.shift();
    pumpRef.current();
  }, [streaks]);

  useEffect(() => () => clearTimers(), []);

  // Preview: elimination (by a team / by the zone) and the three streaks.
  const demoIdx = useRef(0);
  const triggerDemo = useCallback(() => {
    const teams = (mdRef.current?.teams || []).filter((t: any) => t.players?.length);
    const a: any = teams[0] || { teamId: 'a', teamTag: 'ALPHA', teamName: 'ALPHA ESPORTS', teamLogo: DEF_LOGO, players: [{ playerName: 'VIPER' }] };
    const b: any = teams[1] || { teamId: 'b', teamTag: 'BRAVO', teamName: 'BRAVO GAMING', teamLogo: DEF_LOGO, players: [] };
    const i = demoIdx.current % 5;
    demoIdx.current += 1;
    if (i >= 2) {
      const t = [{ label: 'DOMINATION', k: 3 }, { label: 'RAMPAGE', k: 5 }, { label: 'UNSTOPPABLE', k: 10 }][i - 2];
      queueRef.current.push({
        kind: 'streak',
        streak: {
          type: 'teamDomination', label: t.label, threshold: t.k, kills: t.k, teamId: String(a.teamId ?? a._id),
          teamTag: a.teamTag, teamName: a.teamName, teamLogo: a.teamLogo, teamFlag: a.teamFlag,
        },
      });
    } else {
      queueRef.current.push({
        kind: 'elim',
        entry: { teamId: String(b.teamId ?? b._id) },
        demo: {
          key: 0,
          kind: 'elim',
          team: {
            _id: String(b._id ?? b.teamId), teamId: String(b.teamId ?? b._id), teamTag: b.teamTag, teamName: b.teamName,
            teamLogo: b.teamLogo, teamFlag: b.teamFlag, teamRank: 13, totalKills: 3, placePoints: 0, players: b.players || [],
          },
          credit: i === 1
            ? { kind: 'zone' }
            : { kind: 'team', teamId: String(a.teamId ?? a._id), teamTag: a.teamTag, teamName: a.teamName, teamLogo: a.teamLogo, teamFlag: a.teamFlag, playerName: a.players?.[0]?.playerName },
        },
      });
    }
    pumpRef.current();
  }, []);

  return (
    <div style={{ position: 'relative', width: 1920, height: 1080, overflow: 'visible', fontFamily: FONT }}>
      <style>{KEYFRAMES}</style>
      {card && <AlertCard key={card.key} card={card} phase={phase} s1={s1} s2={s2} s3={s3} contentOn={contentOn} pal={pal} />}
      <PreviewButton top={20} label="▶ PREVIEW ALERT" onClick={triggerDemo} color={pal.block} />
    </div>
  );
};

export default Alerts;
