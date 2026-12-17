// Theme11 Manual controller — its own browser tab, opened from DisplayHud's
// "Manual" group. Two controllers side by side:
//
//   Controller 1 → Manual Photo · Link 1 and Manual Logo · Link 1
//   Controller 2 → Manual Photo · Link 2 and Manual Logo · Link 2
//
// Every team is listed by slot (logo, tag, name) with its players (photo,
// name). Clicking a PLAYER puts that player on the photo link AND the team on
// the logo link; clicking a TEAM header changes the logo link only.
//
// Picks go to the desktop app's local relay (manualPick.ts), which pushes them
// to the OBS sources at once — nothing goes through the cloud. The relay keeps
// them in memory; this page re-sends its picks if the relay comes back empty.

import React, { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import api, { RELAY_ORIGIN } from '../login/api.tsx';
import {
  connectManualController, realImage, DEFAULT_LOGO, DEFAULT_PHOTO, EMPTY_PICK,
  type ManualController, type ManualLink, type ManualPatch, type ManualPhoto, type ManualPickState, type ManualTeam,
} from './manualPick.ts';

interface Player { key: string; uId: string; playerName: string; photo: string }
interface Team { key: string; teamId: string; teamName: string; teamTag: string; logo: string; slot: number | null; players: Player[]; search: string }

const LAST_KEY = 'manualControl:last';
const ACCENT: Record<ManualLink, string> = { 1: '#22D3EE', 2: '#F59E0B' };

// ── data ───────────────────────────────────────────────────────────────────

function normalizeTeams(raw: any): Team[] {
  const teams: any[] = Array.isArray(raw?.teams) ? raw.teams : [];
  return teams
    .map((t, i): Team => {
      const slot = Number.isFinite(Number(t?.slot)) && t?.slot !== null && t?.slot !== '' ? Number(t.slot) : null;
      const teamName = String(t?.teamName || '').trim();
      const teamTag = String(t?.teamTag || '').trim();
      const players: Player[] = (Array.isArray(t?.players) ? t.players : [])
        .filter((p: any) => p && (p.playerName || p.uId))
        .map((p: any, j: number) => ({
          key: String(p.uId || p.playerName || j),
          uId: String(p.uId || ''),
          playerName: String(p.playerName || p.uId || ''),
          photo: realImage(p.picUrl) || realImage(p.showPicUrl),
        }));
      return {
        key: String(t?.teamId || t?._id || `${slot ?? ''}:${teamName}:${i}`),
        teamId: String(t?.teamId || t?._id || ''),
        teamName,
        teamTag,
        logo: realImage(t?.teamLogo),
        slot,
        players,
        search: [slot ?? '', teamName, teamTag, ...players.map((p) => p.playerName)].join(' ').toLowerCase(),
      };
    })
    .sort((a, b) => (a.slot ?? 9999) - (b.slot ?? 9999) || a.teamName.localeCompare(b.teamName));
}

/** The match's teams: from the local relay (cached, no cloud traffic) when it answers, else the API. */
async function loadMatchData(matchId: string): Promise<any> {
  try {
    const r = await fetch(`${RELAY_ORIGIN}/api/public/matches/${matchId}/matchdata`, { headers: { accept: 'application/json' } });
    if (r.ok && (r.headers.get('content-type') || '').includes('json')) return await r.json();
  } catch { /* relay down: use the API */ }
  const r = await api.get(`/public/matches/${matchId}/matchdata`);
  return r.data;
}

const teamOf = (t: Team): ManualTeam => ({ teamId: t.teamId, teamName: t.teamName, teamTag: t.teamTag, teamLogo: t.logo, slot: t.slot });
const photoOf = (t: Team, p: Player): ManualPhoto => ({ ...teamOf(t), uId: p.uId, playerName: p.playerName, picUrl: p.photo });

const hasPick = (s: ManualPickState) => !!(s[1].photo || s[1].logo || s[2].photo || s[2].logo);

function readLast(): ManualPickState | null {
  try {
    const m = JSON.parse(localStorage.getItem(LAST_KEY) || 'null');
    return m && m[1] && m[2] ? m : null;
  } catch { return null; }
}
function writeLast(s: ManualPickState) {
  try { localStorage.setItem(LAST_KEY, JSON.stringify(s)); } catch { /* ignore */ }
}

const fallback = (def: string) => (e: React.SyntheticEvent<HTMLImageElement>) => {
  if (!e.currentTarget.src.endsWith(def)) e.currentTarget.src = def;
};

// ── team card ──────────────────────────────────────────────────────────────

const TeamCard = memo(function TeamCard({ team, accent, logoOn, photoKey, onTeam, onPlayer }: {
  team: Team;
  accent: string;
  logoOn: boolean;
  /** Key of the player on the photo link, when it is from this team. */
  photoKey: string | null;
  onTeam: (t: Team) => void;
  onPlayer: (t: Team, p: Player) => void;
}) {
  return (
    <div className="mc-team" style={logoOn ? { borderColor: accent, boxShadow: `0 0 0 1px ${accent}` } : undefined}>
      <button type="button" className="mc-team-hdr" onClick={() => onTeam(team)} title="Show this team on the logo link">
        <span className="mc-slot" style={logoOn ? { background: accent, color: '#000' } : undefined}>{team.slot ?? '–'}</span>
        <img className="mc-logo" src={team.logo || DEFAULT_LOGO} onError={fallback(DEFAULT_LOGO)} alt="" />
        {team.teamTag && <span className="mc-tag">{team.teamTag}</span>}
        <span className="mc-tname">{team.teamName || 'Unnamed team'}</span>
      </button>
      <div className="mc-players">
        {team.players.length === 0 && <span className="mc-empty">No players</span>}
        {team.players.map((p) => {
          const on = photoKey === p.key;
          return (
            <button
              key={p.key}
              type="button"
              className={`mc-player ${on ? 'on' : ''}`}
              style={on ? { borderColor: accent, background: `${accent}22` } : undefined}
              onClick={() => onPlayer(team, p)}
              title={`Show ${p.playerName} (photo + team logo)`}
            >
              <img className="mc-photo" src={p.photo || DEFAULT_PHOTO} onError={fallback(DEFAULT_PHOTO)} alt="" />
              <span className="mc-pname">{p.playerName}</span>
              {!p.photo && <span className="mc-nophoto">no photo</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
});

// ── one controller ─────────────────────────────────────────────────────────

const Controller = memo(function Controller({ link, teams, pick, onSend }: {
  link: ManualLink;
  teams: Team[];
  pick: ManualPickState[1];
  onSend: (link: ManualLink, patch: ManualPatch) => void;
}) {
  const accent = ACCENT[link];
  const [query, setQuery] = useState('');
  const deferred = useDeferredValue(query.trim().toLowerCase());

  const shown = useMemo(() => {
    if (!deferred) return teams;
    // A bare number = that slot.
    if (/^\d+$/.test(deferred)) {
      const exact = teams.filter((t) => t.slot === Number(deferred));
      if (exact.length) return exact;
    }
    return teams.filter((t) => t.search.includes(deferred));
  }, [teams, deferred]);

  const onTeam = useCallback((t: Team) => onSend(link, { logo: teamOf(t) }), [link, onSend]);
  const onPlayer = useCallback((t: Team, p: Player) => onSend(link, { photo: photoOf(t, p), logo: teamOf(t) }), [link, onSend]);

  // Enter: when the search leaves exactly one player (or one team), pick it.
  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') { setQuery(''); return; }
    if (e.key !== 'Enter') return;
    const q = query.trim().toLowerCase();
    const players = shown.flatMap((t) => t.players.filter((p) => p.playerName.toLowerCase().includes(q)).map((p) => [t, p] as const));
    if (players.length === 1) onPlayer(players[0][0], players[0][1]);
    else if (shown.length === 1) onTeam(shown[0]);
  };

  const logoKey = pick.logo ? `${pick.logo.teamId || ''}|${pick.logo.teamName}` : null;
  const photoTeam = pick.photo ? `${pick.photo.teamId || ''}|${pick.photo.teamName}` : null;
  const photoPlayer = pick.photo ? String(pick.photo.uId || pick.photo.playerName) : null;

  return (
    <section className="mc-col" style={{ borderTopColor: accent }}>
      <header className="mc-col-hdr">
        <div className="mc-col-title" style={{ color: accent }}>
          CONTROLLER {link}
          <span className="mc-col-sub">→ Photo link {link} · Logo link {link}</span>
        </div>
        <div className="mc-now">
          <div className="mc-now-item">
            <img className="mc-now-photo" src={pick.photo ? (realImage(pick.photo.picUrl) || DEFAULT_PHOTO) : DEFAULT_PHOTO} onError={fallback(DEFAULT_PHOTO)} alt="" style={{ opacity: pick.photo ? 1 : 0.25 }} />
            <div className="mc-now-text">
              <span className="mc-now-k">PHOTO</span>
              <span className="mc-now-v">{pick.photo ? pick.photo.playerName : '—'}</span>
              <button type="button" className="mc-clear" disabled={!pick.photo} onClick={() => onSend(link, { photo: null })}>Clear</button>
            </div>
          </div>
          <div className="mc-now-item">
            <img className="mc-now-logo" src={pick.logo ? (realImage(pick.logo.teamLogo) || DEFAULT_LOGO) : DEFAULT_LOGO} onError={fallback(DEFAULT_LOGO)} alt="" style={{ opacity: pick.logo ? 1 : 0.25 }} />
            <div className="mc-now-text">
              <span className="mc-now-k">LOGO</span>
              <span className="mc-now-v">{pick.logo ? pick.logo.teamName || pick.logo.teamTag : '—'}</span>
              <button type="button" className="mc-clear" disabled={!pick.logo} onClick={() => onSend(link, { logo: null })}>Clear</button>
            </div>
          </div>
        </div>
        <input
          className="mc-search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKey}
          placeholder="Search slot no. / team / tag / player — Enter picks a single match, Esc clears"
          style={{ outlineColor: accent }}
        />
      </header>
      <div className="mc-list">
        {shown.length === 0 && <div className="mc-empty-list">Nothing matches “{query}”.</div>}
        {shown.map((t) => {
          const key = `${t.teamId}|${t.teamName}`;
          return (
            <TeamCard
              key={t.key}
              team={t}
              accent={accent}
              logoOn={logoKey === key}
              photoKey={photoTeam === key ? photoPlayer : null}
              onTeam={onTeam}
              onPlayer={onPlayer}
            />
          );
        })}
      </div>
    </section>
  );
});

// ── page ───────────────────────────────────────────────────────────────────

const ManualControl: React.FC = () => {
  const { matchId = '' } = useParams();
  const [teams, setTeams] = useState<Team[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [relayUp, setRelayUp] = useState(false);
  const [picks, setPicks] = useState<ManualPickState>(() => readLast() || EMPTY_PICK);
  const picksRef = useRef(picks);
  const ctl = useRef<ManualController | null>(null);

  const commit = useCallback((s: ManualPickState) => {
    picksRef.current = s;
    writeLast(s);
    setPicks(s);
  }, []);

  // Relay socket: state on connect / every change; an empty relay (restarted)
  // gets this page's picks back.
  useEffect(() => {
    const c = connectManualController();
    ctl.current = c;
    const offState = c.onState((s) => {
      if (!s || !s[1] || !s[2]) return;
      if (!hasPick(s) && hasPick(picksRef.current)) {
        ([1, 2] as ManualLink[]).forEach((l) => c.send(l, picksRef.current[l]));
        return;
      }
      commit(s);
    });
    const offConn = c.onConnection(setRelayUp);
    return () => { offState(); offConn(); c.close(); ctl.current = null; };
  }, [commit]);

  const send = useCallback((link: ManualLink, patch: ManualPatch) => {
    // Shown here at once; the relay echoes the same state to every source.
    const cur = picksRef.current;
    commit({ ...cur, [link]: { ...cur[link], ...patch } });
    ctl.current?.send(link, patch);
  }, [commit]);

  const load = useCallback(() => {
    if (!matchId) return;
    setLoading(true);
    loadMatchData(matchId)
      .then((d) => { setTeams(normalizeTeams(d)); setLoadError(null); })
      .catch((e) => setLoadError(e?.response?.status === 404 ? 'No match data for this match yet.' : 'Could not load the teams.'))
      .finally(() => setLoading(false));
  }, [matchId]);

  useEffect(() => { load(); }, [load]);

  // Warm every image once, so a pick never waits on a download.
  useEffect(() => {
    const urls = new Set<string>([DEFAULT_PHOTO, DEFAULT_LOGO]);
    teams.forEach((t) => { if (t.logo) urls.add(t.logo); t.players.forEach((p) => p.photo && urls.add(p.photo)); });
    urls.forEach((u) => { const i = new Image(); i.src = u; });
  }, [teams]);

  useEffect(() => { document.title = 'Manual controller'; }, []);

  return (
    <div className="mc-root">
      <style>{CSS}</style>
      <div className="mc-top">
        <span className="mc-brand">MANUAL PHOTO + LOGO</span>
        <span className={`mc-relay ${relayUp ? 'up' : 'down'}`}>
          <i /> {relayUp ? 'Desktop app connected' : 'Desktop app not running — picks will not reach OBS'}
        </span>
        <span className="mc-count">{teams.length} teams · {teams.reduce((n, t) => n + t.players.length, 0)} players</span>
        <button type="button" className="mc-reload" onClick={load} disabled={loading}>{loading ? 'Loading…' : 'Reload teams'}</button>
      </div>
      {loadError && <div className="mc-error">{loadError}</div>}
      <div className="mc-cols">
        <Controller link={1} teams={teams} pick={picks[1]} onSend={send} />
        <Controller link={2} teams={teams} pick={picks[2]} onSend={send} />
      </div>
    </div>
  );
};

export default ManualControl;

const CSS = `
.mc-root{position:fixed;inset:0;display:flex;flex-direction:column;background:#0B0B10;color:#ECECF1;font-family:Inter,system-ui,sans-serif;font-size:13px}
.mc-top{display:flex;align-items:center;gap:16px;padding:10px 16px;border-bottom:1px solid #22222C;flex:0 0 auto}
.mc-brand{font-weight:800;letter-spacing:.12em}
.mc-relay{display:flex;align-items:center;gap:6px;font-size:12px}
.mc-relay i{width:9px;height:9px;border-radius:50%;display:inline-block}
.mc-relay.up i{background:#22C55E}.mc-relay.down i{background:#EF4444}.mc-relay.down{color:#FCA5A5}
.mc-count{color:#8A8A99;margin-left:auto}
.mc-reload,.mc-clear{background:#1A1A24;color:#ECECF1;border:1px solid #2E2E3A;border-radius:6px;padding:5px 10px;cursor:pointer;font-size:12px}
.mc-reload:disabled,.mc-clear:disabled{opacity:.4;cursor:default}
.mc-error{padding:8px 16px;background:#3B1212;color:#FCA5A5}
.mc-cols{flex:1 1 auto;display:grid;grid-template-columns:1fr 1fr;min-height:0}
.mc-col{display:flex;flex-direction:column;min-height:0;border-top:3px solid;border-right:1px solid #22222C}
.mc-col-hdr{padding:10px 12px;display:flex;flex-direction:column;gap:8px;border-bottom:1px solid #22222C;background:#101018}
.mc-col-title{font-weight:800;font-size:16px;letter-spacing:.08em}
.mc-col-sub{font-weight:500;font-size:12px;color:#8A8A99;letter-spacing:0;margin-left:10px}
.mc-now{display:flex;gap:12px}
.mc-now-item{display:flex;gap:8px;align-items:center;flex:1;min-width:0;background:#15151F;border-radius:8px;padding:6px}
.mc-now-photo,.mc-now-logo{width:56px;height:56px;object-fit:cover;object-position:50% 15%;border-radius:6px;background:#22222C;flex:0 0 auto}
.mc-now-logo{object-fit:contain}
.mc-now-text{display:flex;flex-direction:column;gap:2px;min-width:0;align-items:flex-start}
.mc-now-k{font-size:10px;color:#8A8A99;letter-spacing:.1em}
.mc-now-v{font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.mc-search{background:#0B0B10;border:1px solid #2E2E3A;border-radius:6px;color:#ECECF1;padding:8px 10px;font-size:13px}
.mc-list{flex:1 1 auto;overflow-y:auto;padding:10px 12px;display:grid;grid-template-columns:repeat(auto-fill,minmax(330px,1fr));grid-auto-rows:max-content;gap:8px;align-content:start}
.mc-empty-list{color:#8A8A99;padding:20px}
.mc-team{background:#13131B;border:1px solid #22222C;border-radius:8px;overflow:hidden}
.mc-team-hdr{display:flex;align-items:center;gap:8px;width:100%;background:#191922;border:0;color:inherit;padding:6px 8px;cursor:pointer;text-align:left}
.mc-team-hdr:hover{background:#20202C}
.mc-slot{min-width:26px;height:22px;border-radius:4px;background:#2A2A36;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:12px}
.mc-logo{width:30px;height:30px;object-fit:contain;flex:0 0 auto}
.mc-tag{font-weight:800;color:#C9C9D6}
.mc-tname{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#9A9AAA}
.mc-players{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;padding:6px}
.mc-player{position:relative;display:flex;flex-direction:column;align-items:center;gap:3px;background:#0F0F16;border:1px solid #22222C;border-radius:6px;padding:4px 2px;cursor:pointer;color:inherit;min-width:0}
.mc-player:hover{background:#1A1A26}
.mc-photo{width:56px;height:56px;object-fit:cover;object-position:50% 15%;border-radius:4px;background:#1E1E28}
.mc-pname{font-size:11px;font-weight:600;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:0 2px}
.mc-nophoto{position:absolute;top:4px;left:50%;transform:translateX(-50%);font-size:9px;background:#000a;padding:0 4px;border-radius:3px;color:#aaa}
.mc-empty{color:#666;font-size:11px;padding:4px}
@media (max-width:900px){.mc-cols{grid-template-columns:1fr}.mc-col{min-height:60vh}}
`;
