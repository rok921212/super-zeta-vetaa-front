// Side-effect module so index.js can install the gate before any other import evaluates.
import { installVisibilityGate } from './visibilityGate.ts';

installVisibilityGate();
