# Screenshot Gallery — Visual Reference

Phone-size screenshots (**390×844**, exactly) of every screen in Ten
Thousand Things, captured December 11, 2026 from the fixed builds
(Nose Mode fix `df40fc1`); shots 24–26 added December 20, 2026
from sample data (see their rows). An AI or person copying this project should
work from these images together with `PROMPT.md`: the prompt carries
the behavior spec, these shots carry the layout truth.

All data shown is **seeded demo data** (generic numbers, empty of any
real user's history) or a fresh empty state. Two surfaces exist:

- **tracker** — the standalone single-file web tracker (`tracker.html`)
- **app** — the app build (`web-src/`, shown from the built `www/`)

Where a screen exists on only one surface, the surface column says so.

## The shots

| # | File | Screen | Surface | Layout rules visible in the shot |
| --- | --- | --- | --- | --- |
| 01 | `01-main-dial.png` | Log tab — main logging screen | tracker | Header shows challenge total + date. Exercise chips row on top (active exercise filled in its color, star = favorite). Giant rep number centered in a ring; slider under it (0–60); quick chips (5/10/15/20/25) and a gold star-chip suggestion; full-width LOG button in the exercise color; bottom tab bar (Today / Log / Progress / Exercises / Reminders) + floating Home pill bottom-right. |
| 02 | `02-today.png` | Today tab | tracker | Three stat tiles across the top: Left today (with pace target), Left in the challenge, Ahead/behind pace. Progress bar with % and pace sentence under it. Check-in rhythm card follows. Nothing overlaps; tiles are equal width. |
| 03 | `03-banked-rest-day.png` | Today tab — rest day with banked reps | tracker | Rest-day banner on top ("target 0, reminders quiet"). First tile flips to "Rest". The banked line appears inside the progress card: "Rest day, and you still banked 35" + relief math ("~1.8 off each of the 20 work days left"). Rule: past the day's target the headline flips to banked mode — on a rest day ANY logged rep is banked. |
| 04 | `04-exercises.png` | Exercises tab | tracker | One card per exercise: name (+ star if favorite), 2×2 stat grid (Today / All-time / Max set / Target today), Log button in the exercise's color + Details button side by side. Cards stack vertically, full width. |
| 05 | `05-progress-history.png` | Progress tab — graphs + analytics | tracker | Max set headline; "Max set by day" bar chart (orange); "Daily totals" bar chart (exercise color); Weekly analytics table (last 7 / previous 7 / delta / best day / average); Badges section below. Charts fit card width, no horizontal scroll. |
| 06 | `06-your-data-sync.png` | Your Data panel (bottom of Progress) | tracker | "Your data" card: Export JSON / Import JSON buttons side by side; sync status line; Set sync token / Sync now buttons. Rule: the sync token lives only in the browser — never in the repo, never in a screenshot with a real value. |
| 07 | `07-reminders.png` | Reminders tab — rhythm + suggested sets | tracker | Check-in rhythm card (slider 5–120 min, preset chips, selected chip filled) above "Suggested set sizes" card: per-check-in suggestion with the math explained in plain words + live next-check-in countdown. |
| 08 | `08-reminders-snooze-mute.png` | Reminders tab — weekly rest, snooze/mute, day-end | tracker | Weekly rest day chips (None / Sun–Sat, one selected). Snooze card: length slider, Snooze button (amber), Mute for today / Mute for a week side by side, Cancel snooze/mute (red outline). Day-end slider card below. |
| 09 | `09-nose-pad-waiting.png` | Nose Mode — waiting / pocket-start state | tracker | Full-screen pad (100dvh, no scroll). Top row: Sound / Speak every 10 / Undo / ⚙️ Settings. The pad fills the middle: giant state glyph ("3×") and ALL text fully inside the pad — "fast taps to start", exercise line, pocket-rules line — nothing clipped, nothing overlapping. Bottom: Reset / Cancel row + full-width Start button, all on screen without scrolling. |
| 10 | `10-nose-safety-modal.png` | Nose Mode safety & how-to modal (page 1) | tracker | Modal card inside the viewport with rounded border; ✕ close top-right; bullet list scrolls inside the card; page dots + Next button always visible at the card's bottom. Rule: acknowledgement + action buttons are NEVER cut off behind a bottom bar. (App version: shot 19.) |
| 11 | `11-nose-settings.png` | Nose Mode — settings open (Touch) | tracker | Settings live BEHIND the ⚙️ toggle, collapsed by default (shot 09). When open, the settings block sits under the pad and scrolls internally: Input chips (Touch/Bump/Both), min-seconds slider (0.25–3.0, default 0.50), Target chips (Off/10/20/30), Rest chips (30/60/90/120), Start-delay chips + slider, Start-taps chips. Pad + Start button stay on screen while settings are open. |
| 12 | `12-nose-bump-settings.png` | Nose Mode — settings open, Bump/Both selected | tracker | Selecting Bump or Both reveals the Bump sensitivity slider with its firing threshold ("fires at 0.47g") and the live bump meter strip at the very top of the panel. Note: with settings open the pad compresses — this is the compressed state, the pad-first layout is shot 09. |
| 13 | `13-nose-counting.png` | Nose Mode — live counting | tracker | Giant count ("2") centered in the pad, fully inside it; under it: hint line, progress "2 / 20" (target), pace "76 reps/min". Top strip shows the time-lock cooldown bar draining. Bottom button flips from Start to "LOG 2 Push-ups" in the exercise color. |
| 14 | `14-nose-countdown.png` | Nose Mode — start-delay countdown | tracker | Giant countdown number ("15") in the pad, "Counting starts in…", progress "0 / 20", and the line "Nothing counts yet — jostle away, get set". ALL input is ignored in this state. Bottom button becomes "Start now — skip the countdown". |
| 15 | `15-voice-mode.png` | Voice Mode panel (Log tab) | tracker only | Panel replaces the pad area: giant count, "Say each rep number out loud", live status ("Listening… say 1"), counting-for line. Reset/Cancel + LOG buttons below; the explainer text states listening runs only while the panel is open. A rep counts ONLY when the spoken number is exactly the next expected count. |
| 16 | `16-camera-coach.png` | Camera Coach panel — no-camera fallback | tracker only | Same panel shape as Voice Mode. This shot is the honest fallback state on a device with no camera: "Camera unavailable" + a notice card + a "+1 — count one rep by hand" button, everything else still working. With a camera, the video preview fills the panel frame; video never leaves the device. |
| 17 | `17-app-main-dial.png` | Log tab — rotary dial | app only | Light theme. Demo-mode banner on top (dashed outline). "LOG A SET" card: exercise banner in its color with NOW LOGGING; tall NOSE MODE tap-pad button down the left; rotary dial center (starts at last set, ±1 per click, hub = "TAP TO LOG" with the rep count); star-chip suggestion under the dial; right rail = exercise list with steppers + New. Below: "Forgot to log some sets?" section. Floating Home pill bottom-right; 5-tab bar at the bottom. |
| 18 | `18-app-demo-tour.png` | Demo mode — guided tour, step 1 of 8 | app only | Tour card sits at the bottom, fully inside the viewport with Back / Next / Auto-play buttons visible; the highlighted feature (the Log card) is scrolled fully into the uncovered area above the card. Captions are short. Demo data is labeled sample data; the demo banner stays visible. |
| 19 | `19-app-nose-safety.png` | Nose Mode safety modal | app only | Full-viewport modal in the exercise color; ✕ top-right; guidance bullets; page dots + NEXT button pinned at the bottom, always reachable. Same content rules as shot 10, app styling. |
| 20 | `20-app-nose-overlay.png` | Nose Mode — waiting state | app only | The fixed layout: full-screen pad in the exercise color (100dvh, no scroll). Header row: exercise name + "WAITING TO START" on the left, sound + ⚙️ settings buttons on the right — nothing overlaps the pad. Giant "3×" + "FAST TAPS TO START" + progress dots + pocket-rules line, ALL fully inside the pad with margin to spare. Bottom: wide START button + close (✕) button, both fully on screen. Compare Matt's Dec 11 bug screenshot: label clipped + settings scroll — this shot is the corrected reference. |
| 21 | `21-app-today.png` | Today tab — ring, rest-day card, rhythm | app only | Big ring: "LEFT TODAY" + giant remaining count + "N of M done today" inside/under the ring. Target explainer sentence below. REST DAY card with a toggle (off here). Check-in rhythm card follows. |
| 22 | `22-app-rewards.png` | Today tab — tips + rewards panel + streak cards | app only | Tip cards with a "Why this tip" evidence line. REWARDS panel as a collapsible card ("LIVE NOW" badge) — in a personalized copy this panel carries that user's own invite/tip placeholders, or is omitted entirely. Streak and max-set cards side by side below. |
| 23 | `23-app-celebration.png` | Celebration overlay — goal crushed | app only | Fires once when the day's target is hit: confetti, the smoothie-cup mascot, "GOAL CRUSHED!", the day's numbers, and two buttons — BACK TO IT / SEE TODAY'S RING. Overlay covers the screen but the tab bar stays reachable. |

| 24 | `24-learn-mode.png` | Learn Mode — template library + gyro review | app only | Full-screen overlay. Exercise banner on top; template library cards (name, placement, trained/empty state), exactly one ACTIVE template with a Start Workout button; Train / Make active on the others; preset names offered (Quick reps, Weighted vest). Gyro review card below: accel + gyro lanes on one timeline, confirmed-rep count. Sample templates only (the three starter names) — no trained signature data. Rendered from the PROMPT.md spec in the app theme on sample data, since Learn Mode exists only in the live build whose library is the owner's personal data. |
| 25 | `25-quick-tips.png` | Today tab — Quick tips card | app | "Quick tips for you" card: each tip is a title, a short body, and a "Why this tip:" evidence line citing the user's own numbers (or saying plainly when a tip is general). Captured in the app build's demo mode, so every number shown is sample data. |
| 26 | `26-weighted-sets.png` | Log settings — weighted (kid-on-back) sets | app | The "🧒 Fun extra — kid on back" option inside Log settings (cog): toggle ON, kid weight input (35 lb), and the rule line — sets logged now are marked +35 lb and still count fully, with the running weighted total ("So far: 10 weighted reps in 1 set"). Captured in demo mode after logging one sample weighted set. |

## Not captured (gaps)

- **In-Muse artifact surface** (`push-up-tracker`): mid-rebuild on
  Dec 11 and its real data is personal — not screenshotted, per the
  demo-data rule. Its layout contract is shots 09/20 (pad) and 17
  (dial): same rules, third surface.
- **Camera Coach with a live camera**: headless Chromium has no
  camera; shot 16 is the no-camera fallback state (which is itself a
  required state to reproduce).
- **Bump meter mid-jolt / motion permission prompt**: needs a real
  device; the settings state is shot 12.

## Rules an AI must take from these images

1. **One viewport, no scroll** for any Nose Mode state (09, 13, 14, 20).
2. **Count + exercise label fully inside the pad**, with visible
   margin — if a shot or render shows clipping, it is wrong (this was
   the Dec 11 bug).
3. **Settings are behind a toggle**, collapsed by default (09 vs 11).
4. **Modal footers are always reachable** (10, 19): content scrolls,
   acknowledgement/actions do not.
5. **The exercise color owns the screen**: LOG/Start buttons, the
   Now-logging banner, and the pad all take the active exercise's
   color (01, 13, 17, 20).
6. **The 5-tab bar and floating Home pill are constant** across tabs
   (01–08, 17, 21, 22).
