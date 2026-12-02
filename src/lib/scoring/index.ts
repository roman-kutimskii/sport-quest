import { BINGO_POINTS, isBingoKey } from "@/lib/bingo";
import { addDays } from "./dates";

export { addDays, daysBetween, todayInTz, toDateStr, formatRuDate, weekdayShortRu, RU_MONTHS } from "./dates";

export type ScoringReport = {
  id: string;
  kind: "ACTIVITY" | "BINGO" | "STEPS";
  date: string; // "YYYY-MM-DD"
  createdAt?: string; // UTC submission timestamp, for tied bingo completion dates
  status: "PENDING" | "APPROVED" | "REJECTED";
  bingoKey?: string | null;
  steps?: number | null;
  outdoorSteps?: number | null;
  outdoorMeters?: number | null;
};
export type ScoringAdjustment = { delta: number };
export type ScoringInput = {
  reports: ScoringReport[];
  adjustments: ScoringAdjustment[];
  questStart: string;
  questEnd: string;
  today: string;
};
export type StreakAward = { type: "STREAK_3" | "STREAK_5" | "STREAK_7"; date: string; points: number };
export type DayInfo = {
  active: boolean;
  bingoKey?: string;
  awards: StreakAward["type"][];
  steps?: number;
  pending?: boolean;
};
export type ScoreBreakdown = {
  activeDays: string[];
  activeDayCount: number;
  streakBonus: number;
  awards: StreakAward[];
  bingoCompleted: { key: string; date: string; reportId: string; createdAt?: string }[];
  bingoPoints: number;
  adjustments: number;
  total: number;
  currentStreak: number;
  totalSteps: number;
  totalOutdoorSteps: number;
  totalOutdoorMeters: number;
  icebreakerUntil: string | null;
  dayMap: Record<string, DayInfo>;
};

// Only the highest milestone reached within one streak counts (3 → 2, 5 → 5, 7 → 10, not summed).
// Each award records the increment over the previous milestone.
export const STREAK_MILESTONES: Record<number, { type: StreakAward["type"]; total: number }> = {
  3: { type: "STREAK_3", total: 2 },
  5: { type: "STREAK_5", total: 5 },
  7: { type: "STREAK_7", total: 10 },
};
const ICEBREAKER_DAYS = 7;

const inRange = (d: string, start: string, end: string) => d >= start && d <= end;
const byDateThenId = (a: ScoringReport, b: ScoringReport) =>
  a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;

export function computeScore(input: ScoringInput): ScoreBreakdown {
  const { questStart, questEnd, today } = input;
  const lastDay = today < questEnd ? today : questEnd;

  const approved = input.reports
    .filter((r) => r.status === "APPROVED" && inRange(r.date, questStart, lastDay))
    .sort(byDateThenId);
  const pendingDays = new Set(
    input.reports
      .filter((r) => r.status === "PENDING" && inRange(r.date, questStart, lastDay))
      .map((r) => r.date),
  );

  // Counts are daily snapshots. Only explicitly reported outdoor walking/running contributes to Yeti.
  const activeSet = new Set<string>();
  const dailyTotals = new Map<string, { steps: number; outdoorSteps: number; outdoorMeters: number }>();
  for (const r of approved) {
    const day = dailyTotals.get(r.date) ?? { steps: 0, outdoorSteps: 0, outdoorMeters: 0 };
    day.outdoorSteps = Math.max(day.outdoorSteps, r.outdoorSteps ?? 0);
    day.outdoorMeters = Math.max(day.outdoorMeters, r.outdoorMeters ?? 0);
    day.steps = Math.max(day.steps, r.steps ?? 0, day.outdoorSteps);
    dailyTotals.set(r.date, day);
    if (r.kind === "ACTIVITY") activeSet.add(r.date);
  }

  // Bingo: one per key, one per date; first by (date, id) wins
  const bingoCompleted: ScoreBreakdown["bingoCompleted"] = [];
  const usedKeys = new Set<string>();
  const usedDates = new Set<string>();
  for (const r of approved) {
    if (r.kind !== "BINGO" || !r.bingoKey || !isBingoKey(r.bingoKey)) continue;
    if (usedKeys.has(r.bingoKey) || usedDates.has(r.date)) continue;
    usedKeys.add(r.bingoKey);
    usedDates.add(r.date);
    activeSet.add(r.date);
    bingoCompleted.push({ key: r.bingoKey, date: r.date, reportId: r.id, createdAt: r.createdAt });
  }
  const activeDays = [...activeSet].sort();
  const bingoByDate = new Map(bingoCompleted.map((b) => [b.date, b.key]));

  // Streak walk
  const awards: StreakAward[] = [];
  const dayMap: Record<string, DayInfo> = {};
  let counter = 0; // resetting award counter
  let awardedInStreak = 0; // highest milestone value already granted in the current counter cycle
  let raw = 0; // real consecutive count
  let currentStreak = 0;
  let lastStreak7: string | null = null;
  let totalSteps = 0;
  let totalOutdoorSteps = 0;
  let totalOutdoorMeters = 0;
  for (let d = questStart; d <= lastDay; d = addDays(d, 1)) {
    const active = activeSet.has(d);
    const info: DayInfo = { active, awards: [] };
    if (active) {
      counter += 1;
      raw += 1;
      const award = STREAK_MILESTONES[counter];
      if (award) {
        awards.push({ type: award.type, date: d, points: award.total - awardedInStreak });
        awardedInStreak = award.total;
        info.awards.push(award.type);
        if (award.type === "STREAK_7") {
          lastStreak7 = d;
          counter = 0;
          awardedInStreak = 0;
        }
      }
      currentStreak = raw;
    } else {
      counter = 0;
      raw = 0;
      awardedInStreak = 0;
      // Today being inactive does not break the displayed streak (ending yesterday).
      if (d !== today) currentStreak = 0;
      if (pendingDays.has(d)) info.pending = true;
    }
    const bk = bingoByDate.get(d);
    if (bk) info.bingoKey = bk;
    const daily = dailyTotals.get(d);
    if (daily) {
      if (daily.steps > 0) info.steps = daily.steps;
      totalSteps += daily.steps;
      totalOutdoorSteps += daily.outdoorSteps;
      totalOutdoorMeters += daily.outdoorMeters;
    }
    dayMap[d] = info;
  }
  if (today > questEnd) currentStreak = 0;

  const streakBonus = awards.reduce((s, a) => s + a.points, 0);
  const bingoPoints = bingoCompleted.length * BINGO_POINTS;
  const adjustments = input.adjustments.reduce((s, a) => s + a.delta, 0);
  const activeDayCount = activeDays.length;

  let icebreakerUntil: string | null = null;
  if (lastStreak7) {
    const until = addDays(lastStreak7, ICEBREAKER_DAYS - 1);
    if (until >= today) icebreakerUntil = until;
  }

  return {
    activeDays,
    activeDayCount,
    streakBonus,
    awards,
    bingoCompleted,
    bingoPoints,
    adjustments,
    total: activeDayCount + streakBonus + bingoPoints + adjustments,
    currentStreak,
    totalSteps,
    totalOutdoorSteps,
    totalOutdoorMeters,
    icebreakerUntil,
    dayMap,
  };
}
