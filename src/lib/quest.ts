import { cache } from "react";
import { prisma, type Report } from "@/lib/db";
import { computeScore, type ScoreBreakdown, type ScoringReport } from "@/lib/scoring";
import { toDateStr, todayInTz } from "@/lib/scoring/dates";
import { BINGO_TASKS } from "@/lib/bingo";

export const getActiveQuest = cache(async () => {
  const quest = await prisma.quest.findFirst({ where: { isActive: true }, orderBy: { startDate: "desc" } });
  if (!quest) throw new Error("No active quest. Apply the database migrations.");
  return quest;
});

export type Quest = Awaited<ReturnType<typeof getActiveQuest>>;

export function questDates(quest: Quest) {
  return {
    start: toDateStr(quest.startDate),
    end: toDateStr(quest.endDate),
    today: todayInTz(quest.timezone),
  };
}

function toScoring(r: Report): ScoringReport {
  return {
    id: r.id, kind: r.kind, date: toDateStr(r.date), createdAt: r.createdAt.toISOString(),
    status: r.status, bingoKey: r.bingoKey, steps: r.steps,
    outdoorSteps: r.outdoorSteps, outdoorMeters: r.outdoorMeters,
  };
}

export type LeaderboardRow = {
  user: { id: string; name: string; avatarEmoji: string; isAdmin: boolean };
  score: ScoreBreakdown;
  rank: number;
  pendingCount: number;
};

export const getLeaderboard = cache(async (quest: Quest): Promise<LeaderboardRow[]> => {
  const { start, end, today } = questDates(quest);
  const users = await prisma.user.findMany({
    where: { isActive: true },
    include: {
      reports: { where: { questId: quest.id } },
      adjustments: { where: { questId: quest.id } },
    },
    orderBy: { name: "asc" },
  });
  const rows = users.map((u) => ({
    user: { id: u.id, name: u.name, avatarEmoji: u.avatarEmoji, isAdmin: u.isAdmin },
    score: computeScore({
      reports: u.reports.map(toScoring),
      adjustments: u.adjustments.map((a) => ({ delta: a.delta })),
      questStart: start, questEnd: end, today,
    }),
    pendingCount: u.reports.filter((r) => r.status === "PENDING").length,
    rank: 0,
  }));
  rows.sort((a, b) => b.score.total - a.score.total || b.score.activeDayCount - a.score.activeDayCount || a.user.name.localeCompare(b.user.name));
  let rank = 0, prev = Number.NaN;
  rows.forEach((r, i) => { if (r.score.total !== prev) { rank = i + 1; prev = r.score.total; } r.rank = rank; });
  return rows;
});

export const getUserBreakdown = cache(async (quest: Quest, userId: string) => {
  const { start, end, today } = questDates(quest);
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      reports: {
        where: { questId: quest.id },
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        include: { link: { select: { chatId: true, messageId: true, threadId: true } } },
      },
      adjustments: { where: { questId: quest.id }, orderBy: { createdAt: "desc" } },
    },
  });
  if (!user) return null;
  const score = computeScore({
    reports: user.reports.map(toScoring),
    adjustments: user.adjustments.map((a) => ({ delta: a.delta })),
    questStart: start, questEnd: end, today,
  });
  return { user, score, reports: user.reports, adjustments: user.adjustments };
});

export type Nominations = {
  northLord: LeaderboardRow | null;
  yeti: LeaderboardRow | null;
  bingoMaster: { row: LeaderboardRow; completedOn: string } | null;
};

export function computeNominations(rows: LeaderboardRow[]): Nominations {
  const byTotal = [...rows].sort((a, b) => b.score.total - a.score.total);
  const maxSteps = Math.max(0, ...rows.map((r) => r.score.totalOutdoorSteps));
  const maxMeters = Math.max(0, ...rows.map((r) => r.score.totalOutdoorMeters));
  // The rules provide no step-to-distance conversion. Award automatically only for a clear leader.
  const yetis = rows.filter(({ score }) =>
    (maxSteps > 0 || maxMeters > 0) && score.totalOutdoorSteps === maxSteps && score.totalOutdoorMeters === maxMeters,
  );
  const masters = rows
    .filter((r) => r.score.bingoCompleted.length >= BINGO_TASKS.length)
    .map((row) => ({
      row,
      completedOn: row.score.bingoCompleted.map((b) => b.date).sort().at(-1)!,
      submittedAt: row.score.bingoCompleted.map((b) => b.createdAt ?? "").sort().at(-1)!,
    }))
    .sort((a, b) => a.completedOn.localeCompare(b.completedOn) || a.submittedAt.localeCompare(b.submittedAt));
  return {
    northLord: byTotal[0]?.score.total > 0 ? byTotal[0] : null,
    yeti: yetis.length === 1 ? yetis[0] : null,
    bingoMaster: masters[0] ?? null,
  };
}
