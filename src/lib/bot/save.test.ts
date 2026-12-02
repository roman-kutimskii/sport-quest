/** saveFromExtraction: idempotency per link and the quiet (admin retry) acknowledgement. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TelegramLink } from "@/lib/db";

type ReportDay = { userId: string; questId: string; date: Date };
type FakeReport = ReportDay & { linkId: string | null; activityTypes: string[]; bingoKey: string | null };
const reports: FakeReport[] = [];
const linkUpdate = vi.fn(async () => ({}));
const reportForDay = (day: ReportDay) => reports.find((r) =>
  r.userId === day.userId && r.questId === day.questId && r.date.getTime() === day.date.getTime(),
);
const findFirst = vi.fn(async ({ where }: { where: ReportDay }) => reportForDay(where) ?? null);

vi.mock("@/lib/db", () => ({
  Prisma: {},
  ReportKind: { ACTIVITY: "ACTIVITY", BINGO: "BINGO", STEPS: "STEPS" },
  ReportSource: { WEB: "WEB", TELEGRAM: "TELEGRAM" },
  ReportStatus: { PENDING: "PENDING", APPROVED: "APPROVED", REJECTED: "REJECTED" },
  TelegramLinkStatus: { RECEIVED: "RECEIVED", SKIPPED: "SKIPPED", ASKED: "ASKED", SAVED: "SAVED", UNDONE: "UNDONE", FAILED: "FAILED" },
  prisma: {
    report: {
      findMany: vi.fn(async ({ where }: { where: { linkId: string } }) => reports.filter((r) => r.linkId === where.linkId)),
      findFirst,
    },
    telegramLink: { update: linkUpdate },
  },
}));

const createReport = vi.fn(async (input: {
  userId: string; quest: { id: string }; date: string; linkId: string; activityTypes: string[]; bingoKey: string | null;
}) => {
  const day = { userId: input.userId, questId: input.quest.id, date: new Date(input.date) };
  const hadPriorReport = !!reportForDay(day);
  const r = { ...day, linkId: input.linkId, activityTypes: input.activityTypes, bingoKey: input.bingoKey };
  reports.push(r);
  return { ok: true as const, created: [r], hadPriorReport };
});
vi.mock("@/lib/reports/create", () => ({ createReport }));
vi.mock("@/lib/quest", () => ({
  getActiveQuest: vi.fn(async () => ({ id: "q1" })),
  getUserBreakdown: vi.fn(async () => null),
  questDates: vi.fn(() => ({ start: "2026-12-01", end: "2027-02-28", today: "2026-12-15" })),
}));

const { parseStoredExtraction, saveFromExtraction } = await import("./ingest");

const api = {
  setMessageReaction: vi.fn(async () => true),
  sendMessage: vi.fn(async () => ({ message_id: 99 })),
  editMessageText: vi.fn(async () => ({})),
};
const deps = { api, llm: {}, limiter: {}, cfg: { publicUrl: "https://example.test", mode: "live" } } as unknown as Parameters<typeof saveFromExtraction>[0];

const link = { id: "L1", chatId: "-1001", messageId: 5, threadId: null, userId: "U1", replyMessageId: null } as unknown as TelegramLink;

const stored = parseStoredExtraction({
  is_report: true, confidence: 0.95, date: null, activity_types: ["run"], steps: null,
  bingo_key: null, bingo_explicit: false, bingo_confidence: 0, summary_ru: "бег",
  resolvedDate: "2026-12-13", proofUrls: ["/uploads/a.jpg"], hasMedia: true, videoTooLarge: false, text: "Погодите, я только села", mentions: [],
})!;
const day = { userId: "U1", questId: "q1", date: new Date("2026-12-13") };

describe("saveFromExtraction", () => {
  beforeEach(() => {
    reports.length = 0;
    vi.clearAllMocks();
  });

  it("files a message only once, however often it is saved", async () => {
    await saveFromExtraction(deps, link, stored, { quiet: true });
    await saveFromExtraction(deps, link, stored, { quiet: true });
    await saveFromExtraction(deps, link, stored);
    expect(createReport).toHaveBeenCalledTimes(1);
    expect(reports).toHaveLength(1);
    expect(api.setMessageReaction).toHaveBeenCalledTimes(3);
    for (let i = 1; i <= 3; i++) {
      expect(api.setMessageReaction).toHaveBeenNthCalledWith(i, { chatId: "-1001", messageId: 5, emoji: "☃" });
    }
    expect(linkUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "SAVED", error: null }) }));
  });

  it("recovers a repeat reaction when the first report was on the website and the link has no saved decision", async () => {
    reports.push({ ...day, linkId: null, activityTypes: [], bingoKey: "birds" });
    reports.push({ ...day, linkId: "L1", activityTypes: ["run"], bingoKey: null });
    const next = await saveFromExtraction(deps, link, stored, { quiet: true });
    expect(createReport).not.toHaveBeenCalled();
    expect(next.savedActivityTypes).toEqual(["run"]);
    expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { ...day, status: { not: "REJECTED" } },
    }));
    expect(api.setMessageReaction).toHaveBeenCalledWith({ chatId: "-1001", messageId: 5, emoji: "👌" });
    expect(api.sendMessage).not.toHaveBeenCalled();
  });

  it("keeps the same-date repeat reaction on a quiet retry, even after the earlier report disappears", async () => {
    await saveFromExtraction(deps, link, { ...stored, activity_types: [], outdoor_meters: 1000 });
    const second = { ...link, id: "L2", messageId: 6 };
    const saved = await saveFromExtraction(deps, second, stored);
    expect(api.setMessageReaction).toHaveBeenNthCalledWith(1, { chatId: "-1001", messageId: 5, emoji: "☃" });
    expect(api.setMessageReaction).toHaveBeenNthCalledWith(2, { chatId: "-1001", messageId: 6, emoji: "👌" });

    reports.shift();
    await saveFromExtraction(deps, second, saved, { quiet: true });
    expect(api.setMessageReaction).toHaveBeenNthCalledWith(3, { chatId: "-1001", messageId: 6, emoji: "👌" });
    expect(findFirst).not.toHaveBeenCalled();
    expect(createReport).toHaveBeenCalledTimes(2);
  });

  it("a quiet save reacts instead of replying, even when a reply would carry a note", async () => {
    await saveFromExtraction(deps, link, { ...stored, videoTooLarge: true }, { quiet: true });
    expect(api.setMessageReaction).toHaveBeenCalledWith({ chatId: "-1001", messageId: 5, emoji: "☃" });
    expect(api.sendMessage).not.toHaveBeenCalled();
    expect(api.editMessageText).not.toHaveBeenCalled();
  });

  it("records a measured outdoor distance without inventing a workout", async () => {
    await saveFromExtraction(deps, link, { ...stored, activity_types: [], outdoor_meters: 500 });
    expect(createReport).toHaveBeenCalledWith(expect.objectContaining({ activityTypes: [], outdoorMeters: 500 }));
  });

  it("offers an inferred standalone bingo without crediting an activity", async () => {
    await saveFromExtraction(deps, link, { ...stored, activity_types: [], bingo_key: "birds", bingo_confidence: 0.8 });
    expect(createReport).not.toHaveBeenCalled();
    expect(api.sendMessage).toHaveBeenCalledWith(expect.objectContaining({ text: expect.stringMatching(/Похоже на бинго/) }));
    expect(linkUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "ASKED" }) }));
  });

  it("requires an actual proof attachment to save a standalone bingo", async () => {
    await saveFromExtraction(deps, link, { ...stored, proofUrls: [], activity_types: [], bingo_key: "birds", bingo_confidence: 1, bingo_explicit: true });
    expect(createReport).not.toHaveBeenCalled();
    expect(api.sendMessage).toHaveBeenCalledWith(expect.objectContaining({ text: expect.stringMatching(/Приложи фото кормушки/) }));
    expect(linkUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "SKIPPED" }) }));
  });

  it("a normal save still replies when there is something to explain", async () => {
    await saveFromExtraction(deps, link, { ...stored, videoTooLarge: true });
    expect(api.sendMessage).toHaveBeenCalledTimes(1);
    expect(api.setMessageReaction).not.toHaveBeenCalled();
  });
});
