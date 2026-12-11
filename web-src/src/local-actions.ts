// Local action engine for the standalone Ten Thousand Things app.
//
// This is a port of the Muse space's server actions
// (~/workspace/ts-spaces/push-up-tracker/server/src/actions.ts) with the
// SQLite/Drizzle database replaced by a localStorage-backed store, so the
// exact same UI (client/src/App.tsx from the space) runs inside the
// Capacitor WebView with no server and no Hatch action bridge. All of the
// dashboard math — rest-aware pace targets, streaks, pace suggestions,
// interval learning, pattern tips — is the server's logic, line for line
// where the data layer allows.
//
// Deliberate differences from the server version:
// - Counts are the phone's own. The external sync actions (syncPull /
//   syncPush / syncNow / setSyncConfig) are inert: pull/push report
//   { skipped: true } and setSyncConfig is a no-op, because v1 ships with
//   no sync store. Log rows still carry externalId fields (always null)
//   so the data shapes match.
// - State lives under one localStorage key ("ttt-app-state-v1") as JSON.
//   Dates are stored as epoch milliseconds, mirroring the server's
//   timestamp_ms columns.

// ---------- constants (same values as the server) ----------

const START_DATE = "2026-11-11";
const END_DATE = "2026-12-31";
const GOAL = 10000;
const DEFAULT_DAY_END = 1500; // 1:00 AM next day
const DEFAULT_INTERVAL = 20;

const EXERCISE_PALETTE = ["#b8e62e", "#ff8a2a", "#2fd4e8", "#ff5d8f", "#ffd23f", "#3fe6a8"];

const BUILTINS: { slug: string; name: string; dailyTarget: number; sortOrder: number; color: string }[] = [
  { slug: "pushups", name: "Push-ups", dailyTarget: 200, sortOrder: 0, color: EXERCISE_PALETTE[0]! },
  { slug: "squats", name: "Squats", dailyTarget: 0, sortOrder: 1, color: EXERCISE_PALETTE[1]! },
  { slug: "situps", name: "Sit-ups", dailyTarget: 0, sortOrder: 2, color: EXERCISE_PALETTE[2]! },
];

// ---------- stored state ----------

export interface LogRow {
  id: number;
  exercise: string;
  exerciseName: string | null;
  reps: number;
  addedWeightLb: number | null;
  externalId: string | null;
  logDate: string;
  createdAt: number; // epoch ms
}
interface GoalRow {
  exercise: string;
  goal: number;
}
interface ExerciseRow {
  slug: string;
  name: string;
  color: string | null;
  isCustom: number;
  dailyTarget: number;
  sortOrder: number;
  createdAt: number;
}
interface SettingsRow {
  dayEndMinutes: number;
  dayEndForDate: string | null;
  weeklyRestWeekday: number | null;
  challengeWeightLb: number | null;
  intervalMinutes: number;
}
export interface NoseModeSettings {
  // Minimum seconds between counted reps (0.25–3.0). Taps that land
  // faster than this are rejected, so a nose booping the pad at push-up
  // pace counts reps but a finger double-tap cannot.
  minIntervalSec: number;
  sound: boolean;
  speakEvery10: boolean;
  targetReps: number; // 0 = off, else 10 / 20 / 30
  restSeconds: number; // post-log rest countdown: 30 / 60 / 90 / 120
  // Set once a too-fast tap has been rejected: from then on the
  // overlay shows its quick "Decrease time lock" button.
  showQuickUnlock: boolean;
  // Epoch ms of the last safety/how-to acknowledgement, or null if
  // the user has never acknowledged it. The modal re-appears when
  // this is null or more than 30 days old.
  safetyAckAt: number | null;
  // True once the v2 defaults have been applied to this store. The
  // original 1.0s default lock proved too strict for a normal
  // push-up cadence, so existing stores are relaxed to 0.5s exactly
  // once (see getNoseModeSettings); fresh stores are born with this
  // set (see emptyStore).
  defaultsV2: boolean;
  // Counting input: pad taps only, accelerometer bumps only, or both.
  // Bump counting lets the phone rest on the floor (a folded shirt
  // gives it a little cushion) and counts when a chest bump jostles
  // it, so no sensitive body part has to touch the screen.
  noseInputMode: "touch" | "bump" | "both";
  // Bump sensitivity, 0..1: higher fires on a smaller jostle. Mapped
  // to a spike threshold of 1.5g (at 0) down to 0.15g (at 1).
  noseBumpSensitivity: number;
  // Start delay, whole seconds 0–30: after the user starts a set
  // (Start button or the start gesture), counting stays OFF for this
  // long so they can jostle the phone into place — or into a pocket —
  // and get themselves set before anything can count.
  noseStartDelaySec: number;
  // Pocket start gesture: this many rapid taps on the pad (2–6, each
  // gap <= 400ms) while the pad is waiting starts the session. Made
  // for tapping a leg over a pocketed phone.
  noseGestureTaps: number;
}
export const DEFAULT_NOSE_MODE: NoseModeSettings = {
  minIntervalSec: 0.5,
  sound: true,
  speakEvery10: false,
  targetReps: 0,
  restSeconds: 60,
  showQuickUnlock: false,
  safetyAckAt: null,
  defaultsV2: false,
  noseInputMode: "touch",
  noseBumpSensitivity: 0.5,
  noseStartDelaySec: 0,
  noseGestureTaps: 3,
};
interface MuteRow {
  mode: string | null;
  muteUntil: string | null;
  muteUntilTs: number | null; // epoch ms
}
interface IntervalHistoryRow {
  id: number;
  intervalMinutes: number;
  weekday: number;
  hour: number;
  bucket: string;
  logDate: string;
  createdAt: number;
}
interface SnapshotRow {
  date: string;
  pushupsTotal: number;
  squatsTotal: number;
  situpsTotal: number;
}

interface Store {
  logs: LogRow[];
  goals: GoalRow[];
  exercises: ExerciseRow[];
  settings: SettingsRow | null;
  noseMode: NoseModeSettings;
  mute: MuteRow | null;
  restDays: string[];
  intervalHistory: IntervalHistoryRow[];
  snapshots: SnapshotRow[];
  nextLogId: number;
  nextIntervalId: number;
}

const STORE_KEY = "ttt-app-state-v1";

function emptyStore(): Store {
  return {
    logs: [],
    goals: [],
    exercises: [],
    settings: null,
    // Fresh stores are born on the v2 defaults (0.5s lock), so the
    // one-time migration in getNoseModeSettings skips them.
    noseMode: { ...DEFAULT_NOSE_MODE, defaultsV2: true },
    mute: null,
    restDays: [],
    intervalHistory: [],
    snapshots: [],
    nextLogId: 1,
    nextIntervalId: 1,
  };
}

function loadStore(): Store {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return emptyStore();
    const parsed = JSON.parse(raw) as Store;
    // Tolerate older/partial shapes by filling defaults.
    return {
      ...emptyStore(),
      ...parsed,
      noseMode: { ...DEFAULT_NOSE_MODE, ...(parsed.noseMode ?? {}) },
    };
  } catch {
    return emptyStore();
  }
}

function saveStore(s: Store) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(s));
  } catch {
    // Storage full or unavailable (private mode): the in-memory copy for
    // this call still produced a correct response; nothing else to do.
  }
}

// Every action runs against a freshly loaded store and saves at the end,
// mirroring the server's per-request database access.
function withStore<T>(fn: (s: Store) => T): T {
  const store = loadStore();
  const out = fn(store);
  saveStore(store);
  return out;
}

// ---------- date / time helpers (America/New_York) ----------
// Copied from the server actions unchanged.

function todayNY(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}
function nowMinutesNY(): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? "0") % 24;
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  return h * 60 + m;
}
function fmtTimeNY(d: Date): string {
  return d.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/New_York",
  });
}
function fmtDayTimeNY(d: Date): string {
  const day = d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "America/New_York",
  });
  return `${day} · ${fmtTimeNY(d)}`;
}
function parseDay(d: string): number {
  return Math.floor(Date.parse(`${d}T00:00:00Z`) / 86400000);
}
function diffDays(a: string, b: string): number {
  return parseDay(b) - parseDay(a);
}
function addDays(d: string, n: number): string {
  return new Date((parseDay(d) + n) * 86400000).toISOString().slice(0, 10);
}
function nyDateOf(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}
function fmtClock(minutes: number): string {
  const m = ((minutes % 1440) + 1440) % 1440;
  const h24 = Math.floor(m / 60);
  const mm = m % 60;
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const base = `${h12}:${String(mm).padStart(2, "0")} ${suffix}`;
  return minutes >= 1440 ? `${base} next day` : base;
}
function weekdayOf(d: string): number {
  // 0 = Sunday … 6 = Saturday, matching JS getUTCDay.
  return new Date(`${d}T00:00:00Z`).getUTCDay();
}
const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
type TimeBucket = "morning" | "midday" | "afternoon" | "evening" | "late";
const BUCKET_LABELS: Record<TimeBucket, string> = {
  morning: "mornings",
  midday: "middays",
  afternoon: "afternoons",
  evening: "evenings",
  late: "late nights",
};
function bucketForHour(h: number): TimeBucket {
  if (h >= 5 && h < 11) return "morning";
  if (h >= 11 && h < 14) return "midday";
  if (h >= 14 && h < 18) return "afternoon";
  if (h >= 18 && h < 23) return "evening";
  return "late";
}
function nowHourNY(): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    hour: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  return Number(parts.find((p) => p.type === "hour")?.value ?? "0") % 24;
}
function isWeekdayNum(w: number): boolean {
  return w >= 1 && w <= 5;
}
function modalInterval(values: number[]): number {
  const counts = new Map<number, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  const maxCount = Math.max(...counts.values());
  const tied = [...counts.entries()].filter(([, c]) => c === maxCount).map(([v]) => v).sort((a, b) => a - b);
  const mid = tied[Math.floor(tied.length / 2)] ?? values[0] ?? 20;
  return mid;
}
function slugify(name: string): string {
  const s = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return s || "exercise";
}

// ---------- setup helpers ----------

function ensureGoal(s: Store) {
  if (s.goals.length === 0) {
    s.goals = [
      { exercise: "pushups", goal: GOAL },
      { exercise: "squats", goal: 0 },
      { exercise: "situps", goal: 0 },
    ];
  }
}

function ensureExercises(s: Store) {
  const have = new Set(s.exercises.map((e) => e.slug));
  for (const b of BUILTINS) {
    if (!have.has(b.slug)) {
      s.exercises.push({
        slug: b.slug,
        name: b.name,
        isCustom: 0,
        dailyTarget: b.dailyTarget,
        sortOrder: b.sortOrder,
        color: b.color,
        createdAt: Date.now(),
      });
    }
  }
  // Backfill colors for rows that predate the color column (same rule as
  // the server: rotation by sort order, built-ins keep their slots).
  const rows = [...s.exercises].sort((a, b) => a.sortOrder - b.sortOrder);
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!;
    if (!row.color) {
      const builtin = BUILTINS.find((b) => b.slug === row.slug);
      row.color = builtin?.color ?? EXERCISE_PALETTE[i % EXERCISE_PALETTE.length]!;
    }
  }
}

function ensureSettings(s: Store) {
  const today = todayNY();
  if (!s.settings) {
    s.settings = {
      dayEndMinutes: DEFAULT_DAY_END,
      dayEndForDate: today,
      intervalMinutes: DEFAULT_INTERVAL,
      weeklyRestWeekday: null,
      challengeWeightLb: null,
    };
    return {
      dayEndMinutes: DEFAULT_DAY_END,
      intervalMinutes: DEFAULT_INTERVAL,
      weeklyRestWeekday: null as number | null,
      challengeWeightLb: null as number | null,
    };
  }
  const row = s.settings;
  const intervalMinutes = row.intervalMinutes ?? DEFAULT_INTERVAL;
  const weeklyRestWeekday =
    row.weeklyRestWeekday != null && row.weeklyRestWeekday >= 0 && row.weeklyRestWeekday <= 6
      ? row.weeklyRestWeekday
      : null;
  const challengeWeightLb =
    row.challengeWeightLb != null && row.challengeWeightLb >= 1 && row.challengeWeightLb <= 200
      ? row.challengeWeightLb
      : null;
  // A stop-time override only applies to the day it was set on.
  if (row.dayEndForDate !== today) {
    row.dayEndMinutes = DEFAULT_DAY_END;
    row.dayEndForDate = today;
    return { dayEndMinutes: DEFAULT_DAY_END, intervalMinutes, weeklyRestWeekday, challengeWeightLb };
  }
  return {
    dayEndMinutes: row.dayEndMinutes,
    intervalMinutes,
    weeklyRestWeekday,
    challengeWeightLb,
  };
}

function readRestDates(s: Store): string[] {
  return [...s.restDays].sort();
}

function readMute(s: Store, today: string) {
  const row = s.mute;
  if (!row || !row.mode) {
    return {
      active: false,
      mode: null as string | null,
      untilDate: null as string | null,
      lastMutedDate: null as string | null,
      untilTs: null as string | null,
      untilLabel: null as string | null,
      minutesLeft: 0,
    };
  }
  const now = new Date();
  if (row.muteUntilTs) {
    const untilTs = new Date(row.muteUntilTs);
    const active = now.getTime() < row.muteUntilTs;
    return {
      active,
      mode: row.mode,
      untilDate: nyDateOf(untilTs),
      lastMutedDate: nyDateOf(untilTs),
      untilTs: untilTs.toISOString(),
      untilLabel: fmtDayTimeNY(untilTs),
      minutesLeft: active ? Math.max(0, Math.round((row.muteUntilTs - now.getTime()) / 60000)) : 0,
    };
  }
  if (!row.muteUntil) {
    return {
      active: false,
      mode: null as string | null,
      untilDate: null as string | null,
      lastMutedDate: null as string | null,
      untilTs: null as string | null,
      untilLabel: null as string | null,
      minutesLeft: 0,
    };
  }
  const active = today < row.muteUntil;
  return {
    active,
    mode: row.mode,
    untilDate: row.muteUntil,
    lastMutedDate: addDays(row.muteUntil, -1),
    untilTs: null as string | null,
    untilLabel: null as string | null,
    minutesLeft: 0,
  };
}

function writeMute(s: Store, values: { mode: string | null; muteUntil: string | null; muteUntilTs: Date | null }) {
  s.mute = {
    mode: values.mode,
    muteUntil: values.muteUntil,
    muteUntilTs: values.muteUntilTs ? values.muteUntilTs.getTime() : null,
  };
}

// ---------- response types (mirror the server's zod dashboard schema) ----------

export interface LogEntry {
  id: number;
  exercise: string;
  exerciseName: string;
  reps: number;
  addedWeightLb: number | null;
  logDate: string;
  createdAt: string;
}
export interface ExerciseStat {
  totalDone: number;
  todayDone: number;
  todaySets: number;
  maxSet: { reps: number; date: string | null };
}
export interface ExerciseInfo extends ExerciseStat {
  slug: string;
  name: string;
  color: string;
  isCustom: boolean;
  dailyTarget: number;
  recent: LogEntry[];
}
export interface Suggestion {
  slug: string;
  name: string;
  dailyTarget: number;
  todayDone: number;
  leftToday: number;
  perSet: number;
}
export interface IntervalSuggestion {
  intervalMinutes: number;
  sampleCount: number;
  scopeLabel: string;
  bucketLabel: string;
}
export interface IntervalPattern {
  label: string;
  intervalMinutes: number;
  sampleCount: number;
}
export interface Tip {
  id: string;
  title: string;
  body: string;
  evidence: string;
}
export interface Dashboard {
  today: string;
  startDate: string;
  endDate: string;
  daysTotal: number;
  daysElapsed: number;
  daysLeft: number;
  goal: number;
  dailyTarget: number;
  totalDone: number;
  todayDone: number;
  todaySets: number;
  leftYear: number;
  leftToday: number;
  expectedByToday: number;
  delta: number;
  percent: number;
  streak: number;
  maxSet: { reps: number; date: string | null };
  history: { date: string; total: number; maxSet: number; sets: number; isRest: boolean }[];
  isRestToday: boolean;
  isTodayWeeklyRest: boolean;
  isTodayIndividualRest: boolean;
  weeklyRestWeekday: number | null;
  weeklyRestName: string | null;
  restDates: string[];
  todayTarget: number;
  workDayTarget: number;
  flatDailyTarget: number;
  remainingWorkDays: number;
  remainingCalendarDays: number;
  totalWorkDays: number;
  recent: LogEntry[];
  exerciseStats: Record<string, ExerciseStat>;
  recentByExercise: Record<string, LogEntry[]>;
  exercises: ExerciseInfo[];
  settings: {
    dayEndMinutes: number;
    dayEndLabel: string;
    intervalMinutes: number;
    weeklyRestWeekday: number | null;
    challengeWeightLb: number | null;
  };
  challengeWeightLb: number | null;
  weightedSetsToday: number;
  weightedRepsToday: number;
  weightedSetsTotal: number;
  weightedRepsTotal: number;
  totalLoadLb: number;
  tips: Tip[];
  intervalSuggestion: IntervalSuggestion | null;
  intervalPatterns: IntervalPattern[];
  intervalHistoryCount: number;
  pace: {
    nowMinutes: number;
    minutesLeft: number;
    activeMinutesLeft: number;
    slotsLeft: number;
    pastEnd: boolean;
    suggestions: Suggestion[];
  };
  mute: {
    active: boolean;
    mode: string | null;
    untilDate: string | null;
    lastMutedDate: string | null;
    untilTs: string | null;
    untilLabel: string | null;
    minutesLeft: number;
  };
}

// ---------- dashboard (ported from buildDashboard) ----------

function buildDashboard(s: Store): Dashboard {
  ensureGoal(s);
  ensureExercises(s);
  const settings = ensureSettings(s);
  const today = todayNY();

  const exerciseRows = [...s.exercises].sort(
    (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name),
  );
  const nameBySlug = new Map(exerciseRows.map((e) => [e.slug, e.name]));
  const pushupTarget =
    exerciseRows.find((e) => e.slug === "pushups")?.dailyTarget ?? 200;
  const dailyTarget = pushupTarget > 0 ? pushupTarget : 200;

  const goal = s.goals.find((g) => g.exercise === "pushups")?.goal ?? GOAL;

  const allLogsAll = s.logs;
  const allLogs = allLogsAll.filter((r) => r.exercise === "pushups");
  const recentRowsAll = [...allLogsAll].sort((a, b) => b.id - a.id).slice(0, 80);

  const daysTotal = diffDays(START_DATE, END_DATE) + 1;
  let daysElapsed: number;
  let daysLeft: number;
  if (today < START_DATE) {
    daysElapsed = 0;
    daysLeft = daysTotal;
  } else if (today > END_DATE) {
    daysElapsed = daysTotal;
    daysLeft = 0;
  } else {
    daysElapsed = diffDays(START_DATE, today) + 1;
    daysLeft = diffDays(today, END_DATE) + 1;
  }

  const totalDone = allLogs.reduce((sum, r) => sum + r.reps, 0);
  const todayRows = allLogs.filter((r) => r.logDate === today);
  const todayDone = todayRows.reduce((sum, r) => sum + r.reps, 0);
  const leftYear = Math.max(goal - totalDone, 0);

  // ----- Rest days + rest-aware pace -----
  const restDates = readRestDates(s);
  const restSet = new Set(restDates);
  const weeklyRestWeekday = settings.weeklyRestWeekday;
  const isWeeklyRest = (d: string) =>
    weeklyRestWeekday !== null && weekdayOf(d) === weeklyRestWeekday;
  const isRest = (d: string) => restSet.has(d) || isWeeklyRest(d);
  const isTodayIndividualRest = restSet.has(today);
  const isTodayWeeklyRest = isWeeklyRest(today);
  const isRestToday = isRest(today);

  const clampStart = today < START_DATE ? START_DATE : today;
  const inWindow = today >= START_DATE && today <= END_DATE;
  const remainingCalendarDays = today > END_DATE ? 0 : diffDays(clampStart, END_DATE) + 1;
  let remainingWorkDays = 0;
  if (today <= END_DATE) {
    for (let d = clampStart; ; d = addDays(d, 1)) {
      if (!isRest(d)) remainingWorkDays += 1;
      if (d >= END_DATE) break;
    }
  }
  let totalWorkDays = 0;
  for (let d = START_DATE; ; d = addDays(d, 1)) {
    if (!isRest(d)) totalWorkDays += 1;
    if (d >= END_DATE) break;
  }
  const flatDailyTarget =
    remainingCalendarDays > 0 ? Math.ceil(leftYear / remainingCalendarDays) : leftYear;
  const workDayTarget =
    remainingWorkDays > 0 ? Math.ceil(leftYear / remainingWorkDays) : leftYear;
  const todayTarget = isRestToday || !inWindow ? 0 : workDayTarget;
  const leftToday = isRestToday
    ? 0
    : Math.min(Math.max(todayTarget - todayDone, 0), leftYear);

  let workDaysElapsedIncl = 0;
  if (today >= START_DATE) {
    const upto = today > END_DATE ? END_DATE : today;
    for (let d = START_DATE; ; d = addDays(d, 1)) {
      if (!isRest(d)) workDaysElapsedIncl += 1;
      if (d >= upto) break;
    }
  }
  const expectedDenom =
    totalWorkDays + (isTodayIndividualRest && !isTodayWeeklyRest && inWindow ? 1 : 0);
  const expectedByToday =
    goal <= 0 || expectedDenom <= 0
      ? goal
      : Math.min(goal, Math.round((goal * workDaysElapsedIncl) / expectedDenom));
  const delta = totalDone - expectedByToday;
  const percent = goal > 0 ? Math.min(100, Math.round((totalDone / goal) * 1000) / 10) : 0;

  const historyDays = today < START_DATE ? 0 : Math.min(daysElapsed, daysTotal);
  const history = Array.from({ length: historyDays }, (_, i) => {
    const date = addDays(START_DATE, i);
    const rows = allLogs.filter((r) => r.logDate === date);
    return {
      date,
      total: rows.reduce((sum, r) => sum + r.reps, 0),
      maxSet: rows.reduce((m, r) => Math.max(m, r.reps), 0),
      sets: rows.length,
      isRest: isRest(date),
    };
  });

  let maxSet = { reps: 0, date: null as string | null };
  for (const r of allLogs) {
    if (r.reps > maxSet.reps) maxSet = { reps: r.reps, date: r.logDate };
  }

  // Logging streak: days in a row with at least one set logged; a planned
  // rest day with nothing logged is skipped — it neither counts nor breaks.
  const loggedDates = new Set(allLogs.map((r) => r.logDate));
  let cursor = loggedDates.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (cursor >= START_DATE) {
    if (loggedDates.has(cursor)) {
      streak += 1;
      cursor = addDays(cursor, -1);
      continue;
    }
    if (isRest(cursor)) {
      cursor = addDays(cursor, -1);
      continue;
    }
    break;
  }

  const mute = readMute(s, today);

  // Weighted (kid-on-back) totals across every exercise.
  const weightedAll = allLogsAll.filter((r) => r.addedWeightLb != null && r.addedWeightLb > 0);
  const weightedToday = weightedAll.filter((r) => r.logDate === today);
  const weightedSetsToday = weightedToday.length;
  const weightedRepsToday = weightedToday.reduce((sum, r) => sum + r.reps, 0);
  const weightedSetsTotal = weightedAll.length;
  const weightedRepsTotal = weightedAll.reduce((sum, r) => sum + r.reps, 0);
  const totalLoadLb = weightedAll.reduce((sum, r) => sum + r.reps * (r.addedWeightLb ?? 0), 0);

  function mapLog(r: LogRow): LogEntry {
    return {
      id: r.id,
      exercise: r.exercise,
      exerciseName: r.exerciseName ?? nameBySlug.get(r.exercise) ?? r.exercise,
      reps: r.reps,
      addedWeightLb: r.addedWeightLb ?? null,
      logDate: r.logDate,
      createdAt: new Date(r.createdAt).toISOString(),
    };
  }
  function statFor(slug: string): ExerciseStat {
    const rows = allLogsAll.filter((r) => r.exercise === slug);
    const tRows = rows.filter((r) => r.logDate === today);
    let ms = { reps: 0, date: null as string | null };
    for (const r of rows) if (r.reps > ms.reps) ms = { reps: r.reps, date: r.logDate };
    return {
      totalDone: rows.reduce((sum, r) => sum + r.reps, 0),
      todayDone: tRows.reduce((sum, r) => sum + r.reps, 0),
      todaySets: tRows.length,
      maxSet: ms,
    };
  }

  const exerciseStats: Record<string, ExerciseStat> = {};
  const recentByExercise: Record<string, LogEntry[]> = {};
  for (const e of exerciseRows) {
    exerciseStats[e.slug] = statFor(e.slug);
    recentByExercise[e.slug] = recentRowsAll
      .filter((r) => r.exercise === e.slug)
      .slice(0, 20)
      .map(mapLog);
  }
  // Logs for an exercise whose registry row was removed still surface.
  for (const r of recentRowsAll) {
    if (!recentByExercise[r.exercise]) {
      recentByExercise[r.exercise] = recentRowsAll
        .filter((x) => x.exercise === r.exercise)
        .slice(0, 20)
        .map(mapLog);
    }
  }

  const exercises: ExerciseInfo[] = exerciseRows.map((e, i) => {
    const stat = statFor(e.slug);
    return {
      slug: e.slug,
      name: e.name,
      color: e.color ?? EXERCISE_PALETTE[i % EXERCISE_PALETTE.length]!,
      isCustom: e.isCustom === 1,
      dailyTarget: e.dailyTarget,
      totalDone: stat.totalDone,
      todayDone: stat.todayDone,
      todaySets: stat.todaySets,
      maxSet: stat.maxSet,
      recent: (recentByExercise[e.slug] ?? []).slice(0, 10),
    };
  });

  // ----- Pace plan: spread what's left today over the remaining check-ins.
  const interval = settings.intervalMinutes > 0 ? settings.intervalMinutes : DEFAULT_INTERVAL;
  const rawNow = nowMinutesNY();
  const dayEnd = settings.dayEndMinutes;
  const nowMin = rawNow < 360 && dayEnd >= 1440 ? rawNow + 1440 : rawNow;
  const minutesLeft = Math.max(0, dayEnd - nowMin);
  const pastEnd = dayEnd - nowMin <= 0;
  let resumeMin = nowMin;
  if (mute.active && mute.untilTs) {
    const until = new Date(mute.untilTs);
    const untilDate = nyDateOf(until);
    const untilMin = (() => {
      const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: "America/New_York",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).formatToParts(until);
      const h = Number(parts.find((p) => p.type === "hour")?.value ?? "0") % 24;
      const m = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
      return h * 60 + m;
    })();
    if (untilDate === today) {
      resumeMin = Math.max(nowMin, untilMin);
    } else if (untilDate > today) {
      resumeMin = dayEnd; // snoozed past today's stop time
    }
  }
  const activeMinutesLeft = Math.max(0, dayEnd - resumeMin);
  const slotsLeft = activeMinutesLeft > 0 ? Math.ceil(activeMinutesLeft / interval) : 0;
  const suggestions: Suggestion[] = exercises
    .filter((e) => e.dailyTarget > 0)
    .map((e) => {
      if (isRestToday) {
        return {
          slug: e.slug,
          name: e.name,
          dailyTarget: 0,
          todayDone: e.todayDone,
          leftToday: 0,
          perSet: 0,
        };
      }
      const effTarget = e.slug === "pushups" ? todayTarget : e.dailyTarget;
      const left = Math.max(effTarget - e.todayDone, 0);
      const perSet = left === 0 ? 0 : slotsLeft > 0 ? Math.ceil(left / slotsLeft) : left;
      return {
        slug: e.slug,
        name: e.name,
        dailyTarget: effTarget,
        todayDone: e.todayDone,
        leftToday: left,
        perSet,
      };
    });

  // ----- Interval learning: suggest what the user usually picks -----
  let intervalSuggestion: IntervalSuggestion | null = null;
  let intervalPatterns: IntervalPattern[] = [];
  let intervalHistoryCount = 0;
  {
    const hist = s.intervalHistory;
    intervalHistoryCount = hist.length;
    if (hist.length > 0) {
      const todayWeekday = weekdayOf(today);
      const nowBucket = bucketForHour(nowHourNY());
      const bucketLabel = BUCKET_LABELS[nowBucket];
      const dayName = WEEKDAY_NAMES[todayWeekday] ?? "Today";
      const tiers: { rows: IntervalHistoryRow[]; scopeLabel: string; min: number }[] = [
        {
          rows: hist.filter((r) => r.weekday === todayWeekday && r.bucket === nowBucket),
          scopeLabel: `${dayName} ${bucketLabel}`,
          min: 2,
        },
        {
          rows: hist.filter(
            (r) => isWeekdayNum(r.weekday) === isWeekdayNum(todayWeekday) && r.bucket === nowBucket,
          ),
          scopeLabel: `${isWeekdayNum(todayWeekday) ? "Weekday" : "Weekend"} ${bucketLabel}`,
          min: 2,
        },
        {
          rows: hist.filter((r) => r.weekday === todayWeekday),
          scopeLabel: `${dayName}s`,
          min: 2,
        },
        {
          rows: hist.filter((r) => isWeekdayNum(r.weekday) === isWeekdayNum(todayWeekday)),
          scopeLabel: isWeekdayNum(todayWeekday) ? "Weekdays" : "Weekends",
          min: 3,
        },
      ];
      for (const tier of tiers) {
        if (tier.rows.length >= tier.min) {
          const suggested = modalInterval(tier.rows.map((r) => r.intervalMinutes));
          if (suggested !== interval) {
            intervalSuggestion = {
              intervalMinutes: suggested,
              sampleCount: tier.rows.length,
              scopeLabel: tier.scopeLabel,
              bucketLabel,
            };
          }
          break;
        }
      }
      const groups = new Map<string, number[]>();
      for (const r of hist) {
        const key = `${isWeekdayNum(r.weekday) ? "Weekday" : "Weekend"} ${BUCKET_LABELS[r.bucket as TimeBucket] ?? r.bucket}`;
        const arr = groups.get(key) ?? [];
        arr.push(r.intervalMinutes);
        groups.set(key, arr);
      }
      intervalPatterns = [...groups.entries()]
        .filter(([, vals]) => vals.length >= 2)
        .map(([label, vals]) => ({
          label,
          intervalMinutes: modalInterval(vals),
          sampleCount: vals.length,
        }))
        .sort((a, b) => b.sampleCount - a.sampleCount)
        .slice(0, 4);
    }
  }

  // ----- Quick tips matched to the user's own patterns -----
  const tips: Tip[] = [];
  {
    const pushSorted = [...allLogs].sort((a, b) => a.id - b.id);
    const avg = (xs: number[]) => (xs.length ? xs.reduce((sum, x) => sum + x, 0) / xs.length : 0);

    let fatigue: { date: string; early: number; late: number } | null = null;
    const daysToCheck = [today, ...history.slice(-3).map((h) => h.date).reverse()];
    for (const d of [...new Set(daysToCheck)]) {
      const daySets = pushSorted.filter((r) => r.logDate === d);
      if (daySets.length >= 4) {
        const early = avg(daySets.slice(0, 2).map((r) => r.reps));
        const late = avg(daySets.slice(-2).map((r) => r.reps));
        if (early >= 6 && late <= early * 0.65) {
          fatigue = { date: d, early: Math.round(early), late: Math.round(late) };
          break;
        }
      }
    }
    if (fatigue) {
      tips.push({
        id: "fatigue",
        title: "When fatigue hits, shrink the sets — don't chase failure",
        body: "Don't go to complete failure every time. When your reps start dropping, switch to smaller sets of 2–3, rest a bit longer, and keep the total climbing. In between, move and stretch: shake your arms out, roll your shoulders, open up your chest and wrists, and walk around for a minute. Tiny clean sets beat one grinding set to failure.",
        evidence:
          fatigue.date === today
            ? `Today your first sets averaged ${fatigue.early} reps and your latest averaged ${fatigue.late} — classic fatigue drop-off.`
            : `On ${fatigue.date} your sets fell from about ${fatigue.early} early on to ${fatigue.late} late in the day.`,
      });
    }

    const pastDays = history.filter((h) => h.date < today);
    const recent10 = pastDays.slice(-10);
    const skipped = recent10.filter((h) => h.sets === 0 && !h.isRest);
    if (skipped.length >= 2) {
      tips.push({
        id: "skipped-days",
        title: "Restart small after a skip",
        body: "A missed day is just data — don't try to repay it all at once. Restart with one deliberately tiny set (even 3–5) to break the seal, then use your normal check-in rhythm. If a day off was intentional, mark it as a rest day so the pace plan re-spreads instead of counting it as falling behind.",
        evidence: `No push-ups logged on ${skipped.length} of the last ${recent10.length} days (${skipped.map((x) => x.date.slice(5)).join(", ")}).`,
      });
    }

    const recent7Done = pastDays.slice(-7).filter((h) => !h.isRest);
    const missedGoal = recent7Done.filter((h) => h.total < dailyTarget);
    if (recent7Done.length >= 3 && missedGoal.length >= 3) {
      tips.push({
        id: "missed-goal",
        title: "Missing the goal? Spread the catch-up thin",
        body: "Don't stack yesterday's shortfall onto today in a few huge sets — that just buys more fatigue. Add a little to each check-in instead (the pace plan already does this math), start your first set earlier in the day, and consider tightening the check-in rhythm on days you're behind so the extra reps arrive in small pieces.",
        evidence: `You came in under ${dailyTarget} on ${missedGoal.length} of the last ${recent7Done.length} completed days.`,
      });
    }

    const last20 = pushSorted.slice(-20);
    if (last20.length >= 8) {
      const small = last20.filter((r) => r.reps <= 5).length;
      const avgLast = avg(last20.map((r) => r.reps));
      if (small >= Math.ceil(last20.length * 0.4) || avgLast <= 8) {
        tips.push({
          id: "small-sets",
          title: "Small sets are a strategy — cluster them",
          body: "Lots of small sets is a legit way to pile up volume without burning out — it's exactly the right move when you're fatigued. Try clustering them: 3–7 reps, 20–30 seconds rest, repeat. You get the same total with less dread, and every so often, when you're fresh, test one bigger set to see where your ceiling is now.",
          evidence: `${small} of your last ${last20.length} sets were 5 reps or fewer (average set: ${Math.round(avgLast)}).`,
        });
      }
    }

    if (maxSet.reps >= 10 && pushSorted.length >= 8) {
      const last15 = pushSorted.slice(-15);
      const nearMax = last15.filter((r) => r.reps >= maxSet.reps * 0.85).length;
      if (nearMax >= 5) {
        tips.push({
          id: "to-failure",
          title: "Leave 2–3 in the tank",
          body: "Going to failure on set after set spikes fatigue and makes the next check-in feel awful. Stop most sets 2–3 reps short of failure — you'll recover faster, keep cleaner form, and usually end the day with more total reps, not fewer. Save the true max test for once in a while, fresh.",
          evidence: `${nearMax} of your last ${last15.length} sets were at 85%+ of your max set (${maxSet.reps}).`,
        });
      }
    }

    const activeDays = pastDays.filter((h) => h.sets > 0).slice(-5);
    if (activeDays.length >= 3 && !tips.some((t) => t.id === "small-sets")) {
      const avgSets = avg(activeDays.map((h) => h.sets));
      const avgSize = avg(activeDays.map((h) => (h.sets ? h.total / h.sets : 0)));
      if (avgSets <= 6 && avgSize >= 16) {
        tips.push({
          id: "big-sets",
          title: "Try more, smaller sets across the day",
          body: "Your volume is coming from a handful of big sets, which makes each one a battle. Splitting the same total into more, smaller sets at each check-in usually feels easier and keeps form tight late in the day — big sets are for testing, small sets are for accumulating.",
          evidence: `Your recent active days averaged ${avgSets.toFixed(1)} sets of about ${Math.round(avgSize)} reps.`,
        });
      }
    }

    const fillers: Tip[] = [
      {
        id: "general-stretch",
        title: "Stretch between sets, not just after",
        body: "Use the time between check-ins: chest doorway stretch, shoulder rolls, wrist flexor/extensor stretches, and a few deep breaths. A minute of movement between sets keeps the next set cleaner and helps your shoulders tolerate the daily volume.",
        evidence: "Good for every day of a high-volume challenge like this one.",
      },
      {
        id: "general-fresh-test",
        title: "Test your max when you're fresh",
        body: "Your first set of the day is your honest max test — after that, judge the day by total volume, not by whether later sets match it. Sets shrinking through the day is normal physiology, not lost fitness.",
        evidence: maxSet.reps > 0 ? `Current max set: ${maxSet.reps}${maxSet.date ? ` on ${maxSet.date}` : ""}.` : "Log a few sets and this will track your best single set.",
      },
      {
        id: "general-rhythm",
        title: "Match the rhythm to the day",
        body: "Busy or deep in work? Drag the check-in rhythm out so each ping asks for a bigger, rarer set. Near the end of the day and behind? Tighten it up and finish with small, frequent sets. The rhythm slider on Today is built for exactly this.",
        evidence: `Check-ins are currently every ${interval} min until ${fmtClock(dayEnd)}.`,
      },
    ];
    for (const f of fillers) {
      if (tips.length >= 3) break;
      if (!tips.some((t) => t.id === f.id)) tips.push(f);
    }
  }
  const tipsOut = tips.slice(0, 4);

  return {
    today,
    startDate: START_DATE,
    endDate: END_DATE,
    daysTotal,
    daysElapsed,
    daysLeft,
    goal,
    dailyTarget,
    totalDone,
    todayDone,
    todaySets: todayRows.length,
    leftYear,
    leftToday,
    expectedByToday,
    delta,
    percent,
    streak,
    maxSet,
    history,
    isRestToday,
    isTodayWeeklyRest,
    isTodayIndividualRest,
    weeklyRestWeekday,
    weeklyRestName: weeklyRestWeekday !== null ? (WEEKDAY_NAMES[weeklyRestWeekday] ?? null) : null,
    restDates,
    todayTarget,
    workDayTarget,
    flatDailyTarget,
    remainingWorkDays,
    remainingCalendarDays,
    totalWorkDays,
    recent: recentRowsAll.map(mapLog),
    exerciseStats,
    recentByExercise,
    exercises,
    settings: {
      dayEndMinutes: dayEnd,
      dayEndLabel: fmtClock(dayEnd),
      intervalMinutes: interval,
      weeklyRestWeekday,
      challengeWeightLb: settings.challengeWeightLb,
    },
    challengeWeightLb: settings.challengeWeightLb,
    weightedSetsToday,
    weightedRepsToday,
    weightedSetsTotal,
    weightedRepsTotal,
    totalLoadLb,
    tips: tipsOut,
    intervalSuggestion,
    intervalPatterns,
    intervalHistoryCount,
    pace: {
      nowMinutes: rawNow,
      minutesLeft,
      activeMinutesLeft,
      slotsLeft,
      pastEnd,
      suggestions,
    },
    mute,
  };
}

// ---------- actions (ported handlers) ----------

function resolveExercise(s: Store, raw: string): ExerciseRow {
  ensureExercises(s);
  const bySlug = s.exercises.find((e) => e.slug === raw);
  if (bySlug) return bySlug;
  const slug = slugify(raw);
  const byGenSlug = s.exercises.find((e) => e.slug === slug);
  if (byGenSlug) return byGenSlug;
  const byName = s.exercises.find((e) => e.name.toLowerCase() === raw.trim().toLowerCase());
  if (byName) return byName;
  // Unknown exercise (e.g. logged by name): register it so it starts
  // tracking instead of failing.
  const maxOrder = s.exercises.reduce((m, e) => Math.max(m, e.sortOrder), 0);
  const row: ExerciseRow = {
    slug,
    name: raw.trim().slice(0, 40) || slug,
    isCustom: 1,
    dailyTarget: 0,
    sortOrder: maxOrder + 1,
    color: EXERCISE_PALETTE[s.exercises.length % EXERCISE_PALETTE.length]!,
    createdAt: Date.now(),
  };
  s.exercises.push(row);
  return row;
}

export interface SyncPullResult {
  skipped?: boolean;
  added?: number;
  deleted?: number;
  cursor?: string | null;
  error?: string;
}
export interface SyncPushResult {
  skipped?: boolean;
  pushed?: number;
  deletedPushed?: number;
  error?: string;
}

export const localActions = {
  async getDashboard(_args: Record<string, never>): Promise<Dashboard> {
    return withStore((s) => buildDashboard(s));
  },

  async logSet(args: {
    reps: number;
    exercise?: string;
    logDate?: string;
    addedWeightLb?: number | null;
    externalId?: string;
  }): Promise<{ id: number }> {
    return withStore((s) => {
      if (args.externalId) {
        const found = s.logs.find((r) => r.externalId === args.externalId);
        if (found) return { id: found.id };
      }
      const ex = resolveExercise(s, args.exercise ?? "pushups");
      const row: LogRow = {
        id: s.nextLogId++,
        exercise: ex.slug,
        exerciseName: ex.name,
        reps: args.reps,
        addedWeightLb: args.addedWeightLb ?? null,
        logDate: args.logDate ?? todayNY(),
        createdAt: Date.now(),
        externalId: args.externalId ?? null,
      };
      s.logs.push(row);
      return { id: row.id };
    });
  },

  async deleteLog(args: { id: number }): Promise<{ ok: true }> {
    return withStore((s) => {
      // The server also queues a sync tombstone for linked rows; v1 has
      // no sync store and externalId is always null, so a plain delete
      // is the whole job.
      s.logs = s.logs.filter((r) => r.id !== args.id);
      return { ok: true as const };
    });
  },

  async getLogs(_args: Record<string, never>): Promise<{
    logs: {
      id: number;
      externalId: string | null;
      exercise: string;
      reps: number;
      logDate: string;
      createdAt: number;
      addedWeightLb: number | null;
    }[];
  }> {
    return withStore((s) => ({
      logs: [...s.logs]
        .sort((a, b) => a.id - b.id)
        .map((r) => ({
          id: r.id,
          externalId: r.externalId ?? null,
          exercise: r.exercise,
          reps: r.reps,
          logDate: r.logDate,
          createdAt: r.createdAt,
          addedWeightLb: r.addedWeightLb ?? null,
        })),
    }));
  },

  async seedMap(args: { mappings: { id: number; externalId: string }[] }): Promise<{ updated: number }> {
    return withStore((s) => {
      let updated = 0;
      for (const m of args.mappings) {
        const row = s.logs.find((r) => r.id === m.id);
        if (!row) continue;
        row.externalId = m.externalId;
        updated += 1;
      }
      return { updated };
    });
  },

  // No sync store in v1: config writes are accepted and ignored, and
  // pull/push report themselves skipped, exactly like the server does
  // when no config is stored.
  async setSyncConfig(_args: { workerUrl: string; token: string }): Promise<{ ok: true }> {
    return { ok: true };
  },

  async syncPull(_args: Record<string, never>): Promise<SyncPullResult> {
    return { skipped: true };
  },

  async syncPush(_args: Record<string, never>): Promise<SyncPushResult> {
    return { skipped: true };
  },

  async syncNow(_args: Record<string, never>): Promise<{ pull: SyncPullResult; push: SyncPushResult }> {
    return { pull: { skipped: true }, push: { skipped: true } };
  },

  async addExercise(args: {
    name: string;
    dailyTarget?: number;
  }): Promise<{ ok: true; slug: string; name: string }> {
    return withStore((s) => {
      ensureExercises(s);
      const name = args.name.trim().replace(/\s+/g, " ");
      if (!name) throw new Error("addExercise: name is empty");
      const lower = name.toLowerCase();
      const existing = s.exercises.find(
        (e) => e.name.toLowerCase() === lower || e.slug === slugify(name),
      );
      if (existing) return { ok: true as const, slug: existing.slug, name: existing.name };
      let slug = slugify(name);
      if (s.exercises.some((e) => e.slug === slug)) slug = `${slug}-${s.exercises.length + 1}`;
      const maxOrder = s.exercises.reduce((m, e) => Math.max(m, e.sortOrder), 0);
      s.exercises.push({
        slug,
        name,
        isCustom: 1,
        dailyTarget: args.dailyTarget ?? 0,
        sortOrder: maxOrder + 1,
        color: EXERCISE_PALETTE[s.exercises.length % EXERCISE_PALETTE.length]!,
        createdAt: Date.now(),
      });
      if (!s.goals.some((g) => g.exercise === slug)) {
        s.goals.push({ exercise: slug, goal: 0 });
      }
      return { ok: true as const, slug, name };
    });
  },

  async removeExercise(args: { slug: string }): Promise<{ ok: true }> {
    return withStore((s) => {
      ensureExercises(s);
      const row = s.exercises.find((e) => e.slug === args.slug);
      if (!row) return { ok: true as const };
      if (row.isCustom !== 1) throw new Error("removeExercise: built-in exercises cannot be removed");
      s.logs = s.logs.filter((r) => r.exercise !== args.slug);
      s.goals = s.goals.filter((g) => g.exercise !== args.slug);
      s.exercises = s.exercises.filter((e) => e.slug !== args.slug);
      return { ok: true as const };
    });
  },

  async setDailyTarget(args: { exercise: string; dailyTarget: number }): Promise<{ ok: true }> {
    return withStore((s) => {
      const ex = resolveExercise(s, args.exercise);
      ex.dailyTarget = args.dailyTarget;
      return { ok: true as const };
    });
  },

  async setExerciseColor(args: { slug: string; color: string }): Promise<{ ok: true }> {
    return withStore((s) => {
      const ex = resolveExercise(s, args.slug);
      ex.color = args.color.toLowerCase();
      return { ok: true as const };
    });
  },

  async setDayEnd(args: { dayEndMinutes: number }): Promise<{ ok: true }> {
    return withStore((s) => {
      ensureSettings(s);
      s.settings!.dayEndMinutes = args.dayEndMinutes;
      s.settings!.dayEndForDate = todayNY();
      return { ok: true as const };
    });
  },

  async setReminderInterval(args: { intervalMinutes: number }): Promise<{ ok: true }> {
    return withStore((s) => {
      const before = ensureSettings(s);
      s.settings!.intervalMinutes = args.intervalMinutes;
      // Learn only from real changes (same rule as the server).
      if (before.intervalMinutes !== args.intervalMinutes) {
        const today = todayNY();
        const hour = nowHourNY();
        s.intervalHistory.push({
          id: s.nextIntervalId++,
          intervalMinutes: args.intervalMinutes,
          weekday: weekdayOf(today),
          hour,
          bucket: bucketForHour(hour),
          logDate: today,
          createdAt: Date.now(),
        });
      }
      return { ok: true as const };
    });
  },

  async setRestDay(args: { date?: string }): Promise<{ ok: true }> {
    return withStore((s) => {
      const date = args.date ?? todayNY();
      if (!s.restDays.includes(date)) s.restDays.push(date);
      if (date === todayNY()) {
        const today = todayNY();
        const remainingToday = 1440 - nowMinutesNY();
        const until = new Date(Date.now() + remainingToday * 60000);
        writeMute(s, { mode: "day", muteUntil: addDays(today, 1), muteUntilTs: until });
      }
      return { ok: true as const };
    });
  },

  async clearRestDay(args: { date?: string }): Promise<{ ok: true }> {
    return withStore((s) => {
      const date = args.date ?? todayNY();
      s.restDays = s.restDays.filter((d) => d !== date);
      if (date === todayNY()) {
        writeMute(s, { mode: null, muteUntil: null, muteUntilTs: null });
      }
      return { ok: true as const };
    });
  },

  async setWeeklyRestDay(args: { weekday: number | null }): Promise<{ ok: true }> {
    return withStore((s) => {
      ensureSettings(s);
      s.settings!.weeklyRestWeekday = args.weekday;
      return { ok: true as const };
    });
  },

  async setChallengeWeight(args: { weightLb: number | null }): Promise<{ ok: true }> {
    return withStore((s) => {
      ensureSettings(s);
      s.settings!.challengeWeightLb = args.weightLb;
      return { ok: true as const };
    });
  },

  async setSnooze(args: { minutes: number }): Promise<{ ok: true; untilTs: string; untilLabel: string }> {
    return withStore((s) => {
      const until = new Date(Date.now() + args.minutes * 60000);
      writeMute(s, { mode: "snooze", muteUntil: null, muteUntilTs: until });
      return { ok: true as const, untilTs: until.toISOString(), untilLabel: fmtDayTimeNY(until) };
    });
  },

  async setSnoozeUntil(args: { untilTs: string }): Promise<{ ok: true; untilTs: string; untilLabel: string }> {
    return withStore((s) => {
      const until = new Date(args.untilTs);
      writeMute(s, { mode: "snooze", muteUntil: null, muteUntilTs: until });
      return { ok: true as const, untilTs: until.toISOString(), untilLabel: fmtDayTimeNY(until) };
    });
  },

  async setMute(args: { mode: "day" | "week" }): Promise<{ ok: true }> {
    return withStore((s) => {
      const today = todayNY();
      const days = args.mode === "day" ? 1 : 7;
      const remainingToday = 1440 - nowMinutesNY();
      const until = new Date(Date.now() + (remainingToday + (days - 1) * 1440) * 60000);
      writeMute(s, {
        mode: args.mode,
        muteUntil: addDays(today, days),
        muteUntilTs: until,
      });
      return { ok: true as const };
    });
  },

  async clearMute(_args: Record<string, never>): Promise<{ ok: true }> {
    return withStore((s) => {
      writeMute(s, { mode: null, muteUntil: null, muteUntilTs: null });
      return { ok: true as const };
    });
  },

  async getNoseModeSettings(_args: Record<string, never>): Promise<NoseModeSettings> {
    return withStore((s) => {
      const merged: NoseModeSettings = { ...DEFAULT_NOSE_MODE, ...s.noseMode };
      if (!merged.defaultsV2) {
        // One-time migration: stores created under the original 1.0s
        // default get relaxed to the 0.5s v2 default exactly once.
        // After this the flag is set and the user's own setting —
        // whatever they pick — sticks.
        merged.minIntervalSec = 0.5;
        merged.defaultsV2 = true;
        s.noseMode = merged;
      }
      return { ...merged };
    });
  },

  async setNoseModeSettings(
    args: Partial<NoseModeSettings>,
  ): Promise<{ ok: true; settings: NoseModeSettings }> {
    return withStore((s) => {
      const next: NoseModeSettings = { ...DEFAULT_NOSE_MODE, ...s.noseMode };
      if (typeof args.minIntervalSec === "number" && Number.isFinite(args.minIntervalSec)) {
        // Snap to the slider's 0.05 steps and clamp to its range.
        const snapped = Math.round(args.minIntervalSec / 0.05) * 0.05;
        next.minIntervalSec = Math.min(3, Math.max(0.25, Math.round(snapped * 100) / 100));
      }
      if (typeof args.sound === "boolean") next.sound = args.sound;
      if (typeof args.speakEvery10 === "boolean") next.speakEvery10 = args.speakEvery10;
      if (typeof args.targetReps === "number") {
        next.targetReps = [0, 10, 20, 30].includes(args.targetReps) ? args.targetReps : 0;
      }
      if (typeof args.restSeconds === "number") {
        next.restSeconds = [30, 60, 90, 120].includes(args.restSeconds) ? args.restSeconds : 60;
      }
      if (typeof args.showQuickUnlock === "boolean") next.showQuickUnlock = args.showQuickUnlock;
      if (args.safetyAckAt === null) {
        next.safetyAckAt = null;
      } else if (
        typeof args.safetyAckAt === "number" &&
        Number.isFinite(args.safetyAckAt) &&
        args.safetyAckAt >= 0
      ) {
        next.safetyAckAt = Math.floor(args.safetyAckAt);
      }
      if (
        args.noseInputMode === "touch" ||
        args.noseInputMode === "bump" ||
        args.noseInputMode === "both"
      ) {
        next.noseInputMode = args.noseInputMode;
      }
      if (
        typeof args.noseBumpSensitivity === "number" &&
        Number.isFinite(args.noseBumpSensitivity)
      ) {
        next.noseBumpSensitivity = Math.min(1, Math.max(0, args.noseBumpSensitivity));
      }
      if (
        typeof args.noseStartDelaySec === "number" &&
        Number.isFinite(args.noseStartDelaySec)
      ) {
        next.noseStartDelaySec = Math.min(30, Math.max(0, Math.round(args.noseStartDelaySec)));
      }
      if (
        typeof args.noseGestureTaps === "number" &&
        Number.isFinite(args.noseGestureTaps)
      ) {
        next.noseGestureTaps = Math.min(6, Math.max(2, Math.round(args.noseGestureTaps)));
      }
      // defaultsV2 is deliberately not settable here: it is managed
      // only by the one-time migration in getNoseModeSettings.
      s.noseMode = next;
      return { ok: true as const, settings: { ...next } };
    });
  },

  async dailyRefresh(_args: Record<string, never>): Promise<{ ok: true; date: string }> {
    return withStore((s) => {
      ensureGoal(s);
      ensureExercises(s);
      ensureSettings(s);
      const today = todayNY();
      if (!s.snapshots.some((x) => x.date === today)) {
        s.snapshots.push({
          date: today,
          pushupsTotal: s.logs.filter((r) => r.exercise === "pushups").reduce((sum, r) => sum + r.reps, 0),
          squatsTotal: s.logs.filter((r) => r.exercise === "squats").reduce((sum, r) => sum + r.reps, 0),
          situpsTotal: s.logs.filter((r) => r.exercise === "situps").reduce((sum, r) => sum + r.reps, 0),
        });
      }
      return { ok: true as const, date: today };
    });
  },
};
