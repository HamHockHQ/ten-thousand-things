// Form-input attributes for the action request fields the UI spreads onto
// <input> elements. In the Muse space build these are generated from the
// server's zod request schemas by the `actionFields` macro; the values here
// are the same attributes those schemas produce (see the ported action
// definitions in local-actions.ts, whose limits match the server's):
//
//   logSet.reps                 int 1..1000
//   addExercise.name            string 1..40
//   addExercise.dailyTarget     int 0..10000 (optional)
//   setDailyTarget.dailyTarget  int 0..10000
//   setReminderInterval         int 5..120
//   setChallengeWeight.weightLb int 1..200 (nullable)
//   setDayEnd.dayEndMinutes     int 720..1560
//
// Only the entries the UI actually reads are listed.
export const FIELDS = {
  setDailyTarget: {
    dailyTarget: { name: "dailyTarget", type: "number", step: 1, required: true, min: 0, max: 10000 },
  },
  setReminderInterval: {
    intervalMinutes: { name: "intervalMinutes", type: "number", step: 1, required: true, min: 5, max: 120 },
  },
  setChallengeWeight: {
    weightLb: { name: "weightLb", type: "number", step: 1, min: 1, max: 200 },
  },
  addExercise: {
    name: { name: "name", minLength: 1, required: true, maxLength: 40 },
    dailyTarget: { name: "dailyTarget", type: "number", step: 1, min: 0, max: 10000 },
  },
  setDayEnd: {
    dayEndMinutes: { name: "dayEndMinutes", type: "number", step: 1, required: true, min: 720, max: 1560 },
  },
} as const;
