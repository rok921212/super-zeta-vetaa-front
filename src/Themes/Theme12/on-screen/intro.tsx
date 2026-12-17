// THEME12 INTRO: the map-name stinger (PMGC style, ref 14_map_name_stinger.jpg).
// Transparent, over the opening drone shot: the map name in huge condensed
// caps, letters rising one by one, an accent bar wiping under it, then the
// context pill (round · day │ match). Holds, then wipes out.
import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FONT_HEAD, WHITE, palette, previewBtn, hexA } from '../kit';
import { ContextPill, EASE } from '../screen';

interface Props {
  tournament: { primaryColor?: string; secondaryColor?: string; torLogo?: string };
  round?: any;
  match?: { _id?: string; map?: string; matchNo?: number; _matchNo?: number } | null;
  matchData?: unknown;
}

const HOLD_MS = 6500;

const Intro: React.FC<Props> = ({ tournament, round, match }) => {
  const pal = useMemo(() => palette(tournament), [tournament]);
  const [run, setRun] = useState(0);
  const [shown, setShown] = useState(true);
  const mapName = String(match?.map || 'ERANGEL').toUpperCase();

  useEffect(() => {
    setShown(true);
    const t = setTimeout(() => setShown(false), HOLD_MS);
    return () => clearTimeout(t);
  }, [run, match?._id]);

  return (
    <div style={{ width: 1920, height: 1080, position: 'relative', overflow: 'visible' }}>
      <AnimatePresence>
        {shown && (
          <motion.div
            key={`intro-${run}-${match?._id ?? ''}`}
            exit={{ clipPath: 'inset(0 0 0 100%)' }}
            transition={{ duration: 0.5, ease: EASE }}
            style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.8 }}
              style={{ position: 'absolute', inset: 0, background: `radial-gradient(ellipse 60% 40% at 50% 52%, ${hexA('#000000', 0.45)} 0%, ${hexA('#000000', 0)} 70%)` }}
            />
            {tournament?.torLogo && (
              <motion.img
                src={tournament.torLogo}
                alt=""
                initial={{ opacity: 0, y: -16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, ease: EASE, delay: 0.2 }}
                style={{ height: 90, maxWidth: 320, objectFit: 'contain', marginBottom: 18, position: 'relative' }}
              />
            )}
            <div style={{ display: 'flex', overflow: 'hidden', position: 'relative', padding: '0 20px' }}>
              {mapName.split('').map((ch, i) => (
                <motion.span
                  key={i}
                  initial={{ y: '105%' }}
                  animate={{ y: '0%' }}
                  transition={{ duration: 0.6, ease: EASE, delay: 0.35 + i * 0.06 }}
                  style={{ display: 'inline-block', whiteSpace: 'pre', fontFamily: FONT_HEAD, fontWeight: 800, fontSize: 260, lineHeight: 0.92, letterSpacing: '0.04em', color: WHITE, textShadow: '0 10px 40px rgba(0,0,0,.45)' }}
                >
                  {ch}
                </motion.span>
              ))}
            </div>
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.7, ease: EASE, delay: 0.9 }}
              style={{ width: 620, height: 8, background: pal.gold, transformOrigin: 'left', position: 'relative', marginTop: 8 }}
            />
            <div style={{ marginTop: 22, position: 'relative' }}>
              <ContextPill round={round} match={match} pal={pal} size={34} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <button type="button" onClick={() => setRun((r) => r + 1)} style={previewBtn(1940, 20)}>▶ PREVIEW INTRO</button>
    </div>
  );
};

export default Intro;
