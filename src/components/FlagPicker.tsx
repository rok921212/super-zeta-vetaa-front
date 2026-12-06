// Country flag picker: search a public flag collection (flagcdn.com, every
// ISO 3166 country plus England/Scotland/Wales/N. Ireland, EU and UN), click
// one, and it is copied to our own Cloudinary folder (teams/flags) exactly
// like an uploaded flag — so overlays never depend on flagcdn at show time.
// "Upload my own picture" hands back to the normal file upload.
//
// The country list itself lives in utils/countryFlags.ts (shared with the
// slot-list smart paste).

import React, { useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { uploadToCloudinary } from '../utils/cloudinaryUpload.tsx';
import { flagList, type FlagEntry } from '../utils/countryFlags';

export { flagList };
export type { FlagEntry };

export const flagThumb = (code: string) => `https://flagcdn.com/w80/${code}.png`;
const flagFull = (code: string) => `https://flagcdn.com/w640/${code}.png`;

/** Copy one flagcdn flag into our Cloudinary flag folder; returns its URL. */
export async function uploadCountryFlag(code: string): Promise<string> {
  try {
    const res = await fetch(flagFull(code), { mode: 'cors' });
    if (!res.ok) throw new Error(`flag download failed (${res.status})`);
    return await uploadToCloudinary(await res.blob(), 'teams/flags', 'team_flag', `${code}.png`);
  } catch {
    // Browser could not read the picture (network/CORS): let Cloudinary fetch it itself.
    const form = new FormData();
    form.append('file', flagFull(code));
    form.append('upload_preset', 'team_flag');
    form.append('folder', 'teams/flags');
    const r = await axios.post('https://api.cloudinary.com/v1_1/dczgqqgdp/image/upload', form);
    return r.data.secure_url;
  }
}

// Country code → our Cloudinary URL for it, so the slot-list paste doesn't
// upload the same Nepal flag again for every team / every paste.
const FLAG_URLS_KEY = 'ss:countryFlagUrls:v1';
const readFlagUrls = (): Record<string, string> => {
  try { return JSON.parse(localStorage.getItem(FLAG_URLS_KEY) || '{}') || {}; } catch { return {}; }
};
const inFlight = new Map<string, Promise<string>>();

/**
 * Which country a flag picture is, when we can tell: one we uploaded from
 * this browser, a flagcdn link, or a file named after its code ("np.png").
 * null = unknown (a custom upload, the default flag, nothing).
 */
export function flagCodeFromUrl(url: string | undefined | null): string | null {
  if (!url) return null;
  const known = Object.entries(readFlagUrls()).find(([, u]) => u === url);
  if (known) return known[0];
  const m = url.match(/flagcdn\.com\/(?:[wh]\d+(?:x\d+)?\/)?([a-z]{2}(?:-[a-z]{3})?)\.(?:png|svg|webp|jpg)/i)
    || url.match(/\/([a-z]{2}(?:-[a-z]{3})?)(?:_[a-z0-9]{4,8})?\.(?:png|svg|webp|jpe?g|avif)(?:\?|$)/i);
  return m && flagList().some((f) => f.code === m[1].toLowerCase()) ? m[1].toLowerCase() : null;
}

/** uploadCountryFlag, but each country is uploaded once per browser. */
export function countryFlagUrl(code: string): Promise<string> {
  const known = readFlagUrls()[code];
  if (known) return Promise.resolve(known);
  let p = inFlight.get(code);
  if (!p) {
    p = uploadCountryFlag(code).then((url) => {
      try { localStorage.setItem(FLAG_URLS_KEY, JSON.stringify({ ...readFlagUrls(), [code]: url })); } catch { /* storage off */ }
      return url;
    }).finally(() => inFlight.delete(code));
    inFlight.set(code, p);
  }
  return p;
}

const CSS = `
.fp-back { position: fixed; inset: 0; z-index: 9999; background: rgba(0,0,0,.72); display: flex; align-items: center; justify-content: center; padding: 16px; }
.fp-box { width: min(720px, 100%); max-height: min(640px, 100%); display: flex; flex-direction: column; background: #111214; border: 1px solid #24262B; color: #E8E9EC; font-family: inherit; }
.fp-head { display: flex; align-items: center; gap: 10px; padding: 14px 16px; border-bottom: 1px solid #24262B; }
.fp-title { font-weight: 700; letter-spacing: .08em; font-size: 13px; flex: 1; }
.fp-x { background: none; border: 0; color: #93959C; font-size: 20px; cursor: pointer; line-height: 1; }
.fp-search { margin: 12px 16px 4px; padding: 10px 12px; background: #0B0C0E; border: 1px solid #24262B; color: #E8E9EC; font-size: 14px; outline: none; }
.fp-search:focus { border-color: #E11D2E; }
.fp-note { padding: 4px 16px 8px; font-size: 12px; color: #93959C; min-height: 18px; }
.fp-note.err { color: #FF6B6B; }
.fp-grid { flex: 1; overflow-y: auto; padding: 4px 16px 16px; display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 8px; }
.fp-item { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 10px 6px; background: #0B0C0E; border: 1px solid #24262B; color: #C9CBD0; cursor: pointer; font-size: 12px; text-align: center; }
.fp-item:hover:not(:disabled) { border-color: #E11D2E; color: #fff; }
.fp-item:disabled { opacity: .45; cursor: wait; }
.fp-item.busy { opacity: 1; border-color: #E11D2E; }
.fp-item img { width: 56px; height: 40px; object-fit: cover; border: 1px solid #24262B; background: #1a1b1e; }
.fp-foot { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 12px 16px; border-top: 1px solid #24262B; font-size: 12px; color: #93959C; }
.fp-own { background: none; border: 1px solid #24262B; color: #E8E9EC; padding: 8px 12px; cursor: pointer; font-size: 12px; letter-spacing: .06em; }
.fp-own:hover { border-color: #E11D2E; }
`;

interface Props {
  open: boolean;
  onClose: () => void;
  /** The uploaded flag's URL (our Cloudinary). */
  onPicked: (url: string, country: FlagEntry) => void;
  /** Optional: offer "upload my own picture" (opens the normal file upload). */
  onUploadOwn?: () => void;
}

const FlagPicker: React.FC<Props> = ({ open, onClose, onPicked, onUploadOwn }) => {
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const all = useMemo(() => (open ? flagList() : []), [open]);

  useEffect(() => {
    if (!open) return;
    setQuery(''); setError(null); setBusy(null);
    const t = setTimeout(() => inputRef.current?.focus(), 0);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { clearTimeout(t); window.removeEventListener('keydown', onKey); };
  }, [open, onClose]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return all;
    const words = q.split(/\s+/);
    const hits = all.filter((f) => words.every((w) => f.search.includes(w)));
    // Exact code or name-start matches first ("in" → India before Argentina).
    const rank = (f: FlagEntry) => (f.code === q ? 0 : f.name.toLowerCase().startsWith(q) ? 1 : 2);
    return hits.sort((a, b) => rank(a) - rank(b));
  }, [all, query]);

  if (!open) return null;

  const pick = async (f: FlagEntry) => {
    if (busy) return;
    setBusy(f.code); setError(null);
    try {
      // Reuses this country's earlier upload, and remembers which country the URL is.
      const url = await countryFlagUrl(f.code);
      onPicked(url, f);
      onClose();
    } catch (e: any) {
      setError(`Could not add the ${f.name} flag: ${e?.response?.data?.error?.message || e?.message || 'upload failed'}`);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="fp-back" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <style>{CSS}</style>
      <div className="fp-box" role="dialog" aria-label="Choose a country flag">
        <div className="fp-head">
          <span className="fp-title">CHOOSE A COUNTRY FLAG</span>
          <button type="button" className="fp-x" onClick={onClose} aria-label="Close">×</button>
        </div>
        <input
          ref={inputRef}
          className="fp-search"
          placeholder="Search a country (e.g. India, Brazil, KR, UAE)"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && shown[0]) { e.preventDefault(); pick(shown[0]); } }}
        />
        <div className={`fp-note${error ? ' err' : ''}`}>
          {error || (busy ? 'Adding flag…' : `${shown.length} flag${shown.length === 1 ? '' : 's'} · click one to use it (Enter picks the first)`)}
        </div>
        <div className="fp-grid">
          {shown.map((f) => (
            <button key={f.code} type="button" className={`fp-item${busy === f.code ? ' busy' : ''}`} disabled={!!busy} onClick={() => pick(f)} title={f.name}>
              <img src={flagThumb(f.code)} alt="" loading="lazy" decoding="async" width={56} height={40} />
              <span>{busy === f.code ? 'Adding…' : f.name}</span>
            </button>
          ))}
          {!shown.length && <div style={{ gridColumn: '1 / -1', color: '#93959C', fontSize: 13, padding: 12 }}>No country matches “{query}”.</div>}
        </div>
        <div className="fp-foot">
          <span>Flags from flagcdn.com, saved to your team like an upload.</span>
          {onUploadOwn && (
            <button type="button" className="fp-own" disabled={!!busy} onClick={() => { onClose(); onUploadOwn(); }}>
              UPLOAD MY OWN PICTURE
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default FlagPicker;
