# Grab Guard Build Note — standalone `tracker.html`

**Date:** December 16, 2026
**Applies to:** the standalone single-file build (`tracker.html`) only.
The app build (Muse Space) does not contain this code; its Bump Mode
counterpart is the Grab-Guard fallback inside the Learn Mode engine.

## What changed vs the previously published tracker.html

The `tracker.html` published in this repo before this note (commit
`009f319`, Dec 15, 2026, "Fix tracker Home pill overlap and tab wrap",
blob `6221cf76`) did **not** include Grab Guard. Relative to that
published build, the current file adds exactly one feature — the
Grab Guard pocket-extraction filter for Nose Mode's Bump Mode (124
diff lines, all of them Grab Guard). Nothing else differs: same
feature set (Voice Mode, Camera Coach, Export/Import, sync token),
same 10:00 PM day-end default. (Learn Mode, Quick tips, and weighted
sets are app-build features and are not in the standalone file, by
design.)

## The problem

With the phone in a pocket, Bump Mode cannot tell a push-up jolt from
the jolts of pulling the phone out to stop the set. The grab used to
add 3–4 phantom reps at the end of a set. Magnitude alone cannot
separate the two motions, but rotation can: a pocketed phone barely
rotates during push-ups, while grabbing it and turning it to face you
is a fast, sustained rotation.

## How it works

`devicemotion`'s `rotationRate` (ignored by the original detector)
gates counting:

- Rotation magnitude past **130 °/s** (`NOSE_GRAB_ROT_HI`) freezes
  counting. Bump reps fired in the **900 ms** before the freeze
  (`NOSE_GRAB_ROLLBACK_MS`) are rolled back, because the grab's first
  jolt can land before the rotation registers.
- The freeze lifts only after **900 ms** (`NOSE_GRAB_QUIET_MS`) of
  rotation below **40 °/s** (`NOSE_GRAB_ROT_LO`) **and** a settled
  spike (below 0.4 × the bump threshold, which also re-arms the bump
  detector so exit cannot instantly retrigger).
- Freeze windows are remembered as suspect intervals; windows under
  **2.5 s** apart (`NOSE_GRAB_MERGE_MS`) merge into one grab. At LOG
  time a sweep removes any bump rep inside a merged interval that the
  live rollback missed.
- If the platform never reports `rotationRate`, LOG falls back to
  trimming bump reps from the final **3 s** (`NOSE_GRAB_TRIM_MS`)
  before the tap.
- Touch reps are never rolled back, swept, or trimmed. Undo of a
  bump rep also removes its Grab Guard bookkeeping entry.

## Validation

Validated against a faithful port of the detector over 1,800
synthetic pocket sessions (6 scenarios × 300): the unguarded detector
added 3.13 phantom reps per set (p95 5); the guarded detector added
0.00 and lost at most 1 real rep in 1 session.

## File identity

Current standalone build (this note's file):

- Size: 165,225 bytes
- SHA-256: `51582769a54cc8266b4788a3028872293542862f4f17d009960277793b45884c`
- Git blob SHA-1: `6674d89886698341e6b6942b2a01767e69a75811`
