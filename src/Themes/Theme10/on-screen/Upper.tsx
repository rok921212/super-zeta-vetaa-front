// THEME10 UPPER — the four teams most likely to win, across the top.
// NOTE: PublicThemeRenderer owns the single socket; data from the shared
// hooks: useSortedTeams 'live' (ranking, aliveCount), wwcdChance (WWCD %),
// useLocalTeamThrowables (relay, by team slot).
//
//   ┌[logo] TAG ◣┬ ⛑⛑⛑⛑ ┐   theme-colour tab · black helmet box
//   │ ● 11  ▮ 12  ▲ 2  ✦ 0 │  frag · smoke · molotov · stun carried
//   └ WWCD │      26.2%     ┘
// Order: alive teams by live rank; a card glides when the order changes,
// opens in the three slanted steps when it comes in.
import React, { useMemo } from 'react';
import { useSortedTeams, type MatchData, type SortedTeam } from '../../shared/hooks/unsortteams';
import { useLocalTeamThrowables, type ThrowableKind } from '../../shared/hooks/useLocalTeamThrowables';
import { wwcdChance } from '../../shared/hooks/liveDerived';
import { HelmetHealth, HELMET_RATIO } from '../helmet';
import { usePalette, useMounted, useThreeStep, SlantLayer, EASE, WIPE_MS } from '../shell';
import { FONT, TeamMark, KIT_KEYFRAMES } from '../kit';

interface Tournament { primaryColor?: string; secondaryColor?: string; }
interface Round { apiEnable?: boolean; }

interface UpperProps {
  tournament: Tournament;
  round?: Round | null;
  matchData?: MatchData | null;
}

const TOP_N = 4;
const CARD_W = 360;
const GAP = 18;
const TOP = 18;
const ROW1 = 52;
const ROW2 = 40;
const ROW3 = 38;
const CARD_H = ROW1 + ROW2 + ROW3;

/* throwable icons */
const Icon = ({ kind }: { kind: ThrowableKind }) => {
  const c = '#fff';
  switch (kind) {
    case 'frag':
      return (
        <svg width="20" height="24" viewBox="0 0 20 24" aria-label="frag">
          <rect x="7" y="0" width="6" height="4" fill={c} /><path d="M13 2 L18 5 L17 7 L12 4 Z" fill={c} />
          <ellipse cx="10" cy="15" rx="8" ry="9" fill={c} />
        </svg>
      );
    case 'smoke':
      return (
        <svg width="14" height="24" viewBox="0 0 14 24" aria-label="smoke">
          <rect x="4" y="0" width="6" height="3" fill={c} /><rect x="1" y="3" width="12" height="21" rx="2" fill={c} />
        </svg>
      );
    case 'molotov':
      return (
        <svg width="14" height="24" viewBox="0 0 14 24" aria-label="molotov">
          <path d="M5 0 H9 V6 L13 11 V24 H1 V11 L5 6 Z" fill={c} /><path d="M7 -1 C9 2 8 3 7 4 C6 3 5 2 7 -1 Z" fill="#F5B83D" />
        </svg>
      );
    default:
      return (
        <svg width="14" height="24" viewBox="0 0 14 24" aria-label="stun">
          <rect x="1" y="4" width="12" height="20" rx="6" fill={c} /><rect x="4" y="0" width="6" height="5" fill={c} />
        </svg>
      );
  }
};
const KINDS: ThrowableKind[] = ['frag', 'smoke', 'molotov', 'stun'];

const Card = ({ team, wwcd, carried, apiEnabled, pal }: {
  team: SortedTeam; wwcd: number; carried?: Record<ThrowableKind, number>; apiEnabled: boolean; pal: ReturnType<typeof usePalette>;
}) => {
  const [s1, s2, s3] = useThreeStep(useMounted());
  const helmetH = 30;
  const helmetW = Math.round(helmetH * HELMET_RATIO);
  const content: React.CSSProperties = { opacity: s3 ? 1 : 0, transition: `opacity ${WIPE_MS}ms ${EASE}` };
  return (
    <div style={{ position: 'relative', width: CARD_W, height: CARD_H, fontFamily: FONT }}>
      <div style={{ position: 'absolute', left: -6, top: 6, width: CARD_W, height: CARD_H }}>
        <SlantLayer open={s1} w={CARD_W} h={CARD_H} style={{ background: '#000' }} />
      </div>
      <SlantLayer open={s2} w={CARD_W} h={CARD_H} style={{ background: 'rgba(12,12,16,.92)' }}>
        {/* row 1: tag tab + helmets */}
        <div style={{ position: 'absolute', left: 0, top: 0, width: CARD_W * 0.56, height: ROW1, background: `linear-gradient(90deg, ${pal.dark}, ${pal.block})`, clipPath: 'polygon(0 0, 100% 0, calc(100% - 22px) 100%, 0 100%)' }} />
        <div style={{ position: 'absolute', left: 8, top: 0, height: ROW1, width: CARD_W * 0.5, display: 'flex', alignItems: 'center', ...content }}>
          <TeamMark logo={team.teamLogo} flag={team.teamFlag} tag={team.teamTag} size={40} font={36} />
        </div>
        <div style={{ position: 'absolute', right: 10, top: 0, height: ROW1, display: 'flex', alignItems: 'center', gap: 3, ...content }}>
          {(team.players || []).slice(0, 4).map((p) => (
            <HelmetHealth key={p._id} player={p} apiEnabled={apiEnabled} width={helmetW} height={helmetH} />
          ))}
        </div>
        {/* row 2: throwables */}
        <div style={{ position: 'absolute', left: 0, right: 0, top: ROW1, height: ROW2, display: 'flex', alignItems: 'center', justifyContent: 'space-around', background: 'rgba(255,255,255,.07)', boxShadow: `inset 0 2px 0 ${pal.block}`, ...content }}>
          {KINDS.map((k) => (
            <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 7, color: '#fff', fontSize: 30, lineHeight: 1 }}>
              <Icon kind={k} />
              {carried ? carried[k] ?? 0 : '-'}
            </span>
          ))}
        </div>
        {/* row 3: WWCD % */}
        <div style={{ position: 'absolute', left: 0, right: 0, top: ROW1 + ROW2, height: ROW3, display: 'flex', alignItems: 'stretch', ...content }}>
          <span style={{ width: 120, background: pal.block, color: '#fff', fontSize: 30, display: 'flex', alignItems: 'center', justifyContent: 'center', clipPath: 'polygon(0 0, 100% 0, calc(100% - 14px) 100%, 0 100%)' }}>WWCD</span>
          <span style={{ flex: 1, color: '#fff', fontSize: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', fontVariantNumeric: 'tabular-nums' }}>{wwcd.toFixed(1)}%</span>
        </div>
      </SlantLayer>
    </div>
  );
};

const Upper: React.FC<UpperProps> = ({ tournament, round, matchData }) => {
  const pal = usePalette(tournament?.primaryColor, tournament?.secondaryColor);
  const sorted = useSortedTeams(matchData, null, 'live');
  const throwables = useLocalTeamThrowables();
  const apiEnabled = round?.apiEnable === true;

  const shown = useMemo(() => {
    const alive = sorted.filter((t) => t.aliveCount > 0);
    // WWCD % shares: each team's chance over the sum of all alive teams'
    const raw = alive.map((t) => wwcdChance(t, apiEnabled));
    const sum = raw.reduce((a, b) => a + b, 0) || 1;
    return alive.slice(0, TOP_N).map((team, i) => ({ team, wwcd: (raw[i] / sum) * 100 }));
  }, [sorted, apiEnabled]);

  const width = shown.length * CARD_W + Math.max(0, shown.length - 1) * GAP;
  const left0 = (1920 - width) / 2;

  return (
    <div style={{ position: 'relative', width: 1920, height: 1080, overflow: 'hidden', fontFamily: FONT }}>
      <style>{KIT_KEYFRAMES}</style>
      {shown.map(({ team, wwcd }, i) => (
        <div
          key={String(team.teamId ?? team._id)}
          style={{ position: 'absolute', top: TOP, left: left0 + i * (CARD_W + GAP), transition: `left 600ms ${EASE}` }}
        >
          <Card
            team={team}
            wwcd={wwcd}
            carried={throwables?.get(Number((team as any).slot)) as Record<ThrowableKind, number> | undefined}
            apiEnabled={apiEnabled}
            pal={pal}
          />
        </div>
      ))}
    </div>
  );
};

export default Upper;
