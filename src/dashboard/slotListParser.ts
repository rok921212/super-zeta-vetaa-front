// "Smart paste" for group slot lists: turns whatever a tournament admin pastes
// (WhatsApp/Discord slot lists, numbered lists, spreadsheet columns, CSV) into
// clean `slot,team_name,team_tag` rows. Runs entirely in the browser — no AI
// service, no server work — plus a fuzzy scorer that picks the right existing
// team for each row.

import Papa from 'papaparse';
import { nameSimilarity, normalizeName } from './screenshotScan/util';
import { flagCodesFromEmoji, countryCodeFromName } from '../utils/countryFlags';

export interface SlotListRow {
  slot: number | null;
  teamName: string;
  teamTag: string;
  /** No tag in the paste — this one was made from the name's initials. */
  tagGuessed: boolean;
  /** Country flag code ("np") from a flag emoji or a country name in the line. */
  flag: string | null;
  line: number;
}

export interface SlotListResult {
  rows: SlotListRow[];
  /** `slot,team_name,team_tag[,flag]` (no `slot` column when no line had one; `flag` only when a line had one). */
  csv: string;
  /** e.g. "Group A" when the paste had such a heading. */
  groupName: string | null;
  warnings: string[];
}

// Built with RegExp() so the es5 TS target accepts the `u` flag.
const PICTO_RE = new RegExp('[\\p{Extended_Pictographic}\\u{1F1E6}-\\u{1F1FF}]', 'gu');
const NON_WORD_RE = new RegExp('[^\\p{L}\\p{N}]', 'gu');
const KEYCAP_RE = new RegExp('(\\d)\\uFE0F?\\u20E3', 'g');
const INVISIBLE_RE = new RegExp('[\\u200B-\\u200D\\u2060\\uFEFF\\uFE0F]', 'g');
const FANCY_DIGITS: Record<string, string> = { '🔟': '10' };

const EDGE_JUNK_RE = /^[\s•·*>~_=+»›◆◇■□▪▫●○★☆✦✧✪✫✬✭✮✯✰❖✓✔-]+|[\s•·*~_=+«‹◆◇■□▪▫●○★☆✦✧✪✫✬✭✮✯✰❖-]+$/g;
const EMPTY_SLOT_RE = /^(?:tbd|tba|empty|open|reserved|vacant|available|n\/?a|-+|\.+|_+|x+|\?+)$/i;
const HEADER_CELL_RE = /^(?:slot(?:\s*no\.?)?|s\.?\s*no\.?|no\.?|#|team[\s_]*(?:name)?|name|team[\s_]*tag|tag|clan[\s_]*tag)$/i;
const HEADING_RE = /^(?:slot\s*list|slots|group\s*[a-z0-9]{1,3}|day\s*\d+|week\s*\d+|round\s*\d*|match(?:es)?\s*\d*|lobby\s*\d*|room\s*(?:id|pass)?|id|pass(?:word)?|time|date|map|maps|semi[\s-]*finals?|finals?|grand\s*finals?|qualifiers?|scrims?|tournament|registered\s*teams|teams|team\s*list)\b/i;
const GROUP_NAME_RE = /\b(group\s*[a-z0-9]{1,3})\b/i;

// Slot at the start: "1.", "01)", "#1", "Slot 1 -", "S1:", "No 1", "[1]", "1 " …
const SLOT_STRONG_RE = /^(?:slot\s*(?:no\.?\s*)?|s(?=\d)|#|no\.?\s*|\[|\()\s*(\d{1,3})\s*[\])]?\s*[.):\-–—|,;:\]]*\s*(.*)$/i;
const SLOT_SEP_RE = /^(\d{1,3})\s*[.):\-–—|,;:\]]+\s*(.*)$/;
const SLOT_SPACE_RE = /^(\d{1,3})\s+(.+)$/;

const BRACKET_RE = /[[({【「]\s*([^\])}】」]{1,16}?)\s*[\])}】」]/;
const SEPARATOR_RE = /\s*\t\s*|\s*[|,;]\s*|\s+[-–—:]\s+|\s{2,}|\s*[-–—]\s*(?=[^\s-–—]{1,8}$)/;
const TAG_WORD_RE = /^[A-Z0-9][A-Z0-9._'!xX]{1,7}$/;

const isUpperWord = (w: string) => /[A-Z]/.test(w) && w === w.toUpperCase();
const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** Initials of a team name ("Team Soul Esports" → "TSE"), 2-5 chars. */
export function guessTag(name: string): string {
  const words = name.split(/\s+/).map(w => w.replace(NON_WORD_RE, '')).filter(Boolean);
  if (!words.length) return 'TEAM';
  if (words.length === 1) return words[0].slice(0, 4).toUpperCase();
  return words.map(w => w[0]).join('').slice(0, 5).toUpperCase();
}

function cleanLine(raw: string): string {
  let s = raw.replace(INVISIBLE_RE, '');
  for (const [k, v] of Object.entries(FANCY_DIGITS)) s = s.split(k).join(v);
  s = s.replace(KEYCAP_RE, '$1').replace(PICTO_RE, ' ');
  s = s.replace(/\*\*|__|~~|`/g, ''); // markdown bold/italics from Discord
  return s.replace(/\s+$/g, '').replace(EDGE_JUNK_RE, '').trim();
}

interface SlotSplit { slot: number | null; rest: string; strength: 'strong' | 'space' | 'none' }

// "Team Name (Nepal) [TAG]", "Team | TAG | Nepal", "Team, TAG, Flag: Nepal" —
// a country written as its own bracket or cell. A country word inside the
// name itself ("ROYAL NEPAL") is left alone: that's the team's name.
const COUNTRY_BRACKET_RE = /\s*[[({【「]\s*([^\])}】」]{2,40}?)\s*[\])}】」]\s*/g;
const COUNTRY_CELL_SPLIT_RE = /(\s*\t\s*|\s*[|,;]\s*|\s+[-–—]\s+)/;

function takeCountry(text: string): { rest: string; flag: string | null } {
  let flag: string | null = null;
  // A lone "(UAE)" / "[KSA]" is more likely the team's tag than its country.
  const brackets = (text.match(COUNTRY_BRACKET_RE) || []).length;
  let rest = text.replace(COUNTRY_BRACKET_RE, (whole: string, inner: string) => {
    if (brackets < 2 && inner.trim().length <= 4) return whole;
    const code = flag ? null : countryCodeFromName(inner);
    if (!code) return whole;
    flag = code;
    return ' ';
  }).replace(/\s+/g, ' ').trim();
  if (!flag) {
    const parts = rest.split(COUNTRY_CELL_SPLIT_RE);
    // parts = [cell, sep, cell, sep, cell…]; never the first cell (the name).
    for (let i = parts.length - 1; i >= 2; i -= 2) {
      const code = countryCodeFromName(parts[i]);
      if (code) {
        flag = code;
        parts.splice(i - 1, 2);
        rest = parts.join('').trim();
        break;
      }
    }
  }
  return { rest, flag };
}

function splitSlot(line: string): SlotSplit {
  let m = line.match(SLOT_STRONG_RE);
  if (m) return { slot: parseInt(m[1], 10), rest: m[2].trim(), strength: 'strong' };
  m = line.match(SLOT_SEP_RE);
  if (m) return { slot: parseInt(m[1], 10), rest: m[2].trim(), strength: 'strong' };
  m = line.match(SLOT_SPACE_RE);
  if (m) return { slot: parseInt(m[1], 10), rest: m[2].trim(), strength: 'space' };
  return { slot: null, rest: line, strength: 'none' };
}

/** Splits "name + tag" text in whatever shape it came. */
export function splitNameTag(text: string): { teamName: string; teamTag: string } {
  const t = text.replace(EDGE_JUNK_RE, '').trim();
  if (!t) return { teamName: '', teamTag: '' };

  // Quoted CSV cells — let Papa do it properly.
  if (t.includes('"')) {
    const cells = (Papa.parse<string[]>(t, { skipEmptyLines: true }).data[0] || []).map(c => c.trim()).filter(Boolean);
    if (cells.length >= 2) return pickNameTag(cells);
  }

  // [TAG] / (TAG) anywhere — "Team Soul [SOUL]", "[SOUL] Team Soul".
  const b = t.match(BRACKET_RE);
  if (b) {
    const name = (t.slice(0, b.index) + ' ' + t.slice((b.index || 0) + b[0].length)).replace(/\s*[-–—|:,]\s*$/, '').replace(/^\s*[-–—|:,]\s*/, '').replace(/\s+/g, ' ').trim();
    const inner = b[1].trim();
    if (name && inner && !/\s{2,}/.test(inner)) {
      // "(India)" or "(Sub)" style notes are long words; a tag is short.
      if (inner.length <= 10) return { teamName: name, teamTag: inner };
    }
  }

  // Explicit separators: tab, | , ; " - " " : " 2+ spaces, "Name-TAG".
  const parts = t.split(SEPARATOR_RE).map(p => p.trim()).filter(Boolean);
  if (parts.length >= 2) return pickNameTag(parts);

  // One chunk: a trailing/leading CAPS tag next to a mixed-case name.
  const words = t.split(/\s+/);
  if (words.length >= 2) {
    const last = words[words.length - 1];
    const others = words.slice(0, -1);
    if (TAG_WORD_RE.test(last) && last.length <= 6 && !others.every(isUpperWord)) {
      return { teamName: others.join(' '), teamTag: last };
    }
    const first = words[0];
    const rest = words.slice(1);
    if (TAG_WORD_RE.test(first) && first.length <= 5 && !rest.every(isUpperWord)) {
      return { teamName: rest.join(' '), teamTag: first };
    }
  }
  return { teamName: t, teamTag: '' };
}

function pickNameTag(parts: string[]): { teamName: string; teamTag: string } {
  if (parts.length === 1) return { teamName: parts[0], teamTag: '' };
  // The tag is the short, space-free cell; prefer the last one (name, tag is
  // the usual order), else the first ("TAG - Team name").
  const isTagish = (p: string) => !/\s/.test(p) && p.length <= 10;
  const last = parts[parts.length - 1];
  const first = parts[0];
  if (isTagish(last) && (!isTagish(first) || last.length <= first.length || parts.length > 2)) {
    return { teamName: parts.slice(0, -1).join(' '), teamTag: last };
  }
  if (isTagish(first)) return { teamName: parts.slice(1).join(' '), teamTag: first };
  if (last.length <= 12) return { teamName: parts.slice(0, -1).join(' '), teamTag: last };
  return { teamName: parts.join(' '), teamTag: '' };
}

export function parseSlotList(text: string): SlotListResult {
  const warnings: string[] = [];
  let groupName: string | null = null;
  const lines = text.split(/\r?\n/);

  interface Pending extends SlotSplit { line: number; cleaned: string; flag: string | null }
  const pending: Pending[] = [];

  lines.forEach((raw, i) => {
    const cleaned = cleanLine(raw);
    if (!cleaned) return;
    const emojiFlag = flagCodesFromEmoji(raw)[0] || null;
    // Header row of a CSV/spreadsheet paste.
    const cells = cleaned.split(/\s*[,\t;|]\s*/).filter(Boolean);
    if (cells.length >= 2 && cells.every(c => HEADER_CELL_RE.test(c))) return;
    const s = splitSlot(cleaned);
    if (s.strength === 'none' || !s.rest) {
      const isHeading = HEADING_RE.test(cleaned) || /[:：]$/.test(cleaned);
      if (isHeading) {
        const g = cleaned.match(GROUP_NAME_RE);
        if (g && !groupName) groupName = g[1].replace(/\s+/g, ' ').replace(/^group/i, 'Group').replace(/(\s)([a-z])$/, (_m, sp, c) => sp + c.toUpperCase());
        return;
      }
    }
    if (s.slot != null && !s.rest) { warnings.push(`Line ${i + 1}: slot ${s.slot} is empty, skipped`); return; }
    if (s.slot != null && EMPTY_SLOT_RE.test(s.rest)) { warnings.push(`Line ${i + 1}: slot ${s.slot} is ${s.rest}, skipped`); return; }
    pending.push({ ...s, line: i + 1, cleaned, flag: emojiFlag });
  });

  // "4 MAN ESPORTS" — a digit then a space only counts as a slot when the
  // list is numbered; in an un-numbered list it's part of the name.
  const numbered = pending.filter(p => p.strength !== 'none').length >= Math.ceil(pending.length / 2);

  const rows: SlotListRow[] = [];
  const seenSlots = new Set<number>();
  for (const p of pending) {
    let slot = p.slot;
    let rest = p.rest;
    if (p.strength === 'space' && !numbered) { slot = null; rest = p.cleaned; }
    if (slot != null && slot < 1) slot = null;
    const country = takeCountry(rest);
    const { teamName: rawName, teamTag } = splitNameTag(country.rest);
    // "GALAXY ESPORTS.🇵🇰" — the dot was only there to sit before the emoji.
    const teamName = rawName.replace(/[.\s]+$/, '');
    if (!teamName && !teamTag) continue;
    const name = teamName || teamTag;
    const flag = p.flag || country.flag;
    const tagGuessed = !teamTag;
    if (slot != null && seenSlots.has(slot)) warnings.push(`Line ${p.line}: slot ${slot} used twice — the second gets the next free slot`);
    if (slot != null) seenSlots.add(slot);
    rows.push({ slot, teamName: name, teamTag: teamTag || guessTag(name), tagGuessed, flag, line: p.line });
  }

  const guessed = rows.filter(r => r.tagGuessed).length;
  if (guessed) warnings.push(`${guessed} line${guessed === 1 ? '' : 's'} had no tag — made one from the name (the matched team's real tag is used)`);

  const withSlots = rows.some(r => r.slot != null);
  const withFlags = rows.some(r => r.flag);
  const header = [...(withSlots ? ['slot'] : []), 'team_name', 'team_tag', ...(withFlags ? ['flag'] : [])];
  const csv = [
    header.join(','),
    ...rows.map(r => [
      ...(withSlots ? [r.slot ?? ''] : []), r.teamName, r.teamTag, ...(withFlags ? [r.flag ?? ''] : []),
    ].map(v => csvCell(String(v))).join(',')),
  ].join('\n');

  return { rows, csv, groupName, warnings };
}

/** True when the text is already CSV/TSV the plain parser reads row-for-row. */
export function looksLikeCsv(text: string): boolean {
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (!lines.length) return false;
  // "1. Team Soul, SOUL" has a comma but its first cell carries the slot
  // number glued to the name — the plain CSV reader would get that wrong.
  const cleanFirstCell = (l: string) => {
    const first = l.split(/[,\t]/)[0].trim().replace(/^"|"$/g, '');
    return /^\d+$/.test(first) || !/^(?:#|slot\b|s\d|\d+\s*[.):\-–—]|\d+\s+\S)/i.test(first);
  };
  const delimited = lines.filter(l => /[,\t]/.test(l) && cleanFirstCell(l)).length;
  return delimited >= Math.max(1, Math.ceil(lines.length * 0.8));
}

// ── Fuzzy team matching ─────────────────────────────────────────────────────

const GENERIC_WORDS = new Set(['team', 'esports', 'esport', 'gaming', 'gamings', 'official', 'clan', 'squad', 'the', 'gg', 'org']);

/** Name without filler words ("Team Soul Esports" → "soul"). */
function coreName(name: string): string {
  return name.split(/\s+/).filter(w => !GENERIC_WORDS.has(w.toLowerCase())).join(' ') || name;
}

/**
 * 0..1 — how sure we are that `team` is the team the row names. Exact tag +
 * close name ≈ 1; exact tag alone 0.86 (tags are shared, so the margin rule
 * decides); otherwise the best of full-name and core-name similarity.
 */
export function teamMatchScore(
  row: { teamName: string; teamTag: string; tagGuessed?: boolean },
  team: { teamFullName?: string; teamTag?: string }
): number {
  const name = row.teamName || '';
  const full = team.teamFullName || '';
  const nameSim = Math.max(nameSimilarity(name, full), nameSimilarity(coreName(name), coreName(full)));
  const containsBonus = (() => {
    const a = normalizeName(name), b = normalizeName(full);
    if (!a || !b || a.length < 4 || b.length < 4) return 0;
    return a.includes(b) || b.includes(a) ? 0.85 : 0;
  })();
  if (row.tagGuessed) return Math.max(nameSim, containsBonus);
  const tagA = normalizeName(row.teamTag || ''), tagB = normalizeName(team.teamTag || '');
  const tagExact = !!tagA && tagA === tagB;
  const tagSim = tagA && tagB ? nameSimilarity(tagA, tagB) : 0;
  if (tagExact) return Math.max(0.86, 0.6 + 0.4 * Math.max(nameSim, containsBonus));
  return Math.max(nameSim, containsBonus, tagSim * 0.6 + nameSim * 0.4);
}

export const AUTO_MARK_SCORE = 0.82;
export const AUTO_MARK_MARGIN = 0.08;

/** The candidate to tick automatically, or null when it isn't clear-cut. */
export function pickAutoMatch(scored: { id: string; score: number }[]): string | null {
  if (!scored.length) return null;
  const [best, second] = [...scored].sort((a, b) => b.score - a.score);
  if (scored.length === 1) return best.score >= 0.5 ? best.id : null;
  if (best.score >= AUTO_MARK_SCORE && best.score - (second?.score ?? 0) >= AUTO_MARK_MARGIN) return best.id;
  return null;
}

/** A looser search key for a row the exact search missed (typos, extra words). */
export function fallbackQuery(row: { teamName: string; teamTag: string; tagGuessed?: boolean }): { teamName: string; teamTag: string } {
  const words = coreName(row.teamName).split(/\s+/).map(w => normalizeName(w)).filter(w => w.length >= 3);
  const longest = words.sort((a, b) => b.length - a.length)[0] || normalizeName(row.teamName).slice(0, 4);
  const key = longest.slice(0, Math.max(3, Math.min(5, longest.length - 1)));
  return { teamName: key, teamTag: row.tagGuessed ? key : normalizeName(row.teamTag) || key };
}
