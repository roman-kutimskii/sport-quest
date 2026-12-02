import { describe, expect, it } from "vitest";
import {
  fmtDateShort,
  fmtSteps,
  pluralRu,
  renderHelp,
  renderMe,
  renderPrivateOnlyGroup,
  renderReplyAsk,
  renderReplyDateError,
  renderReplySaved,
  renderReplyUndone,
  renderTop,
} from "./text";

describe("pluralRu", () => {
  const d = (n: number) => pluralRu(n, "день", "дня", "дней");
  it("follows Russian rules", () => {
    expect(d(1)).toBe("1 день");
    expect(d(2)).toBe("2 дня");
    expect(d(4)).toBe("4 дня");
    expect(d(5)).toBe("5 дней");
    expect(d(11)).toBe("11 дней");
    expect(d(12)).toBe("12 дней");
    expect(d(14)).toBe("14 дней");
    expect(d(21)).toBe("21 день");
    expect(d(22)).toBe("22 дня");
    expect(d(111)).toBe("111 дней");
    expect(d(0)).toBe("0 дней");
  });
});

describe("formatting", () => {
  it("fmtSteps groups thousands", () => {
    expect(fmtSteps(12000)).toBe("12 000");
    expect(fmtSteps(999)).toBe("999");
    expect(fmtSteps(1234567)).toBe("1 234 567");
  });
  it("fmtDateShort", () => {
    expect(fmtDateShort("2026-12-04")).toBe("4 дек");
    expect(fmtDateShort("2026-10-31")).toBe("31 окт");
  });
});

describe("renderReplySaved", () => {
  it("renders the spec example", () => {
    const s = renderReplySaved({
      activityTitle: "Бег",
      activityEmoji: "🏃",
      date: "2026-12-04",
      dayAlreadyActive: false,
      total: 12,
      streak: 4,
      bingoOffer: { emoji: "⛄️", title: "Снежный скульптор" },
      videoTooLarge: false,
    });
    expect(s.split("\n")[0]).toBe("🏃 Записал: бег, 4 дек · +1 ❄️ · стрик 4 🔥");
    expect(s.split("\n")[1]).toBe("⛄️ Похоже на бинго «Снежный скульптор» — засчитать?");
  });

  it("mentions steps, saved bingo, needs-photo and video notes", () => {
    const s = renderReplySaved({
      activityTitle: "Прогулка",
      activityEmoji: "🚶",
      date: "2026-12-04",
      dayAlreadyActive: false,
      total: 5,
      streak: 1,
      steps: 12000,
      outdoorMeters: 8100,
      bingoSaved: { emoji: "⛄️", title: "Снежный скульптор" },
      bingoNeedsPhoto: { key: "hill", title: "Царь Горы" },
      videoTooLarge: true,
    });
    expect(s).toContain("· 12 000 шагов · 8,1 км на улице");
    expect(s).toContain("⛄️ Бинго «Снежный скульптор» +3 ❄️");
    expect(s).toContain("🎯 Бинго «Царь Горы». Приложи фото, скриншот трека или файл GPX.");
    expect(s).toContain("📎 Файл больше 20 МБ — прикрепи его на сайте, если нужно");
  });

  it("day already active", () => {
    const s = renderReplySaved({
      activityTitle: "Бег",
      activityEmoji: "🏃",
      date: "2026-12-04",
      dayAlreadyActive: true,
      total: 12,
      streak: 4,
      steps: 8000,
      outdoorMeters: 5300,
      videoTooLarge: false,
    });
    expect(s).toContain("🏃 День 4 дек уже засчитан ✅");
    expect(s).toContain("8 000 шагов · 5,3 км на улице");
    expect(s).not.toContain("+1 ❄️");
  });

  it("shows outdoor distance on its own", () => {
    const s = renderReplySaved({ date: "2026-12-04", dayAlreadyActive: false, total: 3, streak: 0, outdoorMeters: 625, videoTooLarge: false });
    expect(s).toBe("🚶 Записал: 0,625 км на улице, 4 дек · 3 ❄️");
  });

  it("requests confirmation or proof without announcing a saved report", () => {
    const base = { date: "2026-12-04", dayAlreadyActive: false, total: 0, streak: 0, videoTooLarge: false };
    const task = { key: "birds", emoji: "🐦", title: "Шеф-повар для пернатых" };
    expect(renderReplySaved({ ...base, bingoOffer: task })).toBe("🐦 Похоже на бинго «Шеф-повар для пернатых» — засчитать?");
    expect(renderReplySaved({ ...base, bingoNeedsPhoto: task })).toBe("🎯 Бинго «Шеф-повар для пернатых». Приложи фото кормушки с кормом или пернатых гостей.");
  });

  it("requests the frost selfie", () => {
    const s = renderReplySaved({ date: "2026-12-04", dayAlreadyActive: false, total: 0, streak: 0, videoTooLarge: false, bingoNeedsPhoto: { key: "frost", title: "Иней на ресницах" } });
    expect(s).toBe("🎯 Бинго «Иней на ресницах». Приложи морозное селфи с уличной тренировки.");
  });

  it("steps-only report", () => {
    const s = renderReplySaved({ date: "2026-12-04", dayAlreadyActive: false, total: 3, streak: 0, steps: 12000, videoTooLarge: false });
    expect(s).toContain("🚶 Записал: 12 000 шагов, 4 дек");
    expect(s).not.toContain("стрик");
  });
});

describe("small replies", () => {
  it("static texts", () => {
    expect(renderReplyAsk()).toBe("Это отчёт о тренировке?");
    expect(renderReplyUndone()).toBe("Отменено");
    expect(renderPrivateOnlyGroup()).toContain("Я работаю только в группе квеста");
    expect(renderReplyDateError("future")).toContain("будущем");
    expect(renderReplyDateError("outside")).toContain("вне квеста");
  });
});

describe("renderTop / renderMe / renderHelp", () => {
  it("top-10 numbered", () => {
    const rows = Array.from({ length: 12 }, (_, i) => ({ rank: i + 1, name: `U${i + 1}`, avatarEmoji: "❄️", total: 100 - i, streak: i === 0 ? 3 : 0 }));
    const s = renderTop(rows);
    expect(s).toContain("1. ❄️ U1 — 100 ❄️ · стрик 3 🔥");
    expect(s).toContain("2. ❄️ U2 — 99 ❄️");
    expect(s).not.toContain("U2 — 99 ❄️ ·");
    expect(s).toContain("10. ❄️ U10");
    expect(s).not.toContain("U11");
  });
  it("me", () => {
    const s = renderMe({ name: "Маша", total: 12, streak: 3, bingo: 2, bingoTotal: 9, steps: 45000, rank: 4, activeDays: 7 });
    expect(s).toContain("4 место");
    expect(s).toContain("12 ❄️");
    expect(s).toContain("Активных дней: 7");
    expect(s).toContain("стрик 3 🔥");
    expect(s).toContain("2/9");
    expect(s).toContain("45 000");
  });
  it("help mentions commands and site", () => {
    const s = renderHelp("https://example.org");
    expect(s).toContain("/me");
    expect(s).toContain("общий километраж или число шагов за день на улице");
    expect(s).toContain("/top");
    expect(s).toContain("https://example.org");
    expect(s).not.toContain("\n");
  });
});
