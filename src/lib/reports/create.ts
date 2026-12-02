import { prisma, ReportKind, ReportSource, ReportStatus, type Report } from "@/lib/db";
import { acceptsBingoProof, ACTIVITY_TYPES, bingoProofHint, bingoProofKind, isBingoKey } from "@/lib/bingo";
import { questDates, type Quest } from "@/lib/quest";
import { toDateStr } from "@/lib/scoring/dates";

const ACTIVITY_KEYS = ACTIVITY_TYPES.map((t) => t.key);

/**
 * One implementation of «record a report» shared by the website form and the Telegram bot,
 * so validation and the bingo uniqueness rules live in one place.
 */
export type CreateReportInput = {
  userId: string;
  quest: Quest;
  /** YYYY-MM-DD in the quest timezone. */
  date: string;
  /** Single activity (bot path); ignored when `activityTypes` is non-empty. */
  activityType?: string | null;
  /** Several activities recorded as one report (website form). */
  activityTypes?: string[];
  steps?: number | null;
  /** Daily totals specifically for walking and running outdoors. */
  outdoorSteps?: number | null;
  outdoorMeters?: number | null;
  bingoKey?: string | null;
  comment?: string | null;
  proofUrls?: string[];
  source?: ReportSource;
  /** TelegramLink id for bot-created reports. */
  linkId?: string | null;
  /**
   * Bot behaviour: when the author already has a non-rejected ACTIVITY report on that date, do not
   * create a second one. Steps are written onto the existing report if it has none, new activity
   * types are appended to its list; proofs are appended only when that report was also bot-created.
   */
  mergeSameDayActivity?: boolean;
};

export type CreateReportResult =
  | {
      ok: true;
      /** Reports created by this call. */
      created: Report[];
      /** Whether the bot's same-day lookup found any non-rejected report before this submission. */
      hadPriorReport: boolean;
      /** Set when `mergeSameDayActivity` found an existing activity report for the day. */
      existingActivity?: Report;
    }
  | { ok: false; error: string };

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function createReport(input: CreateReportInput): Promise<CreateReportResult> {
  const { quest, userId } = input;
  const { start, end, today } = questDates(quest);
  const date = input.date;
  const activityTypes = [...new Set(input.activityTypes?.length ? input.activityTypes : input.activityType ? [input.activityType] : [])];
  const bingoKey = input.bingoKey || null;
  const outdoorSteps = input.outdoorSteps ?? null;
  const outdoorMeters = input.outdoorMeters ?? null;
  const steps = input.steps ?? outdoorSteps;
  const comment = (input.comment ?? "").trim().slice(0, 500) || null;
  const proofUrls = input.proofUrls ?? [];
  const source = input.source ?? ReportSource.WEB;
  const linkId = input.linkId ?? null;

  const dateValue = new Date(`${date}T00:00:00.000Z`);
  if (!DATE_RE.test(date) || toDateStr(dateValue) !== date) return { ok: false, error: "Укажи дату" };
  if (date < start || date > end) return { ok: false, error: "Дата вне сроков квеста" };
  if (date > today) return { ok: false, error: "Нельзя отчитаться за будущее 🙂" };
  if (steps !== null && (!Number.isInteger(steps) || steps < 0 || steps > 200000)) return { ok: false, error: "Шаги: введи число" };

  if (outdoorSteps !== null && (!Number.isInteger(outdoorSteps) || outdoorSteps < 0 || (steps !== null && outdoorSteps > steps))) {
    return { ok: false, error: "Уличные шаги должны быть целым числом в пределах общего количества шагов" };
  }
  if (outdoorMeters !== null && (!Number.isInteger(outdoorMeters) || outdoorMeters < 0 || outdoorMeters > 2147483647)) {
    return { ok: false, error: "Укажи корректное расстояние на улице" };
  }

  // Metrics alone contribute to the totals, without claiming a day of activity.
  const hasActivity = activityTypes.length > 0;
  const stepsOnly = !bingoKey && !hasActivity;
  if (stepsOnly && !steps && !outdoorMeters) return { ok: false, error: "Выбери тип активности" };
  if (activityTypes.some((k) => !ACTIVITY_KEYS.includes(k))) return { ok: false, error: "Неизвестный тип активности" };
  if (bingoKey && !isBingoKey(bingoKey)) return { ok: false, error: "Неизвестное задание бинго" };

  const walkingSteps = outdoorSteps ?? steps;
  if (!bingoKey && activityTypes.length === 1 && activityTypes[0] === "walk" && walkingSteps !== null && walkingSteps < 10000) {
    return { ok: false, error: "Для зачёта прогулки нужно от 10 000 шагов. Чтобы сохранить только шаги или километры, сними отметку «Прогулка»." };
  }
  if (bingoKey && !proofUrls.some((url) => acceptsBingoProof(bingoKey, bingoProofKind(url)))) {
    return { ok: false, error: bingoProofHint(bingoKey) };
  }

  const status = quest.autoApprove ? ReportStatus.APPROVED : ReportStatus.PENDING;
  const reportData = { userId, questId: quest.id, date: dateValue, comment, proofUrls, status, source, linkId };
  const metrics = { steps, outdoorSteps, outdoorMeters };

  return prisma.$transaction<CreateReportResult>(async (tx) => {
    // Check and write under one participant lock so simultaneous site and bot submissions
    // cannot both claim the same bingo task or day, or lose a same-day update.
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR NO KEY UPDATE`;
    if (bingoKey) {
      const existing = await tx.report.findMany({
        where: { userId, questId: quest.id, kind: ReportKind.BINGO, status: { not: ReportStatus.REJECTED } },
        select: { bingoKey: true, date: true },
      });
      if (existing.some((r) => r.bingoKey === bingoKey)) return { ok: false, error: "Это задание бинго уже закрыто (или ждёт проверки)" };
      if (existing.some((r) => toDateStr(r.date) === date)) return { ok: false, error: "В этот день уже есть задание бинго — по правилам только одно в день" };
    }

    const priorReports = input.mergeSameDayActivity ? await tx.report.findMany({
      where: { userId, questId: quest.id, date: dateValue, status: { not: ReportStatus.REJECTED } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    }) : [];
    let existingActivity: Report | undefined;
    if (hasActivity || stepsOnly) {
      existingActivity = priorReports.find((report) => report.kind === ReportKind.ACTIVITY);
      // Steps-only on a day that already has a steps-only row: keep one row with the larger count.
      if (!existingActivity && stepsOnly) {
        existingActivity = priorReports.find((report) => report.kind === ReportKind.STEPS);
      }
    }

    const out: Report[] = [];
    if (existingActivity) {
      const patch: Partial<Pick<Report, "steps" | "outdoorSteps" | "outdoorMeters" | "proofUrls" | "activityTypes">> = {};
      if (existingActivity.kind === ReportKind.ACTIVITY && activityTypes.some((k) => !existingActivity!.activityTypes.includes(k))) {
        patch.activityTypes = [...existingActivity.activityTypes, ...activityTypes.filter((k) => !existingActivity!.activityTypes.includes(k))];
      }
      if (steps && (existingActivity.steps ?? 0) < steps && (!existingActivity.steps || existingActivity.kind === ReportKind.STEPS)) patch.steps = steps;
      if (outdoorSteps !== null && outdoorSteps > (existingActivity.outdoorSteps ?? 0)) {
        patch.outdoorSteps = outdoorSteps;
        if (outdoorSteps > (existingActivity.steps ?? 0)) patch.steps = steps;
      }
      if (outdoorMeters !== null && outdoorMeters > (existingActivity.outdoorMeters ?? 0)) patch.outdoorMeters = outdoorMeters;
      if (existingActivity.source === ReportSource.TELEGRAM && proofUrls.length) {
        patch.proofUrls = [...existingActivity.proofUrls, ...proofUrls.filter((u) => !existingActivity!.proofUrls.includes(u))];
      }
      if (Object.keys(patch).length) existingActivity = await tx.report.update({ where: { id: existingActivity.id }, data: patch });
    } else if (hasActivity) {
      out.push(await tx.report.create({
        data: { ...reportData, ...metrics, kind: ReportKind.ACTIVITY, activityTypes },
      }));
    } else if (stepsOnly) {
      // A metrics-only report contributes to the walking/running totals.
      out.push(await tx.report.create({
        data: { ...reportData, ...metrics, kind: ReportKind.STEPS },
      }));
    }
    if (bingoKey) {
      out.push(await tx.report.create({
        data: {
          ...reportData, kind: ReportKind.BINGO, bingoKey,
          ...(!hasActivity && metrics),
        },
      }));
    }
    const first = priorReports[0];
    const hadPriorReport = !!first && (!linkId || first.linkId !== linkId);
    return { ok: true, created: out, existingActivity, hadPriorReport };
  });
}
