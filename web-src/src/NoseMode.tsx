// Nose Mode — a full-screen tap pad for counting reps hands-free.
//
// The whole overlay is one giant button: boop it (with a nose, mid
// push-up) and it counts a rep, but only when at least the configured
// minimum interval has passed since the last counted tap. Faster taps
// are rejected with a flash and a low buzz and do NOT restart the
// cooldown, so the pad tracks push-up pace without ever letting a
// finger double-tap inflate the count. When the set is done, LOG
// commits it through the app's normal log path (the caller passes the
// same doLogSet the dial uses) and a rest countdown follows.
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { NoseModeSettings } from "./local-actions";

function vibrate(pattern: number | number[]): void {
  try {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate(pattern);
    }
  } catch {
    // No haptics — the flash still lands.
  }
}

const TARGET_OPTIONS = [0, 10, 20, 30];
const REST_OPTIONS = [30, 60, 90, 120];
const DELAY_OPTIONS = [0, 3, 5, 10, 15];
const GESTURE_OPTIONS = [2, 3, 4, 5, 6];
// Pocket start gesture: taps this close together (ms) belong to the
// same burst. Generous enough to tap through fabric on a leg,
// tight enough that normal reps never look like a burst.
const GESTURE_GAP_MS = 400;

export function NoseModeOverlay({
  exerciseName,
  accent,
  on,
  settings,
  onSettingsChange,
  onLog,
  onClose,
  onOpenSafety,
}: {
  exerciseName: string;
  accent: string;
  on: string;
  settings: NoseModeSettings;
  onSettingsChange: (patch: Partial<NoseModeSettings>) => void;
  onLog: (reps: number) => void;
  onClose: () => void;
  onOpenSafety: () => void;
}) {
  // Session flow: "wait" (nothing logs; the start gesture or the
  // Start button arms the session) -> "arm" (start-delay countdown;
  // inputs ignored while the phone is jostled into place) -> "count"
  // (live) -> "rest" (after LOG).
  const [phase, setPhase] = useState<"wait" | "arm" | "count" | "rest">("wait");
  const [count, setCount] = useState(0);
  const [burst, setBurst] = useState(0); // start-gesture taps so far in this burst
  const [showSettings, setShowSettings] = useState(false);
  const [rejectFlash, setRejectFlash] = useState(false);
  const [partyFlash, setPartyFlash] = useState(false);
  const [lockFlash, setLockFlash] = useState<number | null>(null);
  const [now, setNow] = useState(() => performance.now());
  const [bumpFlash, setBumpFlash] = useState(false);
  const [bumpSpike, setBumpSpike] = useState(0);
  const [bumpNote, setBumpNote] = useState<string | null>(null);

  const countRef = useRef(0);
  const armEndsAtRef = useRef(0); // performance.now() when the start-delay countdown ends
  const burstCountRef = useRef(0);
  const burstLastRef = useRef(0); // performance.now() of the last start-gesture tap
  const lastTapAtRef = useRef(0); // performance.now() of last COUNTED rep (tap or bump); 0 = none yet
  const sessionStartRef = useRef(0); // first counted tap of this set
  const celebratedRef = useRef(0); // count value the target celebration last fired for
  const restEndsAtRef = useRef(0);
  const restBeepedRef = useRef(false);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  // Bump detector state: EMA baseline of |acceleration| in g (null =
  // unseeded), the armed flag, and whether motion access is granted.
  const bumpBaselineRef = useRef<number | null>(null);
  const bumpArmedRef = useRef(true);
  const bumpGrantedRef = useRef(false);

  // ----- audio (WebAudio, created lazily on first tap — a user gesture) -----
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioCtx = (): AudioContext | null => {
    try {
      const AC =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      audioCtxRef.current ??= new AC();
      if (audioCtxRef.current.state === "suspended") {
        // resume() returns a promise; on iOS it can REJECT (autoplay
        // policy / interrupted state). `void` alone leaves that as an
        // unhandled rejection, which surfaces as a console error and
        // can look like a crash — swallow it explicitly.
        const p = audioCtxRef.current.resume();
        if (p) p.catch(() => {});
      }
      return audioCtxRef.current;
    } catch {
      return null;
    }
  };
  const tone = (freq: number, durMs: number, type: OscillatorType, vol: number, delayMs = 0) => {
    if (!settingsRef.current.sound) return;
    const ctx = audioCtx();
    if (!ctx) return;
    try {
      const t0 = ctx.currentTime + delayMs / 1000;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durMs / 1000);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + durMs / 1000 + 0.05);
    } catch {
      // Audio is decoration; never let it break counting.
    }
  };
  const beepRep = (n: number) => tone(520 + Math.min(n, 40) * 14, 70, "sine", 0.18);
  // Start confirmation: a quick rising three-note "got it, we're
  // starting" — audibly a different animal from the single rep beeps,
  // so it can be recognized from inside a pocket.
  const chimeStart = () => {
    tone(392, 90, "sine", 0.2);
    tone(523, 90, "sine", 0.2, 85);
    tone(659, 160, "sine", 0.22, 170);
  };
  // Go signal: the countdown is over and counting is live.
  const chimeGo = () => {
    tone(784, 110, "sine", 0.22);
    tone(1175, 220, "sine", 0.22, 105);
  };
  const chime10 = () => {
    tone(660, 120, "sine", 0.18);
    tone(880, 180, "sine", 0.18, 110);
  };
  const chimeTarget = () => {
    tone(523, 130, "sine", 0.2);
    tone(659, 130, "sine", 0.2, 120);
    tone(784, 130, "sine", 0.2, 240);
    tone(1046, 260, "sine", 0.2, 360);
  };
  const speak = (text: string) => {
    try {
      const synth = window.speechSynthesis;
      if (!synth) return;
      // Some webviews expose speechSynthesis but not the utterance
      // constructor; constructing undefined would throw (caught, but
      // bail cleanly instead).
      if (typeof window.SpeechSynthesisUtterance !== "function") return;
      synth.cancel();
      synth.speak(new window.SpeechSynthesisUtterance(text));
    } catch {
      // Speech is optional garnish.
    }
  };

  // ----- timeouts: tracked so unmount never leaves a setState behind -----
  const timersRef = useRef<number[]>([]);
  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
  };
  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  // ----- tick: drives the cooldown bar, pace readout, and rest timer -----
  useEffect(() => {
    const id = window.setInterval(() => setNow(performance.now()), 50);
    return () => window.clearInterval(id);
  }, []);

  // Rest countdown reaching zero: one beep + buzz, once.
  useEffect(() => {
    if (phase === "rest" && !restBeepedRef.current && now >= restEndsAtRef.current) {
      restBeepedRef.current = true;
      tone(880, 160, "sine", 0.2);
      tone(880, 220, "sine", 0.2, 200);
      vibrate([60, 60, 120]);
    }
  }, [now, phase]);

  // ----- session flow: wait -> arm -> count -----
  const goLive = (withChime = true) => {
    // Recalibrate on go: the first motion sample after this seeds
    // the bump baseline, so whatever position the phone settled into
    // (floor, cushion, pocket) becomes the rest level and can't
    // instantly register as a rep.
    bumpBaselineRef.current = null;
    bumpArmedRef.current = true;
    setBumpSpike(0);
    if (withChime) {
      chimeGo();
      vibrate([40, 40, 90]);
    }
    setPhase("count");
  };

  const beginStart = () => {
    burstCountRef.current = 0;
    setBurst(0);
    chimeStart();
    vibrate(30);
    const delay = settingsRef.current.noseStartDelaySec;
    if (delay > 0) {
      armEndsAtRef.current = performance.now() + delay * 1000;
      setPhase("arm");
    } else {
      goLive(false); // the start chime already fired; don't stack the go chime on it
    }
  };

  // Re-arm mid-set (the count is preserved): handy when the phone
  // needs repositioning between reps.
  const reArm = () => {
    const delay = settingsRef.current.noseStartDelaySec;
    if (delay <= 0) return;
    chimeStart();
    armEndsAtRef.current = performance.now() + delay * 1000;
    setPhase("arm");
  };

  // Countdown expiry -> go. Also: a stale start-gesture burst fades
  // so the dots don't promise progress that already expired.
  useEffect(() => {
    if (phase === "arm" && now >= armEndsAtRef.current) {
      goLive();
    }
    if (
      phase === "wait" &&
      burstCountRef.current > 0 &&
      now - burstLastRef.current > GESTURE_GAP_MS + 50
    ) {
      burstCountRef.current = 0;
      setBurst(0);
    }
  }, [now, phase]);

  // ----- screen wake lock while the pad is up (fully guarded) -----
  useEffect(() => {
    let released = false;
    let lock: { release?: () => void } | null = null;
    try {
      const nav = navigator as Navigator & {
        wakeLock?: { request: (type: "screen") => Promise<{ release?: () => void }> };
      };
      if (nav.wakeLock?.request) {
        nav.wakeLock
          .request("screen")
          .then((l) => {
            if (released) {
              try {
                l.release?.();
              } catch {
                /* already gone */
              }
            } else {
              lock = l;
            }
          })
          .catch(() => {
            // Denied (battery saver, permissions): the pad still works.
          });
      }
    } catch {
      // No Wake Lock API — nothing to hold.
    }
    return () => {
      released = true;
      try {
        lock?.release?.();
      } catch {
        /* already released */
      }
    };
  }, []);

  const intervalMs = settings.minIntervalSec * 1000;
  const countVerb =
    settings.noseInputMode === "bump"
      ? "Bump"
      : settings.noseInputMode === "both"
        ? "Tap or bump"
        : "Tap";
  const sinceTap = lastTapAtRef.current === 0 ? Infinity : now - lastTapAtRef.current;
  const ready = phase === "count" && sinceTap >= intervalMs;
  const cooldownFrac = Math.min(1, sinceTap / intervalMs);
  const pacePerMin =
    count >= 2 && sessionStartRef.current > 0
      ? Math.round(count / ((now - sessionStartRef.current) / 60000))
      : 0;
  const restLeftSec =
    phase === "rest" ? Math.max(0, Math.ceil((restEndsAtRef.current - now) / 1000)) : 0;
  const armLeftSec =
    phase === "arm" ? Math.max(0, Math.ceil((armEndsAtRef.current - now) / 1000)) : 0;

  // The ONE counting path, shared by pad taps and accelerometer
  // bumps (beeps, milestones, target celebration). Callers check the
  // shared lock first: lastTapAtRef anchors it, so a tap and a bump
  // can never double-count each other inside the lock window.
  const registerRep = (source: "touch" | "bump") => {
    const t = performance.now();
    const n = countRef.current + 1;
    countRef.current = n;
    setCount(n);
    lastTapAtRef.current = t;
    if (sessionStartRef.current === 0) sessionStartRef.current = t;
    beepRep(n);
    vibrate(12);
    if (n % 10 === 0) {
      chime10();
      if (settingsRef.current.speakEvery10) speak(String(n));
    }
    const target = settingsRef.current.targetReps;
    if (target > 0 && n === target && celebratedRef.current !== n) {
      celebratedRef.current = n;
      chimeTarget();
      vibrate([50, 60, 50, 60, 140]);
      setPartyFlash(true);
      later(() => setPartyFlash(false), 1900);
    }
    if (source === "bump") {
      // Distinct amber flash, so a bump count reads differently from a tap.
      setBumpFlash(true);
      later(() => setBumpFlash(false), 350);
    }
  };

  const handlePadPointerDown = (e: ReactPointerEvent) => {
    // Control zones (buttons, slider, chips) never count as reps —
    // and never feed the start gesture either.
    if ((e.target as HTMLElement).closest("[data-nose-control]")) return;
    if (phase === "wait") {
      // Start gesture: rapid taps in a burst. Each tap gives a soft
      // tick (pocket feedback — you can hear your progress) and the
      // burst resets if the taps slow down.
      const t = performance.now();
      burstCountRef.current =
        t - burstLastRef.current <= GESTURE_GAP_MS ? burstCountRef.current + 1 : 1;
      burstLastRef.current = t;
      if (burstCountRef.current >= settingsRef.current.noseGestureTaps) {
        beginStart();
        return;
      }
      setBurst(burstCountRef.current);
      tone(420 + burstCountRef.current * 70, 50, "sine", 0.1);
      return;
    }
    // "arm" (countdown) and "rest": pad taps are completely ignored —
    // no reps, no rejections, nothing. Jostle away.
    if (phase !== "count") return;
    if (settingsRef.current.noseInputMode === "bump") return; // Bump-only: pad taps don't count
    const t = performance.now();
    if (
      lastTapAtRef.current === 0 ||
      t - lastTapAtRef.current >= settingsRef.current.minIntervalSec * 1000
    ) {
      registerRep("touch");
    } else {
      // Too fast: reject WITHOUT touching lastTapAtRef — the cooldown
      // still ends when the last counted rep says it should. The
      // first rejection also reveals the quick "Decrease time lock"
      // button, which then stays (persisted in the settings).
      // Rejections are SILENT: flash only, no buzz, no beep.
      if (!settingsRef.current.showQuickUnlock) {
        onSettingsChange({ showQuickUnlock: true });
      }
      vibrate([35, 40, 35]);
      setRejectFlash(true);
      later(() => setRejectFlash(false), 260);
    }
  };

  // ----- bump counting (accelerometer input) -----
  // The phone rests on the floor (a folded shirt gives it a little
  // cushion) and a chest bump jostles it. Detection follows the
  // standard accelerometer rep-counting pattern: vector magnitude
  // against a slow-EMA baseline, a threshold crossing counts through
  // the same path as a tap, and the refractory is the shared time
  // lock. A crossing is consumed (disarm) whether or not it counts;
  // the detector re-arms only once the spike settles below 40% of
  // the threshold, so the jiggle after one bump can't retrigger.
  const bumpThreshold = () => {
    const s = Math.min(1, Math.max(0, settingsRef.current.noseBumpSensitivity));
    return 1.5 * Math.pow(0.1, s); // 1.5g (least) .. 0.15g (most), geometric steps
  };
  // The single window listener always calls the latest closure.
  const motionTickRef = useRef<
    (a: { x: number | null; y: number | null; z: number | null }) => void
  >(() => {});
  motionTickRef.current = (a) => {
    if (phase !== "count") return;
    if (settingsRef.current.noseInputMode === "touch") return;
    if (a.x == null || a.y == null || a.z == null) return;
    const mag = Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z) / 9.80665;
    if (bumpBaselineRef.current == null) bumpBaselineRef.current = mag;
    bumpBaselineRef.current += (mag - bumpBaselineRef.current) * 0.02;
    const spike = Math.max(0, mag - bumpBaselineRef.current);
    setBumpSpike(spike);
    const thr = bumpThreshold();
    if (bumpArmedRef.current && spike >= thr) {
      bumpArmedRef.current = false; // consume the crossing even if the lock blocks the count
      const t = performance.now();
      if (
        lastTapAtRef.current === 0 ||
        t - lastTapAtRef.current >= settingsRef.current.minIntervalSec * 1000
      ) {
        registerRep("bump");
      }
    }
    if (spike < thr * 0.4) bumpArmedRef.current = true;
  };
  useEffect(() => {
    const handler = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity ?? e.acceleration;
      if (a) motionTickRef.current(a);
    };
    window.addEventListener("devicemotion", handler);
    return () => window.removeEventListener("devicemotion", handler);
  }, []);

  // Input selector. Switching to Bump/Both on iOS needs the motion
  // permission, and the chip tap itself is the required gesture;
  // denial reverts to Touch with a short note. Platforms without the
  // API at all degrade silently to Touch.
  const selectInputMode = async (m: "touch" | "bump" | "both") => {
    if (m === "touch") {
      setBumpNote(null);
      onSettingsChange({ noseInputMode: "touch" });
      return;
    }
    const DME = window.DeviceMotionEvent as unknown as
      | { requestPermission?: () => Promise<string> }
      | undefined;
    if (!DME) {
      onSettingsChange({ noseInputMode: "touch" });
      return;
    }
    if (typeof DME.requestPermission === "function" && !bumpGrantedRef.current) {
      // iOS resolves 'granted'/'denied'; Chrome's newer implementation
      // resolves 'prompt' while still delivering motion events, so
      // only an explicit 'denied' (or a thrown error) blocks Bump.
      let res: string | null = null;
      try {
        res = await DME.requestPermission();
      } catch {
        res = "denied";
      }
      if (res === "denied") {
        onSettingsChange({ noseInputMode: "touch" });
        setBumpNote("Motion access was denied, so Nose Mode is staying on Touch.");
        return;
      }
    }
    bumpGrantedRef.current = true;
    setBumpNote(null);
    onSettingsChange({ noseInputMode: m });
  };

  // Quick escape hatch when the lock feels too strict mid-set: each
  // press shaves 0.15s off the minimum interval (0.05 steps, floored
  // at the slider's 0.25s minimum) and persists it.
  const atMinLock = settings.minIntervalSec <= 0.25 + 1e-9;
  const decreaseLock = () => {
    const cur = settingsRef.current.minIntervalSec;
    const next = Math.round(Math.max(0.25, cur - 0.15) * 100) / 100;
    if (next >= cur) return;
    onSettingsChange({ minIntervalSec: next });
    setLockFlash(next);
    later(() => setLockFlash(null), 1400);
    tone(500, 60, "sine", 0.12);
  };

  const resetSet = () => {
    countRef.current = 0;
    setCount(0);
    lastTapAtRef.current = 0;
    sessionStartRef.current = 0;
    celebratedRef.current = 0;
    bumpBaselineRef.current = null; // bump detector re-seeds its rest level each set
    bumpArmedRef.current = true;
    setBumpSpike(0);
  };

  // Reset / "Another set": back to the waiting state, where the
  // start gesture applies again.
  const backToWait = () => {
    resetSet();
    burstCountRef.current = 0;
    burstLastRef.current = 0;
    setBurst(0);
    setPhase("wait");
  };

  const undoRep = () => {
    if (countRef.current <= 0) return;
    const n = countRef.current - 1;
    countRef.current = n;
    setCount(n);
    if (n < settingsRef.current.targetReps) celebratedRef.current = 0;
    if (n === 0) {
      lastTapAtRef.current = 0;
      sessionStartRef.current = 0;
    }
    tone(340, 60, "sine", 0.12);
  };

  const commitLog = () => {
    const n = countRef.current;
    if (n <= 0) return;
    onLog(n);
    tone(740, 120, "sine", 0.18);
    tone(990, 200, "sine", 0.18, 120);
    restEndsAtRef.current = performance.now() + settingsRef.current.restSeconds * 1000;
    restBeepedRef.current = false;
    setPhase("rest");
  };

  const controlBtn =
    "flex items-center justify-center rounded-2xl bg-black/20 font-condensed font-bold uppercase tracking-wide transition-transform duration-100 active:scale-95";

  return (
    <div
      data-nose-overlay
      role="dialog"
      aria-modal="true"
      aria-label={`Nose mode: counting ${exerciseName}. Start with rapid taps or the Start button, then count reps.`}
      onPointerDown={handlePadPointerDown}
      className={`fixed z-[80] flex flex-col overflow-hidden ${ready ? "nose-ready" : ""} ${partyFlash ? "nose-party" : ""}`}
      style={{
        inset: 0,
        // Cap at the dynamic viewport height: on iOS Safari 100vh
        // includes the area under the browser chrome, which pushed
        // the bottom controls (and the pad) off-screen.
        maxHeight: "100dvh",
        background: accent,
        color: on,
        touchAction: "none",
        userSelect: "none",
        WebkitUserSelect: "none",
        cursor: "pointer",
        filter: ready || phase !== "count" ? "brightness(1)" : "brightness(0.82)",
        boxShadow: rejectFlash
          ? "inset 0 0 0 8px rgba(220,38,38,0.95)"
          : bumpFlash
            ? "inset 0 0 0 8px rgba(255,179,64,0.95)"
            : undefined,
        transition: "filter 120ms linear",
      }}
    >
      {/* Cooldown refill bar: a floating rounded track, inset from
          the edges, so it reads as a progress bar on the pad rather
          than a solid band glued to the top of the screen. */}
      <div className="absolute inset-x-3 top-2.5 h-2 overflow-hidden rounded-full bg-black/25" aria-hidden>
        <div
          className="h-full rounded-full"
          style={{
            width: `${phase === "count" ? cooldownFrac * 100 : 100}%`,
            background: on,
            opacity: 0.85,
          }}
        />
      </div>

      {/* Quick unlock: revealed by the first too-fast rejection, then
          stays (persisted). Pinned to the right edge; a control zone,
          so pressing it never counts as a rep. */}
      {phase === "count" && settings.showQuickUnlock && (
        <div
          data-nose-control
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute right-2 top-1/2 z-10 -translate-y-1/2"
        >
          <button
            type="button"
            aria-label={
              atMinLock
                ? "Time lock is at its minimum"
                : `Decrease time lock — currently ${settings.minIntervalSec.toFixed(2)} seconds`
            }
            onClick={decreaseLock}
            disabled={atMinLock}
            className={`flex w-[92px] flex-col items-center gap-0.5 rounded-2xl px-2 py-3 text-center transition-transform duration-100 active:scale-95 disabled:opacity-60 ${atMinLock ? "" : "nose-unlock-btn"}`}
            style={{ background: on, color: accent }}
          >
            <span className="font-condensed text-sm font-bold uppercase leading-tight tracking-wide">
              Decrease time lock
            </span>
            <span className="text-[11px] font-bold uppercase tracking-wider opacity-80">
              {atMinLock
                ? "Minimum reached"
                : lockFlash !== null
                  ? `Now ${lockFlash.toFixed(2)}s`
                  : `${settings.minIntervalSec.toFixed(2)}s lock`}
            </span>
          </button>
        </div>
      )}

      {/* Top edge: identity + pace (left), sound/settings (right) */}
      <div
        data-nose-control
        onPointerDown={(e) => e.stopPropagation()}
        className="flex items-start justify-between gap-2 px-4 pb-1 pt-6"
      >
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-condensed text-xl font-bold uppercase leading-none tracking-wide">
            <span aria-hidden>👃</span>
            <span className="truncate">{exerciseName}</span>
          </p>
          <p className="mt-1 text-xs font-semibold uppercase tracking-widest opacity-80">
            {phase === "rest"
              ? "Set logged ✓"
              : phase === "wait"
                ? "Waiting to start"
                : phase === "arm"
                  ? "Get ready…"
                  : pacePerMin > 0
                    ? `${pacePerMin} reps/min`
                    : "Nose mode"}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            aria-label={settings.sound ? "Mute nose mode sounds" : "Unmute nose mode sounds"}
            aria-pressed={settings.sound}
            onClick={() => onSettingsChange({ sound: !settings.sound })}
            className={`${controlBtn} h-11 w-11 text-xl`}
          >
            {settings.sound ? "🔊" : "🔇"}
          </button>
          <button
            type="button"
            aria-label="Nose mode settings"
            aria-expanded={showSettings}
            onClick={() => setShowSettings((v) => !v)}
            className={`${controlBtn} h-11 w-11 text-xl`}
          >
            ⚙️
          </button>
          {phase === "count" && settings.noseStartDelaySec > 0 && (
            <button
              type="button"
              aria-label={`Restart the ${settings.noseStartDelaySec}-second start-delay countdown`}
              onClick={reArm}
              className={`${controlBtn} h-11 w-11 text-xl`}
            >
              ⏱
            </button>
          )}
        </div>
      </div>

      {/* Live bump meter: current spike against the firing threshold.
          A control zone, so touching it never counts as a rep. */}
      {settings.noseInputMode !== "touch" && (
        <div data-nose-control className="mx-4 mt-1" aria-hidden>
          <div className="relative h-2.5 overflow-hidden rounded-full bg-black/25">
            <div
              className="h-full rounded-full"
              style={{
                width: `${Math.min(100, (bumpSpike / 1.6) * 100)}%`,
                background: "#ffb340",
                opacity: 0.9,
              }}
            />
            <div
              className="absolute bottom-0 top-0 w-[3px] bg-white"
              style={{
                left: `${(1.5 * Math.pow(0.1, Math.min(1, Math.max(0, settings.noseBumpSensitivity)))) / 1.6 * 100}%`,
              }}
            />
          </div>
          <p className="mt-0.5 text-[11px] font-bold uppercase tracking-widest opacity-80">
            Bump meter
          </p>
        </div>
      )}

      {/* Settings strip (edge panel; controls never count as reps) */}
      {showSettings && (
        <div
          data-nose-control
          onPointerDown={(e) => e.stopPropagation()}
          // The settings strip is tall; the overlay itself is
          // overflow-hidden, so an uncapped strip shoved the pad
          // center and the bottom controls off the screen. Cap it
          // and let IT scroll instead.
          className="mx-4 min-h-0 shrink overflow-y-auto rounded-2xl bg-black/20 p-3"
          style={{ maxHeight: "38vh" }}
        >
          <label className="block text-xs font-bold uppercase tracking-widest" htmlFor="nose-interval">
            Minimum seconds between reps: {settings.minIntervalSec.toFixed(2)}s
          </label>
          <input
            id="nose-interval"
            type="range"
            min={0.25}
            max={3}
            step={0.05}
            value={settings.minIntervalSec}
            onChange={(e) => onSettingsChange({ minIntervalSec: parseFloat(e.target.value) })}
            className="mt-1 w-full"
          />
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold uppercase tracking-widest">Input:</span>
            {(["touch", "bump", "both"] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={settings.noseInputMode === m}
                onClick={() => void selectInputMode(m)}
                className="rounded-full px-3 py-1 text-sm font-bold capitalize"
                style={
                  settings.noseInputMode === m
                    ? { background: on, color: accent }
                    : { background: "rgba(0,0,0,0.25)" }
                }
              >
                {m}
              </button>
            ))}
          </div>
          {settings.noseInputMode !== "touch" && (
            <>
              <label
                className="mt-2 block text-xs font-bold uppercase tracking-widest"
                htmlFor="nose-bump-sens"
              >
                Bump sensitivity · fires at{" "}
                {(
                  1.5 *
                  Math.pow(0.1, Math.min(1, Math.max(0, settings.noseBumpSensitivity)))
                ).toFixed(2)}
                g
              </label>
              <input
                id="nose-bump-sens"
                type="range"
                min={0}
                max={100}
                step={1}
                value={Math.round(settings.noseBumpSensitivity * 100)}
                onChange={(e) =>
                  onSettingsChange({ noseBumpSensitivity: parseInt(e.target.value, 10) / 100 })
                }
                className="mt-1 w-full"
              />
            </>
          )}
          {bumpNote && <p className="mt-2 text-sm font-semibold">⚠ {bumpNote}</p>}
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold uppercase tracking-widest">Target:</span>
            {TARGET_OPTIONS.map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={settings.targetReps === t}
                onClick={() => onSettingsChange({ targetReps: t })}
                className="rounded-full px-3 py-1 text-sm font-bold"
                style={
                  settings.targetReps === t
                    ? { background: on, color: accent }
                    : { background: "rgba(0,0,0,0.25)" }
                }
              >
                {t === 0 ? "Off" : t}
              </button>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold uppercase tracking-widest">Rest:</span>
            {REST_OPTIONS.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={settings.restSeconds === s}
                onClick={() => onSettingsChange({ restSeconds: s })}
                className="rounded-full px-3 py-1 text-sm font-bold"
                style={
                  settings.restSeconds === s
                    ? { background: on, color: accent }
                    : { background: "rgba(0,0,0,0.25)" }
                }
              >
                {s}s
              </button>
            ))}
            <button
              type="button"
              aria-pressed={settings.speakEvery10}
              onClick={() => onSettingsChange({ speakEvery10: !settings.speakEvery10 })}
              className="rounded-full px-3 py-1 text-sm font-bold"
              style={
                settings.speakEvery10
                  ? { background: on, color: accent }
                  : { background: "rgba(0,0,0,0.25)" }
              }
            >
              🗣 Speak count every 10
            </button>
          </div>
          <label
            className="mt-2 block text-xs font-bold uppercase tracking-widest"
            htmlFor="nose-delay"
          >
            Start delay: {settings.noseStartDelaySec}s — time to stash the phone before counting
            starts
          </label>
          <input
            id="nose-delay"
            type="range"
            min={0}
            max={30}
            step={1}
            value={settings.noseStartDelaySec}
            onChange={(e) => onSettingsChange({ noseStartDelaySec: parseInt(e.target.value, 10) })}
            className="mt-1 w-full"
          />
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {DELAY_OPTIONS.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={settings.noseStartDelaySec === s}
                onClick={() => onSettingsChange({ noseStartDelaySec: s })}
                className="rounded-full px-3 py-1 text-sm font-bold"
                style={
                  settings.noseStartDelaySec === s
                    ? { background: on, color: accent }
                    : { background: "rgba(0,0,0,0.25)" }
                }
              >
                {s === 0 ? "Off" : `${s}s`}
              </button>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold uppercase tracking-widest">Start taps:</span>
            {GESTURE_OPTIONS.map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={settings.noseGestureTaps === n}
                onClick={() => onSettingsChange({ noseGestureTaps: n })}
                className="rounded-full px-3 py-1 text-sm font-bold"
                style={
                  settings.noseGestureTaps === n
                    ? { background: on, color: accent }
                    : { background: "rgba(0,0,0,0.25)" }
                }
              >
                {n}×
              </button>
            ))}
            <span className="text-xs font-semibold opacity-80">
              rapid taps on the pad start the set — pocket rules
            </span>
          </div>
          <div className="mt-2">
            <button
              type="button"
              onClick={onOpenSafety}
              className="rounded-full px-3 py-1 text-sm font-bold"
              style={{ background: "rgba(0,0,0,0.25)" }}
            >
              🛟 Safety &amp; how-to
            </button>
          </div>
        </div>
      )}

      {/* Center: waiting / countdown / the count / the rest timer */}
      {phase === "wait" ? (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden px-4 text-center">
          <div
            className="font-condensed font-bold leading-none"
            style={{ fontSize: "min(30vw, 24vh)" }}
            aria-live="polite"
            aria-label={`Tap ${settings.noseGestureTaps} times fast, or press Start, to begin`}
          >
            {settings.noseGestureTaps}×
          </div>
          <p className="mt-1 font-condensed text-2xl font-bold uppercase tracking-wide">
            fast taps to start
          </p>
          <div className="mt-3 flex gap-2" aria-hidden>
            {Array.from({ length: settings.noseGestureTaps }, (_, i) => (
              <span
                key={i}
                className="h-3.5 w-3.5 rounded-full"
                style={{ background: on, opacity: i < burst ? 1 : 0.3 }}
              />
            ))}
          </div>
          <p className="mt-3 max-w-[290px] text-sm font-semibold uppercase tracking-widest opacity-80">
            Pocket rules: tap your leg over the phone — or just hit Start
          </p>
        </div>
      ) : phase === "arm" ? (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden px-4 text-center">
          <p className="font-condensed text-2xl font-bold uppercase tracking-wide opacity-90">
            Counting starts in
          </p>
          <div
            className="font-condensed font-bold leading-none"
            style={{ fontSize: "min(38vw, 34vh)" }}
            aria-live="polite"
            aria-label={`Counting starts in ${armLeftSec} seconds`}
          >
            {armLeftSec}
          </div>
          <p className="text-sm font-semibold uppercase tracking-widest opacity-80">
            Nothing counts yet — jostle away, get set
          </p>
        </div>
      ) : phase === "count" ? (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden px-4 text-center">
          <div
            data-nose-count
            className="nose-count font-condensed font-bold leading-none"
            style={{ fontSize: "min(38vw, 34vh)" }}
            aria-live="polite"
            aria-label={`${count} reps counted`}
          >
            {count}
          </div>
          <p className="mt-1 font-condensed text-2xl font-bold uppercase tracking-wide">
            {rejectFlash
              ? "Too fast!"
              : settings.targetReps > 0
                ? `${count} / ${settings.targetReps} reps`
                : ready
                  ? `${countVerb} to count`
                  : "Wait for it…"}
          </p>
          {settings.targetReps > 0 && !rejectFlash && (
            <p className="mt-0.5 text-sm font-semibold uppercase tracking-widest opacity-80">
              {ready ? `${countVerb} to count` : "Wait for it…"}
            </p>
          )}
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden px-4 text-center">
          <p className="font-condensed text-2xl font-bold uppercase tracking-wide opacity-90">
            Rest — nice set!
          </p>
          <div
            className="font-condensed font-bold leading-none"
            style={{ fontSize: "min(38vw, 34vh)" }}
            aria-live="polite"
          >
            {restLeftSec}
          </div>
          <p className="text-sm font-semibold uppercase tracking-widest opacity-80">
            {restLeftSec > 0 ? "seconds to breathe" : "Rest over — go again!"}
          </p>
        </div>
      )}

      {/* Bottom edge controls */}
      <div
        data-nose-control
        onPointerDown={(e) => e.stopPropagation()}
        className="flex shrink-0 gap-2 px-4 pb-5 pt-1"
      >
        {phase === "wait" || phase === "arm" ? (
          <>
            <button
              type="button"
              aria-label={
                phase === "arm" ? "Start counting now, skip the countdown" : "Start counting"
              }
              onClick={() => (phase === "arm" ? goLive() : beginStart())}
              className="flex h-16 flex-1 items-center justify-center rounded-2xl font-condensed text-3xl font-bold uppercase tracking-wide transition-transform duration-100 active:scale-95"
              style={{ background: on, color: accent }}
            >
              {phase === "arm" ? "Start now" : "▶ Start"}
            </button>
            <button
              type="button"
              aria-label="Exit nose mode"
              onClick={onClose}
              className={`${controlBtn} h-16 w-16 text-xl`}
            >
              ✕
            </button>
          </>
        ) : phase === "count" ? (
          <>
            <button
              type="button"
              aria-label="Undo last rep"
              onClick={undoRep}
              disabled={count === 0}
              className={`${controlBtn} h-16 w-16 text-2xl disabled:opacity-40`}
            >
              −1
            </button>
            <button
              type="button"
              aria-label="Reset count to zero and go back to the start screen"
              onClick={backToWait}
              disabled={count === 0}
              className={`${controlBtn} h-16 w-16 text-xl disabled:opacity-40`}
            >
              ↺
            </button>
            <button
              type="button"
              aria-label={`Log set of ${count} reps`}
              onClick={commitLog}
              disabled={count === 0}
              className="flex flex-1 items-center justify-center rounded-2xl font-condensed text-3xl font-bold uppercase tracking-wide transition-transform duration-100 active:scale-95 disabled:opacity-40"
              style={{ background: on, color: accent }}
            >
              Log {count > 0 ? count : ""}
            </button>
            <button
              type="button"
              aria-label="Exit nose mode without logging"
              onClick={onClose}
              className={`${controlBtn} h-16 w-16 text-xl`}
            >
              ✕
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              aria-label="Start another set"
              onClick={backToWait}
              className="flex h-16 flex-1 items-center justify-center rounded-2xl font-condensed text-2xl font-bold uppercase tracking-wide transition-transform duration-100 active:scale-95"
              style={{ background: on, color: accent }}
            >
              Another set
            </button>
            <button
              type="button"
              aria-label="Skip rest and exit nose mode"
              onClick={onClose}
              className={`${controlBtn} h-16 flex-1 text-xl`}
            >
              Skip rest
            </button>
          </>
        )}
      </div>
    </div>
  );
}
