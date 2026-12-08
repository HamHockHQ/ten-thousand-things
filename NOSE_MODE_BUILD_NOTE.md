# Nose Mode — Build Note (Linear PHI-13, ledger L-095)

Built 2026-12-05. Local working copy only: not committed, not pushed, not deployed.

## What it is

Nose Mode is a hands-free counting mode on the Log tab of `tracker.html`, for
counting reps (e.g. with your nose, in push-up position) when your hands are
on the floor. Design default as decided: the counter counts UP from 0.

- A "👃 Nose Mode" toggle button sits under the LOG / Copy-last-set controls
  on the Log card.
- Turning it on opens a big tap pad (full card width, 320px tall, accent
  green with a 120px count) and resets the session count to 0.
- Every tap/click (`pointerdown`) anywhere on the pad counts exactly 1 rep.
  The pad also works from the keyboard (Space / Enter when focused) for
  testing and accessibility, and gives a short vibration per tap where the
  device supports it.
- "Reset to 0" zeroes the count without logging. "Cancel" throws the count
  away and closes the pad. The toggle button also closes it.
- Voice Mode (PHI-14) and Camera Coach (PHI-15) were NOT added; they are
  separate items.

## Files changed

- `tracker.html` — the only code file changed:
  - CSS: `#noseModeBtn`, `#nosePanel`, `#nosePad`, `#noseCount` and related
    rules, using the tracker's existing `--accent` styling.
  - HTML: the toggle button plus the `#nosePanel` block (pad, Reset/Cancel
    row, and a primary LOG button) inside the existing Log card, below the
    gesture tip.
  - JS: `noseMode` / `noseCount` state, `renderNose()`, `setNoseMode()`,
    `noseTap()`, and their event wiring, in a new "Nose Mode (PHI-13)"
    section. `updateLogButton()` now also calls `renderNose()` so the pad's
    exercise name and LOG label stay in sync when the selected exercise
    changes mid-count.
- `NOSE_MODE_BUILD_NOTE.md` — this note (new file).

`index.html` (the demo / get-a-copy page) was not changed: it is a sample-data
sharing page, not the live tracker.

## How counting integrates with the existing set-logging path

There is no separate counter silo and no new storage:

- The pad only increments the in-memory session count.
- The pad's LOG button calls the exact same `logSet(selectedExercise, reps)`
  function the big LOG button uses, for whichever exercise is currently
  selected in the existing exercise swipe row (switching exercise mid-count
  keeps the count and re-labels the pad).
- So a Nose Mode set lands in the same `data.logs` entries (with the same
  `uid` / `synced` fields), totals, max-set tracking, daily-goal celebration
  check, localStorage key, and the same `syncFlush()` backend sync as any
  manually logged set. It shows up in Recent Sets like any other set.
- The quick-log gesture cooldown does not apply, because Nose Mode logs
  through the normal LOG-button path, and the existing gesture code already
  keeps the LOG button live during cooldowns.

One deviation from the brief, explained: the brief mentions "per-exercise
colors," but this repo copy of `tracker.html` has no per-exercise color
palette (single global `--accent`; checked the full file). The pad therefore
uses the existing global accent, consistent with the current UI in this repo,
rather than inventing a palette the repo does not have.

## How it was tested locally

- Extracted the inline `<script>` and ran `node --check`: syntax OK.
- Ran the real page in headless Chromium (Playwright's cached
  chrome-headless-shell) over the DevTools protocol, driving the actual DOM:
  - Toggle button exists; panel closed by default, opens on toggle.
  - Count starts at 0; 7 dispatched `pointerdown` taps on the pad → count 7;
    LOG button label read "LOG 7 Push-ups".
  - Switching the exercise chip to Squats mid-count kept the count at 7 and
    re-labeled the pad ("LOG 7 Squats").
  - Clicking the pad's LOG button wrote exactly one entry to the tracker's
    localStorage logs: `["squats", 7]`, and closed the panel.
  - Reset: 3 taps → Reset → count 0. Cancel after 1 more tap left the stored
    log count unchanged at 1 entry.

## Gaps not tested

- A real nose tap on a physical phone (touch size, nose-as-stylus contact,
  screen behavior mid-set) cannot be tested in this environment; the pad was
  sized generously (full width, 320px tall, `touch-action:none`) for that,
  but it needs an on-device check by Matt.
- Sync against the live backend was not exercised (no sync token in this
  test copy); the code path is the shared `logSet()` → `syncFlush()` one, so
  no Nose-Mode-specific sync behavior exists to test separately.

---

# Nose Mode v2 — upgrade (2026-12-07)

Local working copy only: not committed, not pushed, not deployed.

## What changed (all in `tracker.html`)

- **Full-screen takeover.** The open `#nosePanel` is now a
  `position:fixed` overlay (`inset:8px`, z-index 95, accent border) instead
  of an in-card block. The pad fills the overlay; the count is
  `clamp(90px, 38vw, 330px)`. Body scroll is locked while it is open. The
  existing toggle button still opens/closes it.
- **Minimum tap interval (anti-double-log).** A tap counts only if at
  least the configured interval has passed since the last *counted* tap.
  Faster taps are rejected: the pad flashes red, a "Too fast!" label
  shows, a short low vibration fires (where supported), and — importantly —
  the rejected tap does **not** reset the cooldown timer.
- **Interval slider.** "Minimum seconds between reps", 0.25–3.0s in 0.05
  steps, default 1.0s, numeric readout, in a settings strip inside the
  overlay (reachable without exiting Nose Mode; its pointerdowns are
  stopped so they never count as reps). Persisted as
  `data.settings.noseIntervalSec` in the existing single storage key
  (`tenthousandthings.v1`), following the file's existing settings
  pattern — no new storage key.
- **Cooldown feedback.** A progress bar across the top of the overlay
  refills over the interval; the pad is dimmed while cooling down and
  pulses at full brightness when a tap will count. Driven by a
  `requestAnimationFrame` loop that runs only while the overlay is open;
  the same loop refreshes the pace readout.
- **Overlay controls** (all outside the pad, plus pointerdown
  stopPropagation): LOG (bottom; commits through the same
  `logSet(selectedExercise, reps)` path as v1, then closes), Undo
  (removes the last counted rep and re-anchors the cooldown to the new
  last tap), Reset to 0, Cancel/Exit (discards, closes), sound on/off.
- **Sound (WebAudio, no assets).** Short beep per counted rep, pitch
  rising slightly with the count; low square-wave buzz for a rejected
  tap; a two-tone chime at every 10 reps. On by default, toggle persisted
  (`noseSound`). Optional "Speak 10s" toggle (default off, persisted as
  `noseSpeak10`) speaks the count at each 10 via speechSynthesis.
- **Target reps.** Chips Off/10/20/30 in the overlay (persisted as
  `noseTarget`); progress shows as "7 / 20". Reaching the target fires a
  celebration flash + triple chime + vibration pattern but does **not**
  auto-log.
- **Rest timer.** After LOG, a dismissible countdown banner appears
  (default 60s; 30/60/90/120 selectable in the overlay, persisted as
  `noseRestSec`), with a beep at zero and a Skip button. It is a small
  dedicated banner element (the existing toast auto-hides after 1.6s, too
  short for a countdown), and it also fires the toast when rest ends.
- **Wake lock.** `navigator.wakeLock` is requested while Nose Mode is
  active and released on exit; fully guarded for unsupported browsers.
- **Pace readout.** Live reps/min in the overlay, computed from the last
  up-to-10 counted-tap intervals.
- **Keyboard.** Space/Enter on the pad counts (same interval rule);
  Escape exits (pad-level and document-level handlers).

New settings keys (all inside the existing `data.settings`):
`noseIntervalSec`, `noseSound`, `noseSpeak10`, `noseTarget`,
`noseRestSec`. Sets still go only through `logSet()` — no new silo.

## How v2 was tested

- Extracted the inline `<script>`, `node --check`: syntax OK.
- Drove the real page in headless Chromium (cached chrome-headless-shell,
  CDP via a Node WebSocket driver, 420×900 viewport):
  - Overlay opens and covers 96.2% × 98.2% of the viewport (≥90% required).
  - Slider set to 0.25s: value persisted to
    `settings.noseIntervalSec = 0.25`.
  - First tap counted (1); an immediate second tap was rejected (count
    stayed 1, pad had the `rejected` class, "Too fast!" label shown); a
    tap after ~0.32s counted (2).
  - Undo decremented to 1.
  - LOG wrote exactly one localStorage log entry, `["pushups", 1]`,
    closed the overlay, and showed the rest banner ("Rest: 60s"); Skip
    dismissed it.
  - Space on the pad counted; Escape exited and the un-logged count was
    discarded (log count unchanged).
  - Target chip 10: progress read "0 / 10" → "10 / 10" after 10 paced
    taps, celebration class fired, nothing auto-logged; pace readout
    showed a live reps/min value; sound toggle persisted `noseSound:
    false`; Reset zeroed the count and logged nothing.
  - All 20 checks passed across the two driver runs.

## Gaps not tested

- **Audio** is generated by WebAudio and the code is guarded, but nothing
  was actually heard in headless Chromium; beep/chime/buzz audibility and
  levels need an on-device check. The rest-timer zero beep also respects
  the sound toggle (sound off = silent rest end, toast still shows).
- **Wake lock**: headless shell exposes the API surface but a real
  screen-stays-on check needs a physical device; failures are caught and
  ignored by design.
- **Speech** ("Speak 10s") was not exercised (no speech voices in the
  headless environment); the call is guarded with try/catch.
- **Vibration** (counted tap, rejected buzz, celebration pattern) cannot
  be felt in this environment; calls go through the existing guarded
  `vibrate()` helper.
- A real nose tap on a physical phone still needs Matt's on-device check,
  as with v1. Sync against the live backend was not exercised (shared
  `logSet()` → `syncFlush()` path, unchanged).

---

# Nose Mode v2.1 — follow-ups (2026-12-08)

Local working copy only: not committed, not pushed, not deployed.
All changes in `tracker.html`, driven by Matt's first real use of v2.

## What changed

- **Default interval loosened: 1.0s → 0.5s.** Matt hit the limiter
  doing normal push-ups at the 1.0s default. The default in
  `defaultData()` is now 0.5s, and a **one-time migration**
  (`data.settings.noseDefaultsV2`) overwrites an existing stored
  interval to 0.5 exactly once at load; after that, whatever the user
  picks is left alone. Slider range unchanged (0.25–3.0s, 0.05 steps).
- **"Decrease time lock" quick button.** On the first too-fast
  (rejected) tap, a button appears pinned to the right edge of the
  nose overlay, vertically centered: accent-2 background, white
  border, pulsing outline, current interval shown beneath the label.
  Reveal is persisted (`data.settings.noseShowQuickUnlock`), so once
  it has appeared it shows from the start of every later session.
  Each click steps the interval down 0.15s (snapped to the 0.05 grid,
  floor 0.25s), persists it, syncs the slider/readouts, and gives the
  button a brief bump animation with the new value displayed. At
  0.25s it disables and reads "Minimum reached". It is wired like the
  other overlay controls (pointerdown stopped) and never counts a rep.
- **Safety & how-to modal** (`#noseSafety`, above the overlay).
  Persisted `data.settings.noseSafetyAckAt` (epoch ms, null default).
  Enabling Nose Mode with no ack, or an ack older than 30 days, shows
  the modal first; acknowledging stamps the ack and proceeds into
  Nose Mode. Three pages with dot indicators and Back/Next:
  1. *Use Nose Mode safely* — the plain safety/liability bullets
     (flat stable phone, light taps, neutral neck, stop on
     pain/dizziness/strain, named risks, not medical advice, no use
     with neck/spine/facial conditions, use at own risk, Curiouser
     LLC / Ten Thousand Things not liable).
  2. *How it works* — a looping pure-CSS demo (a nose dot taps a pad
     in rhythm, the counter flips 0→1, a lock bar refills) plus the
     three short how-it-works lines.
  3. *Your controls* — one line each for the time lock slider, the
     Decrease time lock button, the speech toggle, target chips, and
     the rest timer. Final-page button: "I understand".
  A ✕ in the corner closes the modal **without** stamping the ack
  (and without entering Nose Mode), so it is simply offered again
  next time. A new **"🛟 Safety & how-to"** button next to the Nose
  Mode toggle reopens the modal anytime; acknowledging from there
  just closes and re-stamps.
- **Speech toggle relabeled in words.** The overlay toggle Matt
  couldn't identify (the 🗣 "Speak 10s" button) now reads
  "Speak count every 10: on/off", in the overlay and on page 3 of
  the modal. The top row of overlay buttons now wraps if needed.

New settings keys (same single storage key): `noseDefaultsV2`,
`noseShowQuickUnlock`, `noseSafetyAckAt`. Sets still go only through
`logSet()` — unchanged.

## How v2.1 was tested

- Extracted inline `<script>`, `node --check`: syntax OK.
- Drove the real page in headless Chromium (same cached
  chrome-headless-shell CDP driver as v2, 420×900): **47/47 checks
  passed** in one run —
  - Fresh profile: stored default is 0.5s, slider and readout show
    0.50s, migration flag set, ack null.
  - First enable: modal appears (overlay stays closed), pages step
    1→2→3 with correct Back/Next/"I understand" states and Back
    navigation; demo elements present; ack stamps, closes, and
    enters Nose Mode; re-enable skips the modal.
  - Backdated ack (31 days): modal re-appears on enable; ✕ closes
    without stamping or entering, and the modal is offered again;
    acknowledging then enters Nose Mode.
  - Migration: a profile seeded with stored 1.0s and the flag cleared
    loads as 0.5s with the flag set; a user-chosen 0.8s survives the
    next reload (migration ran exactly once).
  - Decrease button: hidden before any rejection; a too-fast tap
    reveals it and persists the flag; clicks step 1.0 → 0.85 → … →
    0.25 with slider and button readouts following, never counting a
    rep; at 0.25 it is disabled with "Minimum reached" and further
    clicks are no-ops; after a reload it is visible from the start
    of the next session.
  - LOG after 3 paced taps wrote exactly one log entry
    (`pushups`, 3 reps) and closed the overlay.
  - "Safety & how-to" button reopens the modal at page 1 without
    entering Nose Mode; acknowledging there re-stamps and just
    closes. Speech toggle text verified as "Speak count every 10".

## Gaps not tested

- The CSS demo animation was verified present in the DOM, not
  visually rendered/frame-checked; the counter flip relies on
  animating `content` in keyframes (Chromium supports it; elsewhere
  it degrades to a static "0" while the dot and lock bar still
  animate).
- As with v2: audio, vibration, wake lock, speech output, and a real
  nose tap on a physical phone remain on-device checks. Sync not
  exercised (shared `logSet()` path, unchanged).
