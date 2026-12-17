# First-login Helper

A non-modal setup guide for the signed-in dashboard.

| File | Role |
|---|---|
| `onboardingSteps.json` | **The canonical 9 steps** (titles, helper text, video captions). The tutorial video in `/tutorial-video` reads this same file. |
| `OnboardingHelper.tsx` | The panel / resume chip. Mounted once in `App.js` (lazy), only on dashboard routes (`routes.ts`). |
| `HelperNavButton.tsx` | **HELPER** in both nav bars (`dashboard/Navbar.tsx`, the TopNav in `dashboard/page.tsx`). Opens the guide, or minimizes it when open. |
| `onboardingStore.ts` | State, persistence, the `scoresync:helper` window event the nav button fires. |
| `diagnostics.ts` | Live checks: API-enabled round (`GET /user/rounds`), desktop relay (`probeRelay`, 127.0.0.1:8787). |

## Behaviour

- **Auto-open**: only when the server says `shouldAutoOpen` — a first login
  (`loginCount <= 1`) that has not answered the welcome yet. Existing
  accounts are never interrupted; they use the Helper button.
- **Welcome**: *Start guide* (→ `in_progress`), *Skip* (→ `dismissed`),
  *Don't show automatically again* (→ `autoShow: false`).
- **Minimize** (– or Esc) keeps a "Resume setup guide" chip; **close** (×)
  hides it until Helper is pressed. Progress (`step`) is saved on every move.
- A guide left `in_progress` comes back as the chip (never the full panel)
  on the next visit; `completed` / `dismissed` / opted-out never auto-open.
- Steps point at the real controls through `data-onboarding="…"` attributes
  (`add-tournament`, `add-group`, `add-round`, `add-match`, `teams-new`,
  `hud-theme`, `helper-button`). Renaming one of those breaks the highlight,
  not the page.
- All nine steps apply to every dashboard account (admin, sub-admin,
  official, regular). The only per-account difference is the match quota:
  step 6 warns when the limit is reached.

## Persistence

Server first: `GET/PUT /api/users/me/onboarding` → `User.onboarding`
(backend `services/onboarding.js`, tests in `test/onboarding.test.cjs`).
Every answer is mirrored to `localStorage["onboarding_v1_<userId>"]`; a
change made while the server is unreachable is kept there as `pending` and
sent on the next successful load. Keys are per user, so switching accounts
never shows another account's progress; logout (no `user` in localStorage)
hides the helper.

Adding or removing a step: update `onboardingSteps.json` **and**
`MAX_STEP` in `Render_hosted/test-back/services/onboarding.js`.
