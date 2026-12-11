# Nose Mode Fix — 2026-12-11

Matt's report (Dec 11, real iPhone screenshot): "Nose mode is broken, it
crashes, and the layout is a mess." Screenshot opened and read first:
the black "U" at the pad's top center is the bottom half of the giant
count glyph spilling out of the pad, the "PUSH-UPS" pad label is half
clipped at the pad's bottom edge, and the screen is one long settings
scroll (INPUT / START DELAY / CUSTOM / POCKET START / TARGET / MIN GAP)
burying the tap pad.

Note on surfaces: the screenshot's chrome is the in-Muse app, i.e. the
**push-up-tracker artifact**, whose Nose Mode labels ("MIN GAP",
"POCKET START", "CUSTOM") have diverged from this repo. The same three
defect classes exist in the repo surfaces and were fixed there; the
artifact needs the identical changes (see "Artifact" below). The
artifact was NOT edited by this run.

## Crash / broken-behavior root causes found

1. **Tapping "Nose" could silently do nothing (reads as a crash).**
   `web-src/src/App.tsx` (HEAD line 5621): the overlay only rendered
   when the settings query had data —
   `{noseOpen && selected && noseSettingsQ.data && (...)}`. A slow or
   failed `getNoseModeSettings` query left the tap dead.
2. **Unhandled promise rejection from AudioContext.resume().**
   `web-src/src/NoseMode.tsx` (HEAD line 95): `void
   audioCtxRef.current.resume()`. On iOS, `resume()` can reject
   (autoplay policy / interrupted state); `void` does not catch a
   rejection, so it surfaced as an unhandled-rejection error.
   Same pattern in `tracker.html` (HEAD line 1350):
   `noseAudioCtx.resume()` return value ignored.
3. **Unguarded WebAudio construction in tracker.html.**
   `noseTone` did `new (window.AudioContext ||
   window.webkitAudioContext)()`; where neither exists that is
   `new undefined()` (thrown inside a try, but it also meant every
   later tone call re-threw). Now feature-detected once per call.
4. **Speech synthesis assumed present.** `tracker.html` `noseSpeak`
   referenced the global `speechSynthesis` /
   `SpeechSynthesisUtterance` without a presence check; web-src
   `speak()` constructed the utterance without checking the
   constructor exists in the webview.
5. **Motion handler could throw into the event loop.**
   `tracker.html` `noseOnMotion` wrote to
   `$('noseBumpMeterFill').style` unguarded and accepted non-finite
   magnitudes. (Its permission flow was already guarded; kept.)
6. **setState timeouts outlived the overlay (web-src).** Party/bump/
   reject/lock-flash `window.setTimeout`s in `NoseMode.tsx` were
   never cleared on unmount. Now tracked and cleared.
7. **`focus({preventScroll})` (tracker.html `setNoseMode`)** throws in
   some older iOS Safari builds; wrapped with a plain-`focus()`
   fallback.

No state loop or null-ref crash was found in the counting path itself;
counting, the shared tap/bump time lock, wake lock, and the motion
permission flow were already guarded and were left functionally
unchanged.

## Layout root causes

- **tracker.html (HEAD line 157):** `#noseCount` at
  `clamp(90px, 38vw, 330px)` — on a 390px phone the glyph is ~148px
  and, stacked with label/hint/meta inside the pad, pushes the pad
  label to/past the pad's edge (the clipped-label defect; in the
  artifact's fixed-height pad it clips exactly as screenshotted).
- **tracker.html (HEAD lines 131–134, 436):** the panel was
  `overflow-y:auto` with the settings block (`#noseSettings`, ~450px
  of chips and sliders) always visible. Measured before the fix at
  390×844: panel scrollHeight **999px vs 840px viewport**, the
  **Start button below the fold** — the settings stack buried the pad
  workflow, matching the screenshot's clutter.
- **web-src:** the overlay is `overflow-hidden`, and its settings
  strip was uncapped in normal flow, so on short viewports it shoved
  the pad center and bottom controls off-screen; the count was sized
  `38vw` with no height term, and the root used no `100dvh` cap
  (iOS Safari 100vh includes under-chrome area).

## Fixes made per surface

### web-src (app) — `web-src/src/NoseMode.tsx`, `App.tsx`, `local-actions.ts`
- Overlay renders with `DEFAULT_NOSE_MODE` fallback when the settings
  query has no data yet/failed (App.tsx; `DEFAULT_NOSE_MODE` is now
  exported from local-actions.ts).
- `resume()` rejection swallowed explicitly; speech constructor
  feature-detected; all flash timeouts tracked and cleared on unmount.
- Root capped at `maxHeight: 100dvh`; settings strip capped at
  `max-height: 38vh` with internal scroll; phase centers are
  `min-h-0 overflow-hidden`; count/wait glyphs sized
  `min(38vw, 34vh)` / `min(30vw, 24vh)` so the label under the count
  always stays in view; bottom controls `shrink-0`.

### tracker.html (web tracker)
- Settings collapsed by default behind a new **⚙️ Settings** toggle in
  the top row (`#noseSettings` hidden unless `.open`; when open it
  scrolls internally, `max-height: 42vh`). Every panel open resets to
  collapsed. Pad now gets the space: measured pad height 331px →
  **552px** at 390×844.
- Panel is `height: 100dvh; overflow: hidden` (no more page scroll);
  Start counting is visible without scrolling (was below the fold).
- `#noseCount` → `clamp(56px, 24vw, 150px)`; pad `overflow: hidden`,
  `min-height: 0`, label/hint/meta pinned `flex: 0 0 auto` with
  1.15 line-height — label verified inside the pad bounds.
- `.nosechips` now wraps (the wrapped-chip sprawl in the screenshot).
- Audio/speech/motion/focus hardening per root causes 3, 4, 5, 7.

### Artifact (in-Muse, slug `push-up-tracker`) — NOT edited
It needs the same three changes, and its labels show it is a diverged
copy, so it will not inherit this fix automatically:
1. Cap the count glyph by height as well as width and keep the pad
   label inside a non-clipping pad (its fixed-height pad is what
   produced the exact clipped "PUSH-UPS" + spilling "0"/U in Matt's
   screenshot).
2. Collapse INPUT / START DELAY / CUSTOM / POCKET START / TARGET /
   MIN GAP behind a settings toggle so the pad + START own the
   viewport.
3. Apply the audio-resume / speech / motion guards above.
Recommend rebuilding the artifact from the fixed web-src so the
surfaces stop diverging.

## Verification (local only — nothing pushed, published, or deployed)

- Build: `bun ./web-src/build.mjs` → **"Built 3 outputs into ./www/"**
  (success). `tsc --noEmit` on App.tsx + NoseMode.tsx → exit 0.
  tracker.html inline script extracted and `node --check` → OK.
- Served locally (python http.server) and driven at **390×844** with
  headless Chromium (Playwright), safety click-through included:
  - tracker BEFORE (git HEAD): panel scrollHeight 999 > viewport,
    Start button not visible, 0 console errors.
  - tracker AFTER: scrollHeight == clientHeight (no scroll), pad
    552px, label inside pad, Start visible, 0 console errors;
    settings-open shot: pad still visible (228px), Start still
    visible; live flow: Start + 2 taps 0.7s apart → count **2**
    (0.5s lock respected).
  - app (www build) AFTER: overlay opens, START obvious, nothing
    clipped, settings-open shot shows the capped scrolling strip
    with pad + START still on screen. One console error was a
    sandbox network failure (`ERR_TUNNEL_CONNECTION_FAILED`, an
    external resource fetch), not app JS; no page errors.
- Screenshots (in `nose-fix-shots/` next to this report):
  `tracker-before.png`, `tracker-after.png`,
  `tracker-after-settings-open.png`, `tracker-after-counting.png`,
  `app-after.png`, `app-after-settings-open.png`.

## What remains for real-device testing (Matt / iPhone)

- Nose Mode on the actual iPhone build: tap feel, the pad under
  iOS Safari/WKWebView chrome, and whether the crash Matt hit is
  gone (the crash itself was on the artifact surface — see above —
  so the artifact rebuild is the critical path for his exact bug).
- Bump mode with real motion permission on iOS (permission prompt,
  baseline seeding, chest-bump counts) — only simulatable in part.
- Audio beeps / spoken count on device (autoplay + silent-switch
  behavior), wake lock staying on during a set.
- The artifact fix itself (separate change, not done here).

## Repo state

Local commit made with only the four source files + this report;
build output (`www/`, gitignored), `node_modules/`, `bun.lock`, and
`nose-fix-shots/` left untracked. Nothing pushed.
