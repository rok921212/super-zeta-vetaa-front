// Result controller under the Info link's 1920×1080 frame. Never rendered
// inside OBS (window.obsstudio), and an OBS source is 1080 px tall anyway;
// open the same Info link in a browser tab on the show PC and scroll below
// the picture: the rotation's items with the one on screen lit, Prev / Next /
// Pause / Restart. A click goes to the local relay (showState.ts sendInfoCtl),
// which pushes it to every Info source — OBS included. No server traffic.
//
// Not rendered at all inside OBS, or with ?controls=0.

import React, { useEffect, useState } from 'react';
import { getRotationNow, useOverlayInfo, type RotationNow } from './overlayInfo.ts';
import { sendInfoCtl, useShowState } from './showState.ts';

const FRAME_H = 1080;

/** OBS Browser Sources (and OBS docks) expose window.obsstudio. */
export const IN_OBS = typeof window !== 'undefined' && !!(window as unknown as { obsstudio?: unknown }).obsstudio;

const label = (view: string, page: number | null) =>
  view.replace(/([a-z])([A-Z])/g, '$1 $2') + (page !== null ? ` · page ${page + 1}` : '');

const btn: React.CSSProperties = {
  font: '600 18px system-ui, sans-serif', padding: '10px 18px', borderRadius: 8,
  border: '1px solid #3a3f4b', background: '#1d2129', color: '#e8eaf0', cursor: 'pointer',
};

function Strip(): React.ReactElement {
  const info = useOverlayInfo();
  const { showState } = useShowState();
  const [now, setNow] = useState<RotationNow | null>(() => getRotationNow());
  // Re-read on every change the store publishes, and once a second for the countdown.
  useEffect(() => { setNow(getRotationNow()); }, [info.view, info.theme, info.rotating, showState]);
  useEffect(() => {
    const id = setInterval(() => setNow(getRotationNow()), 1000);
    return () => clearInterval(id);
  }, []);

  const wrap: React.CSSProperties = {
    position: 'absolute', top: FRAME_H, left: 0, width: 1920, minHeight: 200, boxSizing: 'border-box',
    padding: '16px 24px', background: '#0f1115', borderTop: '2px solid #2b6cff', color: '#e8eaf0',
    font: '500 18px system-ui, sans-serif', display: 'flex', flexDirection: 'column', gap: 12, zIndex: 10,
  };

  const status = showState?.inGame
    ? (showState.blackInfo ? 'Game running — Info is black (no data, no load)' : 'Game running')
    : 'Result / between games';

  if (!now) {
    return (
      <div style={wrap}>
        <div><b>Result controller</b> · {status}</div>
        <div style={{ opacity: 0.75 }}>
          Showing one view: {info.view ? label(info.view, null) : '—'}. Set a rotation on the website (DisplayHud → Info → Rotate) to control it from here.
        </div>
      </div>
    );
  }

  const { rotation, slot, order, paused } = now;
  const n = rotation.items.length;
  const ms = rotation.intervalSec * 1000;
  const loop = Math.floor(slot / n);
  const pos = slot % n;
  const goSlot = (target: number, pause = paused) => {
    const s = Math.max(0, target);
    sendInfoCtl({ anchor: Date.now() - s * ms, paused: pause, slot: s });
  };

  return (
    <div style={wrap}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <b>Result controller</b>
        <span style={{ opacity: 0.75 }}>{status}</span>
        <span style={{ flex: 1 }} />
        <button type="button" style={btn} onClick={() => goSlot(0, false)}>⟲ Restart</button>
        <button type="button" style={btn} onClick={() => goSlot(slot - 1)}>◀ Prev</button>
        <button type="button" style={btn} onClick={() => goSlot(slot, !paused)}>{paused ? '▶ Resume' : '❚❚ Pause'}</button>
        <button type="button" style={btn} onClick={() => goSlot(slot + 1)}>Next ▶</button>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {order.map((itemIndex, i) => {
          const it = rotation.items[itemIndex];
          const on = i === pos;
          return (
            <button
              key={`${itemIndex}-${i}`}
              type="button"
              onClick={() => goSlot(loop * n + i)}
              style={{ ...btn, background: on ? '#2b6cff' : btn.background, borderColor: on ? '#2b6cff' : '#3a3f4b' }}
            >
              {i + 1}. {label(it.view, it.page)}{it.theme ? ` (${it.theme})` : ''}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const InfoControlStrip: React.FC<{ enabled: boolean }> = ({ enabled }) => {
  if (!enabled || IN_OBS) return null;
  return <Strip />;
};

export default InfoControlStrip;
