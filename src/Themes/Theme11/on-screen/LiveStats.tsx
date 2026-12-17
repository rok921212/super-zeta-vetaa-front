// Theme11 Live Stats — stats.jpeg: # | TEAMS | STATUS | ELIMS | TOTAL.
// Ranked by previous total + this game's kills. KNOCKOUT key only when the
// round's API is on. The table lives in ../table.tsx (shared with LiveData).
import React from 'react';
import { StatusTable, TableProps } from '../table';

const LiveStats: React.FC<TableProps> = (props) => <StatusTable mode="stats" {...props} />;

export default LiveStats;
