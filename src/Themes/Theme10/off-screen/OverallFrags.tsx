// THEME10 TOP 5 FRAGGERS (overall) — the round's top 5 by the shared Fragger
// Score over every match, each with their most used weapon when the live
// game's weapon feed knows it (Theme10/fraggers.tsx).
// NOTE: PublicThemeRenderer owns the single socket; matchDatas is a prop.
import React from 'react';
import Fraggers from '../fraggers';
import type { RoundLike, MatchLike } from '../kit';

interface Props {
  tournament: { primaryColor?: string; secondaryColor?: string };
  round?: RoundLike | null;
  match?: MatchLike | null;
  matchDatas?: any[];
  matches?: unknown[];
}

const OverallFrags: React.FC<Props> = ({ tournament, round, match, matchDatas, matches }) => (
  <Fraggers tournament={tournament} round={round} match={match} matches={matches} pool={matchDatas || []} overall />
);

export default OverallFrags;
