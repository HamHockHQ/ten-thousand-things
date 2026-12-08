// Nose Mode safety + how-to modal.
//
// Shown before entering Nose Mode whenever the user has never
// acknowledged it, or the acknowledgement is more than 30 days old
// (the gating lives in App.tsx, which stamps safetyAckAt through the
// settings store on "I understand"). It can also be reopened any
// time from the overlay's settings panel ("Safety & how-to"); in
// that case closing it just returns to the pad.
//
// Three short pages, no fluff: 1) use it safely, 2) how it works
// (with a small looping CSS demo), 3) your controls.
import { useState } from "react";

const PAGE_TITLES = ["Use Nose Mode safely", "How it works", "Your controls"];

export function NoseSafetyModal({
  accent,
  on,
  onAck,
  onClose,
}: {
  accent: string;
  on: string;
  onAck: () => void;
  onClose: () => void;
}) {
  const [page, setPage] = useState(0);
  const lastPage = PAGE_TITLES.length - 1;

  const primaryBtn =
    "flex min-w-0 flex-1 items-center justify-center whitespace-nowrap rounded-2xl px-4 font-condensed text-lg font-bold uppercase tracking-wide transition-transform duration-100 active:scale-95";
  const ghostBtn =
    "flex items-center justify-center whitespace-nowrap rounded-2xl bg-black/20 px-4 font-condensed text-lg font-bold uppercase tracking-wide transition-transform duration-100 active:scale-95";

  return (
    <div
      data-nose-safety-modal
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Nose mode safety and how-to"
    >
      <div
        className="flex max-h-full w-full max-w-md flex-col overflow-hidden rounded-[24px]"
        style={{ background: accent, color: on }}
      >
        {/* Header: page title + close */}
        <div className="flex items-start justify-between gap-2 px-5 pb-1 pt-5">
          <p className="flex items-center gap-2 font-condensed text-2xl font-bold uppercase leading-none tracking-wide">
            <span aria-hidden>👃</span>
            <span>{PAGE_TITLES[page]}</span>
          </p>
          <button
            type="button"
            aria-label="Close safety information"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-black/20 text-lg font-bold transition-transform duration-100 active:scale-95"
          >
            ✕
          </button>
        </div>

        {/* Page body (scrolls if a small screen needs it) */}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3">
          {page === 0 && (
            <ul className="list-disc space-y-2 pl-5 text-[15px] font-medium leading-snug">
              <li>Give it a little cushion: rest the phone on a folded towel or T-shirt. A slight give absorbs the tap if you misjudge the distance — much kinder than an unyielding hard surface. Just keep it flat and settled so it doesn't slide or tip mid-set.</li>
              <li>Tap lightly. Never slam, dive, or drop your weight onto the phone.</li>
              <li>Keep your neck neutral — look at the floor, not up at the screen.</li>
              <li>Stop immediately if you feel pain, dizziness, or strain.</li>
              <li>
                Know the risks: nose and facial injury, neck strain, and a cracked
                screen are all possible.
              </li>
              <li>
                Do not use Nose Mode with a neck, spine, or facial injury or
                condition. This is not medical advice.
              </li>
              <li>
                You use Nose Mode entirely at your own risk. Curiouser LLC /
                Ten Thousand Things is not liable for injury or device damage
                arising from its use.
              </li>
            </ul>
          )}

          {page === 1 && (
            <div>
              {/* Looping demo: dot dives, counter ticks, lock bar refills.
                  Pure CSS (theme.css: nose-demo-*), reduced-motion safe. */}
              <div
                aria-hidden
                className="relative mx-auto h-44 w-full max-w-[280px] overflow-hidden rounded-2xl bg-black/25"
              >
                <div className="absolute inset-x-0 top-0 h-2 bg-black/30">
                  <div className="nose-demo-lock h-full" style={{ background: on }} />
                </div>
                <div className="absolute right-3 top-4 h-10 overflow-hidden" aria-hidden>
                  <div className="nose-demo-count text-center font-condensed text-4xl font-bold leading-10">
                    <div className="h-10">0</div>
                    <div className="h-10">1</div>
                  </div>
                </div>
                <p className="absolute left-3 top-4 text-[11px] font-bold uppercase tracking-widest opacity-80">
                  Reps
                </p>
                <div
                  className="nose-demo-dot absolute left-1/2 top-7 h-8 w-8 rounded-full"
                  style={{ background: on }}
                />
                <div
                  className="absolute inset-x-8 bottom-6 flex h-12 items-center justify-center rounded-xl font-condensed text-sm font-bold uppercase tracking-widest"
                  style={{ background: on, color: accent, opacity: 0.9 }}
                >
                  Tap pad
                </div>
              </div>
              <ul className="mt-4 list-disc space-y-2 pl-5 text-[15px] font-medium leading-snug">
                <li>Tap the pad with your nose at the bottom of each rep — one tap, one rep.</li>
                <li>Taps faster than the time lock don't count; the bar up top shows when the next tap will.</li>
                <li>When the set is done, hit LOG and it saves as one set.</li>
              </ul>
            </div>
          )}

          {page === 2 && (
            <ul className="space-y-2.5 text-[15px] font-medium leading-snug">
              <li>
                <strong>⚙️ Time lock slider</strong> — sets the minimum seconds
                between counted reps (0.25–3.0s). Find it under the gear in Nose Mode.
              </li>
              <li>
                <strong>Decrease time lock</strong> — after a too-fast tap, this
                button appears at the side of the pad and stays. Each tap on it
                shortens the lock a step.
              </li>
              <li>
                <strong>🗣 Speak count every 10</strong> — the speech toggle in the
                gear panel reads your count out loud at every 10 reps.
              </li>
              <li>
                <strong>Target chips</strong> — set a goal (10 / 20 / 30) and the
                pad celebrates when you reach it. It never logs for you.
              </li>
              <li>
                <strong>Rest timer</strong> — after you LOG, a countdown runs
                before your next set, with a beep when time's up.
              </li>
              <li>
                Reopen this guide any time: <strong>Safety &amp; how-to</strong> in
                the Nose Mode gear panel.
              </li>
            </ul>
          )}
        </div>

        {/* Footer: dots + Back / Next / I understand */}
        <div className="flex items-center justify-between gap-2 px-5 pb-5 pt-2">
          <button
            type="button"
            aria-label="Back to previous page"
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            className={`${ghostBtn} h-12 ${page === 0 ? "invisible" : ""}`}
          >
            Back
          </button>
          <div className="flex gap-1.5" aria-hidden>
            {PAGE_TITLES.map((t, i) => (
              <span
                key={t}
                className="h-2.5 w-2.5 rounded-full"
                style={{ background: on, opacity: i === page ? 1 : 0.35 }}
              />
            ))}
          </div>
          {page < lastPage ? (
            <button
              type="button"
              aria-label="Next page"
              onClick={() => setPage((p) => Math.min(lastPage, p + 1))}
              className={`${primaryBtn} h-12`}
              style={{ background: on, color: accent }}
            >
              Next
            </button>
          ) : (
            <button
              type="button"
              aria-label="I understand — continue to nose mode"
              onClick={onAck}
              className={`${primaryBtn} h-12`}
              style={{ background: on, color: accent }}
            >
              I understand
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
