import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Quest } from "@/lib/db";

const tx = {
  $queryRaw: vi.fn(),
  report: { findMany: vi.fn(), create: vi.fn(), update: vi.fn() },
};
vi.mock("@/lib/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db")>()),
  prisma: { $transaction: (fn: (db: typeof tx) => Promise<unknown>) => fn(tx) },
}));
vi.mock("@/lib/quest", () => ({
  questDates: () => ({ start: "2026-12-01", end: "2027-02-28", today: "2027-02-28" }),
}));

const { createReport } = await import("./create");
const quest: Quest = {
  id: "winter", title: "Зима", startDate: new Date("2026-12-01"), endDate: new Date("2027-02-28"),
  timezone: "Europe/Moscow", autoApprove: true, resultsPublished: false, isActive: true,
};
const base = { quest, userId: "user", date: "2027-01-01" };

describe("winter report submission", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    tx.report.findMany.mockResolvedValue([]);
    tx.report.create.mockImplementation(({ data }) => data);
  });

  it("records outdoor distance without claiming an activity or inventing a step count", async () => {
    const result = await createReport({ ...base, outdoorMeters: 4200 });
    expect(result).toMatchObject({ ok: true, created: [{ kind: "STEPS", steps: null, outdoorSteps: null, outdoorMeters: 4200 }] });
  });

  it("includes outdoor steps in the total and rejects contradictory totals", async () => {
    expect(await createReport({ ...base, activityType: "walk", outdoorSteps: 10500 })).toMatchObject({
      ok: true, created: [{ kind: "ACTIVITY", steps: 10500, outdoorSteps: 10500 }],
    });
    expect(await createReport({ ...base, steps: 8000, outdoorSteps: 9000 })).toMatchObject({ ok: false });
    expect(await createReport({ ...base, activityType: "walk", outdoorSteps: 9900 })).toMatchObject({ ok: false });
    expect(tx.report.create).toHaveBeenCalledTimes(1);
  });

  it("merges the larger outdoor total for each unit independently", async () => {
    tx.report.findMany.mockResolvedValue([{
      id: "r", kind: "ACTIVITY", source: "TELEGRAM", activityTypes: ["run"],
      steps: 3000, outdoorSteps: 3000, outdoorMeters: 4000,
    }]);
    const result = await createReport({ ...base, source: "TELEGRAM", mergeSameDayActivity: true, outdoorSteps: 5000, outdoorMeters: 3200 });
    expect(result).toMatchObject({ ok: true, hadPriorReport: true });
    expect(tx.report.update).toHaveBeenCalledWith({ where: { id: "r" }, data: { steps: 5000, outdoorSteps: 5000 } });
    expect(tx.report.create).not.toHaveBeenCalled();
  });

  it("checks for earlier reports by participant, quest and report date, excluding rejections", async () => {
    const result = await createReport({ ...base, source: "TELEGRAM", mergeSameDayActivity: true, activityType: "run" });
    expect(result).toMatchObject({ ok: true, hadPriorReport: false });
    expect(tx.report.findMany).toHaveBeenCalledWith({
      where: { userId: base.userId, questId: quest.id, date: new Date(base.date), status: { not: "REJECTED" } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
  });

  it("keeps the first reaction if another save of the same message already committed", async () => {
    tx.report.findMany.mockResolvedValue([{ kind: "ACTIVITY", linkId: "first", activityTypes: ["run"] }]);
    const result = await createReport({ ...base, linkId: "first", mergeSameDayActivity: true, activityType: "run" });
    expect(result).toMatchObject({ ok: true, hadPriorReport: false, created: [] });
  });

  it.each(["BINGO", "STEPS"])("counts an earlier %s when recording the first activity", async (kind) => {
    tx.report.findMany.mockResolvedValue([{ kind, source: "WEB" }]);
    const result = await createReport({ ...base, source: "TELEGRAM", mergeSameDayActivity: true, activityType: "run" });
    expect(result).toMatchObject({ ok: true, hadPriorReport: true, created: [{ kind: "ACTIVITY" }] });
  });

  it("counts an earlier activity when recording a standalone bingo", async () => {
    tx.report.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([{ kind: "ACTIVITY" }]);
    const result = await createReport({ ...base, source: "TELEGRAM", mergeSameDayActivity: true, bingoKey: "birds", proofUrls: ["/uploads/birds.jpg"] });
    expect(result).toMatchObject({ ok: true, hadPriorReport: true, created: [{ kind: "BINGO" }] });
  });

  it("requires bingo evidence and stores metrics once when an activity accompanies it", async () => {
    const claim = { ...base, bingoKey: "hill", activityType: "run", outdoorMeters: 3500 };
    expect(await createReport(claim)).toMatchObject({ ok: false });
    const result = await createReport({ ...claim, proofUrls: ["/uploads/hill.gpx"] });
    expect(result).toMatchObject({ ok: true, created: [{ kind: "ACTIVITY", outdoorMeters: 3500 }, { kind: "BINGO", bingoKey: "hill" }] });
    expect(tx.report.create.mock.calls[1][0].data).not.toHaveProperty("outdoorMeters");
  });

  it.each(["birds", "frost"])("requires a photo for %s on the website and in the bot", async (bingoKey) => {
    for (const source of ["WEB", "TELEGRAM"] as const) {
      const claim = { ...base, bingoKey, source };
      expect(await createReport({ ...claim, proofUrls: ["/uploads/route.gpx", "/uploads/clip.mov"] })).toMatchObject({ ok: false });
      expect(await createReport({ ...claim, proofUrls: ["/uploads/clip.mov", "/uploads/winter.jpg"] })).toMatchObject({ ok: true });
    }
  });

  it("accepts a track for a tracked bingo but video alone only for an activity", async () => {
    const claim = { ...base, bingoKey: "glide", source: "TELEGRAM" as const };
    expect(await createReport({ ...claim, proofUrls: ["/uploads/track.GPX"] })).toMatchObject({ ok: true });
    expect(await createReport({ ...claim, proofUrls: ["/uploads/clip.mp4"] })).toMatchObject({ ok: false });
    expect(await createReport({ ...base, activityType: "ski", proofUrls: ["/uploads/clip.mp4"] })).toMatchObject({ ok: true });
  });

  it("rejects another bingo on the same date, or the same task on another date", async () => {
    tx.report.findMany.mockResolvedValue([{ bingoKey: "hill", date: new Date(base.date) }]);
    const claim = { ...base, proofUrls: ["/uploads/winter.jpg"] };
    expect(await createReport({ ...claim, bingoKey: "birds" })).toMatchObject({ ok: false });
    expect(await createReport({ ...claim, bingoKey: "hill", date: "2027-01-02" })).toMatchObject({ ok: false });
    expect(tx.report.create).not.toHaveBeenCalled();
  });
});
