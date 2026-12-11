import { useEffect, useMemo, useRef, useState, type CSSProperties, type Dispatch, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type SetStateAction } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "./sdk-shim";
import { FIELDS } from "./fields";
import { api, type ApiResponse } from "./api";
import { NoseModeOverlay } from "./NoseMode";
import { NoseSafetyModal } from "./NoseSafetyModal";
import { DEFAULT_NOSE_MODE, type NoseModeSettings } from "./local-actions";

// Form inputs take their limits (min/max/maxLength) from the action
// request schemas, so the page and the server can never disagree.

type Dashboard = ApiResponse<typeof api, "getDashboard">;
type DayRow = Dashboard["history"][number];
type ExerciseInfo = Dashboard["exercises"][number];

function fmt(n: number): string {
  return n.toLocaleString("en-US");
}
function fmtDate(d: string): string {
  return new Date(`${d}T12:00:00`).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}
function fmtShort(d: string): string {
  return new Date(`${d}T12:00:00`).toLocaleDateString("en-US", {
    month: "numeric",
    day: "numeric",
  });
}
function dayNum(d: string): string {
  return new Date(`${d}T12:00:00`).toLocaleDateString("en-US", { day: "numeric" });
}
function clockLabel(minutes: number): string {
  const m = ((minutes % 1440) + 1440) % 1440;
  const h24 = Math.floor(m / 60);
  const mm = m % 60;
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const base = `${h12}:${String(mm).padStart(2, "0")} ${suffix}`;
  return minutes >= 1440 ? `${base} next day` : base;
}
function durationLabel(mins: number): string {
  const h = Math.floor(mins / 60);
  const r = mins % 60;
  if (h === 0) return `${r} minutes`;
  if (r === 0) return h === 1 ? "1 hour" : `${h} hours`;
  return `${h}h ${r}m`;
}
function lowerName(name: string): string {
  return name.toLowerCase();
}

// Haptic feedback where the platform supports it (Android Chrome / installed
// PWA). iOS Safari ignores navigator.vibrate, so the visual burst at the tap
// point is the acknowledgement there — both fire together on a double-tap log.
function vibrate(pattern: number | number[]): void {
  try {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate(pattern);
    }
  } catch {
    // No haptics available — the visual feedback still lands.
  }
}

const CONFETTI_COLORS = ["#b8e62e", "#ff6b35", "#ffd23f", "#ff5d8f", "#4ecdc4", "#f4f4ef"];

// ---------- Per-exercise colors & icons ----------
// Every exercise owns one color from the app's themed 6-color palette
// (bright, high-energy fills on the dark charcoal theme — the same
// family as the lime accent and the confetti colors). Push-ups keep
// the original lime, squats get orange, sit-ups cyan; each new
// exercise is assigned the NEXT palette color by the server, and past
// six exercises the palette recycles. The stored color is the user's
// to change: the Exercises tab carries the six palette swatches plus
// a custom color picker for every exercise (setExerciseColor).
type ExerciseTheme = { accent: string; on: string };
const EXERCISE_PALETTE: { hex: string; name: string }[] = [
  { hex: "#b8e62e", name: "Lime" },
  { hex: "#ff8a2a", name: "Orange" },
  { hex: "#2fd4e8", name: "Cyan" },
  { hex: "#ff5d8f", name: "Pink" },
  { hex: "#ffd23f", name: "Yellow" },
  { hex: "#3fe6a8", name: "Mint" },
];
function onColorFor(hex: string): string {
  const m = /^#([0-9a-fA-F]{6})$/.exec(hex);
  if (!m) return "#121417";
  const n = parseInt(m[1]!, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  // Perceived luminance: bright fills take near-black text (like the
  // app's lime accent); a dark custom pick takes white instead.
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.45 ? "#121417" : "#ffffff";
}
function themeFromColor(hex: string): ExerciseTheme {
  return { accent: hex, on: onColorFor(hex) };
}
function exerciseTheme(ex: { slug: string; color?: string | null }): ExerciseTheme {
  if (ex.color && /^#[0-9a-fA-F]{6}$/.test(ex.color)) return themeFromColor(ex.color);
  let hash = 0;
  for (let i = 0; i < ex.slug.length; i++) hash = (hash * 31 + ex.slug.charCodeAt(i)) >>> 0;
  return themeFromColor(EXERCISE_PALETTE[hash % EXERCISE_PALETTE.length]!.hex);
}
function exerciseVars(ex: { slug: string; color?: string | null }): CSSProperties {
  const t = exerciseTheme(ex);
  return { "--ex-accent": t.accent, "--ex-on": t.on } as CSSProperties;
}

// Small stick-figure glyph per exercise, drawn in the app's line-icon
// style (2px round-cap strokes). It rides along everywhere the
// exercise's color does — the Log identity banner, the exercise rail,
// the Exercises cards — so the active exercise reads by shape as well
// as by color. Built-ins get their own movement; customs match by
// keyword (pull, plank, lunge…) and fall back to a dumbbell.
function ExerciseIcon({ slug, size = 20 }: { slug: string; size?: number }) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  const s = slug.toLowerCase();
  if (s.includes("push")) {
    return (
      <svg {...common}>
        <circle cx="4.6" cy="9.6" r="1.9" />
        <path d="M6.3 10.8 15.8 13.8" />
        <path d="M9.6 11.9v5.6" />
        <path d="M15.8 13.8 20.4 15.2" />
        <path d="M2 19.5h20" />
      </svg>
    );
  }
  if (s.includes("squat")) {
    return (
      <svg {...common}>
        <circle cx="12" cy="3.6" r="1.9" />
        <path d="M12 5.5v5.5" />
        <path d="M12 7.4h6" />
        <path d="M12 11l3.6 2.6v5" />
        <path d="M12 11l-3.6 2.6v5" />
        <path d="M3 20.5h18" />
      </svg>
    );
  }
  if (s.includes("sit") || s.includes("crunch") || s.includes("ab")) {
    return (
      <svg {...common}>
        <circle cx="7.4" cy="7.2" r="1.9" />
        <path d="M8.8 8.8 13.8 15.8" />
        <path d="M10.6 11.2l3.2 1.8" />
        <path d="M13.8 15.8 17.4 11.4v5.2" />
        <path d="M2 19.5h20" />
      </svg>
    );
  }
  if (s.includes("pull") || s.includes("chin")) {
    return (
      <svg {...common}>
        <path d="M3 3.5h18" />
        <path d="M8.8 3.5 10.8 8M15.2 3.5 13.2 8" />
        <circle cx="12" cy="9.9" r="1.9" />
        <path d="M12 11.8v4.2" />
        <path d="M12 16l-2.4 4M12 16l2.4 4" />
      </svg>
    );
  }
  if (s.includes("plank")) {
    return (
      <svg {...common}>
        <circle cx="4.6" cy="10.4" r="1.9" />
        <path d="M6.3 11.6 18.8 13.2" />
        <path d="M8.2 12l3.4 3.4v2.1" />
        <path d="M18.8 13.2 20.6 16.8" />
        <path d="M2 19.5h20" />
      </svg>
    );
  }
  if (s.includes("lunge")) {
    return (
      <svg {...common}>
        <circle cx="11" cy="3.6" r="1.9" />
        <path d="M11 5.5v5.5" />
        <path d="M11 7.4l4.4 2.4" />
        <path d="M11 11l4.8 2.2v5.4" />
        <path d="M11 11l-3.8 3.4-2 4.2" />
        <path d="M3 20.5h18" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M6.8 8.5v7M17.2 8.5v7M3.8 10.5v3M20.2 10.5v3M6.8 12h10.4" />
    </svg>
  );
}

type TapBurst = { id: number; x: number; y: number; reps: number | null; kind: "hint" | "logged"; label?: string };
type GestureMode = "both" | "tap" | "hold" | "off";
const DOUBLE_TAP_WINDOW_MS = 700;
const HOLD_MS = 650;
// After a successful quick-log (double-tap / hold / card double-tap), the
// gesture paths lock out for 10s — nobody starts another set that fast, and
// it stops an accidental second gesture from double-logging. The plain LOG
// button stays live for deliberate corrections.
const QUICK_LOG_COOLDOWN_MS = 10000;
const GESTURE_OPTIONS: { id: GestureMode; label: string; hint: string }[] = [
  { id: "both", label: "Double-tap or hold", hint: "Double-tap the dial OR press & hold it for a moment to log." },
  { id: "tap", label: "Double tap to log", hint: "Double-tap the dial (you have a relaxed 0.7s between taps)." },
  { id: "hold", label: "Hold to log", hint: "Press & hold the dial — a ring fills, then it logs. No fast tapping needed." },
  { id: "off", label: "Buttons only", hint: "Quick gestures off. Use the dial's big center or Copy last set." },
];

// ---------- tab navigation ----------
// Five destinations: platform guidance (Apple HIG, Material Design) puts
// bottom navigation at 3–5 items; five groups this app's content without
// cramming, and the bar stays icon + one short word so it reads at a glance.
type TabId = "today" | "log" | "progress" | "exercises" | "reminders";

const TABS: { id: TabId; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "log", label: "Log" },
  { id: "progress", label: "Progress" },
  { id: "exercises", label: "Exercises" },
  { id: "reminders", label: "Reminders" },
];

function TabIcon({ tab }: { tab: TabId }) {
  const common = {
    width: 24,
    height: 24,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  switch (tab) {
    case "today":
      return (
        <svg {...common}>
          <path d="M3 10.5 12 3l9 7.5" />
          <path d="M5 9.5V21h14V9.5" />
          <path d="M9.5 21v-6h5v6" />
        </svg>
      );
    case "log":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 8v8M8 12h8" />
        </svg>
      );
    case "progress":
      return (
        <svg {...common}>
          <path d="M3 3v18h18" />
          <path d="M8 17v-5M13 17V8M18 17v-8" />
        </svg>
      );
    case "exercises":
      return (
        <svg {...common}>
          <path d="M6.5 6.5v11M17.5 6.5v11M3.5 9.5v5M20.5 9.5v5M6.5 12h11" />
        </svg>
      );
    case "reminders":
      return (
        <svg {...common}>
          <path d="M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8" />
          <path d="M13.7 20a2 2 0 0 1-3.4 0" />
        </svg>
      );
  }
}

function Ring({ done, target }: { done: number; target: number }) {
  const size = 248;
  const stroke = 18;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const frac = target > 0 ? Math.min(1, done / target) : 0;
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="mx-auto block"
      role="img"
      aria-label={`Today: ${done} of ${target} push-ups done`}
    >
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--border)" strokeWidth={stroke} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="var(--accent)"
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - frac)}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
    </svg>
  );
}

type Challenge = { text: string; reps: number | null };
const CHALLENGES: Challenge[] = [
  { text: "Bonus set: 15 push-ups, slow on the way down", reps: 15 },
  { text: "Diamond push-ups — hands close together under your chest", reps: 10 },
  { text: "Wide-grip set — hands well outside your shoulders", reps: 12 },
  { text: "Pause 3 seconds at the bottom of every rep", reps: 8 },
  { text: "Feet-up set — feet on a chair or step", reps: 10 },
  { text: "Sprint set: 20 as fast as you can with clean form", reps: 20 },
  { text: "Half-rep burners — top half of the movement only", reps: 15 },
  { text: "One set to failure — whatever you've got in the tank", reps: null },
  { text: "Staggered hands — one hand forward, one back, switch halfway", reps: 10 },
  { text: "5 push-ups every minute for 5 minutes", reps: 25 },
  { text: "Negatives only — lower slowly, reset at the top", reps: 6 },
  { text: "Archer push-ups, alternating sides", reps: 8 },
];

// ---------- Demo mode ----------
// A fully client-side showcase: sample data shaped exactly like a real
// dashboard, so every feature (logging gestures, pace plan, charts, badges,
// snooze, celebration) works — but nothing calls the server, so the user's
// real logs are never touched. Exiting demo throws the sample away.
function addDaysISO(d: string, n: number): string {
  return new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
}

function demoSuggestions(d: Dashboard): Dashboard["pace"]["suggestions"] {
  const slots = d.pace.slotsLeft;
  return d.exercises
    .filter((e) => e.dailyTarget > 0)
    .map((e) => {
      if (d.isRestToday) {
        return {
          slug: e.slug,
          name: e.name,
          dailyTarget: 0,
          todayDone: e.todayDone,
          leftToday: 0,
          perSet: 0,
        };
      }
      const effTarget = e.slug === "pushups" ? d.todayTarget : e.dailyTarget;
      const left = Math.max(effTarget - e.todayDone, 0);
      return {
        slug: e.slug,
        name: e.name,
        dailyTarget: effTarget,
        todayDone: e.todayDone,
        leftToday: left,
        perSet: left === 0 ? 0 : slots > 0 ? Math.ceil(left / slots) : left,
      };
    });
}

const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

// Demo-only mirror of the server's rest-aware pace math: recomputes the
// rest-derived dashboard fields from weeklyRestWeekday + restDates so the
// sandbox behaves exactly like the real tracker.
function demoRestRecalc(d: Dashboard): Dashboard {
  const weekly = d.weeklyRestWeekday;
  const restSet = new Set(d.restDates);
  const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
  const isWeekly = (date: string) => weekly !== null && weekday(date) === weekly;
  const isRest = (date: string) => restSet.has(date) || isWeekly(date);
  const countWork = (from: string, to: string) => {
    let n = 0;
    for (let cur = from; ; cur = addDaysISO(cur, 1)) {
      if (!isRest(cur)) n += 1;
      if (cur >= to) break;
    }
    return n;
  };
  const inWindow = d.today >= d.startDate && d.today <= d.endDate;
  const remainingWorkDays = d.today > d.endDate ? 0 : countWork(d.today < d.startDate ? d.startDate : d.today, d.endDate);
  const totalWorkDays = countWork(d.startDate, d.endDate);
  const isRestToday = isRest(d.today);
  const workDayTarget = remainingWorkDays > 0 ? Math.ceil(d.leftYear / remainingWorkDays) : d.leftYear;
  const flatDailyTarget = d.daysLeft > 0 ? Math.ceil(d.leftYear / d.daysLeft) : d.leftYear;
  const todayTarget = isRestToday || !inWindow ? 0 : workDayTarget;
  const leftToday = isRestToday ? 0 : Math.min(Math.max(todayTarget - d.todayDone, 0), d.leftYear);
  let elapsedWork = 0;
  if (d.today >= d.startDate) {
    elapsedWork = countWork(d.startDate, d.today > d.endDate ? d.endDate : d.today);
  }
  const denom = totalWorkDays + (restSet.has(d.today) && !isWeekly(d.today) && inWindow ? 1 : 0);
  const expectedByToday = denom > 0 ? Math.min(d.goal, Math.round((d.goal * elapsedWork) / denom)) : d.goal;
  return withSuggestions({
    ...d,
    isRestToday,
    isTodayWeeklyRest: isWeekly(d.today),
    isTodayIndividualRest: restSet.has(d.today),
    weeklyRestName: weekly !== null ? (WEEKDAY_NAMES[weekly] ?? null) : null,
    remainingWorkDays,
    remainingCalendarDays: d.daysLeft,
    totalWorkDays,
    workDayTarget,
    flatDailyTarget,
    todayTarget,
    leftToday,
    expectedByToday,
    delta: d.totalDone - expectedByToday,
    history: d.history.map((h) => ({ ...h, isRest: isRest(h.date) })),
  });
}
function withSuggestions(d: Dashboard): Dashboard {
  return { ...d, pace: { ...d.pace, suggestions: demoSuggestions(d) } };
}

type DemoLog = Dashboard["recent"][number];

function buildDemoDashboard(): Dashboard {
  const startDate = "2026-11-11";
  const endDate = "2026-12-31";
  const today = "2026-11-28"; // Day 18 of the challenge, in the demo world
  const goal = 10000;
  const dailyTarget = 200;
  const prevTotals = [200, 200, 210, 200, 200, 200, 220, 195, 200, 205, 180, 200, 215, 190, 200, 200, 240];
  const prevMax = [22, 24, 26, 25, 28, 30, 27, 29, 31, 30, 28, 32, 33, 30, 34, 32, 36];
  const prevSets = [12, 10, 11, 12, 9, 12, 13, 11, 12, 12, 10, 11, 12, 11, 12, 12, 13];
  const history: Dashboard["history"] = prevTotals.map((total, i) => ({
    date: addDaysISO(startDate, i),
    total,
    maxSet: prevMax[i] ?? 20,
    sets: prevSets[i] ?? 10,
    isRest: false,
  }));
  history.push({ date: today, total: 170, maxSet: 40, sets: 5, isRest: false });
  const totalDone = history.reduce((s, d) => s + d.total, 0);
  const daysElapsed = history.length;
  const daysTotal = 51;
  const daysLeft = daysTotal - daysElapsed + 1;

  const log = (id: number, slug: string, name: string, reps: number, timeZ: string): DemoLog => ({
    id,
    exercise: slug,
    exerciseName: name,
    reps,
    addedWeightLb: null,
    logDate: today,
    createdAt: `${today}T${timeZ}.000Z`,
  });
  const pushLogs = [
    log(90005, "pushups", "Push-ups", 30, "20:05:00"),
    log(90004, "pushups", "Push-ups", 35, "18:20:00"),
    log(90003, "pushups", "Push-ups", 30, "16:40:00"),
    log(90002, "pushups", "Push-ups", 35, "15:15:00"),
    log(90001, "pushups", "Push-ups", 40, "14:02:00"),
  ];
  const squatLogs = [
    log(90013, "squats", "Squats", 25, "19:30:00"),
    log(90012, "squats", "Squats", 25, "17:10:00"),
    log(90011, "squats", "Squats", 30, "13:30:00"),
  ];
  const situpLogs = [log(90021, "situps", "Sit-ups", 30, "12:45:00")];
  const pullupLogs = [
    log(90033, "pullups", "Pull-ups", 6, "20:30:00"),
    log(90032, "pullups", "Pull-ups", 6, "17:45:00"),
    log(90031, "pullups", "Pull-ups", 6, "14:30:00"),
  ];
  const shrugLogs = [
    log(90042, "kettlebell-shrugs", "Kettlebell shrugs", 10, "21:10:00"),
    log(90041, "kettlebell-shrugs", "Kettlebell shrugs", 10, "15:50:00"),
  ];
  const recentByExercise: Dashboard["recentByExercise"] = {
    pushups: pushLogs,
    squats: squatLogs,
    situps: situpLogs,
    pullups: pullupLogs,
    "kettlebell-shrugs": shrugLogs,
  };
  const recent = [...pushLogs, ...squatLogs, ...situpLogs, ...pullupLogs, ...shrugLogs].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );

  const mkEx = (
    slug: string,
    name: string,
    isCustom: boolean,
    exDailyTarget: number,
    exTotal: number,
    exToday: number,
    exSets: number,
    maxReps: number,
  ): ExerciseInfo => ({
    slug,
    name,
    color:
      EXERCISE_PALETTE[
        ["pushups", "squats", "situps", "pullups", "kettlebell-shrugs"].indexOf(slug) >= 0
          ? ["pushups", "squats", "situps", "pullups", "kettlebell-shrugs"].indexOf(slug)
          : 0
      ]!.hex,
    isCustom,
    dailyTarget: exDailyTarget,
    totalDone: exTotal,
    todayDone: exToday,
    todaySets: exSets,
    maxSet: { reps: maxReps, date: today },
    recent: (recentByExercise[slug] ?? []).slice(0, 10),
  });
  const exercises: ExerciseInfo[] = [
    mkEx("pushups", "Push-ups", false, dailyTarget, totalDone, 170, 5, 40),
    mkEx("squats", "Squats", false, 100, 1520, 80, 3, 45),
    mkEx("situps", "Sit-ups", false, 0, 570, 30, 1, 35),
    mkEx("pullups", "Pull-ups", true, 30, 244, 18, 3, 9),
    mkEx("kettlebell-shrugs", "Kettlebell shrugs", true, 0, 160, 20, 2, 25),
  ];
  const exerciseStats: Dashboard["exerciseStats"] = {};
  for (const e of exercises) {
    exerciseStats[e.slug] = {
      totalDone: e.totalDone,
      todayDone: e.todayDone,
      todaySets: e.todaySets,
      maxSet: e.maxSet,
    };
  }

  const base: Dashboard = {
    today,
    startDate,
    endDate,
    daysTotal,
    daysElapsed,
    daysLeft,
    goal,
    dailyTarget,
    totalDone,
    todayDone: 170,
    todaySets: 5,
    leftYear: Math.max(goal - totalDone, 0),
    leftToday: dailyTarget - 170,
    expectedByToday: dailyTarget * daysElapsed,
    delta: totalDone - dailyTarget * daysElapsed,
    percent: Math.min(100, Math.round((totalDone / goal) * 1000) / 10),
    streak: daysElapsed,
    maxSet: { reps: 40, date: today },
    history,
    isRestToday: false,
    isTodayWeeklyRest: false,
    isTodayIndividualRest: false,
    weeklyRestWeekday: null,
    weeklyRestName: null,
    restDates: [],
    todayTarget: dailyTarget,
    workDayTarget: Math.ceil(Math.max(goal - totalDone, 0) / daysLeft),
    flatDailyTarget: Math.ceil(Math.max(goal - totalDone, 0) / daysLeft),
    remainingWorkDays: daysLeft,
    remainingCalendarDays: daysLeft,
    totalWorkDays: daysTotal,
    recent,
    exerciseStats,
    recentByExercise,
    exercises,
    settings: { dayEndMinutes: 1500, dayEndLabel: "1:00 AM next day", intervalMinutes: 20, weeklyRestWeekday: null, challengeWeightLb: 35 },
    challengeWeightLb: 35,
    weightedSetsToday: 0,
    weightedRepsToday: 0,
    weightedSetsTotal: 0,
    weightedRepsTotal: 0,
    totalLoadLb: 0,
    tips: [
      {
        id: "fatigue",
        title: "When fatigue hits, shrink the sets — don't chase failure",
        body: "Don't go to complete failure every time. When your reps start dropping, switch to smaller sets of 2–3, rest a bit longer, and keep the total climbing. In between, move and stretch: shake your arms out, roll your shoulders, open up your chest and wrists, and walk around for a minute.",
        evidence: "In the real app this tip appears when your sets shrink late in a session — a classic fatigue drop-off.",
      },
      {
        id: "general-stretch",
        title: "Stretch between sets, not just after",
        body: "Use the time between check-ins: chest doorway stretch, shoulder rolls, wrist stretches, and a few deep breaths. A minute of movement between sets keeps the next set cleaner.",
        evidence: "Good for every day of a high-volume challenge like this one.",
      },
      {
        id: "general-fresh-test",
        title: "Test your max when you're fresh",
        body: "Your first set of the day is your honest max test — after that, judge the day by total volume, not by whether later sets match it.",
        evidence: "Current max set: 40 on 2026-11-28 (demo data).",
      },
    ],
    intervalSuggestion: { intervalMinutes: 45, sampleCount: 4, scopeLabel: "Saturday afternoons", bucketLabel: "afternoons" },
    intervalPatterns: [
      { label: "Weekday afternoons", intervalMinutes: 45, sampleCount: 6 },
      { label: "Weekday evenings", intervalMinutes: 15, sampleCount: 4 },
      { label: "Weekend mornings", intervalMinutes: 20, sampleCount: 3 },
    ],
    intervalHistoryCount: 13,
    pace: {
      nowMinutes: 1000,
      minutesLeft: 320,
      activeMinutesLeft: 320,
      slotsLeft: 16,
      pastEnd: false,
      suggestions: [],
    },
    mute: {
      active: false,
      mode: null,
      untilDate: null,
      lastMutedDate: null,
      untilTs: null,
      untilLabel: null,
      minutesLeft: 0,
    },
  };
  return withSuggestions(base);
}

function withDemoLog(d: Dashboard, slug: string, reps: number, entryId: number = Date.now(), addedWeightLb: number | null = null): Dashboard {
  const ex = d.exercises.find((e) => e.slug === slug);
  if (!ex) return d;
  const entry: DemoLog = {
    id: entryId,
    exercise: slug,
    exerciseName: ex.name,
    reps,
    addedWeightLb,
    logDate: d.today,
    createdAt: new Date().toISOString(),
  };
  const exercises = d.exercises.map((e) =>
    e.slug === slug
      ? {
          ...e,
          totalDone: e.totalDone + reps,
          todayDone: e.todayDone + reps,
          todaySets: e.todaySets + 1,
          maxSet: reps > e.maxSet.reps ? { reps, date: d.today } : e.maxSet,
          recent: [entry, ...e.recent].slice(0, 10),
        }
      : e,
  );
  const exerciseStats: Dashboard["exerciseStats"] = {};
  for (const e of exercises) {
    exerciseStats[e.slug] = {
      totalDone: e.totalDone,
      todayDone: e.todayDone,
      todaySets: e.todaySets,
      maxSet: e.maxSet,
    };
  }
  let next: Dashboard = {
    ...d,
    exercises,
    exerciseStats,
    recent: [entry, ...d.recent],
    recentByExercise: {
      ...d.recentByExercise,
      [slug]: [entry, ...(d.recentByExercise[slug] ?? [])].slice(0, 20),
    },
    weightedSetsToday: addedWeightLb ? d.weightedSetsToday + 1 : d.weightedSetsToday,
    weightedRepsToday: addedWeightLb ? d.weightedRepsToday + reps : d.weightedRepsToday,
    weightedSetsTotal: addedWeightLb ? d.weightedSetsTotal + 1 : d.weightedSetsTotal,
    weightedRepsTotal: addedWeightLb ? d.weightedRepsTotal + reps : d.weightedRepsTotal,
    totalLoadLb: addedWeightLb ? d.totalLoadLb + reps * addedWeightLb : d.totalLoadLb,
  };
  if (slug === "pushups") {
    const totalDone = d.totalDone + reps;
    const todayDone = d.todayDone + reps;
    next = {
      ...next,
      totalDone,
      todayDone,
      todaySets: d.todaySets + 1,
      leftYear: Math.max(d.goal - totalDone, 0),
      leftToday: Math.min(Math.max(d.dailyTarget - todayDone, 0), Math.max(d.goal - totalDone, 0)),
      delta: totalDone - d.expectedByToday,
      percent: Math.min(100, Math.round((totalDone / d.goal) * 1000) / 10),
      maxSet: reps > d.maxSet.reps ? { reps, date: d.today } : d.maxSet,
      history: d.history.map((h) =>
        h.date === d.today
          ? { ...h, total: h.total + reps, sets: h.sets + 1, maxSet: Math.max(h.maxSet, reps) }
          : h,
      ),
    };
  }
  return demoRestRecalc(next);
}

function withDemoDelete(d: Dashboard, id: number): Dashboard {
  const entry = d.recent.find((r) => r.id === id);
  if (!entry) return d;
  const slug = entry.exercise;
  const isToday = entry.logDate === d.today;
  const exercises = d.exercises.map((e) =>
    e.slug === slug
      ? {
          ...e,
          totalDone: Math.max(0, e.totalDone - entry.reps),
          todayDone: isToday ? Math.max(0, e.todayDone - entry.reps) : e.todayDone,
          todaySets: isToday ? Math.max(0, e.todaySets - 1) : e.todaySets,
          recent: e.recent.filter((r) => r.id !== id),
        }
      : e,
  );
  const exerciseStats: Dashboard["exerciseStats"] = {};
  for (const e of exercises) {
    exerciseStats[e.slug] = {
      totalDone: e.totalDone,
      todayDone: e.todayDone,
      todaySets: e.todaySets,
      maxSet: e.maxSet,
    };
  }
  let next: Dashboard = {
    ...d,
    exercises,
    exerciseStats,
    recent: d.recent.filter((r) => r.id !== id),
    recentByExercise: {
      ...d.recentByExercise,
      [slug]: (d.recentByExercise[slug] ?? []).filter((r) => r.id !== id),
    },
    weightedSetsToday: entry.addedWeightLb && isToday ? Math.max(0, d.weightedSetsToday - 1) : d.weightedSetsToday,
    weightedRepsToday: entry.addedWeightLb && isToday ? Math.max(0, d.weightedRepsToday - entry.reps) : d.weightedRepsToday,
    weightedSetsTotal: entry.addedWeightLb ? Math.max(0, d.weightedSetsTotal - 1) : d.weightedSetsTotal,
    weightedRepsTotal: entry.addedWeightLb ? Math.max(0, d.weightedRepsTotal - entry.reps) : d.weightedRepsTotal,
    totalLoadLb: entry.addedWeightLb ? Math.max(0, d.totalLoadLb - entry.reps * entry.addedWeightLb) : d.totalLoadLb,
  };
  if (slug === "pushups") {
    const totalDone = Math.max(0, d.totalDone - entry.reps);
    const todayDone = isToday ? Math.max(0, d.todayDone - entry.reps) : d.todayDone;
    next = {
      ...next,
      totalDone,
      todayDone,
      todaySets: isToday ? Math.max(0, d.todaySets - 1) : d.todaySets,
      leftYear: Math.max(d.goal - totalDone, 0),
      leftToday: Math.min(Math.max(d.dailyTarget - todayDone, 0), Math.max(d.goal - totalDone, 0)),
      delta: totalDone - d.expectedByToday,
      percent: Math.min(100, Math.round((totalDone / d.goal) * 1000) / 10),
      history: d.history.map((h) =>
        h.date === entry.logDate
          ? { ...h, total: Math.max(0, h.total - entry.reps), sets: Math.max(0, h.sets - 1) }
          : h,
      ),
    };
  }
  return demoRestRecalc(next);
}

// Tour steps name a `target`: the data-tour-target attribute of the real
// element the step describes. The tour scrolls that element into view and
// spotlights it in place, with the caption attached next to it — no
// floating bottom alerts standing in for the feature.
const DEMO_STEPS: { tab: TabId; target: string; title: string; body: string }[] = [
  {
    tab: "log",
    target: "log-card",
    title: "Log a set — try every way in",
    body: "Demo day: 170 of 200 push-ups done, 30 to go. This card is the feature: pick an exercise from the list on the right, turn the dial in a circle to 30 — clockwise clicks +1, back the other way −1 — then tap the dial's big colored hub to log. The tall NOSE MODE button on the left opens a full-screen tap pad, double-tap / hold the dial and Copy last set all work too, and an Undo button appears under the dial right after you log. One set of 30 fires the goal celebration. Nothing here saves to your real tracker.",
  },
  {
    tab: "today",
    target: "ring",
    title: "The ring: what's left today",
    body: "One glance: how many push-ups are left today and how many are done. Hit the target and the smoothie celebration fires — after that there's a replay button right under the ring.",
  },
  {
    tab: "today",
    target: "pace",
    title: "The pace plan",
    body: "What's left, spread evenly across the check-ins remaining until your stop time, so every set stays small. Tap the summary to open the per-exercise list. How often those check-ins happen is the Check-in rhythm card right above this one — drag it out while working, tighten it later.",
  },
  {
    tab: "progress",
    target: "charts",
    title: "Charts: swipe through them",
    body: "Daily totals, max-set progress, and weekly totals share one swipeable card — swipe sideways or tap the dots. The demo athlete's bars show a strong first 18 days.",
  },
  {
    tab: "progress",
    target: "badges",
    title: "Badges",
    body: "Milestones in one swipeable strip: the demo athlete has earned 5 of 9, so earned and not-yet sit side by side.",
  },
  {
    tab: "exercises",
    target: "exercises",
    title: "Exercises: tap a card to open it",
    body: "Cards start collapsed to the essentials — name, today / all-time, max set. Expand one for its recent sets and daily-target editor; give an exercise a target and it joins the pace plan.",
  },
  {
    tab: "reminders",
    target: "reminders",
    title: "Reminders: snooze any length",
    body: "The Check-in rhythm card at the top of this tab is the frequency control: drag it from every 5 to every 120 minutes, or tap a mode like Deep work. Below it, slide a snooze from 15 minutes to 12 hours (the 2-hour nap is a preset), or mute for the day or a week. In demo all of this is simulated — your real reminder state doesn't change.",
  },
  {
    tab: "today",
    target: "ring",
    title: "That's the tour",
    body: "Everything you just saw ran on sample data. Exit demo and you're back on your real numbers, untouched.",
  },
];

type Badge = { id: string; name: string; desc: string; earnedDate: string | null };

function computeBadges(data: Dashboard): Badge[] {
  const h = data.history;
  let cum = 0;
  let run = 0;
  const found: Record<string, string | null> = {
    firstSet: null,
    dayComplete: null,
    streak3: null,
    streak7: null,
    total1000: null,
    total5000: null,
    max25: null,
    max50: null,
    finish: null,
  };
  for (const d of h) {
    cum += d.total;
    if (d.sets > 0) {
      if (!found.firstSet) found.firstSet = d.date;
      run += 1;
      if (run >= 3 && !found.streak3) found.streak3 = d.date;
      if (run >= 7 && !found.streak7) found.streak7 = d.date;
    } else if (!d.isRest) {
      // A planned rest day with no sets doesn't break a streak run.
      run = 0;
    }
    if (d.total >= data.dailyTarget && !found.dayComplete) found.dayComplete = d.date;
    if (cum >= 1000 && !found.total1000) found.total1000 = d.date;
    if (cum >= 5000 && !found.total5000) found.total5000 = d.date;
    if (cum >= data.goal && !found.finish) found.finish = d.date;
    if (d.maxSet >= 25 && !found.max25) found.max25 = d.date;
    if (d.maxSet >= 50 && !found.max50) found.max50 = d.date;
  }
  return [
    { id: "firstSet", name: "First Rep", desc: "Log your first set", earnedDate: found.firstSet ?? null },
    { id: "dayComplete", name: "Day Done", desc: `Hit ${data.dailyTarget} in a single day`, earnedDate: found.dayComplete ?? null },
    { id: "streak3", name: "3-Day Streak", desc: "Log sets 3 days in a row", earnedDate: found.streak3 ?? null },
    { id: "streak7", name: "7-Day Streak", desc: "Log sets 7 days in a row", earnedDate: found.streak7 ?? null },
    { id: "total1000", name: "1,000 Club", desc: "1,000 push-ups total", earnedDate: found.total1000 ?? null },
    { id: "total5000", name: "Halfway — 5,000", desc: "5,000 push-ups total", earnedDate: found.total5000 ?? null },
    { id: "max25", name: "Max Set 25", desc: "25 in one unbroken set", earnedDate: found.max25 ?? null },
    { id: "max50", name: "Max Set 50", desc: "50 in one unbroken set", earnedDate: found.max50 ?? null },
    { id: "finish", name: "10,000 Finisher", desc: "Complete the whole challenge", earnedDate: found.finish ?? null },
  ];
}

function BarChart({
  days,
  value,
  max,
  highlightLast,
  label,
}: {
  days: DayRow[];
  value: (d: DayRow) => number;
  max: number;
  highlightLast: boolean;
  label: string;
}) {
  return (
    <div className="flex h-28 items-end gap-1" role="img" aria-label={label}>
      {days.map((d, i) => {
        const v = value(d);
        const isLast = highlightLast && i === days.length - 1;
        return (
          <div key={d.date} className="flex min-w-0 flex-1 flex-col items-center gap-1">
            <span className="text-[10px] text-[var(--dim)]">{v > 0 ? v : ""}</span>
            <div
              className={`w-full rounded-t ${isLast ? "bg-[var(--accent)]" : "bg-[var(--dim)]"}`}
              style={{ height: `${Math.max(v > 0 ? 8 : 2, (v / Math.max(1, max)) * 68)}px`, opacity: v > 0 ? 1 : 0.35 }}
            />
            <span className="text-[10px] text-[var(--dim)]">{dayNum(d.date)}</span>
          </div>
        );
      })}
    </div>
  );
}

function TargetEditor({
  exercise,
  onSave,
  saving,
}: {
  exercise: ExerciseInfo;
  onSave: (slug: string, target: number) => void;
  saving: boolean;
}) {
  const [draft, setDraft] = useState<number | null>(null);
  const value = draft ?? exercise.dailyTarget;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <label htmlFor={`target-${exercise.slug}`} className="text-xs uppercase tracking-wide text-[var(--dim)]">
        Daily target
      </label>
      <input
        id={`target-${exercise.slug}`}
        type="number"
        {...FIELDS.setDailyTarget.dailyTarget}
        step={5}
        value={value}
        onChange={(e) => setDraft(Math.max(0, parseInt(e.target.value, 10) || 0))}
        aria-label={`Daily target for ${exercise.name}`}
        className="w-20 rounded-xl bg-[var(--surface)] px-2 py-1.5 text-center font-semibold text-[var(--text)]"
      />
      <button
        type="button"
        aria-label={`Save daily target for ${exercise.name}`}
        disabled={saving || draft === null || draft === exercise.dailyTarget}
        onClick={() => {
          if (draft !== null) {
            onSave(exercise.slug, draft);
            setDraft(null);
          }
        }}
        className="rounded-full bg-[var(--surface)] px-3 py-1.5 text-sm font-semibold disabled:opacity-40"
      >
        Save
      </button>
      <span className="text-xs text-[var(--dim)]">{exercise.dailyTarget > 0 ? "feeds the pace plan" : "0 = no target"}</span>
    </div>
  );
}

// Per-exercise color picker: the six themed palette swatches plus a
// native color input for any custom hex. The current color is ringed;
// a custom (non-palette) color shows in the picker circle itself.
function ExerciseColorPicker({
  exercise,
  onPick,
}: {
  exercise: ExerciseInfo;
  onPick: (slug: string, color: string) => void;
}) {
  const current = exerciseTheme(exercise).accent.toLowerCase();
  const isPalette = EXERCISE_PALETTE.some((p) => p.hex === current);
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <span className="text-xs uppercase tracking-wide text-[var(--dim)]">Color</span>
      {EXERCISE_PALETTE.map((p) => {
        const active = current === p.hex;
        return (
          <button
            key={p.hex}
            type="button"
            aria-label={`Set ${exercise.name} color to ${p.name}`}
            aria-pressed={active}
            title={`${exercise.name} — ${p.name}`}
            onClick={() => onPick(exercise.slug, p.hex)}
            className="h-8 w-8 rounded-full transition-transform active:scale-90"
            style={{
              background: p.hex,
              boxShadow: active
                ? `0 0 0 2px var(--surface2), 0 0 0 4.5px ${p.hex}`
                : "inset 0 0 0 1.5px rgba(0,0,0,0.18)",
            }}
          />
        );
      })}
      <label
        className="relative flex h-8 w-8 cursor-pointer items-center justify-center overflow-hidden rounded-full transition-transform active:scale-90"
        style={{
          background: isPalette
            ? "conic-gradient(#ff8a2a, #ffd23f, #3fe6a8, #2fd4e8, #ff5d8f, #b8e62e)"
            : current,
          boxShadow: !isPalette
            ? `0 0 0 2px var(--surface2), 0 0 0 4.5px ${current}`
            : "inset 0 0 0 1.5px rgba(0,0,0,0.18)",
        }}
        title={`Custom color for ${exercise.name}`}
      >
        <span aria-hidden className="text-sm font-bold" style={{ color: isPalette ? "#121417" : onColorFor(current) }}>
          +
        </span>
        <input
          type="color"
          aria-label={`Pick a custom color for ${exercise.name}`}
          value={current}
          onChange={(e) => onPick(exercise.slug, e.target.value)}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </label>
      <span className="text-xs capitalize text-[var(--dim)]">
        {EXERCISE_PALETTE.find((p) => p.hex === current)?.name ?? "Custom"}
      </span>
    </div>
  );
}

// Collapse/expand choices persist per section (localStorage), so the
// decluttered layout the user picked survives closing the app.
function usePersistedBool(
  key: string,
  initial: boolean,
): [boolean, Dispatch<SetStateAction<boolean>>] {
  const [value, setValue] = useState<boolean>(() => {
    try {
      const v = localStorage.getItem(key);
      return v === null ? initial : v === "1";
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, value ? "1" : "0");
    } catch {
      /* private mode */
    }
  }, [key, value]);
  return [value, setValue];
}

// ---------- Check-in rhythm: the draggable interval control ----------
// The user adjusts this through the day — spaced out while working,
// tighter when he can get up often — so it is a first-class, always-
// visible card (Today + top of Reminders), never buried in settings.
// Dragging previews the effect live (check-ins left, per-set size);
// releasing the slider (or tapping "Set check-ins…") saves. Quick chips
// are one-tap modes. The learning suggestion comes from the server:
// what he usually picks for this weekday + time of day.
function rhythmLabel(mins: number): string {
  if (mins <= 15) return "Catch-up — frequent, small sets";
  if (mins <= 25) return "Normal rhythm";
  if (mins <= 40) return "Focused — balanced";
  if (mins <= 60) return "Deep work — spaced out, fewer interruptions";
  return "Very spaced — few check-ins, bigger sets";
}
const RHYTHM_CHIPS: { label: string; mins: number }[] = [
  { label: "Catch-up · 10", mins: 10 },
  { label: "Normal · 20", mins: 20 },
  { label: "Focused · 45", mins: 45 },
  { label: "Deep work · 60", mins: 60 },
];

function CheckInRhythm({
  data,
  draft,
  setDraft,
  onCommit,
  saving,
  error,
}: {
  data: Dashboard;
  draft: number | null;
  setDraft: (v: number | null) => void;
  onCommit: (mins: number) => void;
  saving: boolean;
  error: boolean;
}) {
  const current = data.settings.intervalMinutes;
  const effective = draft ?? current;
  const dirty = effective !== current;
  // The slider's pointer-up can fire before React re-renders with the
  // final drag value, so the commit reads the latest value from a ref
  // that onChange updates synchronously — never a stale render value.
  const latestRef = useRef(effective);
  latestRef.current = effective;
  const previewSlots =
    data.pace.activeMinutesLeft > 0 ? Math.ceil(data.pace.activeMinutesLeft / effective) : 0;
  const previewPerSet =
    data.leftToday > 0 ? (previewSlots > 0 ? Math.ceil(data.leftToday / previewSlots) : data.leftToday) : 0;
  const suggestion = data.intervalSuggestion;
  const dismissKey = suggestion
    ? `ttt-rhythm-dismiss-${data.today}-${suggestion.scopeLabel}-${suggestion.intervalMinutes}`
    : "";
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try { return dismissKey !== "" && localStorage.getItem(dismissKey) === "1"; } catch { return false; }
  });
  useEffect(() => {
    try { setDismissed(dismissKey !== "" && localStorage.getItem(dismissKey) === "1"); } catch { /* private mode */ }
  }, [dismissKey]);
  const showSuggestion = suggestion !== null && !dismissed && suggestion.intervalMinutes !== effective;
  const commitDraft = () => {
    const v = latestRef.current;
    if (v !== current && !saving) onCommit(v);
  };
  return (
    <section aria-label="Check-in rhythm — how often reminders ping" data-tour-target="rhythm" className="mt-4 rounded-3xl bg-[var(--surface)] p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-condensed text-xl font-semibold uppercase tracking-wide">Check-in rhythm</h2>
        <p className="font-condensed text-3xl font-bold" aria-live="polite">
          Every {effective} min
        </p>
      </div>
      <p className="mt-0.5 text-sm font-medium">{rhythmLabel(effective)}</p>
      <p className="mt-1 text-sm text-[var(--dim)]">
        Drag to space check-ins out while you're working, then tighten them later when you can get
        up more often. Changes apply right away and re-spread today's remaining sets.
      </p>

      {showSuggestion && suggestion && (
        <div className="mt-3 rounded-2xl border-2 border-[var(--accent)] bg-[var(--surface2)] p-4" role="group" aria-label="Learned suggestion for your check-in rhythm">
          <p className="text-sm leading-relaxed">
            <span className="font-bold">Your usual rhythm:</span> on {suggestion.scopeLabel} you
            usually pick every {suggestion.intervalMinutes} min
            <span className="text-[var(--dim)]"> — based on {suggestion.sampleCount} times you chose it</span>.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              aria-label={`Use my usual rhythm: check in every ${suggestion.intervalMinutes} minutes`}
              disabled={saving}
              onClick={() => { setDraft(null); onCommit(suggestion.intervalMinutes); }}
              className="rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[var(--accent-text)] transition-transform active:scale-95 disabled:opacity-50"
            >
              Use every {suggestion.intervalMinutes} min
            </button>
            <button
              type="button"
              aria-label="Dismiss this rhythm suggestion for today"
              onClick={() => {
                setDismissed(true);
                try { localStorage.setItem(dismissKey, "1"); } catch { /* private mode */ }
              }}
              className="rounded-full bg-[var(--surface)] px-4 py-2 text-sm font-semibold"
            >
              Not today
            </button>
          </div>
        </div>
      )}

      <label htmlFor="rhythm-slider" className="sr-only">
        Check-in interval in minutes — drag to change how often reminders ping
      </label>
      <input
        id="rhythm-slider"
        type="range"
        {...FIELDS.setReminderInterval.intervalMinutes}
        step={5}
        value={effective}
        disabled={saving}
        onChange={(e) => {
          const v = parseInt(e.target.value, 10) || 20;
          latestRef.current = v;
          setDraft(v);
        }}
        onPointerUp={commitDraft}
        onKeyUp={commitDraft}
        aria-label="Check-in interval — drag to space reminders out or tighten them up"
        className="big-range mt-1 w-full"
      />
      <div className="flex justify-between text-xs text-[var(--dim)]">
        <span>5 min · tight</span><span>20</span><span>45</span><span>60</span><span>120 min · spaced</span>
      </div>

      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Quick rhythm modes">
        {RHYTHM_CHIPS.map((chip) => (
          <button
            key={chip.mins}
            type="button"
            aria-label={`Set rhythm to ${chip.label} minutes`}
            aria-pressed={effective === chip.mins}
            disabled={saving}
            onClick={() => { setDraft(null); onCommit(chip.mins); }}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition-transform active:scale-95 disabled:opacity-50 ${effective === chip.mins ? "bg-[var(--accent)] text-[var(--accent-text)]" : "bg-[var(--surface2)]"}`}
          >
            {chip.label} min
          </button>
        ))}
      </div>

      {dirty ? (
        <button
          type="button"
          aria-label={`Set check-ins to every ${effective} minutes`}
          disabled={saving}
          onClick={commitDraft}
          className="mt-3 w-full rounded-2xl bg-[var(--accent)] py-3 font-condensed text-xl font-bold uppercase tracking-wide text-[var(--accent-text)] disabled:opacity-50"
        >
          Set check-ins to every {effective} min
        </button>
      ) : (
        <p className="mt-3 text-sm text-[var(--dim)]" aria-live="polite">
          {data.isRestToday
            ? "Rest day — rhythm is set for your next work day; today stays quiet."
            : data.pace.pastEnd
              ? `Check-ins every ${current} min until ${data.settings.dayEndLabel} — you're past today's stop time, so this is set for tomorrow's pace.`
              : previewSlots > 0
                ? `At this rhythm: ${previewSlots} check-in${previewSlots === 1 ? "" : "s"} left until ${data.settings.dayEndLabel}${previewPerSet > 0 ? ` · about ${fmt(previewPerSet)} push-ups per set` : " · today's target is done"}.`
                : `Check-ins every ${current} min.`}
        </p>
      )}
      {dirty && (
        <p className="mt-2 text-sm text-[var(--dim)]" aria-live="polite">
          Preview: {previewSlots} check-in{previewSlots === 1 ? "" : "s"} left until {data.settings.dayEndLabel}
          {previewPerSet > 0 ? ` · about ${fmt(previewPerSet)} push-ups per set` : ""}. Release the slider to save, or tap the button above.
        </p>
      )}
      {error && <p className="mt-2 text-sm text-[var(--warn)]">Rhythm didn't save — try again.</p>}

      {data.intervalPatterns.length > 0 ? (
        <div className="mt-4 border-t border-[var(--border)] pt-3">
          <p className="text-xs font-bold uppercase tracking-wide text-[var(--dim)]">Patterns it's learning from you</p>
          <ul className="mt-1.5 space-y-1">
            {data.intervalPatterns.map((p) => (
              <li key={p.label} className="flex items-baseline justify-between gap-3 text-sm">
                <span>{p.label}</span>
                <span className="font-semibold">every {p.intervalMinutes} min <span className="font-normal text-[var(--dim)]">· ×{p.sampleCount}</span></span>
              </li>
            ))}
          </ul>
          <p className="mt-1.5 text-xs text-[var(--dim)]">
            It learns from every change you make here, grouped by weekday and time of day — no
            setting to configure. The more you adjust, the better the suggestion above gets.
          </p>
        </div>
      ) : (
        <p className="mt-3 border-t border-[var(--border)] pt-3 text-xs text-[var(--dim)]">
          Learning is on: every time you change this rhythm, it remembers the weekday and time of
          day. After you've picked the same rhythm a couple of times in the same kind of slot —
          say, weekday afternoons while working — it will start suggesting it here.
        </p>
      )}
    </section>
  );
}

// ---------- Rewards panel ----------
// Muse-only to start (per the user's Nov 12 decision): the Muse referral
// plus the "buy me a smoothie" Ko-fi tip jar. Design and copy are matched
// from the public demo page's rewards panel, restyled to this app's tokens.
// It lives at the bottom of the Today tab, collapsed by default, so the
// Log tab and the primary Today content stay uncluttered. Client-only:
// no server state, counts, or settings are touched.
const MUSE_JOIN_URL = "https://muse.ai/join";
const MUSE_INVITE_CODE = "A6W679";
const KOFI_URL = "https://ko-fi.com/tenthousandthings";
const TIP_TIERS: { amount: number; label: string }[] = [
  { amount: 1, label: "High-five tier" },
  { amount: 3, label: "The smoothie 🥤" },
  { amount: 5, label: "Smoothie + protein" },
];

function RewardsPanel() {
  const [expanded, setExpanded] = usePersistedBool("ttt-rewards-expanded", false);
  const [tipAmount, setTipAmount] = useState(3);
  const [copyLabel, setCopyLabel] = useState("Copy code");
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(MUSE_INVITE_CODE);
      setCopyLabel("Copied ✓");
    } catch {
      setCopyLabel(MUSE_INVITE_CODE);
    }
    if (copyTimer.current) clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopyLabel("Copy code"), 2200);
  };

  return (
    <section aria-label="Rewards" className="mt-4 rounded-3xl bg-[var(--surface)] p-5">
      <button
        type="button"
        aria-label={`Rewards panel — Muse referral and smoothie tip jar. ${expanded ? "Collapse the panel" : "Expand the panel"}`}
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between gap-3 text-left"
      >
        <span>
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-condensed text-xl font-semibold uppercase tracking-wide">Rewards</span>
            <span className="rounded-full bg-[var(--accent)] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-[var(--accent-text)]">
              ● Live now · 1 of 1
            </span>
          </span>
          <span className="mt-0.5 block text-sm text-[var(--dim)]">
            Muse — 1 billion tokens, plus the smoothie tip jar
          </span>
        </span>
        <Chevron open={expanded} />
      </button>

      {expanded && (
        <div className="mt-4">
          <p className="font-condensed text-2xl font-bold leading-tight">You hit your goal. Here's free stuff.</p>
          <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
            Hit your daily target and this is your reward drawer. One reward is live right now — more
            will be added here only as I actually join each program.
          </p>

          <div className="mt-3 rounded-2xl border-2 border-[var(--border)] bg-[var(--surface2)] px-4 py-3">
            <p className="text-sm leading-relaxed">
              <strong>Full transparency:</strong> these are my referral links. You get something free
              or discounted, I may earn credit — that's part of how Ten Thousand Things makes money.
              It's meant to be a win-win, with no catch beyond each company's own terms. If a reward
              isn't live yet, it won't be listed here.
            </p>
          </div>

          <div className="mt-3 rounded-2xl border-2 border-[var(--border)] p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-condensed text-xl font-bold uppercase tracking-wide">Muse — 1 billion tokens</h3>
              <span className="text-xs font-bold uppercase tracking-wide text-[var(--accent)]">● Live now</span>
            </div>
            <p className="mt-2 text-sm leading-relaxed">
              Muse is where this tracker lives. Join with the link below and redeem the code, and{" "}
              <strong>we both get 1 billion Muse tokens</strong> — you get a huge head start to build
              and run your own tracker, I get credit to keep building Ten Thousand Things.
            </p>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-[var(--surface2)] px-3 py-2.5">
                <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--dim)]">You get</p>
                <p className="font-condensed text-2xl font-bold leading-tight">1 billion tokens</p>
                <p className="text-xs text-[var(--dim)]">Credited when you join Muse and redeem the code in time.</p>
              </div>
              <div className="rounded-xl bg-[var(--surface2)] px-3 py-2.5">
                <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--dim)]">I get</p>
                <p className="font-condensed text-2xl font-bold leading-tight">1 billion tokens</p>
                <p className="text-xs text-[var(--dim)]">Same reward on my side — that's the referral, disclosed up front.</p>
              </div>
            </div>

            <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed">
              <li><strong>Join Muse</strong> with the button below.</li>
              <li>
                <strong>Redeem within 48 hours</strong> — in Muse go to{" "}
                <strong>Settings → Redeem token</strong> and enter <strong>{MUSE_INVITE_CODE}</strong>.
                After 48 hours the reward expires.
              </li>
              <li>
                <strong>Already have Muse?</strong> You don't need this reward to use the tracker —
                the copy prompt on the demo page is all you need.
              </li>
            </ol>

            <a
              href={MUSE_JOIN_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Join Muse — free to start (opens muse.ai/join in a new tab)"
              className="mt-4 block w-full rounded-2xl bg-[var(--accent)] py-3 text-center font-condensed text-xl font-bold uppercase tracking-wide text-[var(--accent-text)] transition-transform active:scale-[0.98]"
            >
              Join Muse — free to start →
            </a>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-sm text-[var(--dim)]">Your invite code</span>
              <span className="rounded-lg bg-[var(--surface2)] px-3 py-1.5 font-mono text-base font-bold tracking-widest">
                {MUSE_INVITE_CODE}
              </span>
              <button
                type="button"
                aria-label={`Copy the Muse invite code ${MUSE_INVITE_CODE}`}
                onClick={copyCode}
                className="rounded-full bg-[var(--surface2)] px-4 py-2 text-sm font-bold transition-transform active:scale-95"
              >
                {copyLabel}
              </button>
            </div>
          </div>

          <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
            <strong className="text-[var(--text)]">More rewards coming — as I join them.</strong>{" "}
            Other programs will only appear here once I have a real link or code of my own to share.
            Nothing is listed speculatively, and every future reward will carry the same disclosure:
            what you get, what I get, and its terms.
          </p>

          <div className="mt-4 rounded-2xl bg-[var(--accent)] p-5 text-[var(--accent-text)]">
            <p className="text-[11px] font-bold uppercase tracking-widest">Optional · Appreciated · Never required</p>
            <h3 className="mt-1 font-condensed text-3xl font-bold uppercase leading-tight">Buy me a smoothie — $3</h3>
            <p className="mt-1 text-sm leading-relaxed">
              The tracker is free. If it helps you hit your 10,000, you can kick back the price of a
              smoothie. Not a beer — this is a workout app, so a smoothie is the correct currency.
            </p>
            <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label="Tip amount">
              {TIP_TIERS.map((tier) => (
                <button
                  key={tier.amount}
                  type="button"
                  aria-label={`Choose a $${tier.amount} tip — ${tier.label}`}
                  aria-pressed={tipAmount === tier.amount}
                  onClick={() => setTipAmount(tier.amount)}
                  className={`rounded-xl px-2 py-2.5 text-center transition-transform active:scale-95 ${tipAmount === tier.amount ? "bg-[var(--accent-text)] font-bold text-[var(--accent)]" : "border-2 border-[var(--accent-text)]"}`}
                >
                  <span className="block font-condensed text-2xl font-bold leading-none">${tier.amount}</span>
                  <span className="mt-0.5 block text-[11px] leading-tight">{tier.label}</span>
                </button>
              ))}
            </div>
            <a
              href={KOFI_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Send a $${tipAmount} ${tipAmount === 3 ? "smoothie " : ""}tip on Ko-fi (opens ko-fi.com/tenthousandthings in a new tab)`}
              className="mt-3 block w-full rounded-2xl bg-[var(--accent-text)] py-3 text-center font-condensed text-xl font-bold uppercase tracking-wide text-[var(--accent)] transition-transform active:scale-[0.98]"
            >
              Send ${tipAmount}{tipAmount === 3 ? " smoothie" : ""} tip
            </a>
            <p className="mt-2 text-xs leading-relaxed">
              Tips go through Ko-fi:{" "}
              <a
                href={KOFI_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Open the Ko-fi tip jar at ko-fi.com/tenthousandthings in a new tab"
                className="font-bold underline"
              >
                ko-fi.com/tenthousandthings
              </a>{" "}
              — pick an amount above, or head straight there.
            </p>
          </div>
        </div>
      )}
    </section>
  );
}

// ---------- Log controls: rep dial + side rails ----------
// The Log card's control cluster, built for a phone held vertically
// and worked one-thumbed. Three columns, kept symmetrical:
//   LEFT rail — a tall LOG button (deliberately huge: it fills its
//   rail's full height, 200px+, so logging a set never needs aim)
//   with Copy last set beneath it.
//   CENTER — the rep dial: a free-turning rotary control, not a ring
//   of fixed stops. It starts at the current count (your last set's
//   amount, restored on open — 10 the very first time) and turning it
//   in a circle clicks the count ±1 per detent (15° of turn) —
//   clockwise adds, counter-clockwise subtracts, clamped 1–100. Its
//   hub is a big ~100px target showing the count, and the hub IS a
//   log button: spin the rim to set the count, tap the hub to log —
//   setting and confirming never leave that one spot.
//   RIGHT rail — the exercise list (ExerciseRail): exercise
//   switching used to live on a spinning wheel gear stacked above
//   the dial, but the wheel was clunky to navigate, so the exercises
//   moved here as a plain tappable list with prev/next steppers at
//   its ends. + New sits beneath it, mirroring Copy last set.
// Favorite/pin is a small star beside the exercise name above the
// cluster — it is set once per exercise, so it does not take prime
// space. The quick gestures still work on the dial (double-tap /
// hold, per Log settings), and the LOG button logs the same count.
// Right after any log, an Undo bar appears under the dial (in the
// card, where the log happened) for ~6 seconds.
//
// Established dial behaviors, kept: the dial LIFTS toward the user
// while it turns (scale up, big soft drop shadow); on release it
// settles back down and locks in with a squash-and-spring settle;
// detent ticks while turning are pitched low (210–320 Hz clicks)
// with a soft thunk on lock, plus vibration.
//
// Gesture arbitration (the spin-vs-hold fix): a press may start
// anywhere on the dial, and the moment the finger travels past a
// small radius it is a SPIN: the dial follows the finger and the
// gesture layer's press-and-hold is cancelled. Press-and-hold only
// ever fires when the touch stays essentially stationary for the
// full hold time. Hit-testing follows the painted dial silhouette,
// not the square dial box, so the box's corners can never block the
// side rails beside it.

let gearAudioCtx: AudioContext | null = null;
function gearAudio(): AudioContext | null {
  try {
    if (!gearAudioCtx) {
      const AC =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      gearAudioCtx = new AC();
    }
    if (gearAudioCtx.state === "suspended") void gearAudioCtx.resume();
    return gearAudioCtx;
  } catch {
    return null;
  }
}
// Low detent tick: a short square blip whose pitch walks 210–320 Hz with
// the detent index, so a spin sounds like a low ratchet, not a beep.
function playDetentTick(detent: number): void {
  const ac = gearAudio();
  if (!ac) return;
  try {
    const t = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = "square";
    osc.frequency.value = 210 + (Math.abs(detent) % 6) * 22;
    gain.gain.setValueAtTime(0.055, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(t);
    osc.stop(t + 0.055);
  } catch {
    // Audio unavailable — the haptic tick still lands.
  }
}
// Soft thunk when a dial locks in on release: a low sine dropping away.
function playLockThunk(): void {
  const ac = gearAudio();
  if (!ac) return;
  try {
    const t = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(118, t);
    osc.frequency.exponentialRampToValueAtTime(52, t + 0.13);
    gain.gain.setValueAtTime(0.16, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(t);
    osc.stop(t + 0.17);
  } catch {
    // Audio unavailable — the settle animation still lands.
  }
}

// Gear silhouette: trapezoid teeth around a root circle, drawn as one
// polygon path so the whole gear (teeth + face) rotates as one rotor.
function gearTeethPath(size: number, teeth: number): string {
  const c = size / 2;
  const rTip = size / 2 - 1;
  const rRoot = rTip - Math.max(7, size * 0.05);
  const at = (ang: number, r: number) =>
    `${(c + r * Math.cos(ang)).toFixed(1)},${(c + r * Math.sin(ang)).toFixed(1)}`;
  const pts: string[] = [];
  const stepA = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a0 = i * stepA;
    pts.push(at(a0, rRoot));
    pts.push(at(a0 + stepA * 0.3, rRoot));
    pts.push(at(a0 + stepA * 0.42, rTip));
    pts.push(at(a0 + stepA * 0.58, rTip));
    pts.push(at(a0 + stepA * 0.7, rRoot));
  }
  return `M${pts.join(" L")} Z`;
}

// ---------- Rep dial ----------
// A free-turning rotary dial that owns the rep count. It is a RELATIVE
// control — there is no ring of fixed stops to hunt for: the dial
// starts wherever the count already is
// (your last set's amount, or 10 before the first set) and every 15° of
// turn clicks the count one rep up (clockwise) or down
// (counter-clockwise), clamped 1–100, with the usual detent tick + tiny
// buzz per click. On release the rotor snaps to the nearest detent and
// locks with the settle + thunk. The hub in
// the middle shows the count and IS the log button: one thumb spins the
// rim, then taps the hub — set and log without leaving the dial. A
// long press on the hub is the hold-to-log gesture's territory, so the
// hub's click ignores any press that lasted 600ms or more (the hold
// already logged it, or gestures are off and a deliberate tap is what
// counts). Today's suggested amount rides along as a small ★ chip on
// the dial's lower face whenever it differs from the count.
function RepDial({
  reps,
  onRepsChange,
  size,
  top,
  suggestionReps,
  exerciseName,
  logDisabled,
  savedFlash,
  onLog,
  accent,
  on,
}: {
  reps: number;
  onRepsChange: (reps: number) => void;
  size: number;
  top: number;
  suggestionReps: number | null;
  exerciseName: string;
  logDisabled: boolean;
  savedFlash: boolean;
  onLog: () => void;
  accent: string;
  on: string;
}) {
  const STEP_DEG = 15;
  const [rotation, setRotation] = useState(0);
  const rotationRef = useRef(0);
  const [phase, setPhase] = useState<"idle" | "drag" | "settle">("idle");
  const dialRef = useRef<HTMLDivElement | null>(null);
  const repsRef = useRef(reps);
  repsRef.current = reps;
  const changeRef = useRef(onRepsChange);
  changeRef.current = onRepsChange;
  const dragRef = useRef<{
    lastAngle: number;
    accum: number;
    totalMove: number;
    movedPx: number;
    startX: number;
    startY: number;
    fromButton: boolean;
    captured: boolean;
  } | null>(null);
  // The last press's start time + travel, kept past pointer-up so the
  // hub's trailing click can tell a tap from a hold or a drag.
  const lastPressRef = useRef<{ downAt: number; movedPx: number }>({
    downAt: 0,
    movedPx: 0,
  });
  const settleTimer = useRef<number | null>(null);

  const applyStep = (dir: 1 | -1) => {
    const next = Math.min(100, Math.max(1, repsRef.current + dir));
    if (next === repsRef.current) return;
    // Track optimistically so a fast spin can stack clicks before the
    // parent re-renders; the parent render confirms the same value.
    repsRef.current = next;
    changeRef.current(next);
    playDetentTick(next);
    vibrate(4);
  };

  const angleFromEvent = (e: ReactPointerEvent): number => {
    const el = dialRef.current;
    if (!el) return 0;
    const r = el.getBoundingClientRect();
    const x = e.clientX - (r.left + r.width / 2);
    const y = e.clientY - (r.top + r.height / 2);
    return (Math.atan2(y, x) * 180) / Math.PI;
  };

  const onPointerDown = (e: ReactPointerEvent) => {
    // A press that starts on a button (the hub, the ★ chip) must still
    // land as that button's click when it stays put, so pointer capture
    // is deferred for button starts — it only moves here once the
    // finger actually travels and the press becomes a spin.
    const fromButton = !!(e.target as HTMLElement).closest("button");
    if (!fromButton) {
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    }
    if (settleTimer.current) {
      window.clearTimeout(settleTimer.current);
      settleTimer.current = null;
    }
    dragRef.current = {
      lastAngle: angleFromEvent(e),
      accum: 0,
      totalMove: 0,
      movedPx: 0,
      startX: e.clientX,
      startY: e.clientY,
      fromButton,
      captured: !fromButton,
    };
    lastPressRef.current = { downAt: Date.now(), movedPx: 0 };
    setPhase("drag");
  };
  const onPointerMove = (e: ReactPointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    const a = angleFromEvent(e);
    let d = a - drag.lastAngle;
    if (d > 180) d -= 360;
    if (d < -180) d += 360;
    drag.lastAngle = a;
    drag.totalMove += Math.abs(d);
    drag.movedPx = Math.max(
      drag.movedPx,
      Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY),
    );
    if (drag.fromButton && !drag.captured && drag.movedPx > 6) {
      drag.captured = true;
      try {
        (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
      } catch {
        // Pointer already released — endDrag will settle the dial.
      }
    }
    rotationRef.current += d;
    setRotation(rotationRef.current);
    // One click per STEP_DEG of turn: accumulate the rotation and step
    // the count each time a detent boundary is crossed, either way.
    drag.accum += d;
    while (drag.accum >= STEP_DEG) {
      drag.accum -= STEP_DEG;
      applyStep(1);
    }
    while (drag.accum <= -STEP_DEG) {
      drag.accum += STEP_DEG;
      applyStep(-1);
    }
  };
  const endDrag = () => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    lastPressRef.current = {
      downAt: lastPressRef.current.downAt,
      movedPx: drag.movedPx,
    };
    const wasTap = drag.totalMove <= 4 && drag.movedPx <= 6;
    if (wasTap) {
      // A stationary tap is not a spin: no snap, no thunk. If it landed
      // on the hub, the hub's own click (which fires next) logs the set.
      setPhase("idle");
      return;
    }
    // Snap to the nearest detent so the dial rests clicked into a stop,
    // then drop back in with the settle + lock thunk.
    const target = Math.round(rotationRef.current / STEP_DEG) * STEP_DEG;
    rotationRef.current = target;
    setRotation(target);
    playLockThunk();
    vibrate(14);
    setPhase("settle");
    settleTimer.current = window.setTimeout(() => {
      settleTimer.current = null;
      setPhase("idle");
    }, 500);
  };

  useEffect(
    () => () => {
      if (settleTimer.current) window.clearTimeout(settleTimer.current);
    },
    [],
  );

  const lifted = phase !== "idle";
  const c = size / 2;
  // The hub is a primary log button, not a readout: at ~56% of the
  // dial's diameter (≈100px) it is a generous thumb target that can
  // be hit without precision, mid-set.
  const hubSize = Math.round(size * 0.56);
  return (
    <div
      ref={dialRef}
      role="slider"
      tabIndex={0}
      aria-label={`Rep dial — currently ${reps} reps. Turn clockwise to add one rep at a time, counter-clockwise to subtract one. Tap the center of the dial to log the set.`}
      aria-valuemin={1}
      aria-valuemax={100}
      aria-valuenow={reps}
      aria-orientation="horizontal"
      className={`gear-dial absolute ${phase === "settle" ? "gear-settle" : ""}`}
      style={{
        width: size,
        height: size,
        top,
        left: "50%",
        marginLeft: -size / 2,
        zIndex: lifted ? 30 : 1,
        // Painted-silhouette hit-testing: only the SVG shapes and the
        // buttons receive touches, never the square box, so the side
        // rails beside the dial are never blocked by its corners.
        pointerEvents: "none",
        transform: phase === "settle" ? undefined : `scale(${lifted ? 1.07 : 1})`,
        filter: lifted
          ? "drop-shadow(0 24px 22px rgba(0,0,0,0.55))"
          : "drop-shadow(0 3px 5px rgba(0,0,0,0.3))",
        transition: phase === "settle" ? "none" : "transform 180ms ease, filter 180ms ease",
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onKeyDown={(e) => {
        if (e.key === "ArrowUp" || e.key === "ArrowRight") {
          e.preventDefault();
          applyStep(1);
        } else if (e.key === "ArrowDown" || e.key === "ArrowLeft") {
          e.preventDefault();
          applyStep(-1);
        }
      }}
    >
      <div
        className="gear-rotor absolute inset-0"
        style={{
          transform: `rotate(${rotation}deg)`,
          transition: phase === "drag" ? "none" : undefined,
          pointerEvents: "none",
        }}
      >
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          aria-hidden
          className="absolute inset-0"
          style={{ pointerEvents: "none" }}
        >
          <path d={gearTeethPath(size, 12)} fill="var(--surface2)" stroke="var(--border)" strokeWidth={2} style={{ pointerEvents: "visiblePainted" }} />
          <circle cx={c} cy={c} r={size * 0.37} fill="var(--surface)" stroke="var(--border)" strokeWidth={1.5} style={{ pointerEvents: "visiblePainted" }} />
          {/* Detent dots: one per click of the turn, riding the rotor so
              each ±1 step is something the thumb can feel AND see pass. */}
          {Array.from({ length: 24 }, (_, i) => {
            const a = (i * STEP_DEG * Math.PI) / 180;
            const r = size * 0.4;
            return (
              <circle
                key={i}
                cx={c + r * Math.cos(a)}
                cy={c + r * Math.sin(a)}
                r={i % 6 === 0 ? 3 : 2}
                fill={i % 6 === 0 ? "var(--dim)" : "var(--border)"}
                style={{ pointerEvents: "visiblePainted" }}
              />
            );
          })}
        </svg>
      </div>
      {/* Turn direction hints at the rim: − on the left, + on the right
          (clockwise, right side going down, adds). They never rotate. */}
      <span
        aria-hidden
        className="pointer-events-none absolute font-condensed text-xl font-bold text-[var(--dim)]"
        style={{ left: 9, top: "50%", transform: "translateY(-50%)" }}
      >
        −
      </span>
      <span
        aria-hidden
        className="pointer-events-none absolute font-condensed text-xl font-bold text-[var(--dim)]"
        style={{ right: 9, top: "50%", transform: "translateY(-50%)" }}
      >
        +
      </span>
      {/* The hub: the count, and the log button — same thumb, same spot.
          It does not rotate with the rim. */}
      <button
        type="button"
        data-dial-hub
        aria-label={
          logDisabled
            ? `Rep count ${reps} — logging unavailable right now`
            : `Log set of ${reps} ${lowerName(exerciseName)} — tap to log`
        }
        disabled={logDisabled}
        onClick={(e) => {
          e.stopPropagation();
          // A press that lasted 600ms+ was a hold (already logged by
          // the hold gesture, or gestures are off) and a press that
          // travelled was a spin — neither may log again on release.
          if (Date.now() - lastPressRef.current.downAt >= 600) return;
          if (lastPressRef.current.movedPx > 8) return;
          onLog();
        }}
        className="absolute left-1/2 top-1/2 z-20 flex flex-col items-center justify-center rounded-full font-condensed font-bold uppercase shadow-lg transition-[filter] duration-100 hover:brightness-105 active:brightness-95 disabled:opacity-40"
        style={{
          transform: "translate(-50%, -50%)",
          pointerEvents: "auto",
          width: hubSize,
          height: hubSize,
          background: accent,
          color: on,
        }}
      >
        {savedFlash ? (
          <>
            <span className="text-2xl leading-none">Saved</span>
            <span className="text-4xl leading-none">✓</span>
          </>
        ) : (
          <>
            <span className="text-[10px] leading-none tracking-[0.18em] opacity-80">
              Tap to log
            </span>
            <span className="my-0.5 text-[44px] leading-none">{fmt(reps)}</span>
            <span className="text-[10px] leading-none tracking-[0.18em] opacity-80">
              reps
            </span>
          </>
        )}
      </button>
      {/* Today's suggested amount, one tap away on the dial's own face. */}
      {suggestionReps !== null && suggestionReps >= 1 && suggestionReps !== reps && (
        <button
          type="button"
          aria-label={`Set rep count to today's suggested ${suggestionReps} reps`}
          onClick={(e) => {
            e.stopPropagation();
            onRepsChange(suggestionReps);
            playDetentTick(suggestionReps);
            vibrate(8);
          }}
          className="absolute left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-full border-2 border-[var(--border)] bg-[var(--surface)] px-3 py-1 font-condensed text-sm font-bold"
          style={{ top: size - 34, pointerEvents: "auto" }}
        >
          ★ {suggestionReps} suggested
        </button>
      )}
      <div aria-live="polite" className="sr-only">
        {reps} reps
      </div>
    </div>
  );
}

// ---------- Exercise rail (right rail) ----------
// Exercise switching lives on the right rail. (The rep slide bar
// that used to sit here was made redundant by the rep dial — both
// changed the count — and the spinning exercise wheel that sat
// above the dial was clunky to navigate, so both are gone.) The
// rail is a vertical stack of chunky thumb targets, one per
// exercise, favorites first. Tap one and that exercise is selected:
// the name above the dial updates, and LOG / Copy last set / the
// dial all follow. The current exercise is filled accent so it
// reads at a glance, favorites carry a small star, and each button
// shows how many reps of that exercise are already logged today.
// With more exercises than fit, the stack scrolls vertically
// (hidden scrollbar, same treatment as the chip rows) and the
// selected button scrolls itself into view whenever the selection
// changes from elsewhere. Chevron buttons at the ends of the rail
// step to the previous / next exercise — wrapping around — so the
// whole list is reachable from two fixed spots under the thumb
// without scrolling at all.
function ExerciseRail({
  exercises,
  selectedSlug,
  onSelectExercise,
  favorites,
}: {
  exercises: ExerciseInfo[];
  selectedSlug: string;
  onSelectExercise: (slug: string) => void;
  favorites: string[];
}) {
  const btnRefs = useRef(new Map<string, HTMLButtonElement>());

  // Keep the selected exercise visible: when the selection changes
  // (from the rail itself, the Exercises tab, anywhere), scroll its
  // button into view inside the rail — never scrolling the page.
  useEffect(() => {
    btnRefs.current.get(selectedSlug)?.scrollIntoView({ block: "nearest" });
  }, [selectedSlug, exercises.length]);

  const step = (dir: 1 | -1) => {
    const idx = exercises.findIndex((e) => e.slug === selectedSlug);
    if (idx < 0 || exercises.length === 0) return;
    const next = exercises[(idx + dir + exercises.length) % exercises.length];
    if (next) onSelectExercise(next.slug);
  };

  const chevronBtn =
    "flex h-7 w-full shrink-0 items-center justify-center rounded-xl bg-[var(--surface2)] text-[var(--dim)] transition-transform duration-100 active:scale-95";

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1.5">
      {exercises.length > 1 && (
        <button
          type="button"
          aria-label="Previous exercise"
          onClick={() => step(-1)}
          className={chevronBtn}
        >
          <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="m5 15 7-7 7 7" />
          </svg>
        </button>
      )}
      <div
        role="listbox"
        aria-label="Exercises — tap one to switch to it"
        aria-orientation="vertical"
        className="rail-scroll flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto"
      >
        {exercises.map((ex) => {
          const selected = ex.slug === selectedSlug;
          const fav = favorites.includes(ex.slug);
          const theme = exerciseTheme(ex);
          return (
            <button
              key={ex.slug}
              ref={(el) => {
                if (el) btnRefs.current.set(ex.slug, el);
                else btnRefs.current.delete(ex.slug);
              }}
              type="button"
              role="option"
              aria-selected={selected}
              aria-label={`Switch to ${ex.name}${fav ? " (favorite)" : ""} — ${fmt(ex.todayDone)} done today`}
              onClick={() => onSelectExercise(ex.slug)}
              style={
                selected
                  ? { background: theme.accent, color: theme.on }
                  : { boxShadow: `inset 0 -3px 0 0 ${theme.accent}` }
              }
              className={`flex min-h-[48px] w-full shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl px-0.5 py-1.5 transition-transform duration-100 active:scale-95 ${
                selected ? "" : "bg-[var(--surface2)] text-[var(--text)]"
              }`}
            >
              <span style={selected ? undefined : { color: theme.accent }}>
                <ExerciseIcon slug={ex.slug} size={17} />
              </span>
              <span className="flex max-w-full flex-wrap items-center justify-center gap-0.5 font-condensed text-[12px] font-bold uppercase leading-tight tracking-wide">
                {/* Full name, wrapped — never clipped: the rail is
                    narrow, so a long name takes two lines instead of
                    trailing off into an ellipsis. */}
                <span className="text-center [overflow-wrap:anywhere]">{ex.name}</span>
                {fav && (
                  <svg
                    width={9}
                    height={9}
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden
                    className="shrink-0"
                    style={selected ? undefined : { color: theme.accent }}
                  >
                    <path d="M12 3l2.8 5.8 6.4.9-4.6 4.5 1.1 6.3L12 17.5l-5.7 3 1.1-6.3L2.8 9.7l6.4-.9z" />
                  </svg>
                )}
              </span>
              <span
                className={`text-[10px] font-semibold leading-none ${
                  selected ? "opacity-75" : "text-[var(--dim)]"
                }`}
              >
                {fmt(ex.todayDone)} today
              </span>
            </button>
          );
        })}
      </div>
      {exercises.length > 1 && (
        <button
          type="button"
          aria-label="Next exercise"
          onClick={() => step(1)}
          className={chevronBtn}
        >
          <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="m5 9 7 7 7-7" />
          </svg>
        </button>
      )}
    </div>
  );
}

function GearDials({
  exercises,
  selectedSlug,
  onSelectExercise,
  favorites,
  onToggleFavorite,
  onAdd,
  addOpen,
  reps,
  onRepsChange,
  suggestionReps,
  onLog,
  logDisabled,
  savedFlash,
  lastReps,
  onCopyLast,
  copyDisabled,
  selectedName,
  onNoseMode,
  onGestureDown,
  onGestureMove,
  onGestureUp,
  onGestureTap,
}: {
  exercises: ExerciseInfo[];
  selectedSlug: string;
  onSelectExercise: (slug: string) => void;
  favorites: string[];
  onToggleFavorite: (slug: string) => void;
  onAdd: () => void;
  addOpen: boolean;
  reps: number;
  onRepsChange: (reps: number) => void;
  suggestionReps: number | null;
  onLog: () => void;
  logDisabled: boolean;
  savedFlash: boolean;
  lastReps: number | null;
  onCopyLast: () => void;
  copyDisabled: boolean;
  selectedName: string;
  onNoseMode: () => void;
  onGestureDown: (x: number, y: number) => void;
  onGestureMove: (x: number, y: number) => void;
  onGestureUp: () => void;
  onGestureTap: (e: ReactMouseEvent) => void;
}) {
  // One dial, centered between the two rails. The cluster has a
  // DEFINITE height (272px) set on the grid below — that matters:
  // with an auto-sized grid row, the exercise list's full content
  // height (every exercise, unscrolled) inflates the row, so the
  // whole cluster stretched longer with each added exercise and
  // the rails ended up ~490px tall on a phone. Locked at 272, all
  // three columns are exactly the same height (symmetrical rails),
  // the list scrolls inside its rail, the NOSE MODE button still
  // gets a 200px+ tall target, and the dial (180 across) centers
  // with breathing room above and below.
  const size = 180;
  const stackH = 272;
  const dialTop = (stackH - size) / 2;
  const [helpOpen, setHelpOpen] = useState(false);

  const isFav = favorites.includes(selectedSlug);
  const selectedColor = exercises.find((e) => e.slug === selectedSlug)?.color ?? null;
  const selectedTheme = exerciseTheme({ slug: selectedSlug, color: selectedColor });
  const starPath = "M12 3l2.8 5.8 6.4.9-4.6 4.5 1.1 6.3L12 17.5l-5.7 3 1.1-6.3L2.8 9.7l6.4-.9z";

  return (
    <div className="mt-2">
      {/* Favorite control: a compact star-only toggle. (The exercise
          name used to repeat here in a colored pill, but the
          NOW-LOGGING banner directly above already names it — the
          pill was a duplicate, so only the star stays.) It is set
          once per exercise, so it stays compact but reachable. */}
      <div className="mb-2 flex items-center justify-center">
        <button
          type="button"
          aria-label={
            isFav
              ? `Unpin ${selectedName} from favorites`
              : `Pin ${selectedName} as a favorite`
          }
          aria-pressed={isFav}
          title={isFav ? `Unpin ${selectedName}` : `Pin ${selectedName} as a favorite`}
          onClick={() => onToggleFavorite(selectedSlug)}
          style={isFav ? { color: selectedTheme.accent } : undefined}
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--surface2)] transition-transform duration-100 active:scale-90 ${
            isFav ? "" : "text-[var(--dim)]"
          }`}
        >
          <svg
            width={16}
            height={16}
            viewBox="0 0 24 24"
            fill={isFav ? "currentColor" : "none"}
            stroke="currentColor"
            strokeWidth={1.8}
            strokeLinejoin="round"
            aria-hidden
          >
            <path d={starPath} />
          </svg>
        </button>
      </div>
      <div
        className="grid gap-2"
        style={{
          gridTemplateColumns: "64px 1fr 64px",
          gridTemplateRows: "100%",
          height: stackH,
        }}
      >
        {/* NOSE MODE — left rail. Deliberately huge: it fills the
            rail's full height (200px+ tall) so a mid-workout thumb
            can hit it without looking or aiming. It replaced the
            tall LOG button that used to sit here — that duplicated
            the dial hub's tap-to-log — and now opens the full-screen
            nose tap pad instead. Copy last set sits beneath it,
            mirrored by + New on the right. */}
        <div className="flex min-h-0 flex-col gap-2">
          <button
            type="button"
            aria-label={`Open nose mode for ${selectedName} — full-screen tap counter`}
            onClick={onNoseMode}
            style={{ background: selectedTheme.accent, color: selectedTheme.on }}
            className="flex flex-1 flex-col items-center justify-center gap-1 rounded-3xl px-1 py-3 font-condensed font-bold uppercase tracking-wide transition-transform duration-100 active:scale-[0.97]"
          >
            <span className="text-5xl leading-none" aria-hidden>
              👃
            </span>
            <span className="text-sm leading-tight">Nose</span>
            <span className="text-sm leading-tight">Mode</span>
            <span className="max-w-full text-[10px] font-semibold normal-case leading-tight tracking-normal opacity-80">
              tap pad
            </span>
          </button>
          <button
            type="button"
            aria-label={
              lastReps !== null
                ? `Copy last set: log ${lastReps} ${lowerName(selectedName)} again`
                : "Copy last set — no set logged yet for this exercise"
            }
            disabled={copyDisabled}
            onClick={onCopyLast}
            className="flex h-14 flex-col items-center justify-center rounded-2xl bg-[var(--surface2)] font-condensed font-bold uppercase leading-none tracking-wide transition-transform duration-100 active:scale-[0.97] disabled:opacity-40"
          >
            <span className="text-xl leading-none">{lastReps !== null ? `↻ ${fmt(lastReps)}` : "↻ —"}</span>
            <span className="mt-0.5 text-[10px] font-semibold normal-case tracking-normal text-[var(--dim)]">
              Last set
            </span>
          </button>
        </div>

        {/* The rep dial, alone in the center now — the exercise wheel
            that used to sit above it is gone (switching exercises on a
            spinning wheel was clunky; the list on the right does that
            job). The whole area is the quick-log gesture surface:
            double-tap / hold the dial to log. */}
        <div
          className="relative"
          style={{ height: stackH }}
          data-gear-gesture
          role="group"
          aria-label={`Rep dial. Selected: ${selectedName}, ${reps} reps. Turn the dial to change the count, tap its big center to log.`}
          onPointerDown={(e) => onGestureDown(e.clientX, e.clientY)}
          onPointerMove={(e) => onGestureMove(e.clientX, e.clientY)}
          onPointerUp={onGestureUp}
          onPointerCancel={onGestureUp}
          onPointerLeave={onGestureUp}
          onClick={(e) => {
            if ((e.target as HTMLElement).closest("button")) return;
            onGestureTap(e);
          }}
        >
          {/* The dial: a free-turning rotary control. It starts at the
              current count (your last set's amount), each click of the
              turn adds or subtracts exactly 1, and its hub — a big
              100px target showing the count — is itself the log
              button, so one thumb at the bottom of the screen sets
              AND logs the set without reaching anywhere else. */}
          <RepDial
            reps={reps}
            onRepsChange={onRepsChange}
            size={size}
            top={dialTop}
            suggestionReps={suggestionReps}
            exerciseName={selectedName}
            logDisabled={logDisabled}
            savedFlash={savedFlash}
            onLog={onLog}
            accent={selectedTheme.accent}
            on={selectedTheme.on}
          />
        </div>

        {/* Exercise rail — right side control, mirroring LOG on the
            left. This is where exercise switching lives now: tap a
            name to jump straight to it, or step through with the
            chevrons at the rail's ends. The + New button stays
            beneath it, mirroring Copy last set on the left. */}
        <div className="flex min-h-0 flex-col gap-2">
          <ExerciseRail
            exercises={exercises}
            selectedSlug={selectedSlug}
            onSelectExercise={onSelectExercise}
            favorites={favorites}
          />
          <button
            type="button"
            aria-label="Add a custom exercise"
            aria-expanded={addOpen}
            onClick={onAdd}
            className="flex h-14 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[var(--border)] font-condensed font-bold uppercase leading-none text-[var(--dim)] transition-transform duration-100 active:scale-[0.97]"
          >
            <span className="text-2xl leading-none">+</span>
            <span className="mt-0.5 text-[10px] font-semibold normal-case tracking-normal">New</span>
          </button>
        </div>
      </div>

      {/* How it works — the help button for the dial and rails. */}
      <div className="mt-2 flex justify-center">
        <button
          type="button"
          aria-label="How the log controls work"
          aria-expanded={helpOpen}
          onClick={() => setHelpOpen((v) => !v)}
          className="flex items-center gap-2 rounded-full bg-[var(--surface2)] px-4 py-2 text-sm font-semibold transition-transform active:scale-95"
        >
          <span
            aria-hidden
            className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-current font-condensed text-xs font-bold"
          >
            ?
          </span>
          How it works
        </button>
      </div>
      {helpOpen && (
        <div className="mt-2 rounded-2xl bg-[var(--surface2)] p-4 text-sm leading-relaxed" role="group" aria-label="How the log controls work">
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <strong>Pick your exercise from the list on the right:</strong> tap a name
              to switch straight to it — the highlighted one is the exercise that gets
              logged — or step through the list with the <strong>▲ ▼ buttons</strong> at
              the ends of the rail. Each name shows how much of it you've already done
              today. <strong>Every exercise has its own color and icon</strong> — the banner
              above the dial, the dial's center, and the NOSE MODE button all take on that
              exercise's color, so you can tell what's about to be logged at a glance.
              Change an exercise's color on the Exercises tab.
            </li>
            <li>
              <strong>Turn the dial in a circle</strong> to set the count: it starts
              at your last set's amount, and every click of the turn adds <strong>+1</strong>{" "}
              (clockwise) or <strong>−1</strong> (counter-clockwise). Then{" "}
              <strong>tap the big colored hub in its center</strong> to log — it's a big
              target, so no precision needed: one thumb, one spot, no reaching anywhere else.
            </li>
            <li>
              The dial <strong>lifts up</strong> while it spins. Let go and it drops
              back in with a click and a thunk.
            </li>
            <li>
              <strong>Double-tap the dial</strong> (or press &amp; hold it) also logs
              instantly. Or tap the tall <strong>👃 NOSE MODE</strong> button on the
              left: it turns the whole screen into one giant tap pad that counts reps
              as you do them — boop it with your nose, then hit Log when the set's done.
            </li>
            <li>
              Right after you log, an <strong>Undo</strong> button appears under the
              dial — tap it to take that set back. The small star next to the exercise
              name above the dial <strong>pins a favorite</strong> exercise to the front
              of the list, and <strong>↻ Last set</strong> repeats your previous set in
              one tap.
            </li>
          </ul>
          <button
            type="button"
            aria-label="Close how it works"
            onClick={() => setHelpOpen(false)}
            className="mt-3 rounded-full bg-[var(--surface)] px-4 py-1.5 text-sm font-bold"
          >
            Got it
          </button>
        </div>
      )}
    </div>
  );
}


function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      width={22}
      height={22}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={`shrink-0 text-[var(--dim)] transition-transform duration-200 ${open ? "rotate-180" : ""}`}
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

export function App() {
  const queryClient = useQueryClient();
  // Slider reps + selected exercise persist across app opens, so reopening
  // the app is already set up for the next set.
  const [slider, setSlider] = useState<number>(() => {
    try {
      const v = parseInt(localStorage.getItem("ttt-last-reps") ?? "", 10);
      return Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : 10;
    } catch { return 10; }
  });
  useEffect(() => {
    try { localStorage.setItem("ttt-last-reps", String(slider)); } catch { /* private mode */ }
  }, [slider]);
  // Log missed sets: how many identical sets (×1–×5) or a comma-separated
  // list of uneven reps ("15, 12") to write as separate entries in one tap.
  const [missedSets, setMissedSets] = useState(2);
  const [missedCustom, setMissedCustom] = useState("");
  const [missedFlash, setMissedFlash] = useState("");
  // The missed-sets (backfill) card is secondary to the main Log button, so
  // it stays collapsed until tapped open.
  const [missedExpanded, setMissedExpanded] = useState(false);
  const [selectedSlug, setSelectedSlug] = useState<string>(() => {
    try { return localStorage.getItem("ttt-last-exercise") || "pushups"; } catch { return "pushups"; }
  });
  useEffect(() => {
    try { localStorage.setItem("ttt-last-exercise", selectedSlug); } catch { /* private mode */ }
  }, [selectedSlug]);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [savedFlash, setSavedFlash] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState("");
  const [newNameError, setNewNameError] = useState("");
  const [newTarget, setNewTarget] = useState(0);
  const [snoozeDraft, setSnoozeDraft] = useState<number | null>(null);
  const [endDraft, setEndDraft] = useState<number | null>(null);
  const [intervalDraft, setIntervalDraft] = useState<number | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  // Opening the app lands on Log: the fastest path to recording a set is
  // the first thing on screen. Home (Today) is one tap on the floating
  // Home button or the bottom tab bar.
  const [tab, setTab] = useState<TabId>("log");
  const lastTapAt = useRef(0);
  // Scroll-vs-gesture arbitration for the dial: track the press
  // origin; movement beyond ~8px marks the
  // gesture as a spin/scroll/drag, which cancels hold progress and
  // disqualifies the release click from counting as a tap. A hold only
  // ever fires from a press that stayed inside that radius.
  const pointerStart = useRef<{ x: number; y: number } | null>(null);
  const pointerMoved = useRef(false);
  // Gesture preference — persisted so the user's choice sticks.
  const [gestureMode, setGestureMode] = useState<GestureMode>(() => {
    try {
      const v = localStorage.getItem("ttt-gesture-mode");
      return v === "tap" || v === "hold" || v === "off" || v === "both" ? v : "both";
    } catch { return "both"; }
  });
  useEffect(() => {
    try { localStorage.setItem("ttt-gesture-mode", gestureMode); } catch { /* private mode */ }
  }, [gestureMode]);
  // Log-card settings (quick-log gesture choice) live behind a cog on the
  // log card now, not inline — the card stays short.
  const [showLogSettings, setShowLogSettings] = useState(false);
  // Kid-on-back fun extra (lives inside the Log settings sheet — tiny, not
  // a widget): when ON, sets logged carry the saved kid weight. The ON/OFF
  // choice is session-local; the weight itself persists on the server.
  const [kidOnBack, setKidOnBack] = useState(false);
  const [kidWeightDraft, setKidWeightDraft] = useState<number | null>(null);
  // Recent sets starts collapsed behind a summary header — the full list
  // made the Log page far too long. The expanded list scrolls inside a
  // height cap instead of growing the page, and the choice persists.
  const [recentExpanded, setRecentExpanded] = useState<boolean>(() => {
    try { return localStorage.getItem("ttt-recent-expanded") === "1"; } catch { return false; }
  });
  useEffect(() => {
    try { localStorage.setItem("ttt-recent-expanded", recentExpanded ? "1" : "0"); } catch { /* private mode */ }
  }, [recentExpanded]);
  // Declutter round 2: secondary content collapses by default, per section,
  // and each choice persists.
  const [paceExpanded, setPaceExpanded] = usePersistedBool("ttt-pace-expanded", false);
  const [pastYouExpanded, setPastYouExpanded] = usePersistedBool("ttt-pastyou-expanded", false);
  const [reminderSettingsExpanded, setReminderSettingsExpanded] = usePersistedBool("ttt-reminder-settings-expanded", false);
  const [expandedExercises, setExpandedExercises] = useState<string[]>(() => {
    try {
      const v = JSON.parse(localStorage.getItem("ttt-expanded-exercises") ?? "[]") as unknown;
      return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
    } catch { return []; }
  });
  useEffect(() => {
    try { localStorage.setItem("ttt-expanded-exercises", JSON.stringify(expandedExercises)); } catch { /* private mode */ }
  }, [expandedExercises]);
  const toggleExerciseExpanded = (slug: string) =>
    setExpandedExercises((prev) => (prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug]));
  // Progress chart carousel: which slide is showing (dots follow swipes).
  const [chartIndex, setChartIndex] = useState(0);
  const chartScrollRef = useRef<HTMLDivElement | null>(null);
  // Progress history day chips: which day's detail is open.
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  // Favorite exercises: starred in the switcher row, sorted to the front,
  // persisted in localStorage.
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const v = JSON.parse(localStorage.getItem("ttt-favorite-exercises") ?? "[]") as unknown;
      return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
    } catch { return []; }
  });
  useEffect(() => {
    try { localStorage.setItem("ttt-favorite-exercises", JSON.stringify(favorites)); } catch { /* private mode */ }
  }, [favorites]);
  const toggleFavorite = (slug: string) =>
    setFavorites((prev) => (prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug]));
  const holdTimer = useRef<number | null>(null);
  const holdInterval = useRef<number | null>(null);
  const holdFiredAt = useRef(0);
  const [holding, setHolding] = useState<{ x: number; y: number; progress: number } | null>(null);
  // Tactile feedback: bursts render exactly at the tap point (fixed
  // coordinates from the pointer event) when a double-tap logs a set.
  const [tapBursts, setTapBursts] = useState<TapBurst[]>([]);
  const burstId = useRef(0);
  // The single live burst's dismissal timer. spawnBurst clears it before
  // showing a new burst, so a prior pill can never linger underneath (or
  // on top of) its replacement — at most ONE tap-point pill exists.
  const burstTimer = useRef<number | null>(null);
  const [numberPop, setNumberPop] = useState(false);
  // Quick-log cooldown (see QUICK_LOG_COOLDOWN_MS): timestamp the gesture
  // paths re-arm at, plus a ticking seconds-left value for the readout.
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [cooldownSecsLeft, setCooldownSecsLeft] = useState(0);
  useEffect(() => {
    if (cooldownUntil <= Date.now()) {
      setCooldownSecsLeft(0);
      return;
    }
    const update = () =>
      setCooldownSecsLeft(Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000)));
    update();
    const t = window.setInterval(update, 250);
    return () => window.clearInterval(t);
  }, [cooldownUntil]);
  // Undo: every log path (button, double-tap, hold, missed-sets
  // batch, copy-last, challenge) funnels through doLogSet, which collects
  // the new entry ids here; 350ms after the last one lands, a single
  // "Logged … ✓ — Undo" bar shows for 6 seconds directly under the dial,
  // in the log card where the set was logged. Undo deletes exactly
  // those entries.
  const [undoToast, setUndoToast] = useState<{ ids: number[]; label: string } | null>(null);
  const toastBatchRef = useRef<{ ids: number[]; reps: number[]; name: string }>({
    ids: [],
    reps: [],
    name: "",
  });
  const toastDebounceRef = useRef<number | null>(null);
  const toastDismissRef = useRef<number | null>(null);
  const demoIdCounter = useRef(990000);
  const queueUndoToast = (id: number, reps: number, name: string) => {
    const batch = toastBatchRef.current;
    if (batch.ids.length === 0) batch.name = name;
    batch.ids.push(id);
    batch.reps.push(reps);
    if (toastDebounceRef.current) window.clearTimeout(toastDebounceRef.current);
    toastDebounceRef.current = window.setTimeout(() => {
      const done = toastBatchRef.current;
      toastBatchRef.current = { ids: [], reps: [], name: "" };
      if (done.ids.length === 0) return;
      const total = done.reps.reduce((s, r) => s + r, 0);
      const label =
        done.ids.length === 1
          ? `Logged ${done.reps[0]} ${done.name.toLowerCase()} ✓`
          : `Logged ${done.ids.length} sets · ${total} ${done.name.toLowerCase()} ✓`;
      setUndoToast({ ids: done.ids, label });
      if (toastDismissRef.current) window.clearTimeout(toastDismissRef.current);
      toastDismissRef.current = window.setTimeout(() => setUndoToast(null), 6000);
    }, 350);
  };
  // Goal celebration: "daily" = today's target hit, "year" = all 10,000 done.
  // The daily target here is todayTarget — the dynamic pace target
  // (what's left in the year spread over the remaining work days) that
  // the Today ring already shows — NOT dailyTarget, which is the fixed
  // reference target (default 200) and does not move as days pass.
  const [celebration, setCelebration] = useState<{ kind: "daily" | "year" } | null>(null);
  const prevTotals = useRef<{ todayDone: number; totalDone: number; todayTarget: number } | null>(null);
  // Demo mode: sample dashboard kept entirely in local state. While active,
  // every mutation wrapper below writes here instead of calling the server.
  const [isDemo, setIsDemo] = useState(false);
  const [demoData, setDemoData] = useState<Dashboard | null>(null);
  const [demoStep, setDemoStep] = useState(0);
  const [demoAuto, setDemoAuto] = useState(false);
  const demoAutoLogged = useRef(false);
  // Tour spotlight: the on-screen rect (viewport coordinates) of the element
  // the current step describes, tracked every animation frame so the ring
  // and caption stay glued to the feature while the page scrolls.
  const [spotRect, setSpotRect] = useState<{ top: number; left: number; width: number; height: number; vh: number } | null>(null);
  const spotScrolledFor = useRef(-1);

  const dash = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => api.getDashboard({}),
  });
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["dashboard"] });

  const logSet = useMutation({
    mutationFn: async (input: {
      reps: number;
      exercise: string;
      logDate?: string;
      silent?: boolean;
      exerciseName?: string;
      addedWeightLb?: number | null;
    }) => await api.logSet({ reps: input.reps, exercise: input.exercise, logDate: input.logDate, addedWeightLb: input.addedWeightLb ?? null }),
    // Inline error copy beside the Log button owns failure messaging;
    // this keeps the platform's bottom notice from duplicating it.
    onError: () => undefined,
    onSuccess: (data, variables) => {
      invalidate();
      vibrate(18);
      setSavedFlash(true);
      window.setTimeout(() => setSavedFlash(false), 1800);
      if (!variables.silent) {
        queueUndoToast(data.id, variables.reps, variables.exerciseName ?? variables.exercise);
      }
    },
  });
  const deleteLog = useMutation({
    mutationFn: async (id: number) => await api.deleteLog({ id }),
    onSuccess: invalidate,
  });
  // Nose Mode: full-screen tap pad. Its settings live in the app
  // store (persisted across opens); the overlay logs through the
  // same doLogSet path as every other control.
  const [noseOpen, setNoseOpen] = useState(false);
  // Safety/how-to modal: gates entry into Nose Mode when the user
  // has never acknowledged it or the ack is over 30 days old. It can
  // also be reopened from the pad's settings panel, in which case
  // closing/acking just returns to the pad.
  const [safetyOpen, setSafetyOpen] = useState(false);
  const [safetyFromOverlay, setSafetyFromOverlay] = useState(false);
  const NOSE_SAFETY_TTL_MS = 30 * 24 * 60 * 60 * 1000;
  const openNoseMode = () => {
    const ackAt = noseSettingsQ.data?.safetyAckAt ?? null;
    if (ackAt === null || Date.now() - ackAt > NOSE_SAFETY_TTL_MS) {
      setSafetyFromOverlay(false);
      setSafetyOpen(true);
    } else {
      setNoseOpen(true);
    }
  };
  const ackSafety = () => {
    setNoseSettingsM.mutate({ safetyAckAt: Date.now() });
    setSafetyOpen(false);
    if (!safetyFromOverlay) setNoseOpen(true);
  };
  const noseSettingsQ = useQuery({
    queryKey: ["nose-mode-settings"],
    queryFn: () => api.getNoseModeSettings({}),
  });
  const setNoseSettingsM = useMutation({
    mutationFn: async (patch: Partial<NoseModeSettings>) => await api.setNoseModeSettings(patch),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["nose-mode-settings"] }),
  });
  const addExercise = useMutation({
    mutationFn: async (input: { name: string; dailyTarget: number }) =>
      await api.addExercise({ name: input.name, dailyTarget: input.dailyTarget }),
    onError: () => undefined,
    onSuccess: (res) => {
      invalidate();
      setSelectedSlug(res.slug);
      setShowAdd(false);
      setNewName("");
      setNewNameError("");
      setNewTarget(0);
    },
  });
  const removeExercise = useMutation({
    mutationFn: async (slug: string) => await api.removeExercise({ slug }),
    onSuccess: (_res, slug) => {
      invalidate();
      setConfirmRemove(null);
      if (selectedSlug === slug) setSelectedSlug("pushups");
    },
  });
  const setTarget = useMutation({
    mutationFn: async (input: { exercise: string; dailyTarget: number }) =>
      await api.setDailyTarget({ exercise: input.exercise, dailyTarget: input.dailyTarget }),
    onSuccess: invalidate,
  });
  const setExerciseColorM = useMutation({
    mutationFn: async (input: { slug: string; color: string }) =>
      await api.setExerciseColor({ slug: input.slug, color: input.color }),
    onSuccess: invalidate,
  });
  const setDayEnd = useMutation({
    mutationFn: async (minutes: number) => await api.setDayEnd({ dayEndMinutes: minutes }),
    onError: () => undefined,
    onSuccess: () => {
      invalidate();
      setEndDraft(null);
    },
  });
  const setIntervalM = useMutation({
    mutationFn: async (minutes: number) => await api.setReminderInterval({ intervalMinutes: minutes }),
    onError: () => undefined,
    onSuccess: () => {
      invalidate();
      setIntervalDraft(null);
    },
  });
  const setSnooze = useMutation({
    mutationFn: async (minutes: number) => await api.setSnooze({ minutes }),
    onError: () => undefined,
    onSuccess: () => {
      invalidate();
      setSnoozeDraft(null);
    },
  });
  const setMute = useMutation({
    mutationFn: async (mode: "day" | "week") => await api.setMute({ mode }),
    onSuccess: invalidate,
  });
  const clearMute = useMutation({
    mutationFn: async () => await api.clearMute({}),
    onSuccess: invalidate,
  });
  const setRestDayM = useMutation({
    mutationFn: async (date?: string) => await api.setRestDay({ date }),
    onSuccess: invalidate,
  });
  const clearRestDayM = useMutation({
    mutationFn: async (date?: string) => await api.clearRestDay({ date }),
    onSuccess: invalidate,
  });
  const setWeeklyRestDayM = useMutation({
    mutationFn: async (weekday: number | null) => await api.setWeeklyRestDay({ weekday }),
    onSuccess: invalidate,
  });
  const setChallengeWeightM = useMutation({
    mutationFn: async (weightLb: number | null) => await api.setChallengeWeight({ weightLb }),
    onError: () => undefined,
    onSuccess: () => {
      invalidate();
      setKidWeightDraft(null);
    },
  });

  // Refetch every minute so the pace plan and snooze countdown stay honest
  // while the page sits open.
  useEffect(() => {
    const t = window.setInterval(() => {
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    }, 60000);
    return () => window.clearInterval(t);
  }, [queryClient]);

  // Background two-way sync with the external sync store: on load, pull
  // remote changes in, then push local ones out. Fire-and-forget — the
  // first render never waits on the network, the dashboard keeps reading
  // local data, and any failure is silent (the next load or the scheduled
  // refresh retries). When the merge lands, refresh the dashboard once.
  const syncRan = useRef(false);
  useEffect(() => {
    if (syncRan.current) return;
    syncRan.current = true;
    void (async () => {
      let changed = false;
      try {
        const pull = await api.syncPull({});
        if ((pull.added ?? 0) > 0 || (pull.deleted ?? 0) > 0) changed = true;
      } catch {
        // Sync is best-effort background work; local data is unaffected.
      }
      try {
        await api.syncPush({});
      } catch {
        // Same: a failed push leaves local rows unmarked for next time.
      }
      if (changed) queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    })();
  }, [queryClient]);

  // Celebration trigger: fire when the daily target (or the full 10,000) is
  // crossed by a fresh log — and also once on first load if the goal is
  // already met, so a goal hit just before opening the app still gets its
  // moment. A sessionStorage flag keeps it to once per browser session per
  // goal per day; the Today tab has a replay button for encore viewings.
  useEffect(() => {
    const d = dash.data;
    if (!d) return;
    const prev = prevTotals.current;
    prevTotals.current = { todayDone: d.todayDone, totalDone: d.totalDone, todayTarget: d.todayTarget };
    const yearHit = d.goal > 0 && d.totalDone >= d.goal;
    // Daily celebration tracks the real goal for today: todayTarget is
    // recomputed from what's left in the year and how many work days
    // remain, so it rises/falls as the challenge progresses. It is 0 on
    // a rest day — no celebration then (today's reps are bonus).
    const dailyHit = !d.isRestToday && d.todayTarget > 0 && d.todayDone >= d.todayTarget;
    const kind: "daily" | "year" | null = yearHit ? "year" : dailyHit ? "daily" : null;
    if (!kind) return;
    const crossed =
      prev !== null &&
      ((kind === "year" && prev.totalDone < d.goal) ||
        (kind === "daily" && prev.todayDone < prev.todayTarget));
    if (!crossed && prev !== null) return;
    const key = `ttt-celebrated-${kind}-${kind === "daily" ? d.today : "year"}`;
    try {
      if (sessionStorage.getItem(key) === "1") return;
      sessionStorage.setItem(key, "1");
    } catch {
      // Storage unavailable — still celebrate this once in memory.
    }
    setCelebration({ kind });
    vibrate(kind === "year" ? [60, 80, 60, 80, 140] : [40, 60, 40, 60, 100]);
  }, [dash.data]);

  // Demo tour: stepping moves to the tab that shows the feature off.
  useEffect(() => {
    if (!isDemo) return;
    const step = DEMO_STEPS[demoStep];
    if (step) setTab(step.tab);
  }, [isDemo, demoStep]);

  // Tour spotlight: once per step, scroll the described element into view;
  // every frame, track its rect so the highlight ring and the caption stay
  // attached to the element itself (through the smooth scroll, layout
  // shifts, and window resizes).
  useEffect(() => {
    if (!isDemo) {
      setSpotRect(null);
      spotScrolledFor.current = -1;
      return;
    }
    const step = DEMO_STEPS[demoStep];
    if (!step) return;
    let raf = 0;
    let cancelled = false;
    let missingFrames = 0;
    const tick = () => {
      if (cancelled) return;
      const el = document.querySelector(`[data-tour-target="${step.target}"]`);
      if (!el) {
        // A step whose feature can't be highlighted in place is dropped,
        // never replaced by a floating caption: after ~2s of looking,
        // skip ahead (on the last step the caption simply never renders).
        missingFrames += 1;
        if (missingFrames === 120 && demoStep < DEMO_STEPS.length - 1) {
          setDemoStep(demoStep + 1);
        }
        raf = requestAnimationFrame(tick);
        return;
      }
      missingFrames = 0;
      if (el) {
        if (spotScrolledFor.current !== demoStep) {
          spotScrolledFor.current = demoStep;
          el.scrollIntoView({ behavior: "smooth", block: "center" });
        }
        const r = el.getBoundingClientRect();
        const next = {
          top: Math.round(r.top),
          left: Math.round(r.left),
          width: Math.round(r.width),
          height: Math.round(r.height),
          vh: window.innerHeight,
        };
        setSpotRect((prev) =>
          prev &&
          prev.top === next.top &&
          prev.left === next.left &&
          prev.width === next.width &&
          prev.height === next.height &&
          prev.vh === next.vh
            ? prev
            : next,
        );
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [isDemo, demoStep, tab]);

  // Demo auto-play: on the first step, log the demo's final 30 push-ups so
  // the goal celebration fires on its own; then advance through the steps.
  // Pauses while the celebration overlay is up.
  useEffect(() => {
    if (!isDemo || !demoAuto || celebration) return;
    const t = window.setTimeout(() => {
      if (demoStep === 0 && !demoAutoLogged.current && demoData && demoData.leftToday > 0) {
        demoAutoLogged.current = true;
        doLogSet({ reps: demoData.leftToday, exercise: "pushups" });
        return;
      }
      if (demoStep >= DEMO_STEPS.length - 1) {
        setDemoAuto(false);
        return;
      }
      setDemoStep((s) => s + 1);
    }, 4500);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDemo, demoAuto, demoStep, celebration, demoData]);

  const confetti = useMemo(
    () =>
      celebration
        ? Array.from({ length: 36 }, (_, i) => ({
            id: i,
            left: Math.random() * 100,
            delay: Math.random() * 0.7,
            duration: 2.2 + Math.random() * 1.8,
            color: CONFETTI_COLORS[i % CONFETTI_COLORS.length] ?? "#b8e62e",
          }))
        : [],
    [celebration],
  );

  if (dash.isPending) {
    return (
      <div className="min-h-screen bg-[var(--bg)] px-4 py-16 text-center text-[var(--dim)]">
        Loading your tracker…
      </div>
    );
  }
  if (dash.error || !dash.data) {
    return (
      <div className="min-h-screen bg-[var(--bg)] px-4 py-16 text-center">
        <p className="text-[var(--text)]">Couldn't load the tracker.</p>
        <button
          type="button"
          onClick={() => dash.refetch()}
          className="mt-4 rounded-full bg-[var(--accent)] px-5 py-2 font-semibold text-[var(--accent-text)]"
        >
          Try again
        </button>
      </div>
    );
  }

  const data: Dashboard = isDemo && demoData ? demoData : dash.data;
  const exercises = data.exercises;
  // Switcher order: favorites first (stable — original order kept inside
  // each group), everything else after.
  const switcherExercises = [...exercises].sort(
    (a, b) => (favorites.includes(b.slug) ? 1 : 0) - (favorites.includes(a.slug) ? 1 : 0),
  );
  const selected = exercises.find((e) => e.slug === selectedSlug) ?? exercises[0];
  const otherExercises = exercises.filter((e) => e.slug !== "pushups");
  const pushupsEx = exercises.find((e) => e.slug === "pushups");
  const todayComplete = !data.isRestToday && data.leftToday === 0 && data.todayDone > 0;
  // Surplus ("banked") math: reps past today's pace target. On a work
  // day the surplus is todayDone - todayTarget; on a rest day the
  // target is 0, so everything logged is banked. The relief figure
  // spreads the surplus over the work days remaining AFTER today
  // (today itself is already spoken for).
  const surplus = data.isRestToday
    ? data.todayDone
    : Math.max(0, data.todayDone - data.todayTarget);
  const reliefDays = data.isRestToday
    ? data.remainingWorkDays
    : Math.max(0, data.remainingWorkDays - 1);
  const reliefPerDay = reliefDays > 0 && surplus > 0 ? surplus / reliefDays : 0;
  const reliefLabel =
    reliefPerDay >= 10
      ? `~${Math.round(reliefPerDay)}`
      : reliefPerDay >= 0.05
        ? `~${Math.round(reliefPerDay * 10) / 10}`
        : null;
  const BANKED_LINES = [
    `You've banked ${fmt(surplus)} for tomorrow. Future You is already doing a little happy dance.`,
    `${fmt(surplus)} in the bank. The finish line just got closer, and nobody had to do math but us.`,
    `Target crushed, plus ${fmt(surplus)} extra for the vault. Somewhere, a couch is jealous.`,
    `${fmt(surplus)} bonus reps, banked. That's not showing off — that's compound interest.`,
  ];
  const dayOfYear = Math.floor(
    (Date.now() - new Date(new Date().getFullYear(), 0, 0).getTime()) / 86400000,
  );
  const bankedLine = data.isRestToday
    ? `Rest day, and you still banked ${fmt(surplus)}. Recovery with a bonus round.`
    : BANKED_LINES[dayOfYear % BANKED_LINES.length];
  const reliefLine =
    surplus <= 0
      ? null
      : reliefDays <= 0
        ? "That was the last work day on the calendar — from here, it's all gravy."
        : reliefLabel !== null
          ? `Every extra rep today takes ${reliefLabel} push-ups off each of the ${fmt(reliefDays)} work days left. Future You says thanks.`
          : `Every extra rep today shaves a sliver off each of the ${fmt(reliefDays)} work days left. Slivers add up.`;
  const badges = computeBadges(data);
  const earnedCount = badges.filter((b) => b.earnedDate).length;

  const snoozeMinutes = snoozeDraft ?? 120;
  const snoozeEndPreview = new Date(Date.now() + snoozeMinutes * 60000).toLocaleString("en-US", {
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/New_York",
  });
  const endMinutes = endDraft ?? data.settings.dayEndMinutes;

  const weeks: { label: string; range: string; total: number; days: DayRow[] }[] = [];
  for (let i = 0; i < data.history.length; i += 7) {
    const chunk = data.history.slice(i, i + 7);
    const first = chunk[0];
    const last = chunk[chunk.length - 1];
    if (first && last) {
      weeks.push({
        label: `Week ${weeks.length + 1}`,
        range: `${fmtShort(first.date)} – ${fmtShort(last.date)}`,
        total: chunk.reduce((s, d) => s + d.total, 0),
        days: chunk,
      });
    }
  }
  const thisWeek = weeks[weeks.length - 1];
  const thisWeekBest = thisWeek ? Math.max(0, ...thisWeek.days.map((d) => d.total)) : 0;
  const thisWeekActive = thisWeek ? thisWeek.days.filter((d) => d.sets > 0).length : 0;

  const last7 = data.history.slice(-7).reduce((s, d) => s + d.total, 0);
  const prev7Days = data.history.slice(-14, -7);
  const prev7 = prev7Days.reduce((s, d) => s + d.total, 0);
  const hasPrev7 = prev7Days.length === 7;
  const pastDelta = last7 - prev7;

  const last14 = data.history.slice(-14);
  const maxDaily = Math.max(1, ...last14.map((d) => d.total), data.dailyTarget);
  const maxSetDays = data.history.filter((d) => d.maxSet > 0);
  // Chart carousel: weekly bars reuse BarChart via DayRow-shaped rows
  // (date = the week's first day, total = the week's total).
  const weeklyRows: DayRow[] = weeks.map((w) => ({
    date: w.days[0]?.date ?? data.today,
    total: w.total,
    maxSet: 0,
    sets: 0,
    isRest: false,
  }));
  const maxWeekly = Math.max(1, ...weeks.map((w) => w.total));
  const firstWeekDate = weeks[0]?.days[0]?.date ?? null;
  const chartSlides = [
    { id: "daily", label: "Daily totals" },
    { id: "maxset", label: "Max set" },
    { id: "weekly", label: "Weekly" },
  ] as const;
  const goToChart = (i: number) => {
    setChartIndex(i);
    const el = chartScrollRef.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
  };
  // History day chips: most recent first; tapping one opens its detail.
  const recentDays = data.history.slice(-14).slice().reverse();
  const activeDay = recentDays.find((d) => d.date === selectedDay) ?? recentDays[0] ?? null;
  const newChallenge = () => {
    let next: Challenge | undefined;
    do {
      next = CHALLENGES[Math.floor(Math.random() * CHALLENGES.length)];
    } while (CHALLENGES.length > 1 && next === challenge);
    setChallenge(next ?? null);
  };

  const pace = data.pace;
  const firstSuggestion = pace.suggestions[0] ?? null;
  const allTargetsDone =
    pace.suggestions.length > 0 && pace.suggestions.every((s) => s.leftToday === 0);
  const muteUntilText =
    data.mute.untilLabel ??
    (data.mute.lastMutedDate ? fmtDate(data.mute.lastMutedDate) : "");

  // ----- Demo mode plumbing -----
  // Every control in the UI calls these wrappers. In demo mode they update
  // the local sample dashboard (and fire the same flashes/haptics/celebration
  // as a real save); otherwise they call the real server mutations.
  const enterDemo = () => {
    setDemoData(buildDemoDashboard());
    demoAutoLogged.current = false;
    setDemoStep(0);
    setDemoAuto(false);
    setCelebration(null);
    setIsDemo(true);
    setTab("log");
    window.scrollTo({ top: 0 });
  };
  const exitDemo = () => {
    setIsDemo(false);
    setDemoData(null);
    setDemoAuto(false);
    setCelebration(null);
  };
  const doLogSet = (
    input: { reps: number; exercise: string; logDate?: string; addedWeightLb?: number | null },
    opts?: { silent?: boolean },
  ) => {
    // Kid-on-back: an explicit weight (Copy last set / Split) wins; otherwise
    // the settings-sheet toggle decides, using the saved kid weight.
    const effectiveWeight =
      input.addedWeightLb !== undefined
        ? input.addedWeightLb
        : kidOnBack
          ? (data.challengeWeightLb ?? 35)
          : null;
    if (isDemo) {
      if (demoData) {
        const before = demoData;
        demoIdCounter.current += 1;
        const entryId = demoIdCounter.current;
        setDemoData((prev) => (prev ? withDemoLog(prev, input.exercise, input.reps, entryId, effectiveWeight) : prev));
        vibrate(18);
        setSavedFlash(true);
        window.setTimeout(() => setSavedFlash(false), 1800);
        if (!opts?.silent) {
          queueUndoToast(
            entryId,
            input.reps,
            before.exercises.find((e) => e.slug === input.exercise)?.name ?? input.exercise,
          );
        }
        if (input.exercise === "pushups") {
          const afterToday = before.todayDone + input.reps;
          const afterTotal = before.totalDone + input.reps;
          if (
            !before.isRestToday &&
            before.todayTarget > 0 &&
            before.todayDone < before.todayTarget &&
            afterToday >= before.todayTarget
          ) {
            const kind = afterTotal >= before.goal ? "year" : "daily";
            window.setTimeout(() => {
              setCelebration({ kind });
              vibrate(kind === "year" ? [60, 80, 60, 80, 140] : [40, 60, 40, 60, 100]);
            }, 350);
          }
        }
      }
      return;
    }
    // Double-submit guard: while a log request is in flight, additional
    // log taps on every path are ignored. (Synchronous batches like the
    // missed-sets loop all call within one tick, before isPending flips,
    // so a batch still writes every entry.)
    if (logSet.isPending) return;
    logSet.mutate({
      ...input,
      addedWeightLb: effectiveWeight,
      silent: opts?.silent,
      exerciseName: exercises.find((e) => e.slug === input.exercise)?.name ?? input.exercise,
    });
  };
  const doSetChallengeWeight = (weightLb: number | null) => {
    if (isDemo) {
      setDemoData((prev) =>
        prev
          ? { ...prev, challengeWeightLb: weightLb, settings: { ...prev.settings, challengeWeightLb: weightLb } }
          : prev,
      );
      setKidWeightDraft(null);
      return;
    }
    setChallengeWeightM.mutate(weightLb);
  };
  const doDeleteLog = (id: number) => {
    if (isDemo) {
      setDemoData((prev) => (prev ? withDemoDelete(prev, id) : prev));
      return;
    }
    deleteLog.mutate(id);
  };
  const doAddExercise = (input: { name: string; dailyTarget: number }) => {
    if (isDemo) {
      const name = input.name.trim().replace(/\s+/g, " ");
      const slug =
        name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "exercise";
      setDemoData((prev) => {
        if (!prev || prev.exercises.some((e) => e.slug === slug)) return prev;
        const ex: ExerciseInfo = {
          slug,
          name,
          color: EXERCISE_PALETTE[prev.exercises.length % EXERCISE_PALETTE.length]!.hex,
          isCustom: true,
          dailyTarget: input.dailyTarget,
          totalDone: 0,
          todayDone: 0,
          todaySets: 0,
          maxSet: { reps: 0, date: null },
          recent: [],
        };
        return withSuggestions({
          ...prev,
          exercises: [...prev.exercises, ex],
          exerciseStats: {
            ...prev.exerciseStats,
            [slug]: { totalDone: 0, todayDone: 0, todaySets: 0, maxSet: { reps: 0, date: null } },
          },
          recentByExercise: { ...prev.recentByExercise, [slug]: [] },
        });
      });
      setSelectedSlug(slug);
      setShowAdd(false);
      setNewName("");
      setNewTarget(0);
      return;
    }
    addExercise.mutate(input);
  };
  const doRemoveExercise = (slug: string) => {
    if (isDemo) {
      setDemoData((prev) =>
        prev
          ? withSuggestions({
              ...prev,
              exercises: prev.exercises.filter((e) => e.slug !== slug),
              recent: prev.recent.filter((r) => r.exercise !== slug),
            })
          : prev,
      );
      setConfirmRemove(null);
      if (selectedSlug === slug) setSelectedSlug("pushups");
      return;
    }
    removeExercise.mutate(slug);
  };
  const doSetTarget = (input: { exercise: string; dailyTarget: number }) => {
    if (isDemo) {
      setDemoData((prev) => {
        if (!prev) return prev;
        const exercises = prev.exercises.map((e) =>
          e.slug === input.exercise ? { ...e, dailyTarget: input.dailyTarget } : e,
        );
        let next: Dashboard = { ...prev, exercises };
        if (input.exercise === "pushups") {
          const dt = input.dailyTarget > 0 ? input.dailyTarget : 200;
          next = {
            ...next,
            dailyTarget: dt,
            todayTarget: prev.isRestToday ? 0 : dt,
            workDayTarget: dt,
            flatDailyTarget: dt,
            leftToday: prev.isRestToday ? 0 : Math.min(Math.max(dt - next.todayDone, 0), next.leftYear),
          };
        }
        return withSuggestions(next);
      });
      return;
    }
    setTarget.mutate(input);
  };
  const doSetExerciseColor = (slug: string, color: string) => {
    if (isDemo) {
      setDemoData((prev) =>
        prev
          ? { ...prev, exercises: prev.exercises.map((e) => (e.slug === slug ? { ...e, color } : e)) }
          : prev,
      );
      return;
    }
    setExerciseColorM.mutate({ slug, color });
  };
  const doSetDayEnd = (minutes: number) => {
    if (isDemo) {
      setDemoData((prev) => {
        if (!prev) return prev;
        const minutesLeft = Math.max(0, minutes - prev.pace.nowMinutes);
        return withSuggestions({
          ...prev,
          settings: { ...prev.settings, dayEndMinutes: minutes, dayEndLabel: clockLabel(minutes) },
          pace: {
            ...prev.pace,
            minutesLeft,
            activeMinutesLeft: minutesLeft,
            slotsLeft: minutesLeft > 0 ? Math.ceil(minutesLeft / prev.settings.intervalMinutes) : 0,
            pastEnd: minutesLeft <= 0,
          },
        });
      });
      setEndDraft(null);
      return;
    }
    setDayEnd.mutate(minutes);
  };
  const doSetInterval = (minutes: number) => {
    if (isDemo) {
      setDemoData((prev) => {
        if (!prev) return prev;
        const slotsLeft =
          prev.pace.activeMinutesLeft > 0 ? Math.ceil(prev.pace.activeMinutesLeft / minutes) : 0;
        return withSuggestions({
          ...prev,
          settings: { ...prev.settings, intervalMinutes: minutes },
          intervalSuggestion:
            prev.intervalSuggestion && prev.intervalSuggestion.intervalMinutes === minutes
              ? null
              : prev.intervalSuggestion,
          intervalHistoryCount: prev.intervalHistoryCount + 1,
          pace: { ...prev.pace, slotsLeft },
        });
      });
      setIntervalDraft(null);
      return;
    }
    setIntervalM.mutate(minutes);
  };
  const doSetSnooze = (minutes: number) => {
    if (isDemo) {
      const until = new Date(Date.now() + minutes * 60000);
      const label = until.toLocaleString("en-US", {
        weekday: "short",
        hour: "numeric",
        minute: "2-digit",
        timeZone: "America/New_York",
      });
      setDemoData((prev) =>
        prev
          ? {
              ...prev,
              mute: {
                active: true,
                mode: "snooze",
                untilDate: prev.today,
                lastMutedDate: prev.today,
                untilTs: until.toISOString(),
                untilLabel: label,
                minutesLeft: minutes,
              },
            }
          : prev,
      );
      setSnoozeDraft(null);
      return;
    }
    setSnooze.mutate(minutes);
  };
  const doSetMute = (mode: "day" | "week") => {
    if (isDemo) {
      setDemoData((prev) =>
        prev
          ? {
              ...prev,
              mute: {
                active: true,
                mode,
                untilDate: addDaysISO(prev.today, mode === "day" ? 1 : 7),
                lastMutedDate: prev.today,
                untilTs: null,
                untilLabel: null,
                minutesLeft: 0,
              },
            }
          : prev,
      );
      return;
    }
    setMute.mutate(mode);
  };
  const doClearMute = () => {
    if (isDemo) {
      setDemoData((prev) =>
        prev
          ? {
              ...prev,
              mute: {
                active: false,
                mode: null,
                untilDate: null,
                lastMutedDate: null,
                untilTs: null,
                untilLabel: null,
                minutesLeft: 0,
              },
            }
          : prev,
      );
      return;
    }
    clearMute.mutate();
  };
  // Rest-day wrappers: in demo they recompute the sample dashboard's
  // rest-aware fields locally; otherwise they call the real actions
  // (setRestDay also day-mutes today's reminders server-side, and
  // clearRestDay undoes that mute).
  const doSetRestToday = () => {
    if (isDemo) {
      setDemoData((prev) => {
        if (!prev || prev.isTodayIndividualRest) return prev;
        const recalculated = demoRestRecalc({
          ...prev,
          restDates: [...prev.restDates, prev.today],
        });
        return {
          ...recalculated,
          mute: {
            active: true,
            mode: "day",
            untilDate: addDaysISO(prev.today, 1),
            lastMutedDate: prev.today,
            untilTs: null,
            untilLabel: null,
            minutesLeft: 0,
          },
        };
      });
      return;
    }
    setRestDayM.mutate(undefined);
  };
  const doClearRestToday = () => {
    if (isDemo) {
      setDemoData((prev) => {
        if (!prev) return prev;
        const recalculated = demoRestRecalc({
          ...prev,
          restDates: prev.restDates.filter((d) => d !== prev.today),
        });
        return {
          ...recalculated,
          mute: {
            active: false,
            mode: null,
            untilDate: null,
            lastMutedDate: null,
            untilTs: null,
            untilLabel: null,
            minutesLeft: 0,
          },
        };
      });
      return;
    }
    clearRestDayM.mutate(undefined);
  };
  const doSetWeeklyRestDay = (weekday: number | null) => {
    if (isDemo) {
      setDemoData((prev) =>
        prev
          ? demoRestRecalc({
              ...prev,
              weeklyRestWeekday: weekday,
              settings: { ...prev.settings, weeklyRestWeekday: weekday },
            })
          : prev,
      );
      return;
    }
    setWeeklyRestDayM.mutate(weekday);
  };

  // ----- Fast logging helpers -----
  const lastForSelected = selected
    ? data.recentByExercise[selected.slug]?.[0] ?? null
    : null;
  const suggestionForSelected = selected
    ? pace.suggestions.find((s) => s.slug === selected.slug) ?? null
    : null;
  const spawnBurst = (x: number, y: number, reps: number | null, kind: "hint" | "logged", label?: string) => {
    // Replace, never stack: remove any prior pill and cancel its timer
    // before showing the new one, so two pills (e.g. a "+N logged"
    // acknowledgement and a follow-up hint, or two cooldown hints a
    // second apart) can never overlap at the tap point.
    if (burstTimer.current) {
      window.clearTimeout(burstTimer.current);
      burstTimer.current = null;
    }
    burstId.current += 1;
    const id = burstId.current;
    setTapBursts([{ id, x, y, reps, kind, label }]);
    // Logged confirmations stay readable for 2.4s (was 1s — too fast to read);
    // hints stay for 2s so the instruction actually registers.
    burstTimer.current = window.setTimeout(() => {
      burstTimer.current = null;
      setTapBursts((prev) => prev.filter((b) => b.id !== id));
    }, kind === "logged" ? 2400 : 2000);
  };
  // Log missed sets: write each set as its OWN log entry in one tap, so
  // totals add up while every set still counts individually for max-set.
  // Uses the normal log path — deliberately NOT blocked by the quick-log
  // cooldown, since catching up on forgotten sets is a deliberate action.
  const logMissedSets = (repsList: number[]) => {
    if (!selected || repsList.length === 0) return;
    for (const reps of repsList) {
      doLogSet({ reps, exercise: selected.slug });
    }
    vibrate(18);
    setMissedFlash(
      `Logged ${repsList.length} separate sets: ${repsList.join(" + ")} ${lowerName(selected.name)} ✓`,
    );
    window.setTimeout(() => setMissedFlash(""), 3500);
  };
  const missedCustomList = missedCustom
    .split(",")
    .map((part) => parseInt(part.trim(), 10))
    .filter((n) => Number.isFinite(n) && n >= 1 && n <= 1000)
    .slice(0, 10);
  // Split one combined entry into two separate entries of (near-)halves,
  // keeping its original date, so max-set stops counting the combined rep.
  const doSplitEntry = (entry: Dashboard["recent"][number]) => {
    if (entry.reps < 2) return;
    const a = Math.floor(entry.reps / 2);
    const b = entry.reps - a;
    doDeleteLog(entry.id);
    // Silent: a split isn't a fresh log, so no undo toast (its Undo would
    // delete the halves without restoring the original entry).
    doLogSet({ reps: a, exercise: entry.exercise, logDate: entry.logDate, addedWeightLb: entry.addedWeightLb }, { silent: true });
    doLogSet({ reps: b, exercise: entry.exercise, logDate: entry.logDate, addedWeightLb: entry.addedWeightLb }, { silent: true });
  };
  // Undo action: delete exactly the entries the last log created.
  const undoLastLog = () => {
    if (!undoToast) return;
    for (const id of undoToast.ids) doDeleteLog(id);
    setUndoToast(null);
    if (toastDismissRef.current) window.clearTimeout(toastDismissRef.current);
  };
  const demoStepData = DEMO_STEPS[demoStep];
  // Tour caption placement: attached to the highlighted element — below it
  // when there's room, above it when there isn't, and as a bottom sheet
  // only when the element fills most of the screen (e.g. the log card).
  const captionStyle: CSSProperties = (() => {
    const base: CSSProperties = {
      width: "min(430px, calc(100vw - 24px))",
      left: 0,
      right: 0,
      marginLeft: "auto",
      marginRight: "auto",
    };
    if (!spotRect) return base; // unreachable: caption renders only with a rect
    // The caption is capped at 52vh (see its className), so placement math
    // uses that cap as its worst-case height.
    const cap = Math.round(spotRect.vh * 0.52);
    const belowTop = spotRect.top + spotRect.height + 14;
    if (belowTop + cap <= spotRect.vh) return { ...base, top: belowTop };
    if (spotRect.top - cap >= 0) return { ...base, bottom: spotRect.vh - spotRect.top + 14 };
    // The element fills most of the screen (e.g. the log card): pin the
    // caption over the element's own lower area, just above the tab bar,
    // so its buttons always stay reachable.
    return { ...base, bottom: "calc(env(safe-area-inset-bottom) + 5.25rem)" };
  })();
  // Recent-sets summary header: sets logged today across every exercise,
  // plus the single most recent entry.
  const setsTodayTotal = exercises.reduce((s, e) => s + e.todaySets, 0);
  const lastEntry = data.recent[0] ?? null;

  const cooldownActive = cooldownSecsLeft > 0;
  // Sequencing: while the "+N logged" tap-point pill is on screen, the
  // cooldown status stays plain text — the styled cooldown pill takes
  // over the SAME single node only once the acknowledgement has cleared,
  // so the two pills never occupy the screen at the same time.
  const ackPillVisible = tapBursts.some((b) => b.kind === "logged");
  const showCooldownPill = cooldownActive && !ackPillVisible;
  const logCurrentSlider = (gesture?: boolean) => {
    if (selected && slider > 0 && !logSet.isPending) {
      doLogSet({ reps: slider, exercise: selected.slug });
      // Only the quick gestures arm the cooldown — the LOG button, Enter
      // key and Copy last set stay deliberate and always available.
      if (gesture === true) setCooldownUntil(Date.now() + QUICK_LOG_COOLDOWN_MS);
    }
  };
  const clearHold = () => {
    if (holdTimer.current) { window.clearTimeout(holdTimer.current); holdTimer.current = null; }
    if (holdInterval.current) { window.clearInterval(holdInterval.current); holdInterval.current = null; }
    setHolding(null);
  };
  const startHold = (x: number, y: number) => {
    if (gestureMode !== "hold" && gestureMode !== "both") return;
    if (cooldownUntil > Date.now()) {
      // Cooldown feedback lives ONLY in the single in-flow cooldown pill
      // under the big number (its text ticks down in place). Never spawn
      // a tap-point pill for it — those stacked and garbled.
      vibrate(8);
      return;
    }
    if (!selected || slider <= 0 || logSet.isPending) return;
    clearHold();
    const started = Date.now();
    setHolding({ x, y, progress: 0 });
    vibrate(10);
    holdInterval.current = window.setInterval(() => {
      const p = Math.min(1, (Date.now() - started) / HOLD_MS);
      setHolding({ x, y, progress: p });
    }, 30);
    holdTimer.current = window.setTimeout(() => {
      holdFiredAt.current = Date.now();
      lastTapAt.current = 0;
      clearHold();
      vibrate([30, 50, 40]);
      spawnBurst(x, y, slider, "logged");
      setNumberPop(true);
      window.setTimeout(() => setNumberPop(false), 380);
      logCurrentSlider(true);
    }, HOLD_MS);
  };
  // Double-tap on the big number logs the slider amount instantly — with a
  // haptic thump and a burst right under the finger so it feels physical.
  // The first tap gets a small ring + "tap again" hint at the tap point.
  // Window is now 700ms (was 400ms) so a relaxed second tap still counts.
  const handleNumberTap = (e: ReactMouseEvent) => {
    // Gesture-owned surface: never let the OS turn a tap into a text
    // selection or the iOS copy/paste callout.
    e.preventDefault();
    // The press travelled (scroll/drag): its release click is not a tap.
    if (pointerMoved.current) {
      pointerMoved.current = false;
      lastTapAt.current = 0;
      return;
    }
    // A hold just fired and this click is its release — don't double-log.
    if (Date.now() - holdFiredAt.current < 900) return;
    if (cooldownUntil > Date.now()) {
      // Single cooldown pill under the number already shows the countdown
      // — do not spawn a tap-point pill here (see startHold).
      vibrate(8);
      return;
    }
    if (gestureMode === "off") {
      spawnBurst(e.clientX, e.clientY, null, "hint", "Use the dial's center");
      return;
    }
    if (gestureMode === "hold") {
      // Single taps in hold mode just remind — the hold itself logs.
      spawnBurst(e.clientX, e.clientY, null, "hint", "Press & hold to log");
      return;
    }
    const now = Date.now();
    if (now - lastTapAt.current < DOUBLE_TAP_WINDOW_MS) {
      lastTapAt.current = 0;
      if (selected && slider > 0 && !logSet.isPending) {
        vibrate([30, 50, 40]);
        spawnBurst(e.clientX, e.clientY, slider, "logged");
        setNumberPop(true);
        window.setTimeout(() => setNumberPop(false), 380);
      }
      logCurrentSlider(true);
    } else {
      lastTapAt.current = now;
      vibrate(12);
      spawnBurst(e.clientX, e.clientY, null, "hint", gestureMode === "both" ? "Tap again — or hold — to log" : "Tap again to log");
    }
  };
  // Double-click / double-tap anywhere on the log card that isn't a
  // control also logs — no need to hit the button precisely. Same burst +
  // haptic acknowledgement, at the exact spot that was tapped.
  const handleCardDoubleTap = (e: ReactMouseEvent) => {
    e.preventDefault();
    if (gestureMode === "off" || gestureMode === "hold") return;
    const el = e.target as HTMLElement;
    if (el.closest('button, input, select, textarea, a, form, label, [role="button"], [data-gear-gesture]')) return;
    if (cooldownUntil > Date.now()) {
      // Single cooldown pill under the number already shows the countdown
      // — do not spawn a tap-point pill here (see startHold).
      vibrate(8);
      return;
    }
    if (selected && slider > 0 && !logSet.isPending) {
      vibrate([30, 50, 40]);
      spawnBurst(e.clientX, e.clientY, slider, "logged");
    }
    logCurrentSlider(true);
  };

  return (
    <div
      className="min-h-screen bg-[var(--bg)] text-[var(--text)]"
      style={selected ? exerciseVars(selected) : undefined}
    >
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-2xl px-4 pb-32">
        {/* Date + countdown */}
        <div className="flex items-baseline justify-between pt-3">
          <p className="font-condensed text-lg font-semibold uppercase tracking-wide text-[var(--dim)]">
            {fmtDate(data.today)}
          </p>
          <p className="text-sm text-[var(--dim)]">
            <span className="font-semibold text-[var(--text)]">{data.daysLeft}</span>{" "}
            {data.daysLeft === 1 ? "day" : "days"} left · ends Dec 31
          </p>
        </div>

        {/* Demo mode entry — a sandboxed showcase on sample data */}
        {!isDemo && (
          <div className="mt-2">
            <button
              type="button"
              onClick={enterDemo}
              aria-label="Enter demo mode — preview all features with sample data"
              className={`w-full rounded-2xl border-2 border-dashed border-[var(--accent)] px-4 font-condensed font-bold uppercase tracking-wide text-[var(--accent)] transition-transform active:scale-[0.98] ${tab === "log" ? "py-1.5 text-sm" : "py-2 text-base"}`}
            >
              ▶ Demo mode — see every feature, zero fake logs
            </button>
            {tab !== "log" && (
              <p className="mt-1 text-center text-[11px] text-[var(--dim)]">Runs on sample data in a sandbox. Your real numbers are never touched.</p>
            )}
          </div>
        )}

        {/* Demo mode banner — the tour itself lives at the highlighted
            feature (spotlight + attached caption rendered at the end of
            the tree), not in a card up here. */}
        {isDemo && (
          <section aria-label="Demo mode" className="mt-3 rounded-3xl border-2 border-[var(--warn)] bg-[var(--surface)] p-4">
            <div className="flex items-center justify-between gap-3">
              <p className="rounded-full bg-[var(--warn)] px-3 py-1 font-condensed text-base font-bold uppercase tracking-wide text-white">
                Demo mode
              </p>
              <button
                type="button"
                onClick={exitDemo}
                aria-label="Exit demo mode and return to your real tracker"
                className="shrink-0 rounded-full bg-[var(--surface2)] px-4 py-1.5 font-semibold"
              >
                Exit demo
              </button>
            </div>
            <p className="mt-2 text-sm leading-relaxed">
              Sample data — demo day is Sat, Nov 28 (day 18, with 170 of 200 push-ups done). The tour
              highlights each feature where it actually lives; follow the lit-up element. Logs, snoozes,
              and targets in here never reach your real tracker.
            </p>
          </section>
        )}

        {/* Mute / snooze banner */}
        {data.mute.active && (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-[var(--surface)] px-4 py-3">
            <p className="text-sm">
              {data.mute.mode === "snooze" ? (
                <>
                  Snoozed until <span className="font-semibold">{muteUntilText}</span>
                  {data.mute.minutesLeft > 0 ? ` — ${durationLabel(data.mute.minutesLeft)} left. ` : ". "}
                  No reminder pings until then.
                </>
              ) : (
                <>
                  Reminders muted through <span className="font-semibold">{muteUntilText}</span>
                </>
              )}
            </p>
            <button
              type="button"
              onClick={() => doClearMute()}
              disabled={clearMute.isPending}
              className="shrink-0 rounded-full bg-[var(--accent)] px-4 py-1.5 font-semibold text-[var(--accent-text)] disabled:opacity-50"
            >
              Unmute
            </button>
          </div>
        )}

        {/* HERO: left today */}
        {tab === "today" && (
        <section aria-label="Left today" data-tour-target="ring" className="mt-5">
          <div className="relative">
            <Ring done={data.isRestToday ? 0 : data.todayDone} target={data.isRestToday ? 1 : data.todayTarget} />
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              {data.isRestToday ? (
                <>
                  <p className="font-condensed text-base font-semibold uppercase tracking-widest text-[var(--dim)]">
                    Today
                  </p>
                  <p className="font-condensed text-[64px] font-bold uppercase leading-none">Rest day</p>
                  <p className="mt-1 px-10 text-sm text-[var(--dim)]">
                    Target 0 — recovery is part of the plan
                    {data.todayDone > 0
                      ? ` · ${fmt(data.todayDone)} bonus done today`
                      : ""}
                  </p>
                </>
              ) : (
                <>
                  <p className="font-condensed text-base font-semibold uppercase tracking-widest text-[var(--dim)]">
                    {surplus > 0 ? "Banked today" : "Left today"}
                  </p>
                  <p className="font-condensed text-[92px] font-bold leading-none">
                    {surplus > 0 ? `+${fmt(surplus)}` : fmt(data.leftToday)}
                  </p>
                  <p className="mt-1 text-sm text-[var(--dim)]">
                    {surplus > 0
                      ? `${fmt(data.todayDone)} of ${fmt(data.todayTarget)} done — target smashed`
                      : `${fmt(data.todayDone)} of ${fmt(data.todayTarget)} done today`}
                  </p>
                </>
              )}
            </div>
          </div>
          {!data.isRestToday && (
            <p className="mt-1 text-center text-xs text-[var(--dim)]">
              Today's target is the year's remaining {fmt(data.leftYear)} spread over{" "}
              {data.remainingWorkDays} work days — flat average {fmt(data.flatDailyTarget)}/day over{" "}
              {data.remainingCalendarDays} calendar days.
            </p>
          )}
          {todayComplete && (
            <>
              <p className="mt-2 text-center font-condensed text-xl font-semibold uppercase tracking-wide text-[var(--accent)]">
                Today's {fmt(data.todayTarget)} crushed ✓
              </p>
              <div className="mt-2 text-center">
                <button
                  type="button"
                  aria-label="Replay the goal celebration"
                  onClick={() =>
                    setCelebration({ kind: data.totalDone >= data.goal ? "year" : "daily" })
                  }
                  className="rounded-full bg-[var(--surface)] px-5 py-2 font-condensed text-lg font-bold uppercase tracking-wide text-[var(--accent)] transition-transform duration-75 active:scale-95"
                >
                  🎉 Replay celebration
                </button>
              </div>
            </>
          )}
          {surplus > 0 && (
            <div className="mt-2 text-center">
              <p className="font-condensed text-lg font-semibold uppercase tracking-wide text-[var(--accent)]">
                {bankedLine}
              </p>
              {reliefLine && <p className="mt-0.5 text-xs text-[var(--dim)]">{reliefLine}</p>}
            </div>
          )}
        </section>
        )}

        {/* REST TODAY — one toggle: target drops to 0, today's reminders
            mute for the rest of the day, and the pace math spreads what's
            left over the remaining work days. Logging stays open — reps
            logged on a rest day are bonus and shrink the remaining pool. */}
        {tab === "today" && (
        <section aria-label="Rest day for today" className="mt-4 rounded-3xl bg-[var(--surface)] p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-condensed text-xl font-semibold uppercase tracking-wide">Rest day</h2>
              <p className="mt-0.5 text-sm text-[var(--dim)]">
                {data.isRestToday
                  ? data.isTodayWeeklyRest && !data.isTodayIndividualRest
                    ? `Today is your weekly rest day (${data.weeklyRestName ?? ""}). Target 0 — nothing to make up.`
                    : "Resting today. Target 0, reminders off for today — anything you log is bonus."
                  : "Take today off — target 0, reminders silenced, and the pace re-spreads over your remaining work days."}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={data.isTodayIndividualRest}
              aria-label={`Rest day for today — currently ${data.isTodayIndividualRest ? "on" : "off"}. ${data.isTodayIndividualRest ? "Tap to make today a normal work day again" : "Tap to make today a rest day"}`}
              disabled={setRestDayM.isPending || clearRestDayM.isPending}
              onClick={() => (data.isTodayIndividualRest ? doClearRestToday() : doSetRestToday())}
              className={`relative h-10 w-[72px] shrink-0 rounded-full transition-colors disabled:opacity-50 ${data.isTodayIndividualRest ? "bg-[var(--accent)]" : "bg-[var(--surface2)]"}`}
            >
              <span
                className={`absolute top-1 h-8 w-8 rounded-full bg-[var(--text)] shadow transition-all ${data.isTodayIndividualRest ? "left-[36px]" : "left-1"}`}
              />
            </button>
          </div>
          <p className="mt-2 text-xs text-[var(--dim)]">
            {data.isTodayIndividualRest ? "Rest today: ON" : "Rest today: OFF"}
            {data.weeklyRestName
              ? ` · Weekly rest day: ${data.weeklyRestName}s`
              : " · No weekly rest day set — pick one on the Reminders tab"}
            {" "}· Work-day target {fmt(data.workDayTarget)} · {data.remainingWorkDays} work days left
          </p>
          {(setRestDayM.isError || clearRestDayM.isError) && (
            <p className="mt-2 text-sm text-[var(--warn)]">That didn't save — try again.</p>
          )}
        </section>
        )}

        {/* CHECK-IN RHYTHM — the draggable interval control lives on
            Today, always visible: drag it out while working, tighten it
            later. Same control sits at the top of Reminders. */}
        {tab === "today" && (
          <CheckInRhythm
            data={data}
            draft={intervalDraft}
            setDraft={setIntervalDraft}
            onCommit={doSetInterval}
            saving={setIntervalM.isPending}
            error={setIntervalM.isError}
          />
        )}

        {/* PACE PLAN — the per-exercise suggestion list collapses behind a
            one-line summary (next suggested set + check-ins left); the ring
            and left-today above stay expanded. The stop-time slider moved
            to Reminder settings on the Reminders tab. */}
        {tab === "today" && (
        <section aria-label="Pace plan for the rest of today" data-tour-target="pace" className="mt-4 rounded-3xl bg-[var(--surface)] p-5">
          <h2 className="font-condensed text-xl font-semibold uppercase tracking-wide">
            This set, if you cruise to {data.settings.dayEndLabel}
          </h2>
          {data.isRestToday ? (
            <p className="mt-2 text-[var(--dim)]">
              Rest day — no per-set plan today. Recovery counts: the year's remaining{" "}
              {fmt(data.leftYear)} now spread over your {data.remainingWorkDays} remaining work days, so
              the next work day's target is {fmt(data.workDayTarget)}. Anything you log today anyway is
              bonus and brings that number down.
            </p>
          ) : allTargetsDone ? (
            <p className="mt-2 text-lg font-medium text-[var(--accent)]">
              Every daily target is done. Anything else today is bonus.
            </p>
          ) : pace.pastEnd ? (
            <p className="mt-2 text-[var(--dim)]">
              You're past today's stop time ({data.settings.dayEndLabel}), so there's no even pace to spread
              over — whatever's left is one final set, or move the stop time later in Reminder settings on
              the Reminders tab.
            </p>
          ) : pace.suggestions.length === 0 ? (
            <p className="mt-2 text-[var(--dim)]">
              No daily targets set yet. Give an exercise a daily target on the Exercises tab and this plan will
              spread what's left across the rest of today.
            </p>
          ) : (
            <>
              <button
                type="button"
                aria-label={`Pace plan details: next suggested set ${firstSuggestion ? `${fmt(firstSuggestion.perSet)} ${lowerName(firstSuggestion.name)}` : ""}, ${pace.slotsLeft} check-ins left until ${data.settings.dayEndLabel}. ${paceExpanded ? "Collapse the list" : "Expand the list"}`}
                aria-expanded={paceExpanded}
                onClick={() => setPaceExpanded((v) => !v)}
                className="mt-2 flex w-full items-center justify-between gap-3 rounded-2xl bg-[var(--surface2)] px-4 py-3 text-left"
              >
                <span className="text-sm">
                  Next set:{" "}
                  <span className="font-condensed text-2xl font-bold">
                    {firstSuggestion ? fmt(firstSuggestion.perSet) : 0}
                  </span>{" "}
                  {firstSuggestion ? lowerName(firstSuggestion.name) : ""} · {pace.slotsLeft}{" "}
                  check-in{pace.slotsLeft === 1 ? "" : "s"} left until {data.settings.dayEndLabel}
                </span>
                <Chevron open={paceExpanded} />
              </button>
              {paceExpanded && (
                <>
                  <ul className="mt-3 space-y-2">
                    {pace.suggestions.map((s) => {
                      const sEx = exercises.find((e) => e.slug === s.slug);
                      const sTheme = sEx ? exerciseTheme(sEx) : themeFromColor(EXERCISE_PALETTE[0]!.hex);
                      return (
                      <li
                        key={s.slug}
                        className="flex items-center justify-between gap-3 rounded-2xl bg-[var(--surface2)] px-4 py-3"
                        style={{ boxShadow: `inset 4px 0 0 0 ${sTheme.accent}` }}
                      >
                        <div>
                          <p className="flex items-center gap-2 font-condensed text-xl font-bold uppercase tracking-wide">
                            <span style={{ color: sTheme.accent }}>
                              <ExerciseIcon slug={s.slug} size={19} />
                            </span>
                            {s.name}
                          </p>
                          <p className="text-xs text-[var(--dim)]">
                            {fmt(s.leftToday)} left of {fmt(s.dailyTarget)} today
                          </p>
                          {s.leftToday > 0 &&
                            (() => {
                              // Exact breakdown of what's left into the
                              // remaining check-ins: as many even sets of
                              // perSet as fit, plus one smaller final set
                              // for the remainder. perSet is rounded up, so
                              // the plan usually finishes before the last
                              // check-in — never past zero (the old text
                              // assumed every other slot was a full set
                              // and the "final set" went negative).
                              const fullSets = Math.floor(s.leftToday / s.perSet);
                              const remainder = s.leftToday - fullSets * s.perSet;
                              if (pace.slotsLeft <= 1 || fullSets === 0) {
                                return (
                                  <p className="text-xs text-[var(--dim)]">All of it in the next set.</p>
                                );
                              }
                              if (remainder === 0) {
                                return (
                                  <p className="text-xs text-[var(--dim)]">
                                    {fullSets} sets of {fmt(s.perSet)} and you're done — every set the
                                    same.
                                  </p>
                                );
                              }
                              return (
                                <p className="text-xs text-[var(--dim)]">
                                  {fullSets} sets of {fmt(s.perSet)}, then a final set of{" "}
                                  {fmt(remainder)} — done in {fullSets + 1} sets, ahead of the last
                                  check-in.
                                </p>
                              );
                            })()}
                        </div>
                        <p className="text-right">
                          <span className="font-condensed text-5xl font-bold leading-none">{fmt(s.perSet)}</span>
                          <span className="block text-xs uppercase tracking-wide text-[var(--dim)]">per set</span>
                        </p>
                      </li>
                      );
                    })}
                  </ul>
                  <p className="mt-3 text-sm text-[var(--dim)]">
                    {pace.slotsLeft} check-in{pace.slotsLeft === 1 ? "" : "s"} left (every{" "}
                    {data.settings.intervalMinutes} min) · {durationLabel(pace.activeMinutesLeft)} of moving time
                    until {data.settings.dayEndLabel}
                    {data.mute.active && data.mute.mode === "snooze"
                      ? ` — already counting your snooze, so the pace assumes you start again at ${muteUntilText}`
                      : ""}
                    . Most sets use the number above; when the math doesn't divide evenly, the final set is
                    smaller, so you land on target — not over it.
                  </p>
                </>
              )}
            </>
          )}
        </section>
        )}

        {/* QUICK TIPS — matched to the user's own logged patterns by the
            server (fatigue drop-off, skipped days, missed goals, lots of
            small sets, going to failure). Each tip shows the evidence it
            was picked from, so it reads as coaching, not generic advice. */}
        {tab === "today" && data.tips.length > 0 && (
        <section aria-label="Quick tips for you" className="mt-4 rounded-3xl bg-[var(--surface)] p-5">
          <h2 className="font-condensed text-xl font-semibold uppercase tracking-wide">Quick tips for you</h2>
          <p className="mt-0.5 text-sm text-[var(--dim)]">Picked from your own sets and habits — here's what your numbers suggest right now.</p>
          <ul className="mt-3 space-y-3">
            {data.tips.map((tip) => (
              <li key={tip.id} className="rounded-2xl bg-[var(--surface2)] px-4 py-3">
                <p className="font-condensed text-lg font-bold leading-snug tracking-wide">💡 {tip.title}</p>
                <p className="mt-1 text-sm leading-relaxed">{tip.body}</p>
                <p className="mt-1.5 text-xs text-[var(--dim)]">Why this tip: {tip.evidence}</p>
              </li>
            ))}
          </ul>
        </section>
        )}

        {/* REWARDS — Muse referral + smoothie tip jar, at the very bottom
            of Today so it never competes with the ring, rhythm, or pace
            plan. Collapsed by default; the Log tab stays untouched. */}
        {tab === "today" && <RewardsPanel />}

        {/* SLIDER LOG — the opening screen: slide, tap the huge button.
            Shortcuts: double-tap the dial (or double-tap anywhere on
            this card) to log instantly, or Copy last set for one-tap repeat. */}
        {tab === "log" && (
        <section
          aria-label="Log a set"
          data-tour-target="log-card"
          className="gesture-card mt-3 rounded-3xl bg-[var(--surface)] p-4"
          style={
            selected
              ? { boxShadow: `inset 0 6px 0 0 ${exerciseTheme(selected).accent}` }
              : undefined
          }
          onDoubleClick={handleCardDoubleTap}
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-condensed text-xl font-semibold uppercase tracking-wide">Log a set</h2>
            <div className="flex items-center gap-2">
              {selected && (
                <p className="whitespace-nowrap text-xs text-[var(--dim)]">
                  {selected.todaySets} {selected.todaySets === 1 ? "set" : "sets"} · {fmt(selected.todayDone)} today
                </p>
              )}
              <button
                type="button"
                aria-label="Log card settings — quick-log gesture"
                aria-expanded={showLogSettings}
                onClick={() => setShowLogSettings((v) => !v)}
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-transform active:scale-90 ${showLogSettings ? "bg-[var(--accent)] text-[var(--accent-text)]" : "bg-[var(--surface2)] text-[var(--dim)]"}`}
              >
                <svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
                  <circle cx="12" cy="12" r="3.2" />
                  <path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1" />
                </svg>
              </button>
            </div>
          </div>
          {/* NOW-LOGGING banner: the selected exercise in its own
              color, with its own icon — the switch is unmistakable
              before a single rep is logged. */}
          {selected && (
            <div
              aria-live="polite"
              className="mt-3 flex items-center justify-between gap-3 rounded-2xl px-4 py-2.5"
              style={{
                background: exerciseTheme(selected).accent,
                color: exerciseTheme(selected).on,
              }}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <ExerciseIcon slug={selected.slug} size={26} />
                <span className="truncate font-condensed text-2xl font-bold uppercase leading-none tracking-wide">
                  {selected.name}
                </span>
              </span>
              <span className="shrink-0 text-[11px] font-bold uppercase tracking-widest opacity-80">
                Now logging
              </span>
            </div>
          )}
          {kidOnBack && (
            <p className="mt-3 rounded-xl bg-[var(--surface2)] px-3 py-2 text-sm" aria-live="polite">
              🧒 <span className="font-semibold">Kid on back: +{data.challengeWeightLb ?? 35} lb.</span>{" "}
              Sets you log now are marked weighted — full credit, extra bragging rights. Turn it off in Log settings (cog, top right).
            </p>
          )}
          {data.isRestToday && (
            <p className="mt-3 rounded-xl bg-[var(--surface2)] px-3 py-2 text-sm">
              <span className="font-semibold">Rest day — target 0.</span> Logging still works: anything
              you log today counts as bonus and lowers what's left in the year.
            </p>
          )}
          {/* Log controls: the rep dial in the center (turn it in a
              circle for ±1 per click, tap its big hub to log), a tall
              NOSE MODE button on the left with Copy last set beneath
              it, and the exercise list on the right for switching —
              the three columns mirror each other. Favorite is a
              compact star toggle above the dial. */}
          <GearDials
            exercises={switcherExercises}
            selectedSlug={selected?.slug ?? "pushups"}
            onSelectExercise={setSelectedSlug}
            favorites={favorites}
            onToggleFavorite={toggleFavorite}
            onAdd={() => setShowAdd((v) => !v)}
            addOpen={showAdd}
            reps={slider}
            onRepsChange={setSlider}
            suggestionReps={
              suggestionForSelected && suggestionForSelected.perSet > 0
                ? suggestionForSelected.perSet
                : null
            }
            onLog={() => logCurrentSlider()}
            logDisabled={slider <= 0 || logSet.isPending || !selected}
            savedFlash={savedFlash}
            lastReps={lastForSelected ? lastForSelected.reps : null}
            onCopyLast={() => {
              if (selected && lastForSelected) {
                doLogSet({
                  reps: lastForSelected.reps,
                  exercise: selected.slug,
                  addedWeightLb: lastForSelected.addedWeightLb,
                });
              }
            }}
            copyDisabled={!lastForSelected || logSet.isPending || !selected}
            selectedName={selected?.name ?? ""}
            onNoseMode={openNoseMode}
            onGestureDown={(x, y) => {
              pointerStart.current = { x, y };
              pointerMoved.current = false;
              startHold(x, y);
            }}
            onGestureMove={(x, y) => {
              const start = pointerStart.current;
              if (!start || pointerMoved.current) return;
              if (Math.hypot(x - start.x, y - start.y) > 8) {
                // The finger is travelling: this is a spin, not a tap or
                // a hold. Movement ALWAYS wins over press-and-hold —
                // cancel the hold the moment the press leaves a small
                // stationary radius (8px), and don't let this press
                // count as the first tap of a double-tap either. The
                // hold may only ever fire when the touch stays
                // essentially stationary for the full hold time.
                pointerMoved.current = true;
                lastTapAt.current = 0;
                clearHold();
              }
            }}
            onGestureUp={() => {
              pointerStart.current = null;
              clearHold();
            }}
            onGestureTap={handleNumberTap}
          />
          {/* THE cooldown status: one single element for the whole
              lockout, under the dial. React updates this same node's
              text in place each second — it is never unmounted/remounted
              per tick and nothing else renders cooldown text, so it can
              never stack. While idle it renders empty — the old
              instructional hint line that lived here was removed as
              repetitive; during the lockout this same node becomes
              the styled cooldown pill. */}
          <div className={`mt-2 text-center ${numberPop ? "number-pop" : ""}`}>
            <p
              {...(cooldownActive ? { "data-cooldown-pill": "true" } : {})}
              aria-live="polite"
              className={
                showCooldownPill
                  ? "cooldown-pill"
                  : "text-[11px] font-semibold uppercase tracking-widest text-[var(--dim)]"
              }
            >
              {cooldownActive
                ? `Quick-log ready in ${cooldownSecsLeft}s · dial center still works`
                : ""}
            </p>
            {holding && (
              <p
                className="mt-1 text-xs font-bold"
                style={selected ? { color: exerciseTheme(selected).accent } : undefined}
                aria-live="polite"
              >
                Keep holding… {Math.round(holding.progress * 100)}%
              </p>
            )}
          </div>
          {/* Undo — right where the set was logged: for ~6s after any
              log (dial hub, double-tap, hold, nose mode, missed-sets
              batch, copy-last) this bar sits directly under the dial
              with the exact entries that log created, so one tap on
              Undo removes precisely those. */}
          {undoToast && (
            <div
              role="status"
              className="mt-2 flex items-center justify-between gap-3 rounded-2xl border-2 bg-[var(--surface2)] px-4 py-2.5"
              style={selected ? { borderColor: exerciseTheme(selected).accent } : undefined}
            >
              <p className="font-semibold">{undoToast.label}</p>
              <button
                type="button"
                aria-label="Undo the last log"
                onClick={undoLastLog}
                style={
                  selected
                    ? { background: exerciseTheme(selected).accent, color: exerciseTheme(selected).on }
                    : undefined
                }
                className="shrink-0 rounded-full bg-[var(--accent)] px-5 py-2 font-bold text-[var(--accent-text)] transition-transform active:scale-95"
              >
                Undo
              </button>
            </div>
          )}
          {/* Log-card settings sheet — opened by the cog in the card
              header, closed by default so the card stays short. */}
          {showLogSettings && (
            <div className="mt-4 rounded-2xl border-2 border-[var(--border)] bg-[var(--surface2)] p-4" role="group" aria-label="Log card settings">
              <div className="flex items-center justify-between gap-3">
                <p className="font-condensed text-lg font-bold uppercase tracking-wide">Log settings</p>
                <button
                  type="button"
                  aria-label="Close log settings"
                  onClick={() => setShowLogSettings(false)}
                  className="rounded-full bg-[var(--surface)] px-4 py-1.5 text-sm font-bold"
                >
                  Done
                </button>
              </div>
              <p className="mt-2 font-condensed text-base font-bold uppercase tracking-wide">How do you want to quick-log?</p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">{GESTURE_OPTIONS.find((o) => o.id === gestureMode)?.hint} The “+N logged ✓” confirmation now stays on screen for over 2 seconds so you can actually read it, and the double-tap window is a relaxed 0.7 seconds. After a quick-log, the gestures pause for 10 seconds (the line under the dial shows the countdown) so a stray tap can't double-log — the dial's center tap and the missed-sets logger below stay live.</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {GESTURE_OPTIONS.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    aria-label={`Quick-log method: ${o.label}`}
                    aria-pressed={gestureMode === o.id}
                    onClick={() => setGestureMode(o.id)}
                    className={`rounded-xl px-3 py-2.5 text-sm font-bold transition-transform active:scale-95 ${gestureMode === o.id ? "bg-[var(--accent)] text-[var(--accent-text)]" : "bg-[var(--surface)] text-[var(--text)]"}`}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[11px] text-[var(--dim)]">Hold takes 0.65 seconds — long enough to be deliberate, short enough mid-set. Your choice saves automatically.</p>
              {/* Fun extra, deliberately tiny and tucked in here: kid on
                  your back. Flip it on, set their weight once, and sets
                  you log count as weighted — still full credit toward
                  your totals, just marked with the extra load. */}
              <div className="mt-4 border-t border-[var(--border)] pt-3">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold">🧒 Fun extra — kid on back</p>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={kidOnBack}
                    aria-label={`Kid on back — currently ${kidOnBack ? "on" : "off"}. When on, sets you log are marked with the kid weight below`}
                    onClick={() => setKidOnBack((v) => !v)}
                    className={`relative h-8 w-14 shrink-0 rounded-full transition-colors ${kidOnBack ? "bg-[var(--accent)]" : "bg-[var(--surface)]"}`}
                  >
                    <span className={`absolute top-1 h-6 w-6 rounded-full bg-[var(--text)] shadow transition-all ${kidOnBack ? "left-[26px]" : "left-1"}`} />
                  </button>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <label htmlFor="kid-weight" className="text-xs text-[var(--dim)]">Kid weight</label>
                  <input
                    id="kid-weight"
                    type="number"
                    {...FIELDS.setChallengeWeight.weightLb}
                    step={1}
                    value={kidWeightDraft ?? data.challengeWeightLb ?? 35}
                    onChange={(e) => setKidWeightDraft(Math.max(0, parseInt(e.target.value, 10) || 0))}
                    className="w-20 rounded-lg bg-[var(--surface)] px-2 py-1.5 text-center text-sm font-semibold text-[var(--text)]"
                  />
                  <span className="text-xs text-[var(--dim)]">lb</span>
                  {(kidWeightDraft !== null && kidWeightDraft >= 1 && kidWeightDraft <= 200 && kidWeightDraft !== (data.challengeWeightLb ?? 35)) && (
                    <button
                      type="button"
                      aria-label={`Save kid weight ${kidWeightDraft} pounds`}
                      disabled={setChallengeWeightM.isPending}
                      onClick={() => doSetChallengeWeight(kidWeightDraft)}
                      className="rounded-full bg-[var(--accent)] px-3 py-1.5 text-xs font-bold text-[var(--accent-text)] disabled:opacity-50"
                    >
                      Save
                    </button>
                  )}
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--dim)]">
                  {kidOnBack
                    ? `On — sets you log now are marked +${data.challengeWeightLb ?? 35} lb and still count fully toward your totals. Flip it off when they're down.`
                    : "Off. Turn it on when a kid climbs on for a set — those reps get a little +lb badge in Recent sets."}
                  {data.weightedSetsTotal > 0 ? ` So far: ${fmt(data.weightedRepsTotal)} weighted reps in ${data.weightedSetsTotal} ${data.weightedSetsTotal === 1 ? "set" : "sets"}.` : ""}
                </p>
                {setChallengeWeightM.isError && (
                  <p className="mt-1 text-xs text-[var(--warn)]">Kid weight didn't save — try again.</p>
                )}
              </div>
            </div>
          )}

          {showAdd && (
            <form
              className="mt-3 rounded-2xl bg-[var(--surface2)] p-4"
              onSubmit={(e) => {
                e.preventDefault();
                if (!newName.trim()) {
                  setNewNameError("Give the exercise a name first — anything you want to track.");
                  return;
                }
                setNewNameError("");
                doAddExercise({ name: newName, dailyTarget: newTarget });
              }}
            >
              <label htmlFor="new-exercise-name" className="font-condensed text-lg font-semibold uppercase tracking-wide">
                What are you tracking?
              </label>
              <input
                id="new-exercise-name"
                type="text"
                value={newName}
                onChange={(e) => {
                  setNewName(e.target.value);
                  if (e.target.value.trim()) setNewNameError("");
                }}
                placeholder="e.g. Lunges, Plank minutes, Pull-ups"
                {...FIELDS.addExercise.name}
                className="mt-2 w-full rounded-xl bg-[var(--surface)] px-3 py-2.5 text-[var(--text)]"
              />
              {newNameError && (
                <p className="mt-1.5 text-sm text-[var(--warn)]" role="alert">
                  {newNameError}
                </p>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <label htmlFor="new-exercise-target" className="text-sm text-[var(--dim)]">
                  Daily target (optional)
                </label>
                <input
                  id="new-exercise-target"
                  type="number"
                  {...FIELDS.addExercise.dailyTarget}
                  step={5}
                  value={newTarget}
                  onChange={(e) => setNewTarget(Math.max(0, parseInt(e.target.value, 10) || 0))}
                  className="w-20 rounded-xl bg-[var(--surface)] px-2 py-1.5 text-center font-semibold text-[var(--text)]"
                />
                <span className="text-xs text-[var(--dim)]">0 = just count it</span>
              </div>
              <button
                type="submit"
                aria-label={`Start tracking ${newName.trim() || "new exercise"}`}
                disabled={!newName.trim() || addExercise.isPending}
                className="mt-3 w-full rounded-2xl bg-[var(--accent)] py-3 font-condensed text-xl font-bold uppercase tracking-wide text-[var(--accent-text)] disabled:opacity-40"
              >
                Start tracking
              </button>
              {addExercise.isError && (
                <p className="mt-2 text-sm text-[var(--warn)]">That exercise didn't save — try again.</p>
              )}
              <p className="mt-2 text-xs text-[var(--dim)]">
                It gets its own spot in the exercise list on the right, its own card on the Exercises tab, the next
                color in the palette (changeable on its card), and — with a daily
                target — its own per-set number in the pace plan.
              </p>
            </form>
          )}

          {logSet.isError && (
            <p className="mt-2 text-sm text-[var(--warn)]">That set didn't save — try again.</p>
          )}
          {/* Log missed sets — catch up on forgotten sets as SEPARATE
              entries (never one combined entry, which would corrupt the
              max-set stat), in a single tap. Normal log path: the
              quick-log cooldown does not block this. */}
          <div className="mt-4 rounded-2xl bg-[var(--surface2)] p-4">
            <button
              type="button"
              aria-label={`Forgot to log some sets? Add missed sets as separate entries. ${missedExpanded ? "Collapse" : "Expand"}`}
              aria-expanded={missedExpanded}
              onClick={() => setMissedExpanded((v) => !v)}
              className="flex w-full items-center justify-between gap-3 text-left"
            >
              <span className="font-condensed text-lg font-bold uppercase tracking-wide">Forgot to log some sets?</span>
              <svg
                width={22}
                height={22}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.4}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
                className={`shrink-0 text-[var(--dim)] transition-transform duration-200 ${missedExpanded ? "rotate-180" : ""}`}
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>
            {missedExpanded && (
            <>
            <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
              Add them as separate sets — each one counts on its own for your max set, and the total still
              adds up. Works even during the quick-log cooldown.
            </p>
            <div className="mt-3 flex items-center gap-2">
              <span className="text-sm font-semibold">Sets:</span>
              <button
                type="button"
                aria-label="One fewer missed set"
                disabled={missedSets <= 1}
                onClick={() => setMissedSets((v) => Math.max(1, v - 1))}
                className="h-11 w-11 rounded-full bg-[var(--surface)] font-condensed text-2xl font-bold transition-transform active:scale-90 disabled:opacity-40"
              >
                −
              </button>
              <p className="min-w-14 text-center font-condensed text-3xl font-bold" aria-live="polite">
                ×{missedSets}
              </p>
              <button
                type="button"
                aria-label="One more missed set"
                disabled={missedSets >= 5}
                onClick={() => setMissedSets((v) => Math.min(5, v + 1))}
                className="h-11 w-11 rounded-full bg-[var(--surface)] font-condensed text-2xl font-bold transition-transform active:scale-90 disabled:opacity-40"
              >
                +
              </button>
              <button
                type="button"
                aria-label={`Log ${missedSets} missed sets of ${slider} ${selected ? lowerName(selected.name) : "reps"} each`}
                disabled={!selected || slider <= 0 || logSet.isPending}
                onClick={() => logMissedSets(Array.from({ length: missedSets }, () => slider))}
                style={
                  selected
                    ? { background: exerciseTheme(selected).accent, color: exerciseTheme(selected).on }
                    : undefined
                }
                className="min-h-11 flex-1 rounded-2xl bg-[var(--accent)] px-3 py-2.5 font-condensed text-lg font-bold uppercase tracking-wide text-[var(--accent-text)] transition-transform active:scale-[0.97] disabled:opacity-40"
              >
                Log {missedSets} sets of {slider}
              </button>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <label htmlFor="missed-custom" className="sr-only">
                Uneven sets, comma-separated reps, like 15, 12
              </label>
              <input
                id="missed-custom"
                type="text"
                inputMode="numeric"
                value={missedCustom}
                onChange={(e) => setMissedCustom(e.target.value)}
                placeholder="Uneven? Type reps like 15, 12"
                className="min-w-0 flex-1 rounded-xl bg-[var(--surface)] px-3 py-2.5 text-[var(--text)]"
              />
              <button
                type="button"
                aria-label={`Log uneven missed sets: ${missedCustomList.join(", ") || "none entered"}`}
                disabled={!selected || missedCustomList.length === 0 || logSet.isPending}
                onClick={() => {
                  logMissedSets(missedCustomList);
                  setMissedCustom("");
                }}
                className="min-h-11 shrink-0 rounded-2xl bg-[var(--surface)] px-4 py-2.5 font-condensed text-lg font-bold uppercase tracking-wide transition-transform active:scale-[0.97] disabled:opacity-40"
              >
                Log these
              </button>
            </div>
            {missedFlash && (
              <p
                className="mt-2 text-sm font-semibold"
                style={selected ? { color: exerciseTheme(selected).accent } : undefined}
                aria-live="polite"
              >
                {missedFlash}
              </p>
            )}
            {logSet.isError && (
              <p className="mt-2 text-sm text-[var(--warn)]">A missed set didn't save — check Recent sets and try again.</p>
            )}
            </>
            )}
          </div>
          <p className="mt-3 text-center text-xs leading-relaxed text-[var(--dim)]">
            Double-tap or hold the dial to log without the button — your gesture choice is in Log settings (cog, top right).
          </p>
        </section>
        )}

        {/* ALL OTHER EXERCISES */}
        {tab === "exercises" && (
        <section aria-label="Your other exercises" data-tour-target="exercises" className="mt-4 rounded-3xl bg-[var(--surface)] p-5">
          <h2 className="font-condensed text-xl font-semibold uppercase tracking-wide">Everything else you're tracking</h2>
          <p className="mt-1 text-sm text-[var(--dim)]">
            Today, all-time, and best set for each — tap a card to open its recent sets and daily target.
            Give one a daily target and it joins the pace plan on the Today tab.
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {otherExercises.map((ex) => {
              const exOpen = expandedExercises.includes(ex.slug);
              const exTheme = exerciseTheme(ex);
              return (
              <div
                key={ex.slug}
                className="rounded-2xl bg-[var(--surface2)] p-4"
                style={{ boxShadow: `inset 0 5px 0 0 ${exTheme.accent}` }}
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    aria-label={`${ex.name} details — ${fmt(ex.todayDone)} today, ${fmt(ex.totalDone)} all-time, max set ${ex.maxSet.reps > 0 ? fmt(ex.maxSet.reps) : "none yet"}. ${exOpen ? "Collapse" : "Expand"}`}
                    aria-expanded={exOpen}
                    onClick={() => toggleExerciseExpanded(ex.slug)}
                    className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span style={{ color: exTheme.accent }} className="shrink-0">
                        <ExerciseIcon slug={ex.slug} size={24} />
                      </span>
                      <h3 className="truncate font-condensed text-2xl font-bold uppercase tracking-wide">{ex.name}</h3>
                    </span>
                    <Chevron open={exOpen} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Log ${ex.name}`}
                    onClick={() => { setSelectedSlug(ex.slug); setTab("log"); window.scrollTo({ top: 0 }); }}
                    style={{ background: exTheme.accent, color: exTheme.on }}
                    className="shrink-0 rounded-full px-3 py-1 text-sm font-semibold"
                  >
                    Log
                  </button>
                </div>
                {ex.isCustom && <p className="text-xs text-[var(--dim)]">Custom exercise</p>}
                <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <div>
                    <p className="font-condensed text-3xl font-bold">{fmt(ex.todayDone)}</p>
                    <p className="text-[10px] uppercase tracking-wide text-[var(--dim)]">Today</p>
                  </div>
                  <div>
                    <p className="font-condensed text-3xl font-bold">{fmt(ex.totalDone)}</p>
                    <p className="text-[10px] uppercase tracking-wide text-[var(--dim)]">All-time</p>
                  </div>
                  <div>
                    <p className="font-condensed text-3xl font-bold">{ex.maxSet.reps > 0 ? fmt(ex.maxSet.reps) : "—"}</p>
                    <p className="text-[10px] uppercase tracking-wide text-[var(--dim)]">Max set{ex.maxSet.date ? ` · ${fmtShort(ex.maxSet.date)}` : ""}</p>
                  </div>
                </div>
                <p className="mt-2 text-xs text-[var(--dim)]">{ex.todaySets} {ex.todaySets === 1 ? "set" : "sets"} today</p>
                <ExerciseColorPicker exercise={ex} onPick={doSetExerciseColor} />
                {exOpen && (
                <>
                <TargetEditor exercise={ex} onSave={(slug, t) => doSetTarget({ exercise: slug, dailyTarget: t })} saving={setTarget.isPending} />
                {ex.recent.length === 0 ? (
                  <p className="mt-3 text-sm text-[var(--dim)]">No {lowerName(ex.name)} logged yet. Use the dial on the Log tab to log your first set.</p>
                ) : (
                  <ul className="mt-3 divide-y divide-[var(--border)]">
                    {ex.recent.slice(0, 5).map((r) => (
                      <li key={r.id} className="flex items-center justify-between py-2">
                        <div>
                          <p className="font-medium">{r.reps} {lowerName(ex.name)}{r.addedWeightLb ? <span className="ml-1 rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ background: exTheme.accent, color: exTheme.on }}>🧒 +{r.addedWeightLb} lb</span> : null}</p>
                          <p className="text-xs text-[var(--dim)]">{fmtDate(r.logDate)} · {new Date(r.createdAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" })}</p>
                        </div>
                        <button
                          type="button"
                          aria-label={`Delete entry: ${r.reps} ${lowerName(ex.name)} on ${r.logDate}`}
                          disabled={deleteLog.isPending}
                          onClick={() => doDeleteLog(r.id)}
                          className="rounded-full px-3 py-1.5 text-sm text-[var(--warn)] disabled:opacity-50"
                        >
                          Delete
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {ex.isCustom && (
                  <div className="mt-3 border-t border-[var(--border)] pt-3">
                    {confirmRemove === ex.slug ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="flex-1 text-sm text-[var(--warn)]">Remove {ex.name} and its logged sets?</p>
                        <button
                          type="button"
                          aria-label={`Confirm remove ${ex.name}`}
                          disabled={removeExercise.isPending}
                          onClick={() => doRemoveExercise(ex.slug)}
                          className="rounded-full bg-[var(--warn)] px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
                        >
                          Remove
                        </button>
                        <button
                          type="button"
                          aria-label={`Cancel removing ${ex.name}`}
                          onClick={() => setConfirmRemove(null)}
                          className="rounded-full bg-[var(--surface)] px-3 py-1.5 text-sm font-semibold"
                        >
                          Keep
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Remove custom exercise ${ex.name}`}
                        onClick={() => setConfirmRemove(ex.slug)}
                        className="text-sm text-[var(--warn)]"
                      >
                        Remove this exercise
                      </button>
                    )}
                  </div>
                )}
                </>
                )}
              </div>
              );
            })}
          </div>
          {pushupsEx && (
            <div
              className="mt-4 rounded-2xl bg-[var(--surface2)] p-4"
              style={{ boxShadow: `inset 0 5px 0 0 ${exerciseTheme(pushupsEx).accent}` }}
            >
              <h3 className="flex items-center gap-2 font-condensed text-2xl font-bold uppercase tracking-wide">
                <span style={{ color: exerciseTheme(pushupsEx).accent }}>
                  <ExerciseIcon slug={pushupsEx.slug} size={24} />
                </span>
                Push-ups daily target
              </h3>
              <p className="text-sm text-[var(--dim)]">Your reference target for a full day (default 200). The ring on Today follows the rest-aware pace — what's left in the year spread over your remaining work days.</p>
              <TargetEditor exercise={pushupsEx} onSave={(slug, t) => doSetTarget({ exercise: slug, dailyTarget: t })} saving={setTarget.isPending} />
              <ExerciseColorPicker exercise={pushupsEx} onPick={doSetExerciseColor} />
            </div>
          )}
        </section>
        )}

        {/* YEAR progress + pace */}
        {tab === "progress" && (
        <section aria-label="Year progress" className="mt-4 rounded-3xl bg-[var(--surface)] p-5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-condensed text-xl font-semibold uppercase tracking-wide">Left in the year</h2>
            <p className="font-condensed text-xl font-semibold text-[var(--dim)]">{data.percent}%</p>
          </div>
          <p className="mt-1 font-condensed text-6xl font-bold leading-none">
            {fmt(data.leftYear)}
            <span className="ml-2 text-2xl font-semibold text-[var(--dim)]">of {fmt(data.goal)}</span>
          </p>
          <div
            className="mt-4 h-4 overflow-hidden rounded-full bg-[var(--surface2)]"
            role="progressbar"
            aria-valuenow={data.percent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Year goal progress"
          >
            <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${data.percent}%` }} />
          </div>
          <div className="mt-4 grid grid-cols-3 gap-3 text-center">
            <div>
              <p className="font-condensed text-3xl font-bold">{fmt(data.totalDone)}</p>
              <p className="text-xs uppercase tracking-wide text-[var(--dim)]">Done total</p>
            </div>
            <div>
              <p className="font-condensed text-3xl font-bold">{fmt(data.workDayTarget)}</p>
              <p className="text-xs uppercase tracking-wide text-[var(--dim)]">Target / work day</p>
            </div>
            <div>
              <p className="font-condensed text-3xl font-bold">{data.daysLeft}</p>
              <p className="text-xs uppercase tracking-wide text-[var(--dim)]">Days left</p>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-3 text-center">
            <div>
              <p className="font-condensed text-2xl font-bold">{fmt(data.flatDailyTarget)}</p>
              <p className="text-xs uppercase tracking-wide text-[var(--dim)]">Flat average / day</p>
            </div>
            <div>
              <p className="font-condensed text-2xl font-bold">{data.remainingWorkDays}</p>
              <p className="text-xs uppercase tracking-wide text-[var(--dim)]">Work days left</p>
            </div>
            <div>
              <p className="font-condensed text-2xl font-bold">{fmt(data.todayTarget)}</p>
              <p className="text-xs uppercase tracking-wide text-[var(--dim)]">Today's target</p>
            </div>
          </div>
          <div
            className={`mt-5 rounded-2xl px-4 py-3 text-center font-condensed text-2xl font-bold uppercase tracking-wide ${
              data.delta >= 0 ? "bg-[var(--accent)] text-[var(--accent-text)]" : "text-[var(--warn)]"
            }`}
            style={data.delta < 0 ? { background: "color-mix(in srgb, var(--warn) 16%, transparent)" } : undefined}
          >
            {data.delta > 0 && <>▲ Ahead by {fmt(data.delta)}</>}
            {data.delta < 0 && <>▼ Behind by {fmt(Math.abs(data.delta))}</>}
            {data.delta === 0 && <>● Right on pace</>}
          </div>
          <p className="mt-2 text-center text-sm text-[var(--dim)]">
            Rest-aware pace: {fmt(data.workDayTarget)}/work day over {data.totalWorkDays} work days
            {data.weeklyRestName ? ` (${data.weeklyRestName}s off)` : ""} — it expects{" "}
            {fmt(data.expectedByToday)} by end of today. Flat average is {fmt(data.flatDailyTarget)}/day
            over {data.remainingCalendarDays} calendar days · Day {data.daysElapsed} of {data.daysTotal}
            {data.isRestToday ? " · Today is a rest day — target 0, no ground lost" : ""}
          </p>
          {data.weightedSetsTotal > 0 && (
            <p className="mt-2 text-center text-xs text-[var(--dim)]">
              🧒 Weighted (kid on back): {fmt(data.weightedRepsTotal)} reps in {data.weightedSetsTotal}{" "}
              {data.weightedSetsTotal === 1 ? "set" : "sets"} · {fmt(data.weightedRepsToday)} reps today ·{" "}
              {fmt(data.totalLoadLb)} lb of extra load lifted all-time
            </p>
          )}
        </section>
        )}

        {/* Streak + max set strip */}
        {tab === "today" && (
        <section aria-label="Streak and max set" className="mt-4 grid grid-cols-2 gap-2">
          <div className="rounded-2xl bg-[var(--surface)] p-4">
            <p className="font-condensed text-4xl font-bold">
              {data.streak} {data.streak === 1 ? "day" : "days"}
            </p>
            <p className="mt-1 text-xs uppercase tracking-wide text-[var(--dim)]">
              Logging streak — days in a row with at least one set logged
            </p>
          </div>
          <div className="rounded-2xl bg-[var(--surface)] p-4">
            <p className="font-condensed text-4xl font-bold">{data.maxSet.reps > 0 ? fmt(data.maxSet.reps) : "—"}</p>
            <p className="mt-1 text-xs uppercase tracking-wide text-[var(--dim)]">
              Max set — most in one unbroken set
              {data.maxSet.date ? ` · set ${fmtShort(data.maxSet.date)}` : ""}
            </p>
          </div>
        </section>
        )}

        {/* SHAKE IT UP */}
        {tab === "log" && (
        <section aria-label="Shake it up" className="mt-4 rounded-3xl bg-[var(--surface)] p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-condensed text-xl font-semibold uppercase tracking-wide">Shake it up</h2>
            <button
              type="button"
              onClick={newChallenge}
              className="rounded-full bg-[var(--accent)] px-5 py-2 font-condensed text-lg font-bold uppercase tracking-wide text-[var(--accent-text)]"
            >
              {challenge ? "Another one" : "Random challenge"}
            </button>
          </div>
          {challenge ? (
            <div className="mt-3">
              <p className="text-lg font-medium">{challenge.text}</p>
              {challenge.reps ? (
                <button
                  type="button"
                  aria-label={`Log challenge set of ${challenge.reps} push-ups`}
                  disabled={logSet.isPending}
                  onClick={() => challenge.reps && doLogSet({ reps: challenge.reps, exercise: "pushups" })}
                  className="mt-3 rounded-full bg-[var(--surface2)] px-5 py-2 font-semibold disabled:opacity-50"
                >
                  Done it — log {challenge.reps}
                </button>
              ) : (
                <p className="mt-2 text-sm text-[var(--dim)]">When you've done it, log the count with the slider above.</p>
              )}
            </div>
          ) : (
            <p className="mt-2 text-[var(--dim)]">Bored of straight sets of 10? Pull a random bonus set or variation.</p>
          )}
        </section>
        )}

        {/* CHARTS — one swipeable carousel card: daily totals, max set,
            weekly. One chart at a time, dots underneath, instead of a
            vertical stack of three charts. */}
        {tab === "progress" && (
        <section aria-label="Charts" data-tour-target="charts" className="mt-4 rounded-3xl bg-[var(--surface)] p-5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-condensed text-xl font-semibold uppercase tracking-wide">
              {chartSlides[chartIndex]?.label ?? "Charts"}
            </h2>
            <p className="text-xs text-[var(--dim)]">Swipe for more charts</p>
          </div>
          <div
            ref={chartScrollRef}
            className="chart-carousel mt-4 flex snap-x snap-mandatory overflow-x-auto"
            role="group"
            aria-label="Charts carousel — swipe sideways to switch charts"
            onScroll={(e) => {
              const el = e.currentTarget;
              if (el.clientWidth > 0) {
                const idx = Math.max(0, Math.min(chartSlides.length - 1, Math.round(el.scrollLeft / el.clientWidth)));
                if (idx !== chartIndex) setChartIndex(idx);
              }
            }}
          >
            <div className="w-full min-w-full shrink-0 snap-center" aria-hidden={chartIndex !== 0}>
              {last14.length === 0 ? (
                <p className="text-[var(--dim)]">Nothing yet — today's first set starts the chart.</p>
              ) : (
                <>
                  <BarChart
                    days={last14}
                    value={(d) => d.total}
                    max={maxDaily}
                    highlightLast
                    label="Push-up totals per day, most recent days"
                  />
                  <p className="mt-2 text-xs text-[var(--dim)]">
                    Bright bar is today. Bars scale against your {fmt(data.dailyTarget)}/day target.
                  </p>
                </>
              )}
            </div>
            <div className="w-full min-w-full shrink-0 snap-center" aria-hidden={chartIndex !== 1}>
              {maxSetDays.length === 0 ? (
                <p className="text-[var(--dim)]">
                  No sets logged yet. Every set you log with the slider is one unbroken set — your biggest
                  becomes the record to beat.
                </p>
              ) : (
                <>
                  <BarChart
                    days={maxSetDays}
                    value={(d) => d.maxSet}
                    max={Math.max(1, data.maxSet.reps)}
                    highlightLast
                    label="Best single-set count per day"
                  />
                  <p className="mt-2 text-xs text-[var(--dim)]">
                    Each bar is your biggest single set that day. Current record: {fmt(data.maxSet.reps)}
                    {data.maxSet.date ? ` on ${fmtDate(data.maxSet.date)}` : ""}.
                  </p>
                </>
              )}
            </div>
            <div className="w-full min-w-full shrink-0 snap-center" aria-hidden={chartIndex !== 2}>
              {weeks.length === 0 ? (
                <p className="text-[var(--dim)]">No full days yet.</p>
              ) : (
                <>
                  <BarChart
                    days={weeklyRows}
                    value={(d) => d.total}
                    max={maxWeekly}
                    highlightLast
                    label="Push-up totals per week"
                  />
                  <p className="mt-2 text-xs text-[var(--dim)]">
                    Each bar is one week's total push-ups, starting {firstWeekDate ? fmtShort(firstWeekDate) : ""}.
                    Bright bar is this week so far.
                  </p>
                </>
              )}
            </div>
          </div>
          <div className="mt-3 flex items-center justify-center gap-2" role="group" aria-label="Choose chart">
            {chartSlides.map((s, i) => (
              <button
                key={s.id}
                type="button"
                aria-label={`Show ${s.label} chart`}
                aria-current={chartIndex === i ? "true" : undefined}
                onClick={() => goToChart(i)}
                className="flex h-9 w-9 items-center justify-center rounded-full"
              >
                <span
                  className={`block rounded-full transition-all ${chartIndex === i ? "h-2.5 w-6 bg-[var(--accent)]" : "h-2.5 w-2.5 bg-[var(--border)]"}`}
                />
              </button>
            ))}
          </div>
        </section>
        )}

        {/* RECENT DAYS — a swipeable row of day chips (date + total);
            tapping one opens that day's detail underneath. */}
        {tab === "progress" && recentDays.length > 0 && (
        <section aria-label="Recent days" className="mt-4 rounded-3xl bg-[var(--surface)] p-5">
          <h2 className="font-condensed text-xl font-semibold uppercase tracking-wide">Recent days</h2>
          <div className="chip-row mt-3 flex gap-2 pb-1" role="group" aria-label="Pick a day — swipe sideways for more">
            {recentDays.map((d) => {
              const isActive = activeDay?.date === d.date;
              return (
                <button
                  key={d.date}
                  type="button"
                  aria-label={`${fmtDate(d.date)}: ${fmt(d.total)} push-ups. ${isActive ? "Showing details" : "Show details"}`}
                  aria-pressed={isActive}
                  onClick={() => setSelectedDay(d.date)}
                  className={`shrink-0 rounded-2xl px-3.5 py-2.5 text-center transition-transform active:scale-95 ${isActive ? "bg-[var(--accent)] text-[var(--accent-text)]" : "bg-[var(--surface2)] text-[var(--text)]"}`}
                >
                  <span className="block font-condensed text-lg font-bold leading-none">{fmtShort(d.date)}</span>
                  <span className={`mt-1 block text-xs font-semibold ${isActive ? "" : "text-[var(--dim)]"}`}>
                    {fmt(d.total)} reps{d.isRest ? " · rest" : ""}
                  </span>
                </button>
              );
            })}
          </div>
          {activeDay && (
            <div className="mt-3 rounded-2xl bg-[var(--surface2)] px-4 py-3" aria-live="polite">
              <p className="font-condensed text-xl font-bold uppercase tracking-wide">{fmtDate(activeDay.date)}</p>
              <p className="mt-1 text-sm text-[var(--dim)]">
                {fmt(activeDay.total)} push-ups · {activeDay.sets} {activeDay.sets === 1 ? "set" : "sets"} ·
                max set {activeDay.maxSet > 0 ? fmt(activeDay.maxSet) : "—"} ·{" "}
                {activeDay.isRest
                  ? `rest day — target 0${activeDay.total > 0 ? ", all of it bonus" : ""}`
                  : activeDay.total >= data.dailyTarget
                    ? `target hit ✓ (+${fmt(activeDay.total - data.dailyTarget)})`
                    : `${fmt(data.dailyTarget - activeDay.total)} short of the ${fmt(data.dailyTarget)} target`}
              </p>
            </div>
          )}
        </section>
        )}

        {/* WEEKLY ANALYTICS + YOU VS PAST YOU — collapsed by default under
            the ahead/behind summary; the details are a once-a-day read. */}
        {tab === "progress" && (
        <section aria-label="Weekly analytics and you versus past you" className="mt-4 rounded-3xl bg-[var(--surface)] p-5">
          <button
            type="button"
            aria-label={`Weekly analytics and you versus past you: ${hasPrev7 ? `last 7 days ${fmt(last7)}, ${pastDelta >= 0 ? "up" : "down"} ${fmt(Math.abs(pastDelta))} versus the 7 days before` : `${fmt(last7)} in your first 7 days`}. ${pastYouExpanded ? "Collapse details" : "Expand details"}`}
            aria-expanded={pastYouExpanded}
            onClick={() => setPastYouExpanded((v) => !v)}
            className="flex w-full items-center justify-between gap-3 text-left"
          >
            <span>
              <span className="font-condensed text-xl font-semibold uppercase tracking-wide">Weekly analytics · You vs past you</span>
              <span className="mt-0.5 block text-sm normal-case tracking-normal text-[var(--dim)]">
                {hasPrev7 ? (
                  <>
                    Last 7 days{" "}
                    <span className={`font-bold ${pastDelta >= 0 ? "text-[var(--accent)]" : "text-[var(--warn)]"}`}>
                      {pastDelta >= 0 ? `▲ ${fmt(pastDelta)}` : `▼ ${fmt(Math.abs(pastDelta))}`}
                    </span>{" "}
                    vs the week before ({fmt(last7)} vs {fmt(prev7)})
                  </>
                ) : (
                  <>{fmt(last7)} in your first 7 days — the comparison starts after day 7</>
                )}
              </span>
            </span>
            <Chevron open={pastYouExpanded} />
          </button>
          {pastYouExpanded && (
          <>
          <h3 className="mt-5 font-condensed text-lg font-semibold uppercase tracking-wide">Weekly totals</h3>
          {weeks.length === 0 ? (
            <p className="mt-1 text-[var(--dim)]">No full days yet.</p>
          ) : (
            <ul className="mt-2 divide-y divide-[var(--border)]">
              {weeks.map((w, i) => {
                const prev = weeks[i - 1];
                const diff = prev ? w.total - prev.total : null;
                return (
                  <li key={w.label} className="flex items-center justify-between py-2">
                    <div>
                      <p className="font-medium">{w.label}</p>
                      <p className="text-xs text-[var(--dim)]">
                        {w.range}
                        {i === weeks.length - 1 ? " · so far" : ""}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-condensed text-2xl font-bold">{fmt(w.total)}</p>
                      {diff !== null && (
                        <p className={`text-xs font-semibold ${diff >= 0 ? "text-[var(--accent)]" : "text-[var(--warn)]"}`}>
                          {diff >= 0 ? `▲ ${fmt(diff)}` : `▼ ${fmt(Math.abs(diff))}`} vs last week
                        </p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {thisWeek && (
            <>
              <h3 className="mt-6 font-condensed text-lg font-semibold uppercase tracking-wide">This week so far</h3>
              <div className="mt-2 grid grid-cols-3 gap-3 text-center">
                <div>
                  <p className="font-condensed text-3xl font-bold">{fmt(thisWeek.total)}</p>
                  <p className="text-xs uppercase tracking-wide text-[var(--dim)]">Total</p>
                </div>
                <div>
                  <p className="font-condensed text-3xl font-bold">{thisWeekActive}</p>
                  <p className="text-xs uppercase tracking-wide text-[var(--dim)]">Active days</p>
                </div>
                <div>
                  <p className="font-condensed text-3xl font-bold">{fmt(thisWeekBest)}</p>
                  <p className="text-xs uppercase tracking-wide text-[var(--dim)]">Best day</p>
                </div>
              </div>
            </>
          )}

          <h3 className="mt-6 font-condensed text-lg font-semibold uppercase tracking-wide">You vs past you</h3>
          {hasPrev7 ? (
            <div className="mt-2 flex items-center justify-between gap-3">
              <div>
                <p className="font-condensed text-3xl font-bold">{fmt(last7)}</p>
                <p className="text-xs uppercase tracking-wide text-[var(--dim)]">Last 7 days</p>
              </div>
              <p className={`font-condensed text-2xl font-bold ${pastDelta >= 0 ? "text-[var(--accent)]" : "text-[var(--warn)]"}`}>
                {pastDelta >= 0 ? `▲ ${fmt(pastDelta)}` : `▼ ${fmt(Math.abs(pastDelta))}`}
              </p>
              <div className="text-right">
                <p className="font-condensed text-3xl font-bold">{fmt(prev7)}</p>
                <p className="text-xs uppercase tracking-wide text-[var(--dim)]">7 days before that</p>
              </div>
            </div>
          ) : (
            <p className="mt-1 text-[var(--dim)]">
              {fmt(last7)} in your first 7 days. Once you're past day 7, this compares you against your previous
              week.
            </p>
          )}
          </>
          )}
        </section>
        )}

        {/* BADGES — one horizontal scrolling chip strip, not a grid. */}
        {tab === "progress" && (
        <section aria-label="Badges" data-tour-target="badges" className="mt-4 rounded-3xl bg-[var(--surface)] p-5">
          <div className="flex items-baseline justify-between">
            <h2 className="font-condensed text-xl font-semibold uppercase tracking-wide">Badges</h2>
            <p className="text-sm text-[var(--dim)]">{earnedCount} of {badges.length} earned</p>
          </div>
          <div className="chip-row mt-3 flex gap-2 pb-1" role="group" aria-label="Badges — swipe sideways for more">
            {badges.map((b) => (
              <div
                key={b.id}
                className={`w-40 shrink-0 rounded-2xl p-3 ${b.earnedDate ? "bg-[var(--surface2)]" : "opacity-55"}`}
                style={b.earnedDate ? { outline: "2px solid var(--accent)" } : { outline: "1px solid var(--border)" }}
              >
                <p className="font-condensed text-lg font-bold uppercase leading-tight tracking-wide">
                  {b.earnedDate ? "★ " : ""}{b.name}
                </p>
                <p className="mt-0.5 text-xs leading-snug text-[var(--dim)]">{b.desc}</p>
                <p className={`mt-1 text-xs font-semibold ${b.earnedDate ? "text-[var(--accent)]" : "text-[var(--dim)]"}`}>
                  {b.earnedDate ? `Earned ${fmtDate(b.earnedDate)}` : "Not yet"}
                </p>
              </div>
            ))}
          </div>
        </section>
        )}

        {/* CHECK-IN RHYTHM on Reminders too — same draggable control as
            Today, at the very top so frequency is the first thing here. */}
        {tab === "reminders" && (
          <CheckInRhythm
            data={data}
            draft={intervalDraft}
            setDraft={setIntervalDraft}
            onCommit={doSetInterval}
            saving={setIntervalM.isPending}
            error={setIntervalM.isError}
          />
        )}

        {/* REMINDERS: snooze slider + mutes */}
        {tab === "reminders" && (
        <section aria-label="Reminder snooze and mute controls" data-tour-target="reminders" className="mt-4 rounded-3xl bg-[var(--surface)] p-5">
          <h2 className="font-condensed text-xl font-semibold uppercase tracking-wide">Reminders — snooze &amp; mute</h2>
          {/* Weekly rest day — one recurring day off, built into the pace
              math for every future week. Default is None until the user
              picks; the pace spreads the year's reps over work days only. */}
          <div className="mt-4 rounded-2xl border-2 border-[var(--accent)] bg-[var(--surface2)] p-4">
            <p className="font-condensed text-lg font-bold uppercase tracking-wide">Weekly rest day</p>
            <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
              One day off every week, built into the plan. Pick a day and the year's remaining reps
              spread over the other days — a planned rest day never shows as falling behind, and
              reminders stay quiet that day. Not sure yet? Leave it on None and use the Rest day
              toggle on the Today tab whenever you need one.
            </p>
            <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Weekly rest day — none, or one weekday">
              {([
                { label: "None", value: null },
                { label: "Mon", value: 1 },
                { label: "Tue", value: 2 },
                { label: "Wed", value: 3 },
                { label: "Thu", value: 4 },
                { label: "Fri", value: 5 },
                { label: "Sat", value: 6 },
                { label: "Sun", value: 0 },
              ] as { label: string; value: number | null }[]).map((opt) => {
                const isSel = data.weeklyRestWeekday === opt.value;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    aria-label={opt.value === null ? "No weekly rest day" : `Weekly rest day: ${WEEKDAY_NAMES[opt.value] ?? opt.label}`}
                    aria-pressed={isSel}
                    disabled={setWeeklyRestDayM.isPending}
                    onClick={() => doSetWeeklyRestDay(opt.value)}
                    className={`min-w-14 rounded-full px-4 py-2.5 font-condensed text-lg font-bold uppercase tracking-wide transition-transform active:scale-95 disabled:opacity-50 ${isSel ? "bg-[var(--accent)] text-[var(--accent-text)]" : "bg-[var(--surface)] text-[var(--text)]"}`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-[var(--dim)]" aria-live="polite">
              {data.weeklyRestName
                ? `Every ${data.weeklyRestName} is a rest day through Dec 31 — ${data.remainingWorkDays} work days left, target ${fmt(data.workDayTarget)}/work day (flat average ${fmt(data.flatDailyTarget)}/day).`
                : `No weekly rest day yet — pace is the flat ${fmt(data.flatDailyTarget)}/day over ${data.remainingCalendarDays} calendar days.`}
            </p>
            {setWeeklyRestDayM.isError && (
              <p className="mt-2 text-sm text-[var(--warn)]">Weekly rest day didn't save — try again.</p>
            )}
          </div>
          {data.mute.active && (
            <div className="mt-2">
              <p className="text-[var(--dim)]">
                {data.mute.mode === "snooze" ? (
                  <>
                    Snoozed until{" "}
                    <span className="font-semibold text-[var(--text)]">{muteUntilText}</span>
                    {data.mute.minutesLeft > 0 ? ` (${durationLabel(data.mute.minutesLeft)} left)` : ""}. The
                    every-20-minutes pings stay off until then, and the pace plan on the Today tab already counts
                    the lost time.
                  </>
                ) : (
                  <>
                    Muted through{" "}
                    <span className="font-semibold text-[var(--text)]">{muteUntilText}</span>. The
                    every-20-minutes pings stay off until then.
                  </>
                )}
              </p>
              <button
                type="button"
                onClick={() => doClearMute()}
                disabled={clearMute.isPending}
                className="mt-3 rounded-full bg-[var(--accent)] px-5 py-2 font-semibold text-[var(--accent-text)] disabled:opacity-50"
              >
                Unmute now
              </button>
            </div>
          )}
              <div className="mt-4">
                <div className="flex items-baseline justify-between gap-3">
                  <label htmlFor="snooze-slider" className="font-condensed text-lg font-semibold uppercase tracking-wide">
                    Snooze for
                  </label>
                  <p className="font-condensed text-3xl font-bold" aria-live="polite">
                    {durationLabel(snoozeMinutes)}
                  </p>
                </div>
                <p className="mt-1 text-sm text-[var(--dim)]">
                  {data.mute.active
                    ? `Replaces the current pause — pings off until about ${snoozeEndPreview}.`
                    : `Pings off until about ${snoozeEndPreview}.`}
                </p>
                <input
                  id="snooze-slider"
                  type="range"
                  min={15}
                  max={720}
                  step={15}
                  value={snoozeMinutes}
                  onChange={(e) => setSnoozeDraft(parseInt(e.target.value, 10) || 15)}
                  aria-label="Snooze length, from 15 minutes to 12 hours"
                  className="mt-2 w-full"
                  style={{ accentColor: "var(--accent)", height: "36px" }}
                />
                <div className="flex justify-between text-xs text-[var(--dim)]">
                  <span>15 min</span><span>2 hrs</span><span>6 hrs</span><span>12 hrs</span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {[30, 60, 120, 240].map((m) => (
                    <button
                      key={m}
                      type="button"
                      aria-label={`Set snooze length to ${durationLabel(m)}`}
                      aria-pressed={snoozeMinutes === m}
                      onClick={() => setSnoozeDraft(m)}
                      className={`rounded-full px-4 py-2 text-sm font-semibold ${snoozeMinutes === m ? "bg-[var(--accent)] text-[var(--accent-text)]" : "bg-[var(--surface2)]"}`}
                    >
                      {m === 120 ? "2 hrs · nap" : durationLabel(m)}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  aria-label={
                    data.mute.active
                      ? `Replace current snooze with ${durationLabel(snoozeMinutes)} from now`
                      : `Snooze reminders for ${durationLabel(snoozeMinutes)}`
                  }
                  disabled={setSnooze.isPending}
                  onClick={() => doSetSnooze(snoozeMinutes)}
                  className="mt-3 w-full rounded-2xl bg-[var(--accent)] py-3 font-condensed text-xl font-bold uppercase tracking-wide text-[var(--accent-text)] disabled:opacity-50"
                >
                  {data.mute.active
                    ? `Replace snooze — ${durationLabel(snoozeMinutes)} from now`
                    : `Snooze for ${durationLabel(snoozeMinutes)}`}
                </button>
                {setSnooze.isError && <p className="mt-2 text-sm text-[var(--warn)]">Snooze didn't save — try again.</p>}
                <p className="mt-2 text-xs text-[var(--dim)]">
                  Any length you like — slide it, tap Snooze, and the pings stop for exactly that long. Need
                  longer than 12 hours? Use the day or week mute below.
                </p>
              </div>
              <div className="mt-5 flex flex-col gap-2 border-t border-[var(--border)] pt-4 sm:flex-row">
                <button
                  type="button"
                  onClick={() => doSetMute("day")}
                  disabled={setMute.isPending}
                  className="flex-1 rounded-2xl bg-[var(--surface2)] px-4 py-3 font-semibold disabled:opacity-50"
                >
                  Mute for the rest of the day
                </button>
                <button
                  type="button"
                  onClick={() => doSetMute("week")}
                  disabled={setMute.isPending}
                  className="flex-1 rounded-2xl bg-[var(--surface2)] px-4 py-3 font-semibold disabled:opacity-50"
                >
                  Mute for a week (vacation)
                </button>
              </div>
          {setMute.isError && <p className="mt-2 text-sm text-[var(--warn)]">Mute didn't save — try again.</p>}
          {clearMute.isError && <p className="mt-2 text-sm text-[var(--warn)]">Unmute didn't save — try again.</p>}

          {/* Reminder settings — stop time only now; the check-in rhythm
              got its own always-visible draggable card at the top of
              this tab (and on Today), so frequency is never buried. */}
          <div className="mt-5 border-t border-[var(--border)] pt-4">
            <button
              type="button"
              aria-label={`Reminder settings: stop time ${data.settings.dayEndLabel}. ${reminderSettingsExpanded ? "Collapse settings" : "Expand settings"}`}
              aria-expanded={reminderSettingsExpanded}
              onClick={() => setReminderSettingsExpanded((v) => !v)}
              className="flex w-full items-center justify-between gap-3 text-left"
            >
              <span>
                <span className="font-condensed text-lg font-semibold uppercase tracking-wide">Reminder settings</span>
                <span className="mt-0.5 block text-sm normal-case tracking-normal text-[var(--dim)]">
                  Stop time {data.settings.dayEndLabel} · rhythm is the Check-in rhythm card above
                </span>
              </span>
              <Chevron open={reminderSettingsExpanded} />
            </button>
            {reminderSettingsExpanded && (
              <div className="mt-4">
                <div className="flex items-baseline justify-between gap-3">
                  <label htmlFor="day-end-slider" className="font-condensed text-lg font-semibold uppercase tracking-wide">
                    Stop time today
                  </label>
                  <p className="font-condensed text-2xl font-bold" aria-live="polite">
                    {clockLabel(endMinutes)}
                  </p>
                </div>
                <input
                  id="day-end-slider"
                  type="range"
                  {...FIELDS.setDayEnd.dayEndMinutes}
                  step={15}
                  value={endMinutes}
                  onChange={(e) => setEndDraft(parseInt(e.target.value, 10) || 1500)}
                  aria-label="Stop time for today, default 1 AM, can extend past midnight"
                  className="mt-2 w-full"
                  style={{ accentColor: "var(--accent)", height: "36px" }}
                />
                <div className="flex justify-between text-xs text-[var(--dim)]">
                  <span>12 PM</span><span>6 PM</span><span>10 PM</span><span>2 AM</span>
                </div>
                <button
                  type="button"
                  aria-label={`Save stop time ${clockLabel(endMinutes)}`}
                  disabled={setDayEnd.isPending || endMinutes === data.settings.dayEndMinutes}
                  onClick={() => doSetDayEnd(endMinutes)}
                  className="mt-3 w-full rounded-2xl bg-[var(--accent)] py-3 font-condensed text-xl font-bold uppercase tracking-wide text-[var(--accent-text)] disabled:opacity-40"
                >
                  {endMinutes === data.settings.dayEndMinutes
                    ? `Stop time is ${data.settings.dayEndLabel}`
                    : `Move stop time to ${clockLabel(endMinutes)}`}
                </button>
                {setDayEnd.isError && <p className="mt-2 text-sm text-[var(--warn)]">Stop time didn't save — try again.</p>}
                <p className="mt-2 text-xs text-[var(--dim)]">
                  Default is 1:00 AM every day. Change it on the fly — running late tonight, slide it later
                  and the per-set numbers in the pace plan drop right away. Tomorrow starts back at 1:00 AM:
                  an extension only applies to the day you set it. How often check-ins ping is the
                  Check-in rhythm card at the top of this tab.
                </p>
              </div>
            )}
          </div>
        </section>
        )}

        {/* Recent sets — collapsed by default behind a summary header so
            the Log page stays short; the expanded list scrolls inside a
            height cap instead of growing the page. */}
        {tab === "log" && (
        <section aria-label="Recent sets" className="mt-4 rounded-3xl bg-[var(--surface)] p-5">
          {data.recent.length === 0 ? (
            <>
              <h2 className="font-condensed text-xl font-semibold uppercase tracking-wide">Recent sets</h2>
              <p className="mt-3 text-[var(--dim)]">
                Nothing logged yet. Slide to your count above and tap the big Log button.
              </p>
            </>
          ) : (
            <>
              <button
                type="button"
                aria-label={`Recent sets — ${setsTodayTotal} ${setsTodayTotal === 1 ? "set" : "sets"} today${lastEntry ? `, last set ${lastEntry.reps} ${lowerName(lastEntry.exerciseName)}` : ""}. ${recentExpanded ? "Collapse the list" : "Expand the list"}`}
                aria-expanded={recentExpanded}
                onClick={() => setRecentExpanded((v) => !v)}
                className="flex w-full items-center justify-between gap-3 text-left"
              >
                <span>
                  <span className="font-condensed text-xl font-semibold uppercase tracking-wide">Recent sets</span>
                  <span className="mt-0.5 block text-sm normal-case tracking-normal text-[var(--dim)]">
                    {setsTodayTotal} {setsTodayTotal === 1 ? "set" : "sets"} today
                    {lastEntry ? ` · last set ${lastEntry.reps} ${lowerName(lastEntry.exerciseName)}` : ""}
                  </span>
                </span>
                <svg
                  width={22}
                  height={22}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2.4}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden
                  className={`shrink-0 text-[var(--dim)] transition-transform duration-200 ${recentExpanded ? "rotate-180" : ""}`}
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>
              {recentExpanded && (
            <ul className="mt-3 max-h-80 divide-y divide-[var(--border)] overflow-y-auto pr-1">
              {data.recent.map((r) => (
                <li key={r.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="font-medium">
                      {r.reps} {lowerName(r.exerciseName)}{" "}
                      {(() => {
                        const rEx = exercises.find((e) => e.slug === r.exercise);
                        const rTheme = rEx
                          ? exerciseTheme(rEx)
                          : exerciseTheme({ slug: r.exercise });
                        return (
                          <span
                            className="ml-1 rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide"
                            style={{ background: rTheme.accent, color: rTheme.on }}
                          >
                            {r.exerciseName}
                          </span>
                        );
                      })()}
                      {r.addedWeightLb ? (
                        <span className="ml-1 rounded-full bg-[var(--accent)] px-2 py-0.5 text-[11px] font-bold text-[var(--accent-text)]">🧒 +{r.addedWeightLb} lb</span>
                      ) : null}
                    </p>
                    <p className="text-xs text-[var(--dim)]">
                      {fmtDate(r.logDate)} ·{" "}
                      {new Date(r.createdAt).toLocaleTimeString("en-US", {
                        hour: "numeric",
                        minute: "2-digit",
                        timeZone: "America/New_York",
                      })}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center">
                    {r.reps >= 2 && (
                      <button
                        type="button"
                        aria-label={`Split entry: ${r.reps} ${lowerName(r.exerciseName)} on ${r.logDate} into ${Math.floor(r.reps / 2)} and ${r.reps - Math.floor(r.reps / 2)}`}
                        disabled={deleteLog.isPending || logSet.isPending}
                        onClick={() => doSplitEntry(r)}
                        className="rounded-full px-3 py-1.5 text-sm font-semibold text-[var(--accent)] disabled:opacity-50"
                      >
                        Split
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={`Delete entry: ${r.reps} ${lowerName(r.exerciseName)} on ${r.logDate}`}
                      disabled={deleteLog.isPending}
                      onClick={() => doDeleteLog(r.id)}
                      className="rounded-full px-3 py-1.5 text-sm text-[var(--warn)] disabled:opacity-50"
                    >
                      Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
              )}
            </>
          )}
        </section>
        )}
      </main>

      {/* TOUR SPOTLIGHT + CAPTION — the ring sits on the actual element the
          step describes (its rect is tracked every frame), and the caption
          is attached right next to it with the step controls. This is the
          whole tour mechanism: no floating bottom alerts. */}
      {isDemo && demoStepData && spotRect && (
        <>
          <div
            aria-hidden
            className="tour-spotlight pointer-events-none fixed z-[55]"
            style={{
              top: spotRect.top - 6,
              left: spotRect.left - 6,
              width: spotRect.width + 12,
              height: spotRect.height + 12,
            }}
          />
          <div
            role="dialog"
            aria-label={`Demo tour, step ${demoStep + 1} of ${DEMO_STEPS.length}: ${demoStepData.title}`}
            className="tour-caption fixed z-[56] max-h-[52vh] overflow-y-auto rounded-3xl border-2 border-[var(--warn)] bg-[var(--surface)] p-4 shadow-2xl"
            style={captionStyle}
          >
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--dim)]">
              Step {demoStep + 1} of {DEMO_STEPS.length} · look at the highlighted feature
            </p>
            <p className="mt-1 font-condensed text-xl font-bold uppercase leading-tight tracking-wide">
              {demoStepData.title}
            </p>
            <p className="mt-1 text-sm leading-relaxed">{demoStepData.body}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                aria-label="Previous demo step"
                disabled={demoStep === 0}
                onClick={() => {
                  setDemoAuto(false);
                  setDemoStep((s) => Math.max(0, s - 1));
                }}
                className="rounded-full bg-[var(--surface2)] px-4 py-2 text-sm font-semibold disabled:opacity-40"
              >
                ← Back
              </button>
              {demoStep < DEMO_STEPS.length - 1 ? (
                <button
                  type="button"
                  aria-label="Next demo step"
                  onClick={() => {
                    setDemoAuto(false);
                    setDemoStep((s) => Math.min(DEMO_STEPS.length - 1, s + 1));
                  }}
                  className="rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[var(--accent-text)]"
                >
                  Next →
                </button>
              ) : (
                <button
                  type="button"
                  aria-label="Finish the demo and return to your real tracker"
                  onClick={exitDemo}
                  className="rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[var(--accent-text)]"
                >
                  Done — back to my tracker
                </button>
              )}
              <button
                type="button"
                aria-label={demoAuto ? "Pause the auto-play showcase" : "Play the demo showcase automatically"}
                aria-pressed={demoAuto}
                onClick={() => setDemoAuto((v) => !v)}
                className={`rounded-full px-4 py-2 text-sm font-semibold ${demoAuto ? "bg-[var(--warn)] text-white" : "bg-[var(--surface2)]"}`}
              >
                {demoAuto ? "⏸ Pause auto-play" : "▶ Auto-play showcase"}
              </button>
            </div>
          </div>
        </>
      )}

      {/* Tap-point bursts: rendered at the exact fixed coordinates of the
          tap, so a double-tap log is acknowledged right under the finger. */}
      {tapBursts.map((b) => (
        <div
          key={b.id}
          aria-hidden
          className="pointer-events-none fixed z-[70]"
          style={{ left: b.x, top: b.y }}
        >
          <span className={b.kind === "logged" ? "tap-burst-ring tap-burst-ring-logged" : "tap-burst-ring"} />
          {b.kind === "logged" && b.reps !== null && (
            <span className="tap-burst-label">{b.label ?? `+${b.reps} logged ✓`}</span>
          )}
          {b.kind === "hint" && <span className="tap-burst-hint">{b.label ?? "Tap again to log"}</span>}
        </div>
      ))}

      {/* Hold-to-log progress — a filling ring at the finger while holding */}
      {holding && (
        <div aria-hidden className="pointer-events-none fixed z-[75]" style={{ left: holding.x, top: holding.y }}>
          <div className="hold-indicator" style={{ background: `conic-gradient(var(--ex-accent, var(--accent)) ${Math.round(holding.progress * 360)}deg, var(--border) 0deg)` }}>
            <div className="hold-indicator-inner">Hold<br />{Math.round(holding.progress * 100)}%</div>
          </div>
          <span className="tap-burst-hint" style={{ top: -78 }}>Keep holding to log…</span>
        </div>
      )}

      {/* GOAL CELEBRATION — confetti + a smoothie with a flexed arm, because
          push-ups are the work and the smoothie is the reward. */}
      {celebration && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 px-4"
          role="dialog"
          aria-modal="true"
          aria-label={
            celebration.kind === "year" ? "Celebration: 10,000 push-ups complete" : "Celebration: daily goal complete"
          }
        >
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
            {confetti.map((p) => (
              <span
                key={p.id}
                className="confetti-piece"
                style={{
                  left: `${p.left}%`,
                  background: p.color,
                  animationDelay: `${p.delay}s`,
                  animationDuration: `${p.duration}s`,
                }}
              />
            ))}
          </div>
          <div className="celebration-pop relative w-full max-w-sm rounded-3xl bg-[var(--surface)] p-6 text-center shadow-2xl">
            <svg
              width="118"
              height="138"
              viewBox="0 0 120 140"
              className="mx-auto block"
              role="img"
              aria-label="A smiling smoothie cup flexing one arm"
            >
              {/* flexed arm */}
              <path
                d="M90 88 Q110 86 108 68 Q107 56 97 57"
                fill="none"
                stroke="#e8b08a"
                strokeWidth="10"
                strokeLinecap="round"
              />
              <circle cx="97" cy="55" r="8" fill="#e8b08a" />
              {/* straw */}
              <rect x="66" y="4" width="10" height="46" rx="5" transform="rotate(16 71 27)" fill="#ff6b35" />
              {/* berry on the lid */}
              <circle cx="36" cy="42" r="8" fill="#ff5d8f" />
              <path d="M36 34 Q40 28 46 30 Q42 36 36 34Z" fill="#6d9c00" />
              {/* lid */}
              <ellipse cx="60" cy="52" rx="35" ry="7" fill="var(--surface2)" stroke="var(--border)" strokeWidth="2" />
              {/* cup of smoothie */}
              <path
                d="M27 57 L37 127 Q38 136 47 136 L73 136 Q82 136 83 127 L93 57 Z"
                fill="#a3e635"
                stroke="var(--border)"
                strokeWidth="2"
              />
              <path d="M33 76 L88 76 L86 92 L35 92 Z" fill="#84cc16" opacity="0.55" />
              {/* face */}
              <circle cx="50" cy="106" r="3.5" fill="#121417" />
              <circle cx="70" cy="106" r="3.5" fill="#121417" />
              <path d="M52 116 Q60 122 68 116" fill="none" stroke="#121417" strokeWidth="3" strokeLinecap="round" />
            </svg>
            <p className="mt-3 font-condensed text-5xl font-bold uppercase leading-none tracking-wide">
              {celebration.kind === "year" ? "10,000. Done." : "Goal crushed!"}
            </p>
            <p className="mt-3 text-base leading-relaxed">
              {celebration.kind === "year" ? (
                <>
                  The whole challenge — all {fmt(data.goal)} push-ups — finished. Flex first, then smoothie.
                  In that order.
                </>
              ) : (
                <>
                  That's {fmt(data.todayDone)} push-ups today — target hit, zero left. Official recovery
                  protocol: one smoothie. The $3 one. You've earned it.
                </>
              )}
            </p>
            <p className="mt-2 text-sm text-[var(--dim)]">
              {fmt(data.todayDone)} today · {fmt(data.totalDone)} of {fmt(data.goal)} total
            </p>
            <button
              type="button"
              aria-label="Close celebration and get back to it"
              onClick={() => setCelebration(null)}
              className="mt-5 w-full rounded-2xl bg-[var(--accent)] py-3.5 font-condensed text-2xl font-bold uppercase tracking-wide text-[var(--accent-text)] transition-transform duration-75 active:scale-[0.97]"
            >
              Back to it
            </button>
            {celebration.kind === "daily" && (
              <button
                type="button"
                aria-label="Close celebration and see today's ring"
                onClick={() => {
                  setCelebration(null);
                  setTab("today");
                  window.scrollTo({ top: 0 });
                }}
                className="mt-2 w-full rounded-2xl bg-[var(--surface2)] py-2.5 font-condensed text-lg font-bold uppercase tracking-wide transition-transform duration-75 active:scale-[0.97]"
              >
                See today's ring
              </button>
            )}
          </div>
        </div>
      )}

      {/* Floating Home button — always on top, bottom right, above the tab
          bar, so home (Today) is one big tap away from every tab. */}
      <button
        type="button"
        aria-label="Go home — Today tab"
        aria-current={tab === "today" ? "page" : undefined}
        onClick={() => {
          setTab("today");
          window.scrollTo({ top: 0 });
        }}
        className={`fixed bottom-[calc(env(safe-area-inset-bottom)+5.75rem)] right-4 z-40 flex h-16 w-16 flex-col items-center justify-center gap-0.5 rounded-full bg-[var(--accent)] text-[var(--accent-text)] shadow-[0_10px_28px_rgba(0,0,0,0.5)] ring-2 ring-[var(--bg)] transition-transform active:scale-95 ${tab === "today" ? "opacity-90" : ""}`}
      >
        <svg
          width={26}
          height={26}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.4}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="M3 10.5 12 3l9 7.5" />
          <path d="M5 9.5V21h14V9.5" />
          <path d="M9.5 21v-6h5v6" />
        </svg>
        <span className="text-[11px] font-bold leading-none">Home</span>
      </button>

      {/* NOSE MODE — full-screen tap pad for the selected exercise.
          Logs through doLogSet, the same path as the dial, so undo,
          celebrations, and weighted-set handling all apply. */}
      {/* Fall back to the defaults if the settings query has not
          landed (or failed): gating the overlay on query data made
          tapping "Nose" silently do nothing, which reads as a crash. */}
      {noseOpen && selected && (
        <NoseModeOverlay
          exerciseName={selected.name}
          accent={exerciseTheme(selected).accent}
          on={exerciseTheme(selected).on}
          settings={noseSettingsQ.data ?? DEFAULT_NOSE_MODE}
          onSettingsChange={(patch) => setNoseSettingsM.mutate(patch)}
          onLog={(reps) => doLogSet({ reps, exercise: selected.slug })}
          onClose={() => setNoseOpen(false)}
          onOpenSafety={() => {
            setSafetyFromOverlay(true);
            setSafetyOpen(true);
          }}
        />
      )}

      {/* NOSE SAFETY — gates the pad when the ack is missing/stale
          (see openNoseMode), or reviews on demand from the pad. */}
      {safetyOpen && selected && (
        <NoseSafetyModal
          accent={exerciseTheme(selected).accent}
          on={exerciseTheme(selected).on}
          onAck={ackSafety}
          onClose={() => setSafetyOpen(false)}
        />
      )}

      {/* Bottom tab bar */}
      <nav
        aria-label="Tracker sections"
        className="fixed inset-x-0 bottom-0 z-20 border-t border-[var(--border)] bg-[var(--surface)] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="mx-auto grid w-full max-w-2xl grid-cols-5">
          {TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                aria-label={`${t.label} tab`}
                aria-current={active ? "page" : undefined}
                onClick={() => {
                  setTab(t.id);
                  window.scrollTo({ top: 0 });
                }}
                className={`relative flex flex-col items-center gap-0.5 py-2.5 ${active ? "text-[var(--accent)]" : "text-[var(--dim)]"}`}
              >
                <span className="relative">
                  <TabIcon tab={t.id} />
                  {t.id === "reminders" && data.mute.active && (
                    <span className="absolute -right-1.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-[var(--warn)]" aria-hidden />
                  )}
                </span>
                <span className={`text-[11px] ${active ? "font-bold" : "font-semibold"}`}>{t.label}</span>
                {t.id === "reminders" && data.mute.active && (
                  <span className="sr-only">Reminders are currently paused</span>
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
