// THEME10 helmet health: one PUBG level-3 helmet per player that fills with
// the player's health (green / amber low / red knocked; dead = empty ✕).
// Shared by LiveStats and Upper.
import React, { memo, useId } from 'react';
import { isPlayerDead, type Player } from '../shared/hooks/unsortteams';

export const ALIVE = '#2BD47D';
export const KNOCK = '#F0443A';
export const LOW = '#F5B83D';
export const TRACK = '#3A3A40';

/* ---------------- health inside a PUBG level-3 helmet ---------------- */
// Own drawing of the helmet silhouette (visor to the left, dome to the right),
// viewBox 100×84. The health fills it from the bottom up.
const HELMET_VB_W = 100;
const HELMET_VB_H = 84;
/** Width per height of the helmet. */
export const HELMET_RATIO = HELMET_VB_W / HELMET_VB_H;
const HELMET =
  'M3 40 C9 33 20 29 29 28 C39 13 57 6 74 10 C90 15 98 30 98 46 L98 52 L92 54 L95 60 L90 64 L84 59 ' +
  'C80 64 72 67 63 66 C58 67 55 71 53 76 C50 81 44 83 36 83 L9 83 C5 78 3 70 3 60 Z';
// the two visor lines across the front (and its edge), and the strap mount on the side
const VISOR =
  'M3 44 C14 37 32 35 50 37 L50 41 C32 39 15 41 3 49 Z ' +
  'M3 57 C15 49 33 47 54 49 L54 53 C33 51 16 54 4 62 Z M50 37 L54 49 L50 50 L46 39 Z';
const MOUNT = 'M73 31 C79 29 85 32 86 38 C87 44 82 48 76 47 C71 46 69 41 70 37 Z';

interface HelmetProps { player: Player; apiEnabled: boolean; height: number; width: number }

/** One helmet per player: green / amber (low) / red (knocked); dead = empty. */
export const HelmetHealth = memo(
  ({ player, apiEnabled, height, width }: HelmetProps) => {
    const id = 'hm' + useId().replace(/[^a-zA-Z0-9_-]/g, '');
    const dead = isPlayerDead(player);
    const knocked = player.liveState === 4;
    const ratio = dead ? 0 : apiEnabled ? Math.max(0, Math.min(1, player.health / (player.healthMax || 100))) : 1;
    const color = knocked ? KNOCK : ratio < 0.3 ? LOW : ALIVE;
    const fillH = ratio * HELMET_VB_H;
    return (
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${HELMET_VB_W} ${HELMET_VB_H}`}
        style={{ display: 'block', flex: 'none', opacity: dead ? 0.55 : 1 }}
        aria-label={dead ? 'eliminated' : knocked ? 'knocked' : `health ${Math.round(ratio * 100)}%`}
      >
        <defs>
          <clipPath id={id}><path d={HELMET} /></clipPath>
        </defs>
        {/* empty helmet */}
        <path d={HELMET} fill={TRACK} />
        {/* health, rising from the bottom */}
        <g clipPath={`url(#${id})`}>
          <rect
            x="0"
            y={HELMET_VB_H - fillH}
            width={HELMET_VB_W}
            height={fillH}
            fill={color}
            style={{ transition: 'y 300ms ease, height 300ms ease, fill 300ms ease' }}
          />
          <path d={VISOR} fill="rgba(0,0,0,.45)" />
          <path d={MOUNT} fill="rgba(0,0,0,.3)" />
        </g>
        <path d={HELMET} fill="none" stroke={dead ? 'rgba(255,255,255,.25)' : 'rgba(0,0,0,.65)'} strokeWidth="3" />
        {dead && <path d="M34 30 L66 66 M66 30 L34 66" stroke="rgba(255,255,255,.45)" strokeWidth="6" strokeLinecap="round" />}
      </svg>
    );
  },
  (a, b) =>
    a.player.health === b.player.health &&
    a.player.healthMax === b.player.healthMax &&
    a.player.liveState === b.player.liveState &&
    a.player.bHasDied === b.player.bHasDied &&
    a.apiEnabled === b.apiEnabled &&
    a.height === b.height &&
    a.width === b.width,
);
HelmetHealth.displayName = 'HelmetHealth';

/** Legend swatch: a small helmet in one colour. */
export const HelmetSwatch = ({ color }: { color: string }) => (
  <svg width={26} height={22} viewBox={`0 0 ${HELMET_VB_W} ${HELMET_VB_H}`} style={{ display: 'block' }} aria-hidden>
    <path d={HELMET} fill={color} stroke="rgba(0,0,0,.6)" strokeWidth="3" />
    <path d={VISOR} fill="rgba(0,0,0,.45)" />
  </svg>
);
