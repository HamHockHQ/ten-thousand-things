# Ten Thousand Things — Push-Up Tracker: One-Prompt Build (v10)

Build the complete push-up challenge tracker in any capable AI — Muse, ChatGPT, Gemini, Grok, Copilot, or another assistant that can create an interactive app or web page — with a single paste.

**Version 10 — updated December 20, 2026.** What changed since v9:
- **Learn Mode — teach-by-example motion counting (app build)**: a template library per exercise (named templates with placement categories, exactly one active), training sessions of up to 10 sets with stated reps and a get-ready countdown, a gyro review screen (accel + gyro scope, draggable trim, add/move/delete rep markers, define-one-rep + Analyze, confirmed markers as the single source of truth, confirmed reps only pool into the template), a 9-channel banded-DTW engine with versioned templates (v1 2-channel templates keep working), streaming live counting for Start Workout with a guarded bump fallback, and interrupted-recording recovery. Training reps log to the main count.
- **Quick tips**: a Today-tab coaching card whose tips cite your own data in a "Why this tip:" evidence line — no invented numbers.
- **Weighted sets (kid-on-back)**: an optional added weight (1–200 lb) carried on each set while the toggle is on; weighted sets count fully, and weighted reps/sets and total load are tracked.
- **Day-end default is now 1:00 AM** the next day (was 10:00 PM), still adjustable per day and resetting daily.
- **Sync integrity for the app build** (where a sync store is configured): sync identity minted once at save, serialized pull-then-push cycles, pull-side dedupe on exercise + reps + date + exact timestamp, deletion tombstones, and a write-only sync token that is never displayed. The app build has no export/import buttons; the standalone build keeps Export/Import and its optional sync token.
- **Surface honesty**: Voice Mode (speech-recognition counting) and Camera Coach (camera counting) are **standalone single-file build only** — the app build does not have them. The app build's only voice feature is Nose Mode's spoken count every 10 reps.

What changed in v9 (kept): the screenshot-gallery visual reference section, the demo tour (app surface only), the optional rewards/tip panel with owner placeholders, the optional single-file sync section, stricter Nose Mode layout and robustness rules, and the strict-sequence Voice Mode counting rule.

Everything from v6 still holds: the prompt below is **fully self-contained and carries every link inside it**; the app **opens on the Log tab**, uses **5 tabs**, has the **huge one-tap logging screen** and the **floating Home button**; and there is a **short bootstrap prompt** (below the main prompt) for pointing your AI at this file instead of pasting the long version.

No coding needed. Your numbers stay in your own copy, private to you.

## Links (also inside the prompt)

- **Live demo page:** https://muse.ai/s/push-up-tracker-demo-page-xtc6xx6xx7bw4xf/qDCSPZPbLwPXKd3-tYsE9XPMP-9V1-8Uh0QsXU98E3g
- **Join Muse:** https://muse.ai/join — redeem invite code **A6W679** in Settings within 48 hours of joining and both sides get 1 billion Muse tokens
- **Tip jar (optional, never required):** https://ko-fi.com/tenthousandthings

## Reference docs in this repo (for builders who want the exact numbers)

The prompt below is self-contained — none of these are required to build from it. They exist so a copy can match the original's behavior exactly, not just its design:

- **`docs/SYNC.md`** — the app build's sync contract: endpoints, payload shapes, the mint-once identity rule, pull-side dedupe, deletion tombstones, the write-only token, and what a replacement sync worker must implement.
- **`docs/LEARN-MODE-CONSTANTS.md`** — every Learn Mode tuning constant: the 9 channels and their weights, DTW band and cycle length, the threshold calibration formula and reject tightening, the streaming matcher's parameters, and the bump-fallback numbers. (Trained templates themselves are personal data and are never in the repo; new copies train their own from these constants.)
- **`GRAB_GUARD_BUILD_NOTE.md`** — the standalone build's current addition: the rotation-gated pocket filter for Bump Mode, with its constants and validation results.

## How to use it

1. Copy the entire prompt in the code block below, from `Build me a personal push-up challenge tracker` to the end of the block.
2. Paste it as the first message in a new chat with your AI.
3. Answer the few setup questions it asks (or just say "defaults"). Everything else has a sensible default.
4. Use the tracker it builds. If a feature is missing, reply: "Check your acceptance checklist and add what's missing."

Want different numbers? Change the defaults under "Make it yours" before you paste, or just tell the AI afterwards, for example "make my daily target 100" or "add burpees."

## The prompt — copy everything in this block

```text
Build me a personal push-up challenge tracker called "Ten Thousand Things". Build the complete app now, in this one response — do not just describe it, plan it, or ask me to confirm the design first. If your platform can create an interactive app, page, artifact, or canvas, build it there. Otherwise, build it as a single self-contained HTML file I can open in a browser. Ask me only the setup questions listed at the end, and use the defaults below for everything else.

LINKS — READ THIS FIRST
- This prompt is self-contained: everything you need to build the tracker is in the text below. You do NOT need to open, fetch, or wait for any link, file, demo, or external reference, and you must not stop or stall because a link is missing — there is nothing to fetch.
- For reference only (never required to build): the live demo page is https://muse.ai/s/push-up-tracker-demo-page-xtc6xx6xx7bw4xf/qDCSPZPbLwPXKd3-tYsE9XPMP-9V1-8Uh0QsXU98E3g — the tracker you build for me should match what that demo shows, as fully described in words below.
- If your platform is Muse and I am new to it: I joined at https://muse.ai/join and can redeem an invite code in Settings within 48 hours of joining for bonus tokens. This has nothing to do with building the tracker — never block the build on it.

VISUAL REFERENCE — SCREENSHOTS OF EVERY SCREEN (USE THEM IF YOU CAN SEE IMAGES)
- The GitHub repo for this project carries a screenshot gallery at `docs/screenshots/` — phone-size (390×844) screenshots of every screen, with an `INDEX.md` mapping each image to its screen and the layout rules visible in it. If you can view images or browse the repo, OPEN THE GALLERY FIRST and build to match the pictures.
- The key shots: 01 main log screen (standalone) / 17 rotary dial + right rail (app), 02 Today, 03 banked reps on a rest day, 04 Exercises, 05 Progress graphs, 06 Your Data / sync panel, 07–08 Reminders (rhythm, snooze/mute, rest-day picker), 09 Nose Mode waiting pad, 10/19 safety modal, 11 Nose settings, 12 Bump settings + meter, 13 live counting, 14 start-delay countdown, 15 Voice Mode, 16 Camera Coach, 18 demo tour, 20 app Nose Mode pad, 21 app Today ring, 22 rewards panel, 23 celebration overlay.
- Precedence rule: where a screenshot and the text below disagree about LAYOUT (sizes, positions, what is on screen), the screenshot wins. Where they disagree about BEHAVIOR (numbers, rules, flows), the text wins. If you cannot view images, ignore this section — the text below is complete on its own and you must not stall.

THE CHALLENGE
- Example defaults (from the original build — if I give you different numbers in the setup questions, use mine instead; never treat these as anyone's real data): Goal: 10,000 push-ups before January 1, 2027. Challenge period: November 11 to December 31, 2026.
- Daily target: 200 push-ups per day nominal. The working target is a dynamic pace target: total remaining divided by the days remaining (including today), rounded up. When I have a rest plan (see REST DAYS), it is total remaining divided by the remaining WORK days instead.
- Active hours: 11:00 AM to the day-end (default 1:00 AM the next day) local time. Timezone default: America/New_York — ask me if mine is different.
- Check-ins: how often the tracker checks in on me. This is a setting I control in the app (see CHECK-IN RHYTHM), starting at every 20 minutes. Suggested set sizes are computed from the current rhythm.

NAVIGATION — FIVE TABS, OPENS ON LOG
- A fixed bottom navigation bar with exactly five tabs, each an icon plus a one-word label: Today, Log, Progress, Exercises, Reminders. Keep the active tab highlighted, keep each tab's state when switching, and never cover page content with the bar.
- The app OPENS on the Log tab — logging a set is the first thing I see and do, with zero navigation first.
- A big floating Home button — a house icon plus the word "Home" — fixed at the bottom right, floating ABOVE everything including the bottom tab bar, visible on every tab. Tapping it always takes me to the Today tab. It is separate from the bottom navigation, not one of the tabs.
- Spacing rule: the floating Home button must never cover a control. Give every page enough bottom padding that the Log card's quick-rep chips and the dial can always scroll clear of it.

CHECK-IN RHYTHM — MY CADENCE, ADJUSTABLE ANY TIME
- A "Check-in rhythm" card that is ALWAYS visible on the Today tab and at the TOP of the Reminders tab. Never bury it in settings.
- A slider from every 5 minutes to every 120 minutes (starts at 20), with a plain-language label for the current band (for example "Catch-up: frequent, small sets", "Normal rhythm", "Focused: balanced", "Deep work: spaced out, fewer interruptions").
- One-tap mode chips: Catch-up · 10, Normal · 20, Focused · 45, Deep work · 60. Tapping one sets the rhythm immediately.
- Live preview while dragging: show how many check-ins are left today at the dragged value and the per-set size that would result. On save (slider release or a mode chip), the rhythm takes effect instantly: the pace plan, every suggested set size, the next-check-in countdown, and my scheduled reminders all re-spread around the new rhythm with no restart.
- Learning: remember every rhythm I save, tagged with weekday-or-weekend and time of day (morning / afternoon / evening). When one bucket has a clear favorite (the same value saved at least 3 times), suggest it back inside the card ("On weekday afternoons you usually pick every 45 min") with a one-tap "Use every 45 min" button and a dismiss option. Show my learned patterns as a small list in the card. Never change the rhythm on your own — only suggest.

REST DAYS — PLANNED DAYS OFF NEVER COST ME
- A "Rest day" card on the Today tab with a toggle for today. On a rest day: my target is 0, reminders stay quiet, the Today tab says it is a rest day, and anything I log still counts as bonus that shrinks what is left in the challenge.
- A weekly rest-day picker on the Reminders tab: None, or one weekday. That weekday is a rest day every week through the end of the challenge, and the picker shows the math ("Every Sunday is a rest day: 43 work days left, target 228 per work day, flat average 196 per day"). A one-off "work today anyway" on the Today toggle overrides the weekly rest day for that date only.
- Rest-aware pace: when any rest plan exists (a weekly rest day, or individual rest days ahead), the pace target and the ahead/behind math spread the remaining reps over the remaining work days, and rest days do not advance the expected total. A planned rest day never shows as behind, and it never breaks my streak: the streak counts days I logged anything, simply skipping planned rest days.
- On a rest day there is no suggested set and no check-in fires; the Reminders tab shows the rest state instead.

THE TODAY TAB — THREE BIG NUMBERS
1. Left today: today's target minus what I have logged today (headline number, big and visual, e.g. a ring or large type). On a rest day this reads as a rest day with target 0. Once I pass the target it flips to "+N" banked (see BANKED REPS).
2. Left in the challenge: 10,000 minus my all-time push-up total, with a progress bar and percentage.
3. Ahead or behind: compare my actual total with where pace says I should be by end of today, using the rest-aware math above. Show "+X ahead" or "X behind" in plain language, and if behind, the extra per work day that closes the gap.
Also show: today's total per exercise, all-time total, current streak (consecutive days I logged anything, planned rest days skipped), max set, the suggested next set with check-ins remaining, the Check-in rhythm card, the Rest day card, and — once today's target is hit — a Replay celebration button and the "Crushed it" pace state (see CELEBRATION).

THE LOG TAB — ABSOLUTE EASIEST LOGGING, NO TYPING REQUIRED
This is the most-used screen: make logging a set as close to zero-effort as possible.
- An exercise switcher as a plain tappable list in a RIGHT RAIL beside the logger: one row per exercise with its name and a stepper (− / +) for nudging the count, plus a star I can tap to favorite it. Favorites sort to the front of the list. A "+ New" entry at the end jumps to the new-exercise form.
- A GIANT rep number (roughly 100px tall) showing the current dial value.
- A ROTARY THUMB DIAL as the primary way to set the count: the dial starts at the amount of my last logged set for the selected exercise; each click or detent of the dial changes the count by ±1; the value is clamped between 1 and 100. The CENTER HUB of the dial is itself a log button — tapping it logs the current value. Show the current smart suggested set size as a star chip beside the dial.
- Quick-amount chips: 5, 10, 15, 20, 25 — plus one star chip set to the current smart suggested set size. Chips and typing are secondary inputs; the dial is primary.
- A huge full-height LOG button running down the side of the log card that reads "LOG {n} {exercise}" with the current value in it.
- A "Copy last set" button that logs my previous set for the selected exercise again in ONE tap; its label shows the value, e.g. "Copy last set: log 15 again". If there is no previous set for that exercise yet, disable it or hide it.
- Typing a count is never required, though let me type an exact number if I want to.
- Every log entry is one set: exercise, reps, date, and time. Never double-count the same set.
- An UNDO BAR: right after a set is logged, show an undo bar for about 6 seconds with an Undo button that removes exactly that set again. Once the bar disappears, the set is final.
- The logger wears the active exercise's color (see PER-EXERCISE COLORS AND ICONS): a colored "Now logging" banner names the exercise, and the dial, the LOG button, and the exercise rail all take its color.

QUICK-LOG GESTURES: SETTINGS BEHIND A COG
- The Log card header has ONE icon-only settings cog (a gear, no text label). The quick-log options live behind it, closed by default, so the card stays clean. Inside: a gesture choice with plain-language hints: "Double-tap or hold", "Double tap to log", "Hold to log", "Buttons only". My choice persists.
- Double-tap to log: double-tapping the giant number logs the current dial amount. The window is a relaxed 0.7 seconds between taps. Double-tapping anywhere else on the log card (but not on a control like the dial, chips, or buttons) also logs it. One double-tap logs exactly one set.
- Hold to log: pressing and holding the giant number for about 650ms logs it. Show a ring around the number that fills as I hold, so I can see it working.
- Scroll arbitration: if my finger moves more than about 10px during a press, treat it as a scroll or drag and cancel the gesture. Only a stationary double-tap or hold logs.
- Suppress the iOS text-selection and callout popup on the big number (no copy menu when I double-tap it).
- Feedback: when a gesture logs, show a "+N logged" burst right at the point I tapped, staying for over 2 seconds so I can read it, and vibrate briefly where the platform supports it (note: iOS Safari ignores vibration, so the visual burst has to carry it there).
- Lockout: after a successful quick-log, gestures pause for 10 seconds and the big number shows the countdown. This stops an accidental second gesture from double-logging. The LOG button, Copy last set, and the missed-sets logger below stay live during the lockout.

FORGOT TO LOG SOME SETS? BACKFILL WITHOUT INFLATING MAX SET
- A card titled "Forgot to log some sets?" on the Log tab, COLLAPSED by default, under the main logger.
- Inside: log missed sets as SEPARATE entries dated today. Two ways: (1) pick how many identical sets (1 to 5) of the current dial value; (2) type a comma-separated list like "12, 10, 8". Either way each set becomes its own entry, so my totals rise while my max set stays honest. Show a confirmation listing what was logged, e.g. "Logged 3 separate sets: 12 + 10 + 8 ✓".
- Recent sets: the list of my sets (with delete) lives behind a collapsed summary header that reads like "Recent sets · 4 today · 31 total". Collapsed by default.
- Split: every recent set of 2 or more reps has a Split action that replaces it with two entries of near-halves (15 becomes 8 + 7) on the SAME date, so a set I logged combined stops counting as my max.

CELEBRATION: WHEN THE DAY'S TARGET LANDS
- The moment a logged set takes me to or past today's push-up target, fire a celebration: confetti falling over the screen plus a flexing smoothie cup character (a smoothie, never a beer — this is a workout app), with a short "Goal smashed!" message.
- It fires only on the set that crosses the target, at most once per day, and never during rest days (target 0) or from backfill that does not cross the target.
- After today's target is complete, show a "Replay celebration" button on the Today tab so I can fire it again on demand.
- Reaching the full 10,000 fires the celebration too, with a completion message.

CRUSHED IT — THE PACE-TARGET STATE
- Separate from the celebration above: the target here is the dynamic daily pace target (total remaining ÷ days remaining, or ÷ remaining work days when a rest plan exists) — never a fixed 200.
- When my logged total for today reaches that pace target, the Today tab shows a "Crushed it" state for the rest of the day.
- "Crushed it" never shows on a rest day. The confetti-and-smoothie celebration stays tied to the set that crosses today's target; if the same set also reaches the pace target, fire the celebration once and keep "Crushed it" showing on Today afterwards.

BANKED REPS — WHAT HAPPENS AFTER "CRUSHED IT"
- The moment today's logged reps pass the daily pace target, the Today headline flips: instead of counting down, it shows "+N" (the surplus) with the label "Banked today (pace target T — crushed)".
- Directly under it, a banked line appears (hidden whenever there is no surplus) with two parts: (1) an encouragement line that rotates daily — four variants cycled by day of year: "You've banked N for tomorrow. Future You is already doing a little happy dance." / "N in the bank. The finish line just got closer, and nobody had to do math but us." / "Target crushed, plus N extra for the vault. Somewhere, a couch is jealous." / "N bonus reps, banked. That's not showing off — that's compound interest."; (2) the relief math in plain words: "Every extra rep today takes ~R push-ups off each of the D days left. Future You says thanks." — where R = surplus ÷ D and D = the days remaining AFTER today (work days when a rest plan exists, calendar days otherwise). Round R to a whole number when it is 10 or more, to one decimal when it is at least 0.05; below that, say instead that every extra rep "shaves a sliver" off each remaining day. On the final day, replace the relief line with "That was the last day on the calendar — from here, it's all gravy."
- Rest days bank too: the target is 0, so every rep logged on a rest day is surplus. The headline reads "Rest" with the label "Rest day: target 0", and the banked line says "Rest day, and you still banked N. Recovery with a bonus round." plus the same relief math over the remaining work days.
- Below target, nothing changes: the headline counts down what's left, and the banked line stays hidden.

HANDS-FREE COUNTING — NOSE MODE (WITH BUMP MODE), VOICE MODE, CAMERA COACH
Four extra ways to count and log a set when my hands are busy. Each one logs through the same set-logging path as the dial and the LOG button, so totals, max set, pace, and celebrations all treat them identically.
- Nose Mode layout (build exactly this): a full-screen fixed overlay that fits a single phone viewport (design for 390×844) with no scrolling and no content below the fold. Nearly the whole overlay is the tap pad. The giant count is centered on the pad and the exercise name label sits at the top INSIDE the pad's bounds — both fully visible, never clipped by the pad's edge and never overlapped by a notch, badge, or other element. All settings live behind a gear/settings toggle and are COLLAPSED by default; opening settings shows them as a compact panel over the pad, and no setting is ever stacked in a long scrolling list on the main view. The main view shows only: the pad with its count, the waiting/start state, and the Start / Log / Undo / Reset controls.
- Nose Mode robustness (non-negotiable): feature-detect and guard every optional API — AudioContext/WebAudio, DeviceMotionEvent, navigator.wakeLock, speechSynthesis, SpeechRecognition. Wrap their setup in error handling so a missing, denied, or throwing API degrades gracefully (that feature turns off, a short note may show) and NEVER crashes the pad, blocks opening/closing, or stops tap counting. Remove motion listeners, stop recognition, release the wake lock, and cancel animation frames when the pad closes.
- Nose Mode: a full-screen counting mode, launched from a tall button on the Log tab. Nearly the whole screen becomes one giant tap pad I can hit with my nose between reps; the count starts at 0 and each accepted tap adds one rep. An adjustable anti-double-tap time lock gates counting: a slider from 0.25 to 3.0 seconds (default 0.5s, persisted) sets the minimum gap between counted taps, and a tap that lands faster than the lock since the last counted tap is rejected with a red "Too fast!" flash — silently, with no buzz or reject sound of any kind — and does NOT reset the cooldown. The first time a tap is rejected, a "Decrease time lock" button appears next to the slider and stays pinned for the rest of the session; each press loosens the lock by a step (down to the 0.25s floor) and persists the new value. Feedback: a short beep per counted rep that rises in pitch as the count climbs, a brighter chime every 10 reps, and an optional "Speak count every 10" toggle (off by default) that speaks the count aloud at each multiple of 10 — this spoken-count output (speech synthesis) is the app build's only voice feature; there is no voice-input counting in the app build. Show the reps-per-minute rate and a cooldown bar that refills over the lock window. Target chips (Off / 10 / 20 / 30) set a goal for the set, highlight as I reach them, and flash when I hit the target. A Log button ends the set and logs the counted reps as one set through the normal log path; Undo, Reset, and Cancel buttons are also on the pad and never count as reps. After logging, a rest banner counts down a rest period (default 60 seconds; selectable 30 / 60 / 90 / 120 seconds). Keep the screen awake while Nose Mode is open where the platform supports it (wake lock), and let the spacebar or Enter key count as a tap.
- Pocket start (the waiting state): Nose Mode opens in a waiting state — the pad shows the configured start-tap count (e.g. "3×") with "fast taps to start" and the hint "Pocket rules: tap your leg over the phone — or press Start below", and NO reps are logged in this state. A burst of rapid taps on the pad starts the session: taps landing within 400ms of each other accumulate (progress dots — ●●○ — show the burst building, and each burst tap plays a soft tick that rises in pitch); reaching the configured count fires a three-note start chime and starts the session. The tap count is configurable from "Start taps" chips in the pad's settings (2× / 3× / 4× / 5× / 6×, default 3) and persists. The point is starting hands-free with the phone already stashed — in a pocket, tapping your leg through the fabric works. A "▶ Start counting" button does the same job. Once a session is live, rapid taps are just ordinary reps through the normal time lock — the gesture never restarts or double-starts a live session. The Reset button returns the pad to the waiting state, as does reopening Nose Mode.
- Start-delay countdown: a Start delay setting in the pad — chips Off / 3s / 5s / 10s / 15s plus a slider for any value 0–30 seconds (persisted; labeled "Start delay seconds — stash the phone, then counting begins"). When a session starts (by gesture or button) with a delay set, the start chime plays, then the countdown runs: the giant number shows the whole seconds left, the pad reads "Counting starts in…" and "Nothing counts yet — jostle away, get set", and ALL input is ignored — taps and motion count nothing and trigger no rejections — while I get the phone settled. The Start button becomes "▶ Start now — skip the countdown" and ends the wait immediately. When the countdown reaches zero, a two-note go chime sounds (with a vibration pulse where supported) and counting goes live; at that exact moment the bump detector discards its baseline so the first motion sample re-seeds it — the position the phone settled into during the countdown can never count as a rep. With no delay set, starting goes straight to live with just the start chime (no go chime stacked on top).
- Nose Mode safety & how-to modal: the first time I open Nose Mode, show a safety modal before the pad — hands-free counting safety guidance with a liability disclaimer, a short how-it-works page (with a simple looping visual demo), and a page explaining the controls (time lock, Decrease time lock, target chips, speak toggle). It requires tapping "I understand" to continue, can be reopened any time from a "Safety & how-to" button on the pad, and reappears on its own every 30 days. The guidance recommends resting the phone on something with a little give — a folded towel or T-shirt works well — so the surface absorbs some of the tap if I misjudge the distance, instead of my nose hitting an immovable object; the phone just needs to stay flat and settled so it does not slide or tip mid-set.
- Bump Mode: an input selector inside Nose Mode — Touch, Bump, or Both (persisted). In Bump or Both, count reps from the device accelerometer (devicemotion events) as well as or instead of screen taps: track the acceleration magnitude against a slowly updating baseline, and when a jolt spikes past a threshold, count one rep through the exact same counting path as a tap — the same time lock applies, so a bump inside the lock window never counts. The detector re-arms only after the signal settles back below a lower level (about 40% of the threshold), so one chest bump — including its jiggle, and even through a cushion or folded shirt — counts exactly once. A sensitivity slider sets the threshold, and a live bump meter on the pad shows the current jolt level against the trigger line, so I can calibrate with one test thump before starting a set. Bump-counted reps flash the pad in a visibly distinct color from touch-counted reps. On iOS, request motion permission as part of tapping the Bump or Both option (that tap is the user gesture); if permission is denied, stay in Touch mode and show a short note. If the device or browser has no motion support, Bump quietly stays unavailable and Touch keeps working. In Bump-only mode, pad taps never count as reps; in Both mode, taps and bumps share the one counting path and the one time lock, so the two can never double-count each other.
- Voice Mode (standalone single-file build only — the app build does not have it): a counting panel that uses speech recognition (the Web Speech API) to count reps I say out loud. It counts only while the panel is open and stops listening when I close it (Cancel, Log/Done, or toggling the panel off all stop recognition). The counting rule is strict sequence: a rep counts ONLY when the spoken number is exactly the next expected count (1, then 2, then 3, …). Parse digits and number words, including compounds ("twenty one", "twenty-one" → 21), hundreds ("one hundred five" → 105), and common recognition homophones (won→1, to/too→2, for→4, ate→8). Out-of-sequence numbers, repeats, and interim recognition results are ignored, so nothing can double-count. Each counted rep plays a short soft confirmation tone (guarded WebAudio — no tone on failure, never a broken count) and the panel shows the last transcript it heard. If the API or microphone is unavailable, show a short "not supported here" note in the panel instead of failing.
- Camera Coach (standalone single-file build only — the app build does not have it): counts reps from the camera by motion detection — it smooths the vertical centroid of changed pixels between frames and counts a rep on a two-threshold hysteresis cycle (down past one threshold, back up past the other), so one rep counts exactly once. No external pose-estimation runtime or model download.

LEARN MODE — TEACH IT ANY MOVEMENT BY EXAMPLE (APP BUILD)
Learn Mode counts reps from the phone's motion sensors by learning MY movement, so it works for any exercise and any phone placement. It lives in a "🧬 Learn mode" card at the top of the Log tab and opens as a full-screen overlay. Raw recordings stay on the device; only the distilled template (a short numeric signature) is kept.
- Template library: every exercise has its own library of named motion templates (create, rename, delete). Exactly one template per exercise is ACTIVE — the one Start Workout counts with. A template has a placement category: Pocket, Right hand, Left hand, In hand, On floor, or Other. Name presets to offer: Quick reps, Slow reps, Weighted vest, No shoes, Shoes on, Outside, Second phone in hand, Wide grip, Diamond. A new copy starts with three EMPTY starter templates (Pocket — everyday / In hand — standard / On floor — standard) — no pre-trained signatures ship with it; a template counts nothing until I train it.
- Training a template: I record a training session of up to 10 sets. For each set I state how many reps I did; a get-ready countdown (default 5s, settable 0/3/5/10) runs with recording off while I stash the phone. Recording captures the motion stream; afterwards the app suggests a trim (automatic peak-window detection) and I can adjust start/end trims by hand — pocketing and setup junk at both ends must be excludable. The stated reps from a training session also LOG to my main count like any other set.
- Gyro review screen: after recording, show the set on a two-lane scope — acceleration in one lane, rotation (gyro) in the other — on one timeline that works fullscreen and in landscape. Detected reps appear as markers/bands, tiered: solid (confident), borderline, and ones I added by hand. I can: drag to select the workout region (that sets the trim, with draggable trim handles synced to the trim sliders), tap empty space to add a missed rep marker, drag a marker to move it (even right next to another), tap a marker to select it and Delete to remove it completely. One single "Analyze" button with one status line (no overlapping duplicate analyze buttons). "Define one rep": I mark one clean rep, and Analyze searches the recording for matching signatures (sliding-window DTW) and proposes the rest. The confirmed marker count is the single source of truth everywhere — the headline, the analysis summary, and what gets pooled must all agree with the markers, never a second count from a separate peak finder.
- Pooling: only reps I CONFIRM pool into the template — each pooled set contributes its pointwise-median cycle; the template stores the median cycle, a DTW distance threshold calibrated from my own cycles (leave-one-out), the median rep period, and the cycle/hump shape. Rejecting a proposed rep tightens the saved threshold (about 10% per rejection signal) so the same junk is not proposed again.
- The counting engine: recordings carry up to 9 channels — the legacy two (acceleration-deviation magnitude and rotation magnitude) plus per-axis acceleration (x/y/z), per-axis rotation (alpha/beta/gamma), and gravity tilt (the angle between the current gravity vector and the recording's mean gravity direction). Detrend only — never per-channel z-normalize (that makes unlike movements match). Matching is banded DTW (band 6, cycles resampled to 32 points) against the active template, combining per-channel distances with the legacy channels weighted first, axes at half weight, tilt lowest. Templates are versioned: a v1 (2-channel) template keeps working forever — when counting against one, project the live recording down to its 2 channels. No stored template is ever migrated or rewritten.
- Start Workout (live counting): counts causally as I move — no peeking at future samples and no knowing the count in advance — using a streaming matcher in the style of SPRING (streaming DTW subsequence search) against the active template, with a period gate learned from the template's median period that still accepts reps as I fatigue and slow down (up to ~40% slower by the end of a set), and a refractory tied to the period. If no trained template matches (or none exists), fall back to Bump-style motion counting guarded by a Grab Guard (a freeze that ignores grab/pocket handling spikes, with rotation-spike clipping). When a workout finishes, the counted reps log immediately through the normal log path; the done screen offers a fix-the-count rescue input if the count was wrong.
- Interrupted recordings: the in-progress recording is mirrored to local storage as it goes; if the screen locks, the page is killed, or the app crashes mid-set, reopening shows an "A set was interrupted" recovery card that restores the recording (mirror kept at most 2 hours) instead of losing the set. Keep the screen awake while recording where the platform supports it.

QUICK TIPS — COACHING THAT CITES MY OWN NUMBERS
- A "Quick tips for you" card on the Today tab shows short coaching tips computed from MY OWN recent data, each with a "Why this tip:" line citing the evidence it came from (for example: "On 2026-12-19 your sets fell from about 22 early on to 11 late in the day" behind a shrink-the-sets-when-fatigued tip, or my current max set behind a test-your-max-when-fresh tip). Tips rotate from a small built-in library (fatigue management, stretching between sets, fresh max testing, and similar); a tip with no evidence from my data says so plainly ("Good for every day of a high-volume challenge like this one"). Never invent numbers for a tip.

WEIGHTED SETS — THE KID-ON-BACK OPTION
- A "🧒 Fun extra — kid on back" option in the Log settings: a toggle plus a weight input (1–200 lb, input starts at 35). While it is on, every set I log carries that added weight (stored on the set as addedWeightLb) and still counts FULLY toward all totals, pace, and max set — it is a fun extra, never a penalty or a multiplier. The dashboard tracks weighted reps and weighted sets (today and all-time) and total load in pounds. "Copy last set" preserves the weight of the set it copies, and Split keeps the weight on both halves.

THE PROGRESS TAB
- Track my max set (most reps in one go) for every exercise, all-time and over time.
- Show a graph of my max set by day so I can see the progress line, and a graph of daily totals.
- Analytics: weekly totals and trend (this week vs. last week), totals per day for the last 7 days, best day, average per active day, average set size, sets per day, best single set, and current streak. Keep charts readable on a phone.
- Streak counter with a small celebration at streak milestones (3, 7, 14, 30 days), and achievement badges for milestones such as first 100, 1,000, 5,000, and 10,000 total push-ups, a new max-set record, and a perfect 200 day.
- A "Shake It Up" random mini-challenge (also fine on the Log tab): deals a random challenge — a different rep count, a variation (wide, diamond, slow, or incline push-ups), squats or sit-ups instead, or a beat-your-max-set attempt — which I can accept (and log with the logger) or re-roll.

THE EXERCISES TAB
- A card for every exercise — built-in and custom. The card always shows its name, today total, all-time total, max set, and a Log button; its recent sets and daily-target editor start COLLAPSED behind a Details toggle.
- Each card's Log button jumps straight to the Log tab with that exercise selected and ready.
- A "+ New exercise" form (also fine on the Log tab): I type a name (for example burpees, planks in seconds, or lunges) and optionally a daily target, and it starts tracking immediately — its own dial logging, today total, all-time total, max set, recent sets, and a place in the smart set suggestions if it has a daily target.
- Let me remove a custom exercise (with its sets) without losing the built-in ones.
- Pre-built exercises: push-ups (with the 10,000 challenge target), squats, and sit-ups. Squats and sit-ups track today, all-time, max set, and recent sets, with no fixed daily target unless I set one.

PER-EXERCISE COLORS AND ICONS
- Every exercise has its own color and icon, assigned from a fixed 6-color palette: push-ups are lime, squats are orange, sit-ups are cyan. A newly added exercise takes the next palette color in order, and after the sixth the palette recycles from the start.
- The active exercise's color drives the logger: the "Now logging" banner, the dial, the LOG button, and the exercise rail all take its color, so I can tell at a glance which exercise I am about to log.
- Each exercise has a color picker (on its Exercises-tab card or its rail row) with the 6 palette swatches plus a custom color option; picking one recolors that exercise everywhere immediately and persists.

THE REMINDERS TAB — RHYTHM, SMART SUGGESTED SETS, REST, SNOOZE, MUTE, DAY-END
- The Check-in rhythm card sits at the TOP of this tab (see CHECK-IN RHYTHM).
- Smart suggested sets (the most important calculation): at any moment, show exactly how many reps of each targeted exercise I should do in my next set, assuming the same amount at each remaining check-in until the day ends. Formula per exercise: suggested set = ceiling(reps remaining today / check-ins remaining), where check-ins remaining = the number of rhythm-length slots left between now (or the end of an active snooze, if later) and the day's end time, at my CURRENT rhythm setting. Show the check-ins remaining next to the suggestion, and recalculate live whenever I log, snooze, mute, change the rhythm, change the day-end, or add a targeted exercise. If a target is met, or today is a rest day, or the day is done, say so instead of suggesting more.
- Weekly rest-day picker (see REST DAYS).
- Snooze for any duration: a slider (15 minutes to at least 12 hours) — for example I snooze 2 hours for a nap and reminders stay quiet, then resume on their own.
- Mute for the rest of the day: one tap, reminders stop until tomorrow's start time. Mute for a week: one tap, for vacations.
- Adjustable day-end ("Stop time today"): default 1:00 AM the next day, a slider control (15-minute steps) I can move earlier or later on the fly (up to 2:00 AM); the smart suggestions use the new end time immediately. The day-end applies to today only — each new day starts back at 1:00 AM.
- Show the current pause state clearly ("Snoozed until 2:26 PM", "Muted for today", "Muted until [date]", "Rest day today") with one tap to cancel and resume, plus a dot or badge on the Reminders tab icon while any pause or rest day is active. While snoozed, muted, or resting, no reminders fire and nothing is logged as a miss.

REMINDERS
- If your platform supports scheduled or recurring tasks, set up a recurring reminder at my current Check-in rhythm (every 20 minutes to start) between 11:00 AM and the day-end time that: tells me how many I have left today and my running total toward 10,000, suggests the current smart set size, and asks how many I did. When I change the rhythm in the app, reschedule future reminders to the new cadence. On rest days, send nothing.
- Each reminder accepts: a tap on "Done — log 10" (logs 10 push-ups), a tap on "Skip this one" (logs nothing), a spoken or typed number (logs that many), or "yes" (logs the suggested set). Log each answer exactly once, and check the tracker first so a set I already logged with the dial is never logged twice.
- If your platform cannot schedule reminders, say so plainly, skip nothing else, and instead put a visible next-check-in countdown in the app based on the current rhythm, shown on the Reminders tab.
- Stop reminders after December 31, 2026, and end with one final message showing my total.

GOALS IN THE HOST APP
- If your platform has goals, habits, or to-dos, also create: (1) a main goal "10,000 push-ups before January 1, 2027", (2) a nested daily habit "200 push-ups a day", and (3) a goal for improving my max set. Connect them to the same numbers as the tracker. If your platform has no goals feature, skip this silently and keep everything in the tracker.

DEMO TOUR (APP SURFACE ONLY)
- The app build includes a demo mode with a guided tour: demo mode loads clearly labeled SAMPLE data (a banner says so) so a first-time user can see the tracker populated without touching their real log.
- Tour steps highlight the REAL element each step describes (a spotlight/outline around that element, never the whole screen). Stepping scrolls the target fully into the visible area NOT covered by the caption card, and the card is placed so it never covers the element (card at the bottom when the element is in the top half, at the top when it is in the bottom half). The card always renders fully inside the phone viewport including safe areas, with all its buttons visible.
- Captions are at most two short lines each — no paragraphs.
- The standalone single-file build has NO tour and NO demo mode; its Nose Mode safety modal carries the how-to pages instead. Do not invent a tour there.

OPTIONAL REWARDS / TIP PANEL (PLACEHOLDERS — OMIT IF UNSET)
- The app build may show a rewards panel at the very bottom of the Log tab with two optional slots: (1) an invite/referral slot using the placeholder [YOUR_INVITE_CODE] and (2) a tip-jar slot using the placeholder [YOUR_TIP_LINK], with tip tiers of $1 / $3 / $5 (the $3 tier labeled as the namesake treat, e.g. "The smoothie" in the original design — rename it to whatever fits your version).
- These placeholders belong to whoever builds the copy. If they are left unset, OMIT the panel entirely — never ship anyone else's real code or link, and never invent one.

OPTIONAL SYNC (SINGLE-FILE BUILD)
- The standalone build has a "Your data" panel: Export, Import, and an optional "Set sync token" button. With a token set, sets also copy to a sync backend at [YOUR_SYNC_BACKEND_URL] — the builder's OWN small service (the original used a Cloudflare Worker + Durable Object shared-log store). The token is stored only in the browser, never in the data blob and never in any shared file. Entries carry uid/synced flags; deletes queue as tombstones so they propagate. Without a token the tracker is fully offline and loses nothing.
- The app build keeps its counts on-device and has no sync in v1.
- App build background sync (where the platform provides an external sync store): two-way sync runs as one serialized cycle (pull, then push) on a regular cadence (the original uses a scheduled 15-minute refresh) and on demand. Each set's sync identity (external id) is minted exactly ONCE, at the moment the set is saved, and reused on every retry — never re-minted. Sync cycles never overlap: a trigger that arrives while a cycle is running is skipped, not stacked. Pull-side dedupe: refuse an incoming copy that matches an existing local set on exercise + reps + log date + exact creation timestamp, even if its sync identity differs. Deleting a set queues a deletion tombstone that propagates the delete on the next push; the store confirms pushed identities so they are never resent. The sync token/URL is stored server-side only, is write-only, and is never returned by any action or shown on any page. There is no export/import button in the app build — the full log is available to external tools as structured data (every set with its ids, exercise, reps, date, creation time, and added weight).

DATA AND DESIGN
- Save everything persistently in my own account or device (the platform's storage, or browser local storage for a single-file build) so closing and reopening loses nothing. Start my log EMPTY — never seed my copy with sample or demo data. My data is private to me — do not publish it or share it.
- Standalone single-file build: add Export and Import (JSON or CSV) so I can back up my sets and move to another tool without losing history. App build: no export/import buttons — my full log stays available as structured data through the app's data actions (see OPTIONAL SYNC).
- Mobile-first, clean and visual: the big numbers readable at a glance, large tap targets everywhere, progress bars, simple charts. No account sign-up, no ads, no paywall.

SETUP QUESTIONS — ASK ME ONLY THESE, THEN FINISH THE BUILD
1. What name should the tracker use for me? (Skip if you already know it.)
2. Am I starting from zero, or do I already have push-ups to log? If I give you a number, log it as my starting total.
3. Keep the defaults — 10,000 total, 200 a day, 11:00 AM start, 1:00 AM (next day) end, check-ins every 20 minutes to start (adjustable in the app from 5 to 120) — or change any of them?
4. Do I want the recurring reminders set up, if your platform supports them?

ACCEPTANCE CHECKLIST — VERIFY BEFORE YOU PRESENT IT TO ME
- [ ] The app opens on the Log tab, and the bottom bar has exactly five tabs (Today, Log, Progress, Exercises, Reminders) with icons and labels; the floating Home button is visible above everything on every tab, jumps to Today, and never covers the quick-rep chips or the dial.
- [ ] Logging is zero-typing: giant number, rotary thumb dial (starts at my last set's amount, ±1 per click, clamped 1–100, center hub logs), quick chips (5/10/15/20/25 plus the suggestion star chip), and a huge full-height LOG button — and both "Copy last set" and the gestures work, logging exactly one set per gesture.
- [ ] The Log card's quick-log options hide behind the icon-only cog, closed by default; the gesture choice (double-tap or hold / double tap / hold / buttons only) persists.
- [ ] Gestures: double-tap within 0.7s logs; a 650ms hold logs with the ring filling; a drag of more than about 10px scrolls instead of logging; the iOS selection/callout popup never appears on the big number; a "+N logged" burst shows at the tap point; after a quick-log the number counts down a 10-second lockout while the LOG button still works.
- [ ] Exercises sit in a plain tappable right-rail list with steppers; starring one moves it to the front and it stays there.
- [ ] "Forgot to log some sets?" starts collapsed; logging missed sets adds them as separate entries (totals rise, max set unchanged); Split turns one entry into two near-halves on the same date; Recent Sets starts collapsed behind its summary header.
- [ ] Today tab shows left today, left in the challenge, and ahead/behind pace, updating instantly when I log.
- [ ] The Check-in rhythm card is on Today and at the top of Reminders: the slider runs 5 to 120, the four mode chips set it in one tap, dragging previews check-ins left and per-set size, and saving instantly re-spreads today's suggested sets.
- [ ] After I save the same rhythm at least 3 times in the same weekday/time-of-day bucket, the card suggests it back with a one-tap Use button, and my learned patterns appear in the card.
- [ ] Rest days: the Today toggle sets target 0 and quiets reminders while logging still works as bonus; the weekly picker sets one weekday; with a rest plan the pace target is per work day, and a planned rest day shows neither as behind nor as a broken streak.
- [ ] Hitting the daily target fires the confetti and smoothie-cup celebration exactly once that day, and a Replay button appears on Today afterwards.
- [ ] Reaching the dynamic daily pace target (remaining ÷ days left, never a fixed 200) shows the "Crushed it" state on Today, and it never appears on a rest day.
- [ ] After logging, an undo bar shows for about 6 seconds and Undo removes exactly that set.
- [ ] Per-exercise colors: push-ups lime, squats orange, sit-ups cyan; a new exercise takes the next palette color (recycling after six); the active exercise's color tints the "Now logging" banner, dial, LOG button, and rail; the color picker offers 6 swatches plus a custom color.
- [ ] Nose Mode: launching it takes over nearly the whole screen as one giant tap pad counting up from 0; taps faster than the time lock (default 0.5s, slider-adjustable 0.25–3.0s, persisted) are rejected with a "Too fast!" flash and do not reset the cooldown; the first rejected tap makes a "Decrease time lock" button appear and stay pinned, and pressing it loosens and persists the lock; beeps rise in pitch per rep with a chime every 10 and an optional speak-every-10 toggle; target chips mark set goals; Log ends the set through the normal log path and starts the rest countdown; the screen stays awake while the pad is open.
- [ ] Nose Mode safety modal: it appears before the first use of Nose Mode, requires the "I understand" acknowledgement, reopens from the "Safety & how-to" button, reappears every 30 days, and its guidance recommends a surface with a little give (a folded towel or T-shirt).
- [ ] Bump Mode: the input selector offers Touch / Bump / Both and persists; a jolt past the threshold counts exactly one rep and its jiggle does not re-trigger before the signal settles; the time lock applies to bumps too; the live bump meter shows the jolt level against the trigger line and the sensitivity slider changes the threshold; bump counts flash a distinct color.
- [ ] Banked reps: passing the day's pace target flips the Today headline to "+N" with the "Banked today (pace target T — crushed)" label; the banked line under it shows a daily-rotating encouragement and the correct relief math (surplus ÷ days left after today — work days when a rest plan exists); reps logged on a rest day bank the same way; below target the banked line is hidden.
- [ ] Pocket start: Nose Mode opens in the waiting state and logs nothing there; a burst of the configured number of rapid taps (default 3, settable 2–6, gaps up to 400ms, progress dots showing the burst) starts the session with the start chime; too-slow taps never start it; the Start button also starts it; rapid taps during a live session count as ordinary reps; Reset returns to waiting.
- [ ] Start-delay countdown: with a delay set (chips Off/3/5/10/15s or slider to 30s, persisted), starting runs a countdown during which taps and bumps count nothing and nothing is rejected; the go chime fires at zero; the bump baseline re-seeds at go so the phone's settled position never counts as a rep; "Start now" skips the countdown.
- [ ] Silent rejections: a too-fast tap in Nose Mode produces no sound at all — only the "Too fast!" flash — while counted reps still beep, every 10 still chimes, and the start and go chimes still play.
- [ ] Nose Mode layout: at 390×844 the pad fills the viewport with no scrolling; the count and the exercise label are fully inside the pad and unclipped; settings are collapsed behind the gear toggle by default; no settings list is stacked on the main view.
- [ ] Nose Mode robustness: with motion permission denied, with audio unavailable, and with wake lock unsupported, the pad still opens, counts taps, logs, and closes with no error and no crash.
- [ ] Voice Mode: the counting panel counts spoken reps via speech recognition only while the panel is open, and logs through the normal log path; only the exact next expected number counts (repeats and out-of-sequence numbers ignored), number words and homophones parse, and the last-heard transcript shows in the panel.
- [ ] Demo tour (app build): demo mode is labeled sample data; every tour step spotlights its real element, fully visible and never covered by the caption card; captions are two short lines or less; the card is fully on-screen at 390×844.
- [ ] Rewards panel: if present, it uses ONLY the placeholders [YOUR_INVITE_CODE] / [YOUR_TIP_LINK] or the builder's own values — and it is absent entirely when they are unset. No third party's real code or tip link appears anywhere.
- [ ] Sync (single-file build): "Your data" offers Export/Import and the optional sync token; the token lives only in the browser; with no token the tracker works fully offline.
- [ ] Camera Coach: the camera counts reps by motion (two-threshold hysteresis over the smoothed vertical centroid of changed pixels, no external pose runtime) and logs through the normal log path.
- [ ] Dial logging works for push-ups, squats, and sit-ups, with recent sets shown, deletable, and no double-counting.
- [ ] "+ New exercise" adds a new tracked exercise; exercise cards start with details collapsed, and each card's Log button lands on the Log tab with it selected.
- [ ] Max set is tracked with a progress graph; analytics and weekly summary exist on Progress.
- [ ] Smart suggested set size is displayed and recalculates after logging, snoozing, changing the rhythm, and changing the day-end.
- [ ] Snooze slider, mute today, mute a week, and adjustable day-end (default 1:00 AM next day, resets daily) all work and show their end time; the Reminders tab shows a pause indicator while any pause or rest day is active.
- [ ] Reminders are scheduled at my current rhythm (and skip rest days), or you have told me plainly that this platform cannot schedule them and added the in-app countdown instead.
- [ ] Streak, badges, and the Shake It Up challenge are in.
- [ ] Learn Mode: the card sits at the top of the Log tab; templates are a named per-exercise library with placements and exactly one active template; starter templates start empty; a training session (up to 10 sets, stated reps, get-ready countdown) logs its stated reps to my main count; the gyro review scope shows accel + gyro lanes with markers I can add, move, and truly delete; one Analyze button; the confirmed marker count is the only count shown or pooled; only confirmed reps pool into the template.
- [ ] Learn Mode live counting: Start Workout counts against the active template with the streaming matcher (fatiguing, slower reps still count), falls back to guarded bump counting with no trained template, logs on Finish, and an interrupted set is recoverable from the recovery card instead of lost.
- [ ] Quick tips: the Today tab shows tips that cite my own data in a "Why this tip:" line, and no tip invents a number.
- [ ] Weighted sets: with the kid-on-back toggle on and a weight set, logged sets carry the weight, count fully toward totals, and weighted reps/sets and total load appear in my stats; Copy last set and Split preserve the weight.
- [ ] Sync integrity (app build, when a sync store is configured): a set saved once appears exactly once after repeated or overlapping sync cycles; a deleted set stays deleted on other surfaces; the sync token is never displayed anywhere.
- [ ] Data persists after closing and reopening, and export works. My log started empty.
Then show me the finished tracker and tell me in two or three sentences how to log my first set.
```

## Short bootstrap prompt — point your AI at this file instead of pasting

If you have this repo (from GitHub or from the downloaded zip), you don't have to paste the long prompt. Give your AI the repo — upload/attach the files, drop the unzipped folder into the chat, or send the repo's GitHub URL — and paste this instead:

```text
Build me my own copy of the "Ten Thousand Things" push-up tracker from the repo I just gave you. Read README.md first, then follow PROMPT.md in that repo as the complete build spec — it is self-contained and includes every link and feature; you do not need anything outside the repo. If you cannot read the repo files, say so and I will paste PROMPT.md instead. Use tracker.html in the repo as the reference implementation of the layout and features. Ask me only the four setup questions at the end of PROMPT.md (or accept "defaults"), build the complete app as my private copy with my log starting empty, run the acceptance checklist from PROMPT.md, and fix anything that fails before showing it to me.
```

If your AI can browse the web, the same works with the repo's GitHub URL alone: send the URL plus the bootstrap prompt above, and it can read README.md and PROMPT.md straight from GitHub.

## Make it yours

Change any of these in the prompt before pasting, or just ask the AI to change them afterwards.

| Setting | Default in the prompt | Change it to |
| --- | --- | --- |
| Challenge total | 10,000 push-ups | Any total that fits your timeline |
| Deadline | January 1, 2027 | Any date — daily pace recalculates |
| Daily target | 200 | Lower or higher, or let pace decide |
| Active hours | 11:00 AM – 10:00 PM | Your waking, workable hours |
| Check-in rhythm | Every 20 minutes to start | Adjustable in the app, every 5 to 120 minutes |
| Weekly rest day | None | Any weekday, or one-off rest days from the Today tab |
| Quick-log gesture | Double-tap or hold | Double tap only, hold only, or buttons only (behind the cog on the Log card) |
| Day-end | 1:00 AM next day, adjustable, resets daily | Earlier or later if you train at different hours |
| Built-in exercises | Push-ups, squats, sit-ups | Keep, remove, or add your own |

## If your AI cannot do one part

Three things depend on the platform, and the prompt already handles all of them:

- **A missing-link complaint.** There is no required link. The full spec and every link are inside the prompt; if an AI says it needs a link or a file, reply: "Nothing is missing — build it from the prompt text alone."
- **Reminders.** Scheduled check-ins need a platform that supports recurring tasks. If yours does not, the AI should say so and give you the in-app countdown on your current rhythm instead — the tracker, pace math, and logging still work in full.
- **Saving your data.** A data-storing tracker cannot be one shared public link that everyone logs into together — each person needs their own copy, in their own account, which is exactly what this prompt creates. That also keeps everyone's numbers private.

Everything else — the five tabs, the floating Home button, the giant logging screen with the rotary thumb dial, per-exercise colors, the undo bar, Copy last set and gesture logging, the hands-free counting panels (Nose Mode with its full-screen pad, safety modal, pocket start, and start-delay countdown, Bump Mode, and — in the standalone build — Voice Mode and Camera Coach), Learn Mode (teach-by-example motion counting with its template library and gyro review screen), quick tips that cite your own numbers, weighted (kid-on-back) sets, the rhythm card with learned patterns, rest days, the celebration, the "Crushed it" pace state, and the banked-reps display, missed-set backfill, custom exercises, max-set graphs, smart set suggestions, snooze, badges, and the challenge spinner — should build on any current AI that can make an interactive page or app. If something is missing, point the AI back at its acceptance checklist.
