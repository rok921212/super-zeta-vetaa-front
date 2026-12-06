// Country flag data shared by the flag picker (components/FlagPicker.tsx) and
// the slot-list smart paste (dashboard/slotListParser.ts): every flagcdn.com
// code, the names people use, and readers that turn a flag emoji ("🇳🇵") or
// a country name ("Nepal") into a code ("np").
//
// Country names come from the browser (Intl.DisplayNames), so the list is a
// short string of codes rather than a 250-row table.

const CODES = (
  'ad ae af ag ai al am ao aq ar as at au aw ax az ba bb bd be bf bg bh bi bj bl bm bn bo bq br bs bt bv bw by bz ' +
  'ca cc cd cf cg ch ci ck cl cm cn co cr cu cv cw cx cy cz de dj dk dm do dz ec ee eg eh er es et fi fj fk fm fo fr ' +
  'ga gb gd ge gf gg gh gi gl gm gn gp gq gr gs gt gu gw gy hk hm hn hr ht hu id ie il im in io iq ir is it je jm jo jp ' +
  'ke kg kh ki km kn kp kr kw ky kz la lb lc li lk lr ls lt lu lv ly ma mc md me mf mg mh mk ml mm mn mo mp mq mr ms mt mu mv mw mx my mz ' +
  'na nc ne nf ng ni nl no np nr nu nz om pa pe pf pg ph pk pl pm pn pr ps pt pw py qa re ro rs ru rw ' +
  'sa sb sc sd se sg sh si sj sk sl sm sn so sr ss st sv sx sy sz tc td tf tg th tj tk tl tm tn to tr tt tv tw tz ' +
  'ua ug um us uy uz va vc ve vg vi vn vu wf ws xk ye yt za zm zw'
).split(' ');

/** Flags flagcdn has that are not ISO countries (no browser name for them). */
const EXTRA: Record<string, string> = {
  'gb-eng': 'England', 'gb-sct': 'Scotland', 'gb-wls': 'Wales', 'gb-nir': 'Northern Ireland',
  eu: 'European Union', un: 'United Nations', xk: 'Kosovo',
};

/** Other names people search by / write in slot lists. */
const ALIASES: Record<string, string[]> = {
  us: ['usa', 'america', 'united states'], gb: ['uk', 'britain', 'great britain'], ae: ['uae', 'emirates', 'dubai'],
  kr: ['korea', 'south korea'], kp: ['north korea', 'dprk'], ru: ['russia'], cn: ['china', 'prc'], tw: ['taiwan'],
  vn: ['vietnam', 'viet nam'], tr: ['turkey', 'turkiye'], cz: ['czech republic', 'czechia'], nl: ['holland', 'netherlands'],
  ci: ['ivory coast'], mm: ['burma', 'myanmar'], sa: ['ksa', 'saudi', 'saudi arabia'], ps: ['palestine'], ir: ['iran'], la: ['laos'],
  sy: ['syria'], mk: ['macedonia'], sz: ['swaziland', 'eswatini'], cv: ['cape verde'], bo: ['bolivia'],
  ve: ['venezuela'], md: ['moldova'], tz: ['tanzania'], cd: ['drc', 'congo kinshasa'], cg: ['congo brazzaville'],
  va: ['vatican', 'holy see'], ph: ['philippines'], bd: ['bangladesh'], np: ['nepal'], pk: ['pakistan'], in: ['india', 'bharat'],
  'gb-eng': ['england'],
};

export interface FlagEntry { code: string; name: string; search: string }

let cached: FlagEntry[] | null = null;
export function flagList(): FlagEntry[] {
  if (cached) return cached;
  let names: Intl.DisplayNames | null = null;
  try { names = new Intl.DisplayNames(['en'], { type: 'region' }); } catch { /* very old browser: codes only */ }
  const all = [...CODES, ...Object.keys(EXTRA).filter((c) => !CODES.includes(c))].map((code) => {
    let name = EXTRA[code] || '';
    if (!name) { try { name = names?.of(code.toUpperCase()) || ''; } catch { /* unknown code */ } }
    name = name || code.toUpperCase();
    return { code, name, search: `${name} ${code} ${(ALIASES[code] || []).join(' ')}`.toLowerCase() };
  });
  cached = all.sort((a, b) => a.name.localeCompare(b.name));
  return cached;
}

const isKnownCode = (code: string) => CODES.includes(code) || code in EXTRA;

// ── Flag emoji ──────────────────────────────────────────────────────────────

// Two regional-indicator letters ("🇳🇵"), or the black flag + tag letters
// used for England / Scotland / Wales ("🏴󠁧󠁢󠁥󠁮󠁧󠁿").
const FLAG_EMOJI_RE = new RegExp('([\\u{1F1E6}-\\u{1F1FF}]{2})|\\u{1F3F4}([\\u{E0061}-\\u{E007A}]{2,6})\\u{E007F}', 'gu');
const SUBDIVISIONS: Record<string, string> = { gbeng: 'gb-eng', gbsct: 'gb-sct', gbwls: 'gb-wls', gbnir: 'gb-nir' };

/** Every flag emoji in the text, as flagcdn codes, in order ("🇳🇵 vs 🇵🇰" → ["np", "pk"]). */
export function flagCodesFromEmoji(text: string): string[] {
  const out: string[] = [];
  FLAG_EMOJI_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = FLAG_EMOJI_RE.exec(text))) {
    let code = '';
    if (m[1]) {
      code = Array.from(m[1]).map((ch) => String.fromCharCode(ch.codePointAt(0)! - 0x1f1e6 + 97)).join('');
    } else if (m[2]) {
      code = SUBDIVISIONS[Array.from(m[2]).map((ch) => String.fromCharCode(ch.codePointAt(0)! - 0xe0000)).join('')] || '';
    }
    if (code && isKnownCode(code)) out.push(code);
  }
  return out;
}

// ── Country names ───────────────────────────────────────────────────────────

const normName = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/&/g, ' and ').replace(/[^a-z]+/g, ' ').trim();

let byName: Map<string, string> | null = null;
function nameIndex(): Map<string, string> {
  if (byName) return byName;
  byName = new Map();
  for (const f of flagList()) {
    const n = normName(f.name);
    if (n && !byName.has(n)) byName.set(n, f.code);
  }
  for (const [code, list] of Object.entries(ALIASES)) for (const a of list) byName.set(normName(a), code);
  return byName;
}

/**
 * A whole piece of text that is a country name ("Nepal", "NEPAL", "UAE",
 * "South Korea") → its code; anything else → null. Two-letter codes are
 * accepted only with `allowCode` (a bare "IN" or "GE" is usually a team tag).
 */
export function countryCodeFromName(text: string, allowCode = false): string | null {
  const n = normName(text.replace(/^\s*(?:flag|country|nation|region)\s*[:\-–—=]?\s*/i, ''));
  if (!n) return null;
  const hit = nameIndex().get(n);
  if (hit) return hit;
  if (allowCode) {
    const c = text.trim().toLowerCase();
    if (isKnownCode(c)) return c;
  }
  return null;
}

/** A CSV "flag" cell: a code ("np"), a flag emoji, or a country name. */
export function flagCodeFromCell(cell: string): string | null {
  const t = (cell || '').trim();
  if (!t) return null;
  return flagCodesFromEmoji(t)[0] || countryCodeFromName(t, true);
}
