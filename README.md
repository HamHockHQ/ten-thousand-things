# Ten Thousand Things — 10,000 Push-Up Challenge Tracker

A personal challenge tracker for doing **10,000 push-ups before January 1, 2027** (about 200 a day). Built to be copied: everyone runs their **own private copy** — there is no shared account and nobody else can see your numbers.

**Project home:** https://github.com/HamHockHQ/ten-thousand-things

**Live demo:** https://muse.ai/s/push-up-tracker-demo-page-xtc6xx6xx7bw4xf/qDCSPZPbLwPXKd3-tYsE9XPMP-9V1-8Uh0QsXU98E3g — try the tracker with sample data, then get your own copy below.

## Get your own copy — three ways

### 1. GitHub: fork it and run it (no AI needed)

1. Fork this repo (or download it and re-upload — see way 3).
2. Open **`tracker.html`** in a browser — that's the complete standalone tracker. It saves your numbers in your own browser (local storage) and starts empty.
3. Want it on your phone like a website? Enable GitHub Pages (Settings → Pages → deploy from `main`, root) and open `https://<you>.github.io/<repo>/tracker.html`. Or rename `tracker.html` to `index.html` in your fork if you want the tracker at the root address.
4. `index.html` in this repo is the demo / get-a-copy page — good for sharing with friends, not for logging your own sets.

### 2. Have Muse (or any AI) build it for you from GitHub

1. Send your AI **this repo's GitHub URL** (the address of this page) — or attach the repo files / drop the unzipped folder into the chat.
2. Paste the **short bootstrap prompt** from [PROMPT.md](PROMPT.md). It tells the AI to read this README, follow PROMPT.md as the full spec, and use `tracker.html` as the reference implementation.
3. Answer four setup questions (or say "defaults") and it builds your private, remembering copy, with reminders if the platform supports them.
4. New to Muse? Join at https://muse.ai/join and redeem code **A6W679** in Settings within 48 hours of joining — we both get 1 billion bonus Muse tokens.

### 3. Download the zip and drop it in

1. Download this repo as a zip (GitHub: Code → Download ZIP) and unzip it.
2. Easiest: open `tracker.html` and just start logging.
3. Or drop `PROMPT.md` — or the whole folder — into a Muse / ChatGPT / Gemini chat with the bootstrap prompt, and let the AI build your copy.

No install works for you? [PROMPT.md](PROMPT.md) also contains the complete long prompt: copy it, paste it as the first message in any capable AI chat, done. The prompt is self-contained — **it needs no link, file, or demo to work**, and it says so right at the top, in case the AI asks.

Two builds, one tracker: the **app build** (what an AI builds for you in Muse or a similar platform, with server-side storage, scheduled check-ins, background sync, and Learn Mode) and the **standalone build** (`tracker.html`, one file, data in your browser). They share the same design and logging core. Two counting panels — Voice Mode and Camera Coach — exist **only in the standalone build**; Learn Mode exists **only in the app build**. The feature list below says which is which where it matters.

## What's inside the tracker

- **Opens on the Log tab:** logging is the first thing you see
- **Giant logging screen:** huge rep number, a rotary thumb dial (starts at your last set's amount, ±1 per detent, clamped 1–100 — tap the center hub to log), quick chips (5/10/15/20/25 + ★ suggested-set chip), **Copy last set** in one tap, and an undo bar for about 6 seconds after each log
- **Gesture logging, tuned behind a cog:** double-tap (a relaxed 0.7s window) or hold (650ms, ring fills) the big number to log, with a "+N logged" burst at the tap point, scroll-vs-gesture arbitration, and a 10-second lockout so a stray tap cannot double-log
- **Five bottom tabs:** Today · Log · Progress · Exercises · Reminders, plus a **floating Home button** above everything on every screen, spaced so it never covers a control
- **Today:** reps left today against a dynamic pace target, left in the challenge, ahead/behind pace, streak, max set, a **"Crushed it"** state once you reach the day's pace target, a Replay button once the goal celebration has fired — and past the target the headline flips to **"+N banked"** with the relief math: every extra rep takes a slice off each remaining day, and reps logged on a rest day bank too
- **Quick tips for you:** short coaching tips on the Today tab, each with a "Why this tip:" line citing your own recent numbers (a set-size fade late in the day, your current max set) — no invented stats
- **Check-in rhythm card** (on Today and at the top of Reminders): a slider from every 5 to every 120 minutes, one-tap modes (Catch-up 10 · Normal 20 · Focused 45 · Deep work 60), a live preview of check-ins left and per-set size while you drag, instant re-spread of the day's plan when you save, and learned patterns it suggests back by weekday and time of day
- **Rest days:** a Today toggle (target 0, reminders quiet, anything logged counts as bonus) plus a weekly rest-day picker. Pace spreads over work days only, so a planned rest day never shows as behind and never breaks the streak
- **Goal celebration:** confetti and a flexing smoothie cup the moment the daily target lands, once a day, with a replay on the Today tab
- **Per-exercise colors and icons:** a 6-color palette (push-ups lime, squats orange, sit-ups cyan; new exercises take the next color, recycling after six). The active exercise tints the "Now logging" banner, the dial, the LOG button, and the rail, and each exercise's color can be changed from a picker with 6 swatches plus a custom color
- **Weighted sets (kid-on-back):** an optional added weight (1–200 lb) in the Log settings; while it's on, every set carries the weight, still counts fully toward totals, and the tracker keeps weighted reps, weighted sets, and total load. Copy last set and Split preserve the weight
- **Hands-free counting:** **Nose Mode** turns nearly the whole screen into one giant tap pad you can hit with your nose mid-set — an adjustable anti-double-tap time lock (0.25–3.0s, default 0.5s) rejects too-fast taps with a "Too fast!" flash without resetting the cooldown, a "Decrease time lock" button appears and stays pinned if you hit the limiter, beeps rise in pitch per rep with a chime (and an optional spoken count) every 10, target chips mark your set goal, a rest timer runs after you log, and a safety & how-to modal — liability disclaimer included, recommending a folded towel or T-shirt under the phone so a misjudged tap is absorbed — greets first use and returns every 30 days. Nose Mode opens in a **waiting state**: start hands-free with a burst of rapid taps (3 by default, settable 2–6) — tap your leg over a pocketed phone — or with the Start button, and an optional **start-delay countdown** (up to 30s) counts nothing while you get the phone settled, then a go chime starts the set. Too-fast rejections are **silent** now — just the flash, no buzz. **Bump Mode**, Nose Mode's Touch / Bump / Both input selector, counts reps from the accelerometer instead: a chest bump through a folded shirt, any jolt past the threshold, counts exactly once (the detector re-arms only after the jolt settles), with a sensitivity slider and a live bump meter showing the trigger line so you can calibrate with one test thump — no skin contact needed at all
- **Learn Mode (app build): teach it any movement by example.** Record a few sets, say how many reps each was, and the tracker learns your motion signature — then counts matching reps on its own, phone in your pocket or in your hand. Every exercise gets a **template library**: named templates for your setups (pocket, left hand, weighted vest, quick reps…) with exactly one active at a time; new copies start with three empty starter templates, no pre-trained data. Training sessions pool up to 10 sets, with a get-ready countdown and automatic + manual trimming so pocketing junk at the ends never poisons the signature, and training reps log to your main count. The **gyro review screen** shows each recorded set as accel + gyro traces on one timeline (fullscreen, landscape-friendly): detected reps as markers you can add, drag, or delete, a define-one-rep search that finds the rest, and only the reps you confirm ever enter the template. Live counting ("Start Workout") matches the motion stream against your active template with a streaming DTW matcher that keeps counting as you fatigue and slow down, falls back to guarded bump counting when no template is trained, and if a set is interrupted (screen lock, app killed) a recovery card restores the recording instead of losing it. Every tuning number of the engine (channels, weights, DTW band, threshold formula, streaming parameters) is in [`docs/LEARN-MODE-CONSTANTS.md`](docs/LEARN-MODE-CONSTANTS.md)
- **Voice Mode and Camera Coach (standalone build only):** Voice Mode counts reps you say out loud (speech recognition, only while its panel is open; only the exact next number counts), and Camera Coach counts reps from the camera by motion detection (no external pose runtime). Both log through the same set log. The app build does not have these two panels — its only voice feature is Nose Mode's spoken count every 10 reps
- **Forgot to log some sets?** (collapsed by default): backfill missed sets as separate entries so totals rise without inflating your max set, or type a list like 12, 10, 8. **Split** turns any set into two near-halves on the same date, and Recent Sets starts collapsed too
- **Smart suggested sets:** what's left of today's target ÷ the check-ins remaining at your current rhythm until your day-end
- **Custom exercises** ("+ New exercise") with optional daily targets: squats and sit-ups included from the start. Exercises live in a tappable right-rail list on the Log tab with steppers and favorites starred first, and each exercise card keeps its details collapsed until you open them
- **Reminders tab:** snooze slider (15 min to 12 h), mute-for-today, mute-for-a-week, adjustable day-end (stop time; **default 1:00 AM next day**, resets daily), next-check-in countdown on your current rhythm, and a dot on the tab while reminders are paused or today is a rest day
- **Progress:** max-set records and graphs, daily/weekly analytics ("You vs past you"), streaks, 9 badges (First Rep, Day Done, 3-Day and 7-Day Streak, 1,000 Club, Halfway — 5,000, Max Set 25, Max Set 50, 10,000 Finisher), "Shake It Up" random mini-challenges
- **Sync (app build):** your surfaces stay in step through a background two-way sync (about every 15 minutes) with duplicate-proof set identities — a set saved once can never land twice, and deletes propagate. The full contract — endpoints, payload shapes, dedupe and tombstone rules, and what a replacement sync worker must do — is in [`docs/SYNC.md`](docs/SYNC.md). The standalone build instead keeps **Export / Import (JSON)** so your history is yours to back up and move

## Visual reference — screenshots of every screen

Building a copy with an AI? Have it look at the pictures, not just the
text. [`docs/screenshots/`](docs/screenshots/INDEX.md) holds
phone-size (390×844) screenshots — the log dial,
Today with banked reps, Nose Mode (waiting, counting, countdown,
settings, safety modal), Voice Mode, Camera Coach, the demo tour, the
celebration — each with the layout rules an AI must reproduce (pad
label fully inside the pad, settings collapsed behind a gear, modal
buttons always reachable). Start with
[`docs/screenshots/`](docs/screenshots/INDEX.md).
Note: the gallery predates Learn Mode, Quick tips, and weighted sets —
for those, the text in PROMPT.md is the reference.

## Files in this repo

| File | What it is |
| --- | --- |
| `README.md` | This page — the front door and install guide |
| `PROMPT.md` | The complete one-prompt build spec (v10) + the short bootstrap prompt |
| `tracker.html` | The full standalone tracker — open it and log; data lives in your browser. Includes the Grab Guard pocket filter for Bump Mode |
| `index.html` | The demo / get-a-copy page (sample data; for trying and sharing) |
| `docs/screenshots/` | Screenshot gallery (390×844) + `INDEX.md` layout rules — the visual reference for AI builds |
| `docs/SYNC.md` | The app build's sync contract: endpoints, payloads, identity/dedupe/tombstone rules, and what a replacement sync worker must do |
| `docs/LEARN-MODE-CONSTANTS.md` | Every Learn Mode tuning constant (channels, weights, DTW band, threshold formula, streaming parameters) |
| `GRAB_GUARD_BUILD_NOTE.md` | What changed in the current standalone `tracker.html`: the Grab Guard pocket-extraction filter, its constants, and its validation |

## Buy me a smoothie 🥤

The tracker is free. If it helps you, tips are welcome — suggested $1 / $3 / $5.

**Tip link:** https://ko-fi.com/tenthousandthings

## Privacy

Each copy is independent. The standalone tracker keeps its data in the visitor's own browser (local storage); AI-built copies keep data in that person's own account. Nothing is shared with the challenge creator, and no copy is seeded with anyone's real numbers.
