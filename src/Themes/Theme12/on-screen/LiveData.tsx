// Theme12 Live Data — the PMGC-style team list (../table.tsx) for THIS MATCH
// ONLY: # | TEAMS | STATUS | ELIMS, ranked by match kills. See ../table.tsx.
import React from 'react';
import { StatusTable, TableProps } from '../table';

const LiveData: React.FC<TableProps> = (props) => <StatusTable mode="data" {...props} />;

export default LiveData;
