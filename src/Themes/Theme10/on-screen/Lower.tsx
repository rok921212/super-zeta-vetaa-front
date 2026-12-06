// THEME10 LOWER THIRD — static, bottom-left corner.
// SocketManager import removed — PublicThemeRenderer owns the single socket
// and passes `tournament` / `round` / `match` / `totalMatches` as props.
//
//   ┌──────────────────────┬───────────────────────────────┐
//   │  ROUND NAME          │  TOURNAMENT NAME              │  red block │ black→primary
//   │ ┌──────────────────┐ ├───────────────────────────────┤
//   │ │  MATCH 1 / 12    │ │  DAY 2          ERANGEL       │  white box │ black strip
//   └─┴──────────────────┴─┴───────────────────────────────┘
// Colours follow tournament.primaryColor (fallback: reference red).
// Opening (shell.tsx, every Theme10 overlay): 1) black slab, 2) the colour
// panel, 3) the text — each on a 45° slant.
import React from "react";
import { usePalette, fit, Squeeze, TEXT_SHADOW, SlantLayer, useThreeStep, useMounted, WIPE_MS, EASE, MIN_TEXT } from "../shell";

interface Tournament { tournamentName?: string; primaryColor?: string; secondaryColor?: string; }
interface Round { roundName?: string; day?: string | number; }
interface Match { matchNo?: number; _matchNo?: number; map?: string; }

interface LowerProps {
  tournament?: Tournament | null;
  round?: Round | null;
  match?: Match | null;
  totalMatches?: number;
}

/** Step-3 text: fades and slides in along the slant. */
const textIn = (on: boolean): React.CSSProperties => ({
  opacity: on ? 1 : 0,
  transform: on ? "none" : "translateX(-28px)",
  transition: `opacity ${WIPE_MS}ms ${EASE}, transform ${WIPE_MS}ms ${EASE}`,
});

/* ---------------- geometry (px, 1920×1080 canvas) ---------------- */
const LEFT = 0; // flush with the left edge of the screen
const BOTTOM = 60;
const LEFT_W = 400;
const RIGHT_W = 560;
const TOP_H = 92;
const BOT_H = 56;
const H = TOP_H + BOT_H;

export default function Lower({ tournament, round, match, totalMatches = 0 }: LowerProps) {
  const pal = usePalette(tournament?.primaryColor);
  const [s1, s2, s3] = useThreeStep(useMounted());
  const W = LEFT_W + RIGHT_W;

  const roundText = (round?.roundName ?? "").toUpperCase();
  const nameText = (tournament?.tournamentName ?? "").toUpperCase();
  const matchNo = match?.matchNo ?? match?._matchNo;
  const matchText = `MATCH ${matchNo ?? "-"} / ${totalMatches || "-"}`;
  // day accepts "2", 2 or "Day 2"; 0 / empty hides it
  const dayValue = String(round?.day ?? "").trim().replace(/^day\s*/i, "");
  const dayNum = Number(dayValue);
  const dayText = dayValue !== "" && (isNaN(dayNum) || dayNum > 0) ? `DAY ${dayValue.toUpperCase()}` : "";
  const mapText = (match?.map ?? "").toUpperCase();

  const shadow = TEXT_SHADOW;

  return (
    <div style={{ position: "relative", width: 1920, height: 1080, fontFamily: "AGENCYB", overflow: "hidden" }} className="font-[AGENCYB]">
      {/* step 1 — black slab, a little wider than the panel */}
      <div style={{ position: "absolute", left: LEFT, bottom: BOTTOM - 8, width: W + 26, height: H + 8 }}>
        <SlantLayer open={s1} w={W + 26} h={H + 8} style={{ background: "#000" }} />
      </div>
      {/* step 2 — the panel; step 3 — its text */}
      <div style={{ position: "absolute", left: LEFT, bottom: BOTTOM, width: W, height: H, filter: s2 ? "drop-shadow(0 6px 14px rgba(0,0,0,.45))" : "none" }}>
      <SlantLayer open={s2} w={W} h={H} style={{ display: "flex" }}>
        {/* ===== LEFT: round name + match box ===== */}
        <div
          style={{
            width: LEFT_W, height: H, background: pal.block,
            display: "flex", flexDirection: "column", alignItems: "center", boxSizing: "border-box",
            borderRight: `3px solid ${pal.blockEdge}`,
          }}
        >
          <div style={{ height: TOP_H, width: "100%", display: "flex", alignItems: "center", justifyContent: "center", padding: "0 18px", boxSizing: "border-box" }}>
            <Squeeze origin="center" style={{ color: "#fff", fontSize: fit(roundText, 72, 11), lineHeight: 1, letterSpacing: "0.01em", textShadow: shadow, ...textIn(s3) }}>
              {roundText}
            </Squeeze>
          </div>
          <div
            style={{
              width: LEFT_W - 56, height: BOT_H - 14, background: "#fff",
              display: "flex", alignItems: "center", justifyContent: "center",
            }}
          >
            <span style={{ color: pal.onWhite, fontSize: fit(matchText, 44, 16), lineHeight: 1, whiteSpace: "nowrap", letterSpacing: "0.02em", ...textIn(s3) }}>
              {matchText}
            </span>
          </div>
        </div>

        {/* ===== RIGHT: tournament name + day/map strip ===== */}
        <div style={{ width: RIGHT_W, height: H, display: "flex", flexDirection: "column" }}>
          <div
            style={{
              height: TOP_H, background: pal.grad, display: "flex", alignItems: "center",
              padding: "0 24px", boxSizing: "border-box", overflow: "hidden",
            }}
          >
            <Squeeze style={{ color: "#fff", fontSize: fit(nameText, 80, 13), lineHeight: 1, letterSpacing: "0.01em", textShadow: shadow, ...textIn(s3) }}>
              {nameText}
            </Squeeze>
          </div>
          <div
            style={{
              height: BOT_H, background: "#000", display: "flex", alignItems: "center",
              padding: "0 24px", gap: 36, boxSizing: "border-box", overflow: "hidden", whiteSpace: "nowrap",
            }}
          >
            {dayText && <span style={{ color: pal.onBlack, fontSize: 36, lineHeight: 1, letterSpacing: "0.03em", ...textIn(s3) }}>{dayText}</span>}
            {mapText && <span style={{ color: "#fff", fontSize: Math.max(MIN_TEXT, fit(mapText, 36, 16)), lineHeight: 1, letterSpacing: "0.03em", ...textIn(s3) }}>{mapText}</span>}
          </div>
        </div>
      </SlantLayer>
      </div>
    </div>
  );
}
