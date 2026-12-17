// THEME10 MATCH TOP FRAGGERS — this match's top 5 by the shared Fragger
// Score, each with their most used weapon (Theme10/fraggers.tsx).
// NOTE: PublicThemeRenderer owns the single socket; matchData is a prop.
import React from 'react';
import Fraggers from '../fraggers';
import type { RoundLike, MatchLike } from '../kit';

interface Props {
  tournament: { primaryColor?: string; secondaryColor?: string };
  round?: RoundLike | null;
  match?: MatchLike | null;
  matchData?: { teams?: any[] } | null;
  matches?: unknown[];
}

const MatchFragrs: React.FC<Props> = ({ tournament, round, match, matchData, matches }) => (
  <Fraggers tournament={tournament} round={round} match={match} matches={matches} pool={matchData ? [matchData] : []} overall={false} />
);

export default MatchFragrs;
