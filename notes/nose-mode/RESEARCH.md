# Nose Mode — Research (adopt / borrow / build)

Filed 2026-12-08 by Everest. HONESTY NOTE: this research was run POST-build.
The pre-build research gate was missed when Nose Mode v2/v2.1 was dispatched
on 2026-12-07; that miss is why verification item 32 FAILED on 2026-12-08
despite all functional criteria (R1–R4) passing. This file records the
research that should have preceded the build, with the searches actually run
and dated below. Nothing here is backdated.

## Searches actually run (2026-12-08, web search, 3 angles)

1. "push-up counter app nose touch screen count reps" — shipped-product angle.
2. "accelerometer repetition counting fitness app algorithm debounce peak detection" — sensor/algorithm angle.
3. "github open source push up counter web app capacitive touch" — adoptable-code angle.

## Candidates

| Candidate | What it is | Fit for our tracker |
|---|---|---|
| DailyPushup (iOS, Peppertree) — apps.apple.com/lr/app/dailypushup-push-up-counter/id6801554218 | Nose-tap counter: big button, tick sound + haptic per rep, daily goal ring, streaks, "Pace Mode" metronome 2–5 s/rep, all local storage | Proves the exact interaction. Closed-source native app; nothing to adopt as code. BORROW: per-rep tick/haptic confirmation, pace concept (our time lock is a user-set minimum gap rather than a metronome). |
| Pumpaj (iOS) — via appshunter.io comparison | Nose-verified reps ("a push-up only counts when your nose touches"), sets/rest countdown, screen stays on, flash + message every 10th rep | Same pattern. BORROW: rest countdown + screen-awake (both already in our build), milestone feedback every 10. |
| Give Me 20 (iOS) — giveme20.app | Nose-tap trainer, heavy haptic thud + tick, counts down to zero, rest timers run themselves | BORROW: count-down-to-target framing (our target chips count up with progress instead; equivalent). |
| Push Up Counter: Rep Tracker (Android) — appbrain.com/app/push-up-counter-rep-tracker/com.pushupscounter.app | Nose-touch counting, voice cues, haptic pulses, one-touch Undo, widgets | BORROW: voice cue per milestone + Undo (both in our build). |
| Push Ups – Push Up Counter (Android, PanSoft) — appbrain.com/app/push-ups/com.pansoft.pushups | Three counting methods: nose touch, proximity sensor, manual; voice feedback announces the count | Confirms multi-input counting is the category norm. Proximity is native-only (no web API), so not adoptable for the web tracker; relevant to the native app later. |
| Freeletics engineering: Fitness Motion Recognition with Android Wear — freeletics.engineering/2017/02/07/fitness-motion-recognition-with-android-wear.html | Accelerometer rep counting: vector magnitude, online peak detection, threshold + refractory period; reps "easy to recognize" in the magnitude signal | Not a product to adopt; it is the reference algorithm for a future accelerometer "bump" input. Validates our refractory (time-lock) design: a minimum inter-rep interval is the standard anti-double-count mechanism. |
| SparkFun BeatBag speed-bag counter — sparkfun.com/news/2115 | Accelerometer magnitude + 4th-order filter + peak detection for impact counting | Same lesson: magnitude + filter + peaks + divide-by-pattern. Supports bump-mode feasibility. |
| GitHub / open-source web angle | Search returned hardware builds (Hackster/Instructables Arduino counters) and unrelated apps; NO open-source web (HTML/JS) nose-tap or touch rep counter was found to adopt | "Found nothing" is documented here with the query above; the web-tracker code had to be written regardless. |

## Verdict

- ADOPT: nothing. No adoptable open-source web implementation exists in the
  search results, and all shipped nose-tap counters are closed native apps.
- BORROW: the interaction pattern, which is uniform across every shipped
  competitor and matches what was built: giant touch target, per-rep audible
  + haptic confirmation, milestone feedback (every 10), rest timer,
  screen-awake during a set, undo. Also borrow the accelerometer literature's
  magnitude + peak + refractory-period algorithm if/when a bump input is added.
- BUILD: the implementation in our own tracker (done, v2/v2.1), because the
  counting must integrate with our existing logSet path, sync, and per-exercise
  model — no candidate provides that.

## Consequence for the record

The build's design choices survive this research unchanged; the failure was
procedural (gate skipped), not technical. Item 32 is re-queued for
re-verification with this file in place.

---

# SUPPLEMENT — 2026-12-08 (still post-build; nothing above was rewritten)

Added after an independent verifier failed the original file on three
grounds: (1) no Hugging Face search angle, (2) no stars/activity data or
README-level evidence for any candidate, (3) the GitHub/open-source angle
dismissed collectively with no per-candidate fit comparison. This supplement
fixes all three. It is dated today and does not backdate anything; the
original section above stands as written.

## Additional searches actually run (2026-12-08)

4. Hugging Face angle (web search + direct reads of HF pages):
   - "Hugging Face push-up rep counting pose estimation exercise counter model space"
   - "huggingface.co spaces push up counter exercise repetition counting"
   - Direct reads: huggingface.co/papers/2308.02420 (Pūioio paper page),
     huggingface.co/FatimahEmadEldin/PG-XFormer (model card, read in full),
     huggingface.co/datasets/Voxel51/qualcomm-exercise-video-dataset-benchmark.
5. GitHub angle (via the GitHub connector's repository search + README reads,
   not snippets):
   - "push up counter in:name,description sort:stars"
   - "rep counter accelerometer OR mediapipe in:name,description sort:stars"
   - "accelerometer exercise rep counter in:name,description sort:stars"
   - "push up counter open source", "rep counter accelerometer github",
     "nose touch counter app open source" (web)
   - READMEs read in full for: shamjam/my_push_up_counter,
     abishekvashok/Rep-Counter, NetoPedro/Deep-Learning-Push-Up-Counter,
     RiccardoRiccio/Fitness-AI-Trainer-With-Automatic-Exercise-Recognition-and-Counting.

## Hugging Face angle — findings

- Pūioio (arXiv 2308.02420, HF paper page): camera-based rep counting for
  squats/push-ups/pull-ups; pipeline = pose estimation → thresholding →
  optical flow → state machine → counter; 98.89% accuracy in real-world
  tests. HF linkage, read directly off the paper page: **0 models, 0
  datasets, 0 Spaces cite or link it.** There is no deployable HF artifact —
  no weights, no demo Space. It validates the state-machine counting pattern
  (which our Camera Coach already uses) but offers nothing to adopt.
- FatimahEmadEldin/PG-XFormer (HF model, card read in full): exercise
  *recognition* (classifies a 16-frame clip into 1 of 10 exercises incl.
  push-up), not rep counting. 114.7M params, 416 GFLOPs/clip, needs a GPU
  (~85 ms/clip on a 6 GB consumer GPU), trained only on synthetic renders,
  licence CC BY-NC 4.0 (non-commercial — incompatible with a shipped
  product). Fit: solves a problem we do not have (we know the exercise; the
  user picks it) and cannot run in a phone webview. REJECT.
- Voxel51/qualcomm-exercise-video-dataset-benchmark (HF dataset): 74
  workout videos with coaching annotations. A benchmark dataset, not a
  counter. No fit.
- RiccardoRiccio's exercise-recognition dataset lives on HF
  (RickyRiccio/Real_Time_Exercise_Recognition_Dataset) — see the GitHub
  candidate below; the model itself is a BiLSTM over pose landmarks, served
  from Python.
- A live non-HF web demo also surfaced: hammyasf.github.io "AI Rep Counter"
  — MediaPipe Pose Landmarker (~5 MB, WASM, on-device) + joint-angle state
  machine, voice count readout, covers push-ups among 5 exercises. Closest
  thing to our Camera Coach. Its GitHub repo was not located via connector
  search, so no stars/README evidence; noted as pattern confirmation only.
- Net HF verdict: Hugging Face hosts research artifacts (papers, one
  recognition model, datasets) for this problem — **no adoptable
  rep-counting model or Space exists there.** The honest nothing-found is:
  no HF Space performs nose-touch, touch, or accelerometer rep counting at
  all; HF's ecosystem for this niche is camera/pose research only.

## Per-candidate deep dive — original seven

### DailyPushup (Peppertree) — store pages read in full
- Evidence: App Store listing (v1.3.1, updated 4 days before this reading;
  46.1 MB; iOS 15+) and Play listing (updated Nov 19, 2026). Ratings: 5.0
  from **2 ratings** (appshunter scorecard); App Store shows no ratings
  overview ("not enough ratings"). Tiny adoption — the niche is small.
- What it actually does (from the listing): nose-tap big button, tick +
  haptic per rep, daily goal ring, streaks, history heatmap, Pace Mode
  metronome 2–5 s/rep, 9 languages, **all data local, no account, no
  server**. Free with one banner ad (History screen only).
- Fit vs our use case: solves the same core interaction and confirms local-
  only storage is the category norm. Does NOT solve: multi-exercise logging
  (push-ups only), cross-device sync, web delivery. Closed source — no code
  to adopt. Verdict unchanged: BORROW pattern (already done).

### Pumpaj (PLAM d.o.o.) — store description read in full via appshunter
- Evidence: free, no in-app purchases, no ads/tracking, actively updated
  (most recent release Nov 23, 2026); ratings volume is minimal, same as
  every app in this niche.
- What it actually does: nose-touch verification, every-10th-rep screen
  flash + motivational line, rest countdown that auto-starts the next set,
  screen stays on for the whole workout, every-20th-rep front-camera photo,
  private team leaderboards, badges.
- Fit: BORROW already reflected in our build (milestone feedback every 10,
  rest timer, screen-awake). The photo/leaderboard features are out of scope
  for our tracker. Closed source. Verdict unchanged: BORROW.

### Give Me 20 — giveme20.app read in full
- Evidence: live product site; iOS only ("Android? iOS first"); week one
  free, 99¢ one-time unlock, no ads; no public ratings data on the site.
- What it actually does: placement test (one max nose-tap set) → 6-week
  progressive plan (3 tracks), count-DOWN-to-zero rep display, heavy haptic
  thud + tick per rep, self-running rest timers, streaks/badges/widget,
  account sign-in (Apple/Google/email) with server-stored workout log.
- Fit: the count-down framing and placement test are plan/coaching features,
  not counting tech. Its server account model is the opposite of our local +
  optional sync design. Nothing adoptable. Verdict unchanged: BORROW
  (count-down framing noted; our target chips are the equivalent).

### Push Up Counter: Rep Tracker (Android, com.pushupscounter.app) — Play listing read in full
- Evidence: updated Nov 10, 2026, v1.16.0 — actively maintained. (Play does
  not expose install counts on the fetched page; AppBrain entry exists.)
- What it actually does: nose-touch counting, voice cues, haptic pulses,
  one-touch Undo, home-screen widgets with +1/+5/+10 quick-log, 10-rank
  adaptive progression engine, rest timer with voice countdown, 100% local
  storage with Google Backup.
- Fit: the richest feature match to our tracker (quick-log + Undo +
  progression), and it is still a closed native Android app — pattern
  evidence only. Verdict unchanged: BORROW (Undo + voice cues already in
  our build; quick-log exists in our rail steppers).

### PanSoft "Push Ups – Push Up Counter" (Android) — AppBrain + Play description read
- Evidence: **4.63 average, 331 ratings, ~53,000 installs** (AppBrain),
  last updated Sep 29, 2026, 43.3 MB, contains ads. By far the largest
  adoption of any candidate — the niche's incumbent.
- What it actually does: three counting methods (nose touch, proximity
  sensor, manual), voice announcement of the count, history/statistics.
  The developer's own description warns proximity counting "is less
  accurate... depends on the specific device."
- Fit: confirms multi-input counting is the norm at scale, and confirms our
  call that proximity is native-only and unreliable — correctly excluded
  from the web build. Closed source. Verdict unchanged: BORROW (pattern).

### Freeletics accelerometer approach — engineering post read in full
- Evidence: freeletics.engineering (2017-02-07). Full algorithm published:
  acceleration magnitude → online peak detection ("peakdet") → count.
- What it actually shows: reps are "easy to recognize" in the magnitude
  signal, BUT the delta (threshold) parameter is user-dependent — delta=20
  overcounted 2×, delta=40 was correct for their test user — and the author
  explicitly flags per-user calibration as an open problem, suggesting a
  calibration step.
- Fit: this is the reference design for our Bump mode, and the post directly
  justifies two choices in our implementation: a user-facing sensitivity
  slider (their calibration problem) and the refractory/time lock (our
  anti-double-count). Platform mismatch only: theirs is wrist-worn native;
  ours reads the phone's own accelerometer via devicemotion — same math.
  Verdict unchanged: BORROW (algorithm) — now with primary-source evidence
  instead of a summary.

### SparkFun BeatBag — source code read in full (embedded in the SparkFun post)
- Evidence: sparkfun.com/news/2115, complete Arduino source in the page.
  Magnitude of X/Y/Z → four cascaded high-pass filters (WEIGHT 0.9) →
  MIN_MAGNITUDE_THRESHOLD → refractory MIN_TIME_BETWEEN_HITS = 90 ms.
  Author's own accuracy note: "about 28 percent off, on average."
- Fit: independent confirmation of magnitude + filter + threshold +
  refractory for impact counting, and a cautionary accuracy data point —
  naive filtering on rhythmic motion drifts; our design differs where it
  matters (per-user sensitivity + settle-based re-arm + a much longer,
  user-visible lock). Arduino/hardware — no code adoptable to web.
  Verdict unchanged: BORROW (pattern + caution).

## Per-candidate deep dive — open-source candidates found this round

### RiccardoRiccio/Fitness-AI-Trainer-With-Automatic-Exercise-Recognition-and-Counting — 171★, 32 forks, created 2024-09-08 (most-starred candidate found)
- README read in full: Streamlit **Python** web app; MediaPipe pose →
  BiLSTM classifier (recognizes squat/push-up/shoulder-press/curl) →
  angle-based counting; dataset on Kaggle and HF; repo ships the
  *worse* of their two models ("BiLSTM Invariant") and is missing most
  instructional videos.
- Fit: solves camera-based recognition+counting — our Camera Coach's
  problem — but as a server-side Python/Streamlit stack. Cannot run in our
  web tracker or Capacitor webview; adopting it means adopting a Python
  backend and a camera-only UX. Our MediaPipe-in-browser approach (cf.
  hammyasf demo) covers the same ground natively in the client.
  Verdict: BORROW (validation that pose+state-machine counting works);
  do NOT adopt.

### abishekvashok/Rep-Counter — 70★, 12 forks, created 2020-02-04
- README read in full: fork of posenet-python; desktop Python + TensorFlow
  1.12 (2019-era stack), webcam or video file, PoseNet keypoints → rep
  counts. No web or mobile path; TF 1.12 is unmaintained.
  Verdict: REJECT (dead stack, wrong platform); pattern only.

### nimrafaryal/AI-Squat-and-Push-up-Coach — 35★, 1 fork, created 2026-10-20
- README (via project listing, read in full): Python/OpenCV/MediaPipe
  pipeline over video files; counts with a **state machine with hysteresis
  ("so jitter never double-counts")**, per-rep form scoring, voice cues.
- Fit: the hysteresis state machine is exactly our settle-based re-arm
  design, independently arrived at — good validation. But it is an offline
  video-processing tool (renders an output video + dashboard), not a live
  counter and not web code. Verdict: BORROW (hysteresis validation only).

### NetoPedro/Deep-Learning-Push-Up-Counter — 31★, 14 forks, created 2020-06-02
- README read in full: 24-hour hackathon project; Farnebäck optical flow →
  small Keras CNN classifying frames as Moving Up / Down / Not Moving →
  rep = state change, with a tolerance of X consecutive frames before a
  state change registers (a debounce, exercise-specific X).
- Fit: camera-only, notebook-based, self-described "simplistic approach."
  Its consecutive-frame tolerance is the same anti-jitter idea as our time
  lock, in frame units. Nothing adoptable. Verdict: REJECT as code,
  BORROW nothing new.

### shamjam/my_push_up_counter — 26★, 14 forks, created 2022-02-19
- README read in full — it is three lines: "A push up counter created using
  MoveNet.js" plus a YouTube link. This is the ONLY browser-JavaScript
  candidate found, and its README documents no counting logic, thresholds,
  or licence. MoveNet in the browser is a viable pose backend (same family
  as our MediaPipe choice), but there is no documented implementation to
  evaluate or adopt, and a 3-line README fails any maintenance bar.
  Verdict: REJECT (unevaluable); this replaces the original file's
  collective "no web candidate found" — a web candidate exists, it is
  simply not adoptable on the evidence.

### gianlucabollo/exercise_tracker — 0★, 0 forks
- The ONLY accelerometer-based open-source candidate the GitHub searches
  returned: Python exercise classifier + rep counter on accelerometer +
  gyroscope data (notebook-style project, credited tutorial lineage).
- Fit: right sensor family, wrong everything else — 0 stars, no community,
  offline Python, phone-in-pocket/worn use case rather than
  phone-as-the-sensor under the user. For Bump mode the Freeletics post
  remains the better source. Verdict: REJECT; noted so the "found nothing"
  claim is precise: for accelerometer rep counting, OSS pickings are one
  0-star tutorial repo.

### Also surfaced and dismissed with reasons
- talha828/pushup-counter (23★, Flutter/Dart camera AI): native-only,
  camera-only — wrong stack for a webview app.
- pavankumar-8586/Pose-Form-Rep-Coach (57★, created 2026-09-21) and
  gulingguinxling-del/Motion-Form-Feedback (55★, created 2026-08-25):
  near-identical descriptions/topics, zero forks, very recent creation with
  disproportionate stars — pattern consistent with star-farmed template
  repos; not credible candidates, excluded from serious consideration.

## Refreshed verdict

| Candidate | Verdict |
|---|---|
| DailyPushup | BORROW pattern (done) |
| Pumpaj | BORROW pattern (done) |
| Give Me 20 | BORROW framing only |
| Push Up Counter: Rep Tracker | BORROW pattern (done) |
| PanSoft Push Ups | BORROW pattern; proximity correctly excluded |
| Freeletics accelerometer post | BORROW algorithm — primary source for Bump mode |
| SparkFun BeatBag | BORROW pattern + accuracy caution |
| Pūioio (HF paper) | BORROW validation; no HF artifact exists |
| PG-XFormer (HF model) | REJECT (recognition ≠ counting, GPU, NC licence) |
| Riccio Fitness-AI-Trainer (171★) | BORROW validation; do NOT adopt (Python server stack) |
| abishekvashok/Rep-Counter (70★) | REJECT (dead TF 1.12 desktop stack) |
| nimrafaryal AI Coach (35★) | BORROW validation (hysteresis state machine) |
| NetoPedro DL Counter (31★) | REJECT as code |
| shamjam my_push_up_counter (26★) | REJECT (3-line README, unevaluable) |
| gianlucabollo exercise_tracker (0★) | REJECT (tutorial repo) |

Overall verdict UNCHANGED from the original filing — ADOPT nothing, BORROW
the interaction pattern and the magnitude + peak + refractory algorithm,
BUILD our own — but it now rests on per-candidate evidence instead of a
collective dismissal: the strongest OSS candidate (171★) is a Python server
stack, the only browser-JS candidate is undocumented, the only
accelerometer candidate is a 0-star tutorial repo, and Hugging Face holds
no rep-counting artifact at all. No design change to the shipped build
results from this supplement.
