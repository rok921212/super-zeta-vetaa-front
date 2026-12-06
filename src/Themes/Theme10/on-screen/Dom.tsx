// THEME10 DOM — player milestone cards + RECALLED, left side of the screen.
// NOTE: PublicThemeRenderer owns the single socket and passes matchData as a
// prop. Detection is shared: useKillMilestones (first blood, streaks,
// grenade / vehicle / damage / airdrop / distance, kill steal) and
// useRecallEvents (Rondo dead → alive). This file only lays out the card.
//
//   STAT card (every milestone; the "600 DAMAGE" reference):
//   ▌▀▀▀▀▀▀▀▀▀▀ (theme-colour tab)
//   ▌   ┌photo┐                                   dark → theme colour panel
//   ▌   │     │                600
//   ▌ [logo] PLAYER NAME      DAMAGE                black name strip · label
//   ▌▄▄▄▄▄▄▄▄▄▄▄▄_____________________________     theme-colour base lines
//   RECALLED card (the "RJC BabyiiTuT" reference):
//   █▀▀▀
//   █  ┌photo┐                     PLAYER NAME     theme colour panel
//   █  │     │  ░░░░░░░░░░░░░░░░░░    RECALLED     dark strip, label in theme colour
//
// Motion (shell.tsx): 1) black edge bar + tab, 2) the panel, 3) photo + text —
// each on a 45° slant; closing runs them in reverse. One card at a time:
// milestones and recalls share one queue.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { MatchData, Player } from '../../shared/hooks/unsortteams';
import { useKillMilestones, type MilestoneEvent, type MilestoneType } from '../../shared/hooks/killMilestones';
import { useRecallEvents, type RecallEvent } from '../../shared/hooks/recallEvents';
import StolenFromStrip from '../../shared/overlays/StolenFromStrip';
import { TeamLogo } from '../../shared/components/TeamLogo';
import { playerPhoto } from '../../shared/playerPhoto.ts';
import {
  FONT, DEF_CHAR, DEF_LOGO, usePalette, fit, Squeeze, TEXT_SHADOW,
  SlantLayer, useThreeStep, OPEN_MS, CLOSE_MS, WIPE_MS, EASE, PreviewButton, type Palette,
} from '../shell';

interface Tournament { _id?: string; primaryColor?: string; secondaryColor?: string; }
interface Match { _id?: string; map?: string; }

interface DomProps {
  tournament: Tournament;
  match?: Match | null;
  matchData?: MatchData | null;
}

/* ---------------- timing (ms) ---------------- */
const HOLD_MS = 5200;
const GAP_MS = 300;
const CARD_MS = OPEN_MS + HOLD_MS + CLOSE_MS;

/* ---------------- geometry (1920×1080) ---------------- */
const LEFT = 0; // flush with the left edge
const TOP = 600; // clear of the lower third (it starts at y≈872)
const W = 660;
const H = 184;
const TAB_H = 14;

type Kind = 'stat' | 'recall';
export interface DomCardData {
  key: number;
  kind: Kind;
  big: string;
  small: string;
  playerName: string;
  picUrl?: string;
  teamTag: string;
  teamLogo?: string;
  teamFlag?: string;
  /** The milestone this card shows (kill steal strip). */
  ev?: MilestoneEvent | null;
}

/** Big line + label for each shared milestone type. */
function words(type: MilestoneType, value?: number): { big: string; small: string } {
  const v = Math.round(Number(value) || 0);
  switch (type) {
    case 'firstBlood': return { big: 'FIRST', small: 'BLOOD' };
    case 'streak3': return { big: 'DOMINATION', small: `${v || 3} KILLS` };
    case 'streak5': return { big: 'RAMPAGE', small: `${v || 5} KILLS` };
    case 'streak8': return { big: 'UNSTOPPABLE', small: `${v || 8} KILLS` };
    case 'grenadeKill': return { big: 'GRENADE', small: 'KILL' };
    case 'vehicleKill': return { big: 'VEHICLE', small: 'KILL' };
    case 'damage': return { big: String(v || 500), small: 'DAMAGE' };
    case 'airdrop': return { big: 'AIRDROP', small: 'LOOTED' };
    case 'distanceKill': return { big: `${v}M`, small: 'LONG SHOT' };
    case 'killSteal': return { big: 'KILL', small: 'STOLEN' };
    default: return { big: '', small: '' };
  }
}

const DEMO: { type: MilestoneType | 'recall'; value?: number }[] = [
  { type: 'damage', value: 600 },
  { type: 'recall' },
  { type: 'streak3', value: 3 },
  { type: 'firstBlood' },
  { type: 'streak5', value: 5 },
  { type: 'streak8', value: 8 },
  { type: 'grenadeKill' },
  { type: 'airdrop' },
];

/* ---------------- the card (presentation only) ---------------- */
const Photo = ({ url, on }: { url?: string; on: boolean }) => (
  <img
    src={playerPhoto(url) || DEF_CHAR}
    alt=""
    decoding="async"
    onError={(e) => { (e.target as HTMLImageElement).src = DEF_CHAR; }}
    style={{
      width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top center', display: 'block',
      filter: 'drop-shadow(0 6px 12px rgba(0,0,0,.55))',
      opacity: on ? 1 : 0,
      transform: on ? 'none' : 'translateY(34px)',
      transition: `opacity ${WIPE_MS}ms ${EASE}, transform ${WIPE_MS + 140}ms ${EASE}`,
    }}
  />
);

/** Grows in on the slant (bars / tabs that are not full slabs). */
const grow = (on: boolean, prop: 'width' | 'height', size: number, delay = 0): React.CSSProperties => ({
  [prop]: on ? size : 0,
  transition: `${prop} ${WIPE_MS}ms ${EASE} ${on ? delay : 0}ms`,
});

export function DomCard({ card, s1, s2, s3, pal }: { card: DomCardData; s1: boolean; s2: boolean; s3: boolean; pal: Palette }) {
  // names keep their own case ("RJC BabyiiTuT"), like the reference
  const name = card.playerName || '';
  // a number (600) is huge; a word (DOMINATION) is sized to fit its box
  const numeric = /^[0-9]+M?$/.test(card.big);
  const bigSize = numeric ? fit(card.big, 124, 4) : Math.min(104, Math.floor(250 / (0.44 * Math.max(1, card.big.length))));
  const textIn = (delay = 0): React.CSSProperties => ({
    opacity: s3 ? 1 : 0,
    transform: s3 ? 'none' : 'translateX(-30px)',
    transition: `opacity ${WIPE_MS}ms ${EASE} ${s3 ? delay : 0}ms, transform ${WIPE_MS}ms ${EASE} ${s3 ? delay : 0}ms`,
  });
  const recall = card.kind === 'recall';
  const BAR = recall ? 28 : 18; // black edge bar on the screen edge
  const PANEL_W = W - BAR;

  return (
    <div style={{ position: 'absolute', left: LEFT, top: TOP, width: W, height: H, fontFamily: FONT }}>
      {/* step 1 — black edge bar (full height) + theme-colour tab on the top edge */}
      <div style={{ position: 'absolute', left: 0, bottom: recall ? 0 : -10, width: BAR, background: '#0b0b0d', ...grow(s1, 'height', H + TAB_H + (recall ? 0 : 10)) }} />
      <div
        style={{
          position: 'absolute', left: BAR, top: -TAB_H, height: TAB_H, background: pal.block,
          clipPath: `polygon(0 0, calc(100% - ${TAB_H}px) 0, 100% 100%, 0 100%)`,
          ...grow(s1, 'width', recall ? 150 : 250, 80),
        }}
      />

      {/* step 2 — the panel */}
      <div style={{ position: 'absolute', left: BAR, top: 0, width: PANEL_W, height: H }}>
        <SlantLayer
          open={s2}
          w={PANEL_W}
          h={H}
          style={{
            background: recall
              ? `linear-gradient(180deg, ${pal.block} 0%, ${pal.blockEdge} 58%, ${pal.dark} 100%)`
              : `linear-gradient(180deg, rgba(0,0,0,.55) 0%, rgba(0,0,0,0) 50%), linear-gradient(90deg, #120202 0%, ${pal.dark} 38%, ${pal.block} 100%)`,
          }}
        >
          {recall ? (
            // dark strip along the bottom, under RECALLED
            <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 74, background: 'linear-gradient(90deg, rgba(0,0,0,.15) 0%, rgba(0,0,0,.7) 45%, rgba(0,0,0,.88) 100%)' }} />
          ) : (
            // black name strip along the bottom-left
            <div style={{ position: 'absolute', left: 0, bottom: 0, width: PANEL_W * 0.6, height: 54, background: 'linear-gradient(90deg, #000 72%, rgba(0,0,0,0))' }} />
          )}
        </SlantLayer>
      </div>

      {/* stat card: theme-colour base lines under the panel */}
      {!recall && (
        <>
          <div style={{ position: 'absolute', left: BAR, top: H, height: 4, background: pal.block, ...grow(s2, 'width', PANEL_W, 120) }} />
          <div style={{ position: 'absolute', left: BAR, top: H, height: 10, background: pal.block, ...grow(s2, 'width', PANEL_W * 0.36, 60) }} />
        </>
      )}

      {/* step 3 — photo (rises above the panel; the name strip covers its foot) */}
      <div
        style={{
          position: 'absolute', left: BAR + (recall ? 16 : 54), bottom: recall ? 0 : 54, // the stat player stands on the name strip
          width: recall ? 250 : 230, height: recall ? H + 40 : H - 28, overflow: 'hidden',
        }}
      >
        <Photo url={card.picUrl} on={s3} />
      </div>

      {recall ? (
        <>
          {/* name, top right */}
          <div style={{ position: 'absolute', left: BAR + 280, right: 34, top: 18, height: 84, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden', ...textIn(80) }}>
            <Squeeze origin="right" style={{ fontSize: fit(name, 76, 11), color: '#fff', lineHeight: 1, textShadow: TEXT_SHADOW }}>{name}</Squeeze>
          </div>
          {/* RECALLED on the dark strip */}
          <div style={{ position: 'absolute', left: BAR + 280, right: 34, bottom: 0, height: 74, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', ...textIn(180) }}>
            <span style={{ fontSize: 82, lineHeight: 1, color: pal.onBlack, letterSpacing: '0.01em' }}>RECALLED</span>
          </div>
        </>
      ) : (
        <>
          {/* logo + name on the black strip */}
          <div style={{ position: 'absolute', left: BAR + 14, bottom: 0, height: 54, width: PANEL_W * 0.52, display: 'flex', alignItems: 'center', gap: 10, ...textIn(80) }}>
            <TeamLogo logo={card.teamLogo} flag={card.teamFlag} fallback={DEF_LOGO} alt="" style={{ width: 40, height: 40, objectFit: 'contain', flex: 'none' }} />
            <div style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
              <Squeeze style={{ fontSize: fit(name, 38, 13), color: '#fff', lineHeight: 1, letterSpacing: '0.02em', textShadow: TEXT_SHADOW }}>{name}</Squeeze>
            </div>
          </div>
          {/* big value + label */}
          <div
            style={{
              position: 'absolute', left: BAR + PANEL_W * 0.56, right: 24, top: 6, bottom: 4,
              display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
              color: '#fff', textShadow: TEXT_SHADOW, ...textIn(160),
            }}
          >
            <div style={{ width: '100%', display: 'flex', justifyContent: 'center', overflow: 'hidden' }}>
              <Squeeze origin="center" style={{ fontSize: bigSize, lineHeight: 0.9, fontStyle: numeric ? 'normal' : 'italic' }}>{card.big}</Squeeze>
            </div>
            <span style={{ fontSize: numeric ? 54 : 46, lineHeight: 0.95, letterSpacing: '0.02em', marginTop: numeric ? 0 : 6 }}>{card.small}</span>
          </div>
        </>
      )}
    </div>
  );
}

/* ---------------- the overlay ---------------- */
const Dom: React.FC<DomProps> = ({ tournament, match, matchData }) => {
  const pal = usePalette(tournament?.primaryColor);
  const [card, setCard] = useState<DomCardData | null>(null);
  const [open, setOpen] = useState(false);
  const [s1, s2, s3] = useThreeStep(open);

  const queueRef = useRef<Omit<DomCardData, 'key'>[]>([]);
  const busyRef = useRef(false);
  const keyRef = useRef(0);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = (ms: number, fn: () => void) => timersRef.current.push(setTimeout(fn, ms));

  const pumpRef = useRef<() => void>(() => {});
  pumpRef.current = () => {
    if (busyRef.current) return;
    const next = queueRef.current.shift();
    if (!next) return;
    busyRef.current = true;
    keyRef.current += 1;
    setCard({ ...next, key: keyRef.current });
    setOpen(true);
    later(OPEN_MS + HOLD_MS, () => setOpen(false));
    later(CARD_MS, () => {
      setCard(null);
      busyRef.current = false;
      later(GAP_MS, () => pumpRef.current());
    });
  };
  const enqueue = useCallback((c: Omit<DomCardData, 'key'>) => {
    queueRef.current.push(c);
    while (queueRef.current.length > 6) queueRef.current.shift();
    pumpRef.current();
  }, []);

  useEffect(() => () => timersRef.current.forEach(clearTimeout), []);

  // New match: drop whatever is waiting.
  const matchId = matchData?._id?.toString() ?? null;
  const matchIdRef = useRef(matchId);
  useEffect(() => {
    if (matchIdRef.current === matchId) return;
    matchIdRef.current = matchId;
    queueRef.current = [];
  }, [matchId]);

  // ── milestones ──
  const milestone = useKillMilestones(matchData, match, { cardMs: CARD_MS, damageThreshold: 500 });
  useEffect(() => {
    if (!milestone) return;
    const p = milestone.player as Player;
    enqueue({
      kind: 'stat',
      ...words(milestone.type, milestone.value),
      playerName: p.playerName || '',
      picUrl: p.picUrl,
      teamTag: milestone.teamTag,
      teamLogo: milestone.teamLogo,
      teamFlag: milestone.teamFlag,
      ev: milestone,
    });
  }, [milestone, enqueue]);

  // ── recalls (Rondo) ──
  const recalls = useRecallEvents(matchData, match);
  useEffect(() => {
    recalls.forEach((r: RecallEvent) =>
      enqueue({
        kind: 'recall',
        big: r.playerName,
        small: 'RECALLED',
        playerName: r.playerName,
        picUrl: r.player?.picUrl,
        teamTag: r.teamTag,
        teamLogo: r.teamLogo,
        teamFlag: r.teamFlag,
      }),
    );
  }, [recalls, enqueue]);

  // ── preview ──
  const demoIdx = useRef(0);
  const triggerDemo = useCallback(() => {
    const d = DEMO[demoIdx.current % DEMO.length];
    demoIdx.current += 1;
    const team: any = (matchData?.teams || []).find((t: any) => t.players?.length);
    const p: any = team?.players?.[0] || { playerName: 'VIPER' };
    const base = { playerName: p.playerName, picUrl: p.picUrl, teamTag: team?.teamTag || 'DMY', teamLogo: team?.teamLogo || DEF_LOGO, teamFlag: team?.teamFlag };
    if (d.type === 'recall') enqueue({ ...base, kind: 'recall', big: base.playerName, small: 'RECALLED' });
    else enqueue({ ...base, kind: 'stat', ...words(d.type, d.value) });
  }, [matchData, enqueue]);

  return (
    <div style={{ position: 'relative', width: 1920, height: 1080, overflow: 'visible', fontFamily: FONT }}>
      {card && <DomCard key={card.key} card={card} s1={s1} s2={s2} s3={s3} pal={pal} />}

      {/* KILL STOLEN: who made the knock (renders only for that event) */}
      {card?.ev && (
        <StolenFromStrip
          event={card.ev}
          visible={s3}
          top={TOP + H + 22}
          left={LEFT}
          width={W - 120}
          primary={tournament.primaryColor}
          secondary={tournament.secondaryColor}
        />
      )}

      <PreviewButton top={76} label="▶ PREVIEW MILESTONE" onClick={triggerDemo} color={pal.block} />
    </div>
  );
};

export default React.memo(Dom);
