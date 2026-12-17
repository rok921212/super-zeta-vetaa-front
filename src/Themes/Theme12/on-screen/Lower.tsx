// Theme12 Lower third: the PMGC-style bottom-left bug (ref 02_hud_full.jpg).
//
//    [ tournament logo ]
//    ┌───────────────────────┐
//    │ GRAND FINALS          │  ← red block, round name (+ day)
//    ├───────────────────────┤
//    │ MATCH 1/18            │  ← white pill
//    └───────────────────────┘
//
// PublicThemeRenderer passes tournament / round / match / totalMatches.
// The reference's sponsor slot is left out on purpose (no sponsors copied).
import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import { FONT_HEAD, WHITE, INK, palette, mix } from '../kit';

interface Tournament { _id?: string; tournamentName?: string; torLogo?: string; primaryColor?: string; secondaryColor?: string }
interface Round { _id?: string; roundName?: string; day?: string }
interface Match { _id?: string; matchName?: string; matchNo?: number; _matchNo?: number; map?: string }

interface LowerProps {
  tournament: Tournament;
  round?: Round | null;
  match?: Match | null;
  totalMatches?: number;
}

const ease = [0.16, 1, 0.3, 1] as const;

const Lower: React.FC<LowerProps> = ({ tournament, round, match, totalMatches }) => {
  const pal = useMemo(() => palette(tournament), [tournament]);
  const roundName = String(round?.roundName || tournament?.tournamentName || '').toUpperCase();
  const day = round?.day ? String(round.day).toUpperCase() : '';
  const no = match?.matchNo ?? match?._matchNo;
  const matchText = no != null ? `MATCH ${no}${totalMatches ? `/${totalMatches}` : ''}` : String(match?.matchName || '').toUpperCase();

  return (
    <div style={{ width: 1920, height: 1080, position: 'relative' }}>
      <div style={{ position: 'absolute', left: 0, bottom: 34 }}>
        {tournament?.torLogo && (
          <motion.img
            src={tournament.torLogo}
            alt=""
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease, delay: 0.35 }}
            style={{ display: 'block', height: 58, maxWidth: 220, objectFit: 'contain', marginLeft: 22, marginBottom: 10, filter: 'drop-shadow(0 3px 8px rgba(0,0,0,.5))' }}
          />
        )}
        <motion.div
          initial={{ clipPath: 'inset(0 100% 0 0)' }}
          animate={{ clipPath: 'inset(0 0% 0 0)' }}
          transition={{ duration: 0.6, ease }}
          style={{ display: 'flex', flexDirection: 'column', boxShadow: '0 10px 26px rgba(0,0,0,.45)' }}
        >
          <div style={{ padding: '8px 22px 6px', background: `linear-gradient(90deg, ${pal.gold} 0%, ${mix(pal.gold, '#000000', 0.25)} 100%)`, display: 'flex', alignItems: 'baseline', gap: 10 }}>
            <span style={{ fontFamily: FONT_HEAD, fontWeight: 800, fontSize: 40, lineHeight: 1, color: WHITE, letterSpacing: '0.01em', whiteSpace: 'nowrap' }}>{roundName}</span>
            {day && <span style={{ fontFamily: FONT_HEAD, fontWeight: 700, fontSize: 24, lineHeight: 1, color: 'rgba(255,255,255,.85)', whiteSpace: 'nowrap' }}>{day}</span>}
          </div>
          {matchText && (
            <div style={{ padding: '5px 22px 4px', background: WHITE, alignSelf: 'stretch' }}>
              <span style={{ fontFamily: FONT_HEAD, fontWeight: 800, fontSize: 26, lineHeight: 1, color: INK, letterSpacing: '0.04em', whiteSpace: 'nowrap' }}>{matchText}</span>
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
};

export default Lower;
