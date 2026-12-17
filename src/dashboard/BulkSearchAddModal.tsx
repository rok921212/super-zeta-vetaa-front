// Teams page "Bulk search & add".
//  1. Paste a CSV or a slot list (team name + tag; no logos or flags needed).
//  2. Strict search (POST /teams/bulk-search, strict: true): a row finds a team
//     only when the WHOLE name or the WHOLE tag is the same text — case and
//     spacing aside (utils/teamStrictMatch.js on the server). A tag the parser
//     made up from initials is never searched.
//  3. Rows with no team are added in one go (POST /teams/bulk-import, create).
//  4. Every found/added team can then be renamed (name + tag) and given a logo
//     and a flag, one row at a time (PUT /teams/:id).

import React, { useCallback, useMemo, useRef, useState, type ChangeEvent } from 'react';
import Papa from 'papaparse';
import { FaCheck, FaFlag, FaImage, FaPlus, FaSearch, FaTimes, FaUsers } from 'react-icons/fa';
import api from '../login/api.tsx';
import { uploadToCloudinary } from '../utils/cloudinaryUpload.tsx';
import ImageStudio from './imageStudio/ImageStudio';
import FlagPicker, { countryFlagUrl } from '../components/FlagPicker';
import type { ImageKind } from '../utils/imagePrep';
import { parseSlotList, looksLikeCsv, guessTag } from './slotListParser';
import { flagCodeFromCell } from '../utils/countryFlags';

const MAX_ROWS = 1000; // the server's cap for one search

type MatchedBy = 'both' | 'name' | 'tag';
export interface BulkTeam {
  _id: string;
  teamFullName: string;
  teamTag: string;
  logo?: string;
  teamFlag?: string;
  playersCount?: number;
  matchedBy?: MatchedBy;
}

interface PastedRow {
  line: number;
  slot: number | null;
  teamName: string;
  teamTag: string;
  tagGuessed: boolean;
  flag: string | null;
}

interface Row extends PastedRow {
  key: number;
  matches: BulkTeam[];
  /** A matched team's _id, 'new', or '' (several matches: the user picks). */
  choice: string;
  name: string;
  tag: string;
  /** The team this row now stands for (picked match, or the one added). */
  team: BulkTeam | null;
  added: boolean;
  busy: '' | 'save' | 'logo' | 'flag';
  error: string | null;
  saved: boolean;
}

const HEADER_NAME_RE = /^(?:team[\s_]*name|team|name)$/i;
const HEADER_TAG_RE = /^(?:team[\s_]*tag|tag|clan[\s_]*tag)$/i;
const HEADER_SLOT_RE = /^(?:slot(?:\s*no\.?)?|s\.?\s*no\.?|no\.?|#)$/i;
const HEADER_FLAG_RE = /^(?:flag|country|team[\s_]*flag(?:[\s_]*url)?)$/i;

/** Plain CSV read cell by cell (no guessing); anything else goes through the slot-list parser. */
function parsePaste(text: string): PastedRow[] {
  if (!text.trim()) return [];
  if (!looksLikeCsv(text)) {
    return parseSlotList(text).rows.map(r => ({ line: r.line, slot: r.slot, teamName: r.teamName, teamTag: r.teamTag, tagGuessed: r.tagGuessed, flag: r.flag }));
  }
  const data = Papa.parse<string[]>(text.trim(), { skipEmptyLines: true }).data.map(r => r.map(c => (c || '').trim()));
  if (!data.length) return [];
  let col = { slot: -1, name: 0, tag: 1, flag: -1 };
  let start = 0;
  const head = data[0];
  const nameAt = head.findIndex(c => HEADER_NAME_RE.test(c));
  if (nameAt >= 0) {
    col = {
      slot: head.findIndex(c => HEADER_SLOT_RE.test(c)),
      name: nameAt,
      tag: head.findIndex(c => HEADER_TAG_RE.test(c)),
      flag: head.findIndex(c => HEADER_FLAG_RE.test(c)),
    };
    start = 1;
  } else if (data.every(r => r.length >= 3 && /^\d+$/.test(r[0]))) {
    col = { slot: 0, name: 1, tag: 2, flag: 3 };
  }
  const rows: PastedRow[] = [];
  for (let i = start; i < data.length; i++) {
    const r = data[i];
    const teamName = (r[col.name] || '').replace(/\s+/g, ' ').trim();
    const rawTag = col.tag >= 0 ? (r[col.tag] || '').trim() : '';
    if (!teamName && !rawTag) continue;
    const name = teamName || rawTag;
    const slot = col.slot >= 0 && /^\d+$/.test(r[col.slot] || '') ? Number(r[col.slot]) : null;
    const flag = col.flag >= 0 ? flagCodeFromCell(r[col.flag] || '') : null;
    rows.push({ line: i + 1, slot, teamName: name, teamTag: rawTag || guessTag(name), tagGuessed: !rawTag, flag });
  }
  return rows;
}

// Same rule as the server's utils/teamStrictMatch.js. Applied here too so the
// list stays strict even against a server that predates `strict: true`.
const strictKey = (s?: string) => (s || '').trim().replace(/\s+/g, ' ').toLowerCase();
const MATCH_RANK: Record<MatchedBy, number> = { both: 0, name: 1, tag: 2 };
function strictOnly(row: { teamName: string; teamTag: string }, teams: BulkTeam[]): BulkTeam[] {
  const n = strictKey(row.teamName);
  const t = strictKey(row.teamTag);
  const out: BulkTeam[] = [];
  for (const team of teams) {
    const byName = !!n && strictKey(team.teamFullName) === n;
    const byTag = !!t && strictKey(team.teamTag) === t;
    if (byName || byTag) out.push({ ...team, matchedBy: byName && byTag ? 'both' : byName ? 'name' : 'tag' });
  }
  return out.sort((a, b) => MATCH_RANK[a.matchedBy!] - MATCH_RANK[b.matchedBy!]);
}

const errText = (err: any, fallback: string) => err?.response?.data?.error || err?.response?.data?.message || err?.message || fallback;

const BADGE: Record<MatchedBy, { label: string; color: string }> = {
  both: { label: 'NAME + TAG', color: '#22C55E' },
  name: { label: 'NAME', color: '#EAB308' },
  tag: { label: 'TAG', color: '#F97316' },
};

const LOCAL_STYLES = `
.bsa-row { padding: 12px 0; border-bottom: 1px solid #24262B; }
.bsa-row:last-child { border-bottom: none; }
.bsa-q { font-family: 'JetBrains Mono', monospace; font-size: 11px; color: #55565C; margin-bottom: 8px; display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.bsa-opt { display: flex; align-items: center; gap: 10px; padding: 7px 10px; background: #131418; border: 1px solid #24262B; margin-bottom: 6px; cursor: pointer; font-size: 13px; color: #F4F2EE; }
.bsa-opt.on { border-color: rgba(225,29,46,0.6); }
.bsa-opt input { accent-color: #E11D2E; }
.bsa-badge { font-family: 'JetBrains Mono', monospace; font-size: 10px; font-weight: 700; padding: 2px 6px; border: 1px solid currentColor; }
.bsa-edit { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin-top: 6px; }
.bsa-edit .tm-input { padding: 8px 10px; font-size: 13px; }
.bsa-img { width: 36px; height: 36px; object-fit: contain; background: #0B0C0E; border: 1px solid #24262B; flex-shrink: 0; }
.bsa-flag { width: 36px; height: 24px; object-fit: cover; background: #0B0C0E; border: 1px solid #24262B; flex-shrink: 0; }
.bsa-small { padding: 7px 10px !important; font-size: 12px !important; display: inline-flex; align-items: center; gap: 6px; }
.bsa-small:disabled { opacity: 0.45; cursor: default; }
.bsa-note { font-size: 11px; color: #55565C; }
.bsa-err { font-size: 12px; color: #E11D2E; margin-top: 6px; }
`;

const BulkSearchAddModal: React.FC<{ onClose: () => void; onChanged: (teamIds: string[]) => void }> = ({ onClose, onChanged }) => {
  const [csvText, setCsvText] = useState('');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filterText, setFilterText] = useState('');
  const changedIds = useRef(new Set<string>());

  const pasted = useMemo(() => parsePaste(csvText), [csvText]);
  const tooMany = Math.max(0, pasted.length - MAX_ROWS);

  const patch = useCallback((key: number, p: Partial<Row> | ((r: Row) => Partial<Row>)) => {
    setRows(prev => prev && prev.map(r => (r.key === key ? { ...r, ...(typeof p === 'function' ? p(r) : p) } : r)));
  }, []);

  const markChanged = useCallback((id: string) => { changedIds.current.add(id); }, []);

  const close = useCallback(() => {
    if (changedIds.current.size) onChanged(Array.from(changedIds.current));
    onClose();
  }, [onChanged, onClose]);

  // ── Search ────────────────────────────────────────────────────────────────
  const search = useCallback(async () => {
    const list = pasted.slice(0, MAX_ROWS);
    if (!list.length || searching) return;
    setSearching(true);
    setError(null);
    try {
      // A tag made up from the name's initials is never searched.
      const queries = list.map(r => ({ teamName: r.teamName, teamTag: r.tagGuessed ? '' : r.teamTag }));
      const { data } = await api.post<{ results: { matches: BulkTeam[] }[] }>('/teams/bulk-search', { strict: true, queries });
      setRows(list.map((r, i) => {
        const matches = strictOnly(queries[i], data.results[i]?.matches || []);
        const both = matches.filter(m => m.matchedBy === 'both');
        // One match: use it. Several: only an only-one NAME + TAG match is picked for the user.
        const pick = matches.length === 1 ? matches[0] : both.length === 1 ? both[0] : null;
        return {
          ...r, key: i, matches,
          choice: pick ? pick._id : matches.length ? '' : 'new',
          name: pick ? pick.teamFullName : r.teamName,
          tag: pick ? pick.teamTag : r.teamTag,
          team: pick, added: false, busy: '', error: null, saved: false,
        };
      }));
    } catch (err) {
      setError(errText(err, 'Search failed'));
    } finally {
      setSearching(false);
    }
  }, [pasted, searching]);

  const choose = useCallback((row: Row, choice: string) => {
    if (row.added) return;
    const team = row.matches.find(m => m._id === choice) || null;
    patch(row.key, {
      choice, team, error: null, saved: false,
      name: team ? team.teamFullName : row.teamName,
      tag: team ? team.teamTag : row.teamTag,
    });
  }, [patch]);

  // ── Bulk add ──────────────────────────────────────────────────────────────
  const toAdd = useMemo(() => (rows || []).filter(r => r.choice === 'new' && !r.team), [rows]);

  const addNew = useCallback(async () => {
    if (!toAdd.length || adding) return;
    const missing = toAdd.filter(r => !r.name.trim() || !r.tag.trim());
    if (missing.length) {
      missing.forEach(r => patch(r.key, { error: 'Team name and tag are both needed' }));
      return;
    }
    setAdding(true);
    setError(null);
    try {
      // A country seen in the paste becomes the flag (same per-country upload as the flag picker).
      const flags = new Map<number, string>();
      for (const r of toAdd) {
        if (!r.flag) continue;
        try { flags.set(r.key, await countryFlagUrl(r.flag)); } catch { /* no flag then */ }
      }
      const payload = toAdd.map(r => ({
        teamFullName: r.name.trim().replace(/\s+/g, ' '),
        teamTag: r.tag.trim(),
        ...(flags.get(r.key) ? { teamFlag: flags.get(r.key) } : {}),
        players: [],
        action: 'create',
      }));
      let data: any;
      try {
        data = (await api.post('/teams/bulk-import', { teams: payload })).data;
      } catch (err: any) {
        data = err?.response?.data;
        if (!data?.failed) throw err;
      }
      const created: BulkTeam[] = [...(data.created || [])];
      const failed: { teamFullName: string; teamTag: string; reason: string }[] = [...(data.failed || [])];
      toAdd.forEach((r, i) => {
        const p = payload[i];
        const at = created.findIndex(t => t.teamTag === p.teamTag && t.teamFullName === p.teamFullName);
        if (at >= 0) {
          const team = created.splice(at, 1)[0];
          markChanged(team._id);
          patch(r.key, { team, added: true, error: null, name: team.teamFullName, tag: team.teamTag });
          return;
        }
        const f = failed.find(x => x.teamTag === p.teamTag);
        patch(r.key, { error: f?.reason || 'Not added' });
      });
    } catch (err) {
      setError(errText(err, 'Adding teams failed'));
    } finally {
      setAdding(false);
    }
  }, [toAdd, adding, patch, markChanged]);

  // ── Per-team edits ────────────────────────────────────────────────────────
  const updateTeam = useCallback(async (row: Row, body: Partial<BulkTeam>, busy: Row['busy']) => {
    if (!row.team) return;
    patch(row.key, { busy, error: null, saved: false });
    try {
      const { data } = await api.put(`/teams/${row.team._id}`, body);
      const team: BulkTeam = { ...row.team, teamFullName: data.teamFullName, teamTag: data.teamTag, logo: data.logo, teamFlag: data.teamFlag };
      markChanged(team._id);
      patch(row.key, r => ({
        busy: '', saved: true, team,
        // Keep what is being typed in the other field.
        name: 'teamFullName' in body ? team.teamFullName : r.name,
        tag: 'teamTag' in body ? team.teamTag : r.tag,
        matches: r.matches.map(m => (m._id === team._id ? { ...m, ...team } : m)),
      }));
    } catch (err) {
      patch(row.key, { busy: '', error: errText(err, 'Could not save') });
    }
  }, [patch, markChanged]);

  const saveNames = useCallback((row: Row) => {
    if (!row.team) return;
    const name = row.name.trim().replace(/\s+/g, ' ');
    const tag = row.tag.trim();
    if (!name || !tag) { patch(row.key, { error: 'Team name and tag are both needed' }); return; }
    const body: Partial<BulkTeam> = {};
    if (name !== row.team.teamFullName) body.teamFullName = name;
    if (tag !== row.team.teamTag) body.teamTag = tag;
    if (Object.keys(body).length) void updateTeam(row, body, 'save');
  }, [patch, updateTeam]);

  // Logo / own flag picture → image studio → upload → PUT.
  const fileRef = useRef<HTMLInputElement>(null);
  const pickFor = useRef<{ key: number; kind: 'logo' | 'flag' } | null>(null);
  const [studio, setStudio] = useState<{ key: number; kind: 'logo' | 'flag'; file: File; id: number } | null>(null);
  const [flagFor, setFlagFor] = useState<number | null>(null);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;

  const askFile = useCallback((key: number, kind: 'logo' | 'flag') => {
    pickFor.current = { key, kind };
    fileRef.current?.click();
  }, []);

  const onFile = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const target = pickFor.current;
    if (file && target) setStudio({ ...target, file, id: Date.now() });
  }, []);

  const uploadOne = useCallback(async (_target: string, _kind: ImageKind, blob: Blob, filename: string) => {
    if (!studio) return;
    const row = rowsRef.current?.find(r => r.key === studio.key);
    if (!row?.team) return;
    const url = studio.kind === 'logo'
      ? await uploadToCloudinary(blob, 'teams/logos', 'team_logo', filename)
      : await uploadToCloudinary(blob, 'teams/flags', 'team_flag', filename);
    await updateTeam(row, studio.kind === 'logo' ? { logo: url } : { teamFlag: url }, studio.kind);
  }, [studio, updateTeam]);

  const onFlagPicked = useCallback((url: string) => {
    const row = rowsRef.current?.find(r => r.key === flagFor);
    if (row) void updateTeam(row, { teamFlag: url }, 'flag');
  }, [flagFor, updateTeam]);

  // ── View ──────────────────────────────────────────────────────────────────
  const filtered = useMemo(() => {
    if (!rows) return [];
    const q = filterText.trim().toLowerCase();
    if (!q) return rows;
    const has = (s?: string) => !!s && s.toLowerCase().includes(q);
    return rows.filter(r => has(r.teamName) || has(r.teamTag) || has(r.name) || has(r.tag)
      || r.matches.some(m => has(m.teamFullName) || has(m.teamTag)));
  }, [rows, filterText]);

  const stats = useMemo(() => {
    const list = rows || [];
    return {
      total: list.length,
      found: list.filter(r => r.matches.length).length,
      bound: list.filter(r => r.team).length,
      undecided: list.filter(r => r.choice === '').length,
    };
  }, [rows]);

  const stat = (value: number, label: string, color = '#F4F2EE') => (
    <div className="tm-import-summary-stat">
      <span className="tm-orb" style={{ fontSize: 20, fontWeight: 800, color }}>{value}</span>
      <span className="tm-mono" style={{ fontSize: 10, color: '#55565C' }}>{label}</span>
    </div>
  );

  const renderRow = (row: Row) => {
    const t = row.team;
    const namesChanged = !!t && (row.name.trim().replace(/\s+/g, ' ') !== t.teamFullName || row.tag.trim() !== t.teamTag);
    return (
      <div key={row.key} className="bsa-row">
        <div className="bsa-q">
          <span>{row.slot != null ? `#${row.slot} · ` : ''}{row.teamName}{row.tagGuessed ? '' : ` [${row.teamTag}]`}</span>
          {row.tagGuessed && <span title="The paste had no tag for this team; this one was made from the name and is not searched">tag guessed: {row.teamTag}</span>}
          {row.added && <span style={{ color: '#22C55E' }}>ADDED</span>}
        </div>

        {!row.added && row.matches.length > 0 && (
          <>
            {row.matches.map(m => (
              <label key={m._id} className={`bsa-opt${row.choice === m._id ? ' on' : ''}`}>
                <input type="radio" name={`bsa-${row.key}`} checked={row.choice === m._id} onChange={() => choose(row, m._id)} />
                {m.logo
                  ? <img src={m.logo} alt="" className="bsa-img" loading="lazy" decoding="async" onError={e => { e.currentTarget.src = './logo.png'; }} />
                  : <div className="tm-card-logo-ph" style={{ width: 36, height: 36 }}><FaUsers size={13} style={{ color: '#E11D2E', opacity: 0.5 }} /></div>}
                <span style={{ fontWeight: 600 }}>{m.teamFullName}</span>
                <span className="tm-mono" style={{ color: '#E11D2E', fontSize: 11 }}>[{m.teamTag}]</span>
                {m.matchedBy && <span className="bsa-badge" style={{ color: BADGE[m.matchedBy].color }}>{BADGE[m.matchedBy].label}</span>}
                <span className="tm-mono" style={{ color: '#55565C', fontSize: 11, marginLeft: 'auto' }}>{m.playersCount ?? 0} players</span>
              </label>
            ))}
            <label className={`bsa-opt${row.choice === 'new' ? ' on' : ''}`}>
              <input type="radio" name={`bsa-${row.key}`} checked={row.choice === 'new'} onChange={() => choose(row, 'new')} />
              <FaPlus size={11} style={{ color: '#93959C' }} /> Add as a new team instead
            </label>
            {row.choice === '' && <div className="bsa-err">Several teams match — pick one, or add it as a new team.</div>}
          </>
        )}
        {!row.added && row.matches.length === 0 && (
          <div className="tm-import-result-row fail" style={{ marginBottom: 6 }}>
            <FaTimes size={11} style={{ color: '#E11D2E', flexShrink: 0 }} />
            <span style={{ color: '#93959C' }}>No team with exactly this name or tag — it will be added as a new team</span>
          </div>
        )}

        {row.choice !== '' && (
          <div className="bsa-edit">
            <input className="tm-input" style={{ flex: '1 1 180px', width: 'auto' }} value={row.name} placeholder="Team name"
              onChange={e => patch(row.key, { name: e.target.value, saved: false, error: null })} />
            <input className="tm-input tm-mono" style={{ flex: '0 0 110px', width: 110 }} value={row.tag} placeholder="Tag"
              onChange={e => patch(row.key, { tag: e.target.value, saved: false, error: null })} />
            {t && (
              <>
                <button type="button" className="tm-btn-outline bsa-small" disabled={!namesChanged || !!row.busy} onClick={() => saveNames(row)}>
                  {row.busy === 'save' ? 'Saving…' : 'Save name'}
                </button>
                {t.logo ? <img src={t.logo} alt="" className="bsa-img" /> : <div className="tm-card-logo-ph" style={{ width: 36, height: 36 }}><FaUsers size={12} style={{ color: '#E11D2E', opacity: 0.5 }} /></div>}
                <button type="button" className="tm-btn-outline bsa-small" disabled={!!row.busy} onClick={() => askFile(row.key, 'logo')}>
                  <FaImage size={11} /> {row.busy === 'logo' ? 'Uploading…' : 'Logo'}
                </button>
                {t.teamFlag ? <img src={t.teamFlag} alt="" className="bsa-flag" /> : <div className="bsa-flag" />}
                <button type="button" className="tm-btn-outline bsa-small" disabled={!!row.busy} onClick={() => setFlagFor(row.key)}>
                  <FaFlag size={11} /> {row.busy === 'flag' ? 'Saving…' : 'Flag'}
                </button>
                {row.saved && <FaCheck size={12} style={{ color: '#22C55E' }} title="Saved" />}
              </>
            )}
            {!t && <span className="bsa-note">Logo and flag can be added once the team is added.</span>}
          </div>
        )}
        {row.error && <div className="bsa-err">{row.error}</div>}
      </div>
    );
  };

  return (
    <div className="tm-modal-overlay" onClick={close}>
      <style>{LOCAL_STYLES}</style>
      <div className="tm-modal-box" style={{ maxWidth: 860 }} onClick={e => e.stopPropagation()}>
        <div className="tm-modal-hdr">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="tm-pill">BULK</span>
            <span className="tm-orb" style={{ color: '#F4F2EE', fontSize: 15, fontWeight: 700, textTransform: 'uppercase' }}>
              Bulk search &amp; add teams
            </span>
          </div>
          <button onClick={close} aria-label="Close" style={{ width: 30, height: 30, background: 'transparent', border: '1px solid #24262B', color: '#93959C', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <FaTimes size={13} />
          </button>
        </div>
        <div className="tm-modal-body">
          {rows ? (
            <>
              <div className="tm-import-summary">
                {stat(stats.total, 'ROWS')}
                {stat(stats.found, 'FOUND')}
                {stat(toAdd.length, 'TO ADD', toAdd.length ? '#E11D2E' : '#F4F2EE')}
                {stat(stats.bound, 'READY TO EDIT')}
              </div>

              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginTop: 14 }}>
                <button type="button" className="tm-btn-primary" disabled={!toAdd.length || adding} onClick={addNew}>
                  <FaPlus size={12} /> {adding ? 'ADDING…' : `ADD ${toAdd.length} NEW TEAM${toAdd.length === 1 ? '' : 'S'}`}
                </button>
                <button type="button" className="tm-btn-outline" onClick={() => { setRows(null); setFilterText(''); }}>BACK TO PASTE</button>
                {stats.undecided > 0 && <span className="bsa-err" style={{ marginTop: 0 }}>{stats.undecided} row{stats.undecided === 1 ? '' : 's'} need a pick</span>}
              </div>
              <p className="bsa-note" style={{ marginTop: 8 }}>
                Found = the whole team name or the whole tag is the same (only capitals and spaces may differ). Edit names here, then save each team; logos and flags are saved straight away.
              </p>
              {error && <p className="bsa-err">{error}</p>}

              <div className="tm-search-wrap" style={{ maxWidth: 'none', marginTop: 12 }}>
                <FaSearch className="tm-search-ic" />
                <input type="text" value={filterText} onChange={e => setFilterText(e.target.value)} placeholder="Search within results…" className="tm-input" style={{ paddingLeft: 34 }} />
              </div>

              <div className="tm-bulksearch-list" style={{ maxHeight: 520 }}>
                {filtered.map(renderRow)}
              </div>

              <button type="button" className="tm-btn-primary" style={{ width: '100%', justifyContent: 'center', marginTop: 16 }} onClick={close}>
                DONE
              </button>
            </>
          ) : (
            <>
              <label htmlFor="bsa-text" style={{ display: 'block', color: '#F4F2EE', fontWeight: 600, fontSize: 13, marginBottom: 8 }}>
                Paste a CSV or a slot list
              </label>
              <textarea
                id="bsa-text" value={csvText} onChange={e => { setCsvText(e.target.value); setError(null); }}
                placeholder={'team_name,team_tag\nCYBERHERO,CH\nGEEKAY ESPORTS,Geekay\n\nor a slot list:\n1. Team Soul [SOUL]\n2. GOAT TEAM - GOAT'}
                rows={9} className="tm-input tm-mono" style={{ resize: 'vertical', minHeight: 160, lineHeight: 1.5 }}
              />
              <span style={{ color: '#55565C', fontSize: 12, display: 'block', marginTop: 6 }}>
                Team name and tag per line (slot number optional, header optional). No logos or flags needed — add them after the search.
              </span>

              {csvText.trim() !== '' && pasted.length === 0 && (
                <p className="bsa-err" style={{ marginTop: 14 }}>No teams found in that text — one team per line, e.g. "Team Name,TAG".</p>
              )}

              {pasted.length > 0 && (
                <>
                  <div className="tm-import-summary" style={{ marginTop: 16 }}>
                    {stat(Math.min(pasted.length, MAX_ROWS), 'TEAMS')}
                    {pasted.some(r => r.tagGuessed) && stat(pasted.filter(r => r.tagGuessed).length, 'NO TAG (NAME ONLY)')}
                    {tooMany > 0 && stat(tooMany, 'DROPPED (LIMIT)', '#E11D2E')}
                  </div>
                  <div className="tm-import-table-wrap">
                    <table className="tm-import-table">
                      <thead><tr><th>Slot</th><th>Team name</th><th>Tag</th></tr></thead>
                      <tbody>
                        {pasted.slice(0, 50).map((r, i) => (
                          <tr key={i}>
                            <td className="tm-mono">{r.slot ?? ''}</td>
                            <td style={{ color: '#F4F2EE' }}>{r.teamName}</td>
                            <td className="tm-mono" style={{ color: r.tagGuessed ? '#55565C' : undefined }}>{r.teamTag}{r.tagGuessed ? ' (guessed)' : ''}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {pasted.length > 50 && <p style={{ color: '#55565C', fontSize: 11, padding: '6px 10px' }}>+{pasted.length - 50} more</p>}
                  </div>
                  {error && <p className="bsa-err" style={{ marginTop: 14 }}>{error}</p>}
                  <button type="button" className="tm-btn-primary" style={{ width: '100%', justifyContent: 'center', marginTop: 16 }} disabled={searching} onClick={search}>
                    <FaSearch size={12} /> {searching ? 'SEARCHING…' : 'SEARCH'}
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </div>

      <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={onFile} />
      <div onClick={e => e.stopPropagation()}>
        <FlagPicker
          open={flagFor !== null}
          onClose={() => setFlagFor(null)}
          onPicked={(url) => onFlagPicked(url)}
          onUploadOwn={() => { if (flagFor !== null) askFile(flagFor, 'flag'); }}
        />
        {studio && (
          <ImageStudio
            key={studio.id}
            title={studio.kind === 'logo' ? 'Team logo' : 'Team flag'}
            initialFiles={[studio.file]}
            initialTarget={studio.kind}
            targets={[studio.kind === 'logo' ? { value: 'logo', label: 'Team logo', kind: 'logo' } : { value: 'flag', label: 'Team flag', kind: 'flag' }]}
            uploadOne={uploadOne}
            onClose={() => setStudio(null)}
          />
        )}
      </div>
    </div>
  );
};

export default BulkSearchAddModal;
