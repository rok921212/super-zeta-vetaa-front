import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useManualPick, realImage, DEFAULT_PHOTO, type ManualLink, type ManualPhoto as Pick } from '../../../dashboard/manualPick.ts';

// Manual Photo · Link 1 / Link 2 — the player picked by hand in the Manual
// controller tab (dashboard/ManualControl.tsx). Same idea as the desktop app's
// ObservingPlayer, but chosen by the operator instead of the game's camera.
// The two links are independent: each follows its own controller.
//
// The card sits at the top-left of the 1920×1080 canvas (crop it in OBS);
// nothing is drawn until something is picked. A missing / broken photo shows
// the default character.

const CARD_W = 600;
const CARD_H = 640;

interface Props {
  link?: ManualLink;
  tournament?: { primaryColor?: string; secondaryColor?: string } | null;
}

/** Resolves once the image is decoded (or failed), so the swap never flashes. */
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

const sigOf = (p: Pick | null) => (p ? `${p.uId || p.playerName}|${p.picUrl || ''}` : '');

const ManualPhoto: React.FC<Props> = ({ link = 1 }) => {
  const pick = useManualPick()[link]?.photo ?? null;
  // What is on screen: changes only after the next photo has loaded.
  const [shown, setShown] = useState<Pick | null>(pick);

  useEffect(() => {
    let alive = true;
    if (!pick) { setShown(null); return; }
    const url = realImage(pick.picUrl);
    (url ? preload(url) : Promise.resolve()).then(() => { if (alive) setShown(pick); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sigOf(pick)]);

  const src = realImage(shown?.picUrl) || DEFAULT_PHOTO;

  return (
    <div style={{ width: 1920, height: 1080, position: 'relative', overflow: 'hidden', background: 'transparent' }}>
      <AnimatePresence>
        {shown && (
          <motion.div
            key={sigOf(shown)}
            data-testid="manual-photo"
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -24 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              width: CARD_W,
              height: CARD_H,
              overflow: 'hidden',
              background: 'transparent',
            }}
          >
            <img
              src={src}
              alt={shown.playerName}
              onError={(e) => { if (!e.currentTarget.src.endsWith(DEFAULT_PHOTO)) e.currentTarget.src = DEFAULT_PHOTO; }}
              style={{ position: 'absolute', left: 0, bottom: 0, width: '100%', height: '100%', objectFit: 'contain', objectPosition: '50% 100%' }}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default ManualPhoto;
