// Theme11 Live Data — same table as Live Stats (stats.jpeg) but THIS MATCH
// ONLY: # | TEAMS | STATUS | ELIMS, ranked by match kills. See ../table.tsx.
import React from 'react';
import { StatusTable, TableProps } from '../table';

const LiveData: React.FC<TableProps> = (props) => <StatusTable mode="data" {...props} />;

export default LiveData;
