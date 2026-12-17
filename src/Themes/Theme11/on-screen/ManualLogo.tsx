import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useManualPick, realImage, DEFAULT_LOGO, type ManualLink, type ManualTeam } from '../../../dashboard/manualPick.ts';
import { FONT, GOLD, PURPLE } from '../kit.ts';

// Manual Logo · Link 1 / Link 2 — the team picked by hand in the Manual
// controller tab (dashboard/ManualControl.tsx): a logo box in the tournament's
// theme colour and, beside it, a slanted name box with the team name (the
// reference picture's layout, without its player line). Link 1 follows
// controller 1, link 2 follows controller 2.
//
// Sits at the top-left of the 1920×1080 canvas (crop it in OBS); nothing is
// drawn until a team is picked. A missing / broken logo shows the default.

const BOX = 180; // logo box (square)
const NAME_H = 76;
const NAME_MAX_W = 900;

interface Props {
  link?: ManualLink;
  tournament?: { primaryColor?: string; secondaryColor?: string } | null;
}

/** Black or white, whichever reads better on `bg` (hex colours; else white). */
function textOn(bg: string): string {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(bg.trim());
  if (!m) return '#FFFFFF';
  const h = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1];
  const n = parseInt(h, 16);
  const lin = (c: number) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const L = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return L > 0.4 ? '#0B0B0E' : '#FFFFFF';
}

function preload(url: string): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image();
    const done = () => { clearTimeout(timer); resolve(); };
    // A slow or stuck download never holds the swap back for long.
    const timer = setTimeout(resolve, 1200);
    img.onload = img.onerror = done;
    img.src = url;
  });
}

const sigOf = (t: ManualTeam | null) => (t ? `${t.teamId || ''}|${t.teamName}|${t.teamLogo || ''}` : '');

const ManualLogo: React.FC<Props> = ({ link = 1, tournament }) => {
  const pick = useManualPick()[link]?.logo ?? null;
  const boxBg = tournament?.primaryColor || PURPLE;
  const nameBg = tournament?.secondaryColor || GOLD;
  const nameInk = textOn(nameBg);
  const [shown, setShown] = useState<ManualTeam | null>(pick);

  useEffect(() => {
    let alive = true;
    if (!pick) { setShown(null); return; }
    const url = realImage(pick.teamLogo);
    (url ? preload(url) : Promise.resolve()).then(() => { if (alive) setShown(pick); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sigOf(pick)]);

  const name = (shown?.teamName || shown?.teamTag || '').toUpperCase();
  const fontSize = name.length > 18 ? Math.max(30, Math.round((60 * 18) / name.length)) : 60;

  return (
    <div style={{ width: 1920, height: 1080, position: 'relative', overflow: 'hidden', background: 'transparent' }}>
      <AnimatePresence>
        {shown && (
          <motion.div
            key={sigOf(shown)}
            data-testid="manual-logo"
            initial={{ opacity: 0, x: -60 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -30 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            style={{ position: 'absolute', left: 0, top: 0, height: BOX, display: 'flex', alignItems: 'flex-start' }}
          >
            {/* logo box, in the tournament's theme colour */}
            <div
              style={{
                position: 'relative',
                width: BOX,
                height: BOX,
                flex: '0 0 auto',
                background: boxBg,
                boxShadow: 'inset 0 0 0 3px rgba(255,255,255,0.85)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 2,
              }}
            >
              <img
                src={realImage(shown.teamLogo) || DEFAULT_LOGO}
                alt={shown.teamName}
                onError={(e) => { if (!e.currentTarget.src.endsWith(DEFAULT_LOGO)) e.currentTarget.src = DEFAULT_LOGO; }}
                style={{ width: BOX - 28, height: BOX - 28, objectFit: 'contain' }}
              />
            </div>

            {/* name box */}
            <motion.div
              initial={{ clipPath: 'inset(0 100% 0 0)' }}
              animate={{ clipPath: 'inset(0 0% 0 0)' }}
              transition={{ duration: 0.35, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
              style={{ marginLeft: 0 }}
            >
            <div
              style={{
                height: NAME_H,
                maxWidth: NAME_MAX_W,
                padding: '0 56px 0 28px',
                display: 'flex',
                alignItems: 'center',
                background: nameBg,
                clipPath: 'polygon(0 0, 100% 0, calc(100% - 34px) 100%, 0 100%)',
                color: nameInk,
                fontFamily: FONT,
                fontWeight: 700,
                fontSize,
                letterSpacing: '0.04em',
                lineHeight: 1,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              <span data-testid="manual-logo-name" style={{ paddingTop: 4 }}>{name}</span>
            </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default ManualLogo;
