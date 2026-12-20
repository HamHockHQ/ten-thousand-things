# Learn Mode — calibration constants

Every numeric tuning parameter of the app build's Learn Mode
motion-matching engine, extracted from the current build source
(`client/src/App.tsx`, Learn Mode sections; server-side validation
bounds from `server/src/actions.ts` / `server/src/schema.ts`) on
December 20, 2026. `PROMPT.md` specifies the engine's design; this
table supplies the exact numbers, so a fresh build can match the
original's behavior, not just its shape.

**What is deliberately not here:** any trained template itself. A
template's signature (its 32-point channel arrays), its calibrated
threshold, and its period are computed from the owner's own recorded
sets — that is personal training data, and it does not transfer or
publish. What transfers is everything below: the channels, the
distance, and the calibration formula, so a new copy trains its own
templates that behave the same way. New copies start with empty
starter templates for this reason.

## Core DTW

| Constant | Value | Notes |
| --- | --- | --- |
| Sakoe-Chiba band | **6** | `dtwDistance(a, b, band = 6)`; every call site passes 6 |
| Cycle resample length N | **32 points** | Resampling, cycle extraction, median cycle, and detrend all hardcode 32; the server requires every channel array of a stored signature to be exactly 32 long |
| Distance normalization | **sqrt(path cost) / 32** | Per-point RMS distance |
| Detrend | subtract channel mean | Scale is kept — channels are **never** z-normalized |
| Legacy clip bounds | accel **±15 m/s²**, rot **±60 °/s** | Applied to the two legacy channels |

## Channels and weights

A v2 cycle has **9 channels**: the two legacy channels plus seven v2
channels. When either side of a comparison is a legacy (v1) cycle,
the extra channels contribute 0 and the distance is numerically the
pre-v2 engine — v1 templates are never migrated or rewritten.

| Channel | Meaning | Weight | Clip |
| --- | --- | --- | --- |
| accel | accel-magnitude deviation from EMA baseline | 1 | ±15 m/s² |
| rot | rotation-rate magnitude | 1 | ±60 °/s |
| ax, ay, az | per-axis `accelerationIncludingGravity` | 0.5 each | ±15 |
| ra, rb, rg | per-axis `rotationRate` (alpha/beta/gamma) | 0.5 each | ±120 °/s |
| tilt | gravity tilt, degrees vs the recording's mean gravity direction | 0.15 | ±45 |

## Threshold calibration (per template, at training time)

| Constant | Value |
| --- | --- |
| Minimum pooled cycles to build a template | **2** |
| Threshold formula | **maxLOO × 1.35 + 0.02**, where LOO is each pooled cycle's leave-one-out DTW distance (band 6) against the pointwise-median cycle of the pool without it |
| Reject tightening | If any set in a training session has rejected matches, the saved threshold is multiplied by **0.9** (10% tighter). Deleting a marker in review counts as a rejection unless the marker was manually added |
| Template period | median inter-peak interval (fallback: the session's approximate period) |
| Hump count | humps in the median cycle's accel channel: threshold = lo + **0.35** × (hi − lo), minimum separation **3 samples**, minimum count **1** |
| Median peak | median of the pooled cycles' peak values |

Server-side acceptance bounds when a template is saved: threshold
0.001–100, periodMs integer 300–10,000, humpCount integer 1–10,
medianPeak 0–100, cycleCount 2–100,000, sessionCount 1–100,000.

## Peak picking and trimming (training / review)

| Constant | Value |
| --- | --- |
| Peak threshold | max(**0.4**, p90 × **0.35**), p90 = 90th-percentile accel |
| Minimum peak distance | approxPeriod × **0.4** (the taller peak wins a tie) |
| Recording analysis minimums | ≥ **10** samples, stated reps ≥ **2**, kept duration ≥ **1,000 ms** |
| Automatic peak-window trim | keep [firstPeak − **0.75** × approxPeriod, lastPeak + **0.75** × approxPeriod], then re-extract |
| Manual trim sliders | step **0.5 s**, min 0; snap-to-suggested clamps each trim to max **10 s** |
| Cycle extraction window | peak ± approxPeriod / **2** |

## Define-one-rep search (gyro review screen)

| Constant | Value |
| --- | --- |
| Minimum window length | **8 samples** |
| Profile step | **3 samples** |
| Solid-match threshold | p10(distance) × **1.6** |
| Loose-match threshold | min(p20 × **2.2**, median × **0.75**) |
| Amplitude gate | window peak within **0.4–2.2×** the defined rep's peak |
| Peak-position gate | peak index within **0.25–0.75** of the window length |
| Non-max suppression | ±**0.55** × window length |

## Template period gate (rhythm cross-check)

Autocorrelation-based; in the streaming path this is a bout/rhythm
cross-check, not a counting gate.

| Constant | Value |
| --- | --- |
| Resample grid | **25 ms** |
| Analysis window | max(**4** × templatePeriod, **3,000 ms**) |
| Minimum samples | **20** |
| Lag search range | [**0.45**, **1.9**] × templatePeriod |
| Closed threshold | best autocorrelation < **0.25** |
| Fundamental | smallest lag reaching **0.8** × best |
| Gate open when | fundamental ∈ [**0.7**, **1.45**] × templatePeriod — the 1.45 upper bound is this gate's fatigue tolerance |

## Streaming live counter (SPRING-style, "Start Workout")

| Constant | Value |
| --- | --- |
| Evaluator tick | **120 ms**; requires ≥ **20** samples |
| Candidate center step | **50 ms** |
| Window scale factors tried | **0.85, 1.0, 1.18** × rolling period |
| Center-peak alignment tolerance | **0.3** × rolling period |
| Pre-score peak gate | **0.3–2.8×** template medianPeak |
| Report-time verification peak gate | **0.35–2.6×** medianPeak |
| Hump plausibility | \|candidate humps − template humpCount\| ≤ **1**, OR escape when distance < threshold × **0.55** (v1 legacy) / × **0.62** (v2 multi-channel) |
| Refractory | **0.45** × rolling period |
| Late binding | a pending minimum is decided once the profile has moved ≥ **0.5** × rolling period past it (reporting latency ≈ 1.1 periods) |
| Rolling period update | only for counted intervals in [**0.5**, **2.2**] × base period; rolling = clamp(**0.65** × rolling + **0.35** × interval, [**0.6**, **1.8**] × base) — the streaming fatigue tolerance |
| Adaptive amplitude scaling | only when unscaled distance < **1.15** × threshold and candidate span > **0.5**; scale = clamp(templateSpan / candidateSpan, **0.8**, **1.4**), applied only if \|scale − 1\| > **0.05** |
| Bout discipline | a verified candidate is held until a successor verified candidate or plain stream peak arrives within **2.5** × rolling period (successor search window: (held + **0.45** × rolling, held + **2.5** × rolling]); at Finish, the held candidate counts only if it is not the bout's first |
| Sample buffer | sliced to the last **9,000** samples when it exceeds **10,000** |
| Baseline EMA | if \|deviation\| < **1.5**: baseline = **0.95** × baseline + **0.05** × magnitude |

## Training defaults

| Constant | Value |
| --- | --- |
| Get-ready countdown default | **5 s** (stored choices: 0, 3, 5, 10; anything else stored falls back to 5; ticker 200 ms) |
| Max sets per training session | **10** (`MAX_SESSION_SETS`, also the server's session setCount max) |
| Stated reps default | **15**; minimum valid **2** |
| Recording / evaluator cadence | **120 ms** |

## Bump fallback (no trained template, or motion denied)

This is Learn Mode's fallback counter — distinct from Nose Mode's
bump detector, listed separately below.

| Constant | Value |
| --- | --- |
| Fire threshold | \|deviation\| ≥ **3.0 m/s²** |
| Re-arm | \|deviation\| < **1.5** |
| Minimum interval between counts | **550 ms** |
| Grab Guard (fallback only) | freeze when rotation magnitude > **130 °/s**; roll back reps counted in the prior **900 ms**; unfreeze after **900 ms** of quiet = rotation < **40 °/s** AND \|deviation\| < **1.2** |

## Nose Mode bump detector (for disambiguation — not Learn Mode)

| Constant | Value |
| --- | --- |
| Default threshold | **3.0 m/s²** (stored as `noseBumpThresholdTenths = 30`; valid range 5–80 tenths = 0.5–8.0 m/s², slider step 5 tenths) |
| Re-arm | deviation < threshold / **2** |
| Baseline EMA | **0.95 / 0.05**, applied only while deviation < threshold / 2 |

(The standalone build's Grab Guard for this detector — rotation
freeze 130 °/s, rollback 900 ms, quiet 900 ms below 40 °/s, merge
2.5 s, no-rotation trim 3 s — is documented in
`GRAB_GUARD_BUILD_NOTE.md`.)

## Interrupted-recording mirror

| Constant | Value |
| --- | --- |
| Storage key | `ttt-learn-recording-v1` |
| Max age | **7,200,000 ms (2 hours)** — older mirrors are cleared, not offered |
| Write interval | every **5,000 ms** while recording/counting/reviewing, plus on page-hide and at Stop |
| Cleared on | save, discard, deliberate exit, or Finish-log |
| Format | v2: 9-value sample tuples [t, accel, rot, ax, ay, az, ra, rb, rg], values rounded to 3 decimals; v1 3-value tuples remain readable and build legacy cycles |
