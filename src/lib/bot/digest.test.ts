import { describe, expect, it } from "vitest";
import { BINGO_TASKS } from "@/lib/bingo";
import { addDays, type ScoringReport } from "@/lib/scoring";
import { computeDigest, renderDigest, type DigestInput, type DigestUser } from "./digest";

let seq = 0;
const act = (date: string, steps?: number): ScoringReport => ({ id: `r${++seq}`, kind: "ACTIVITY", date, status: "APPROVED", steps: steps ?? null });
const bingo = (date: string, key: string): ScoringReport => ({ id: `r${++seq}`, kind: "BINGO", date, status: "APPROVED", bingoKey: key });
const fullBingo = (completedOn: string): ScoringReport[] =>
  BINGO_TASKS.map((task, i) => bingo(addDays(completedOn, i - BINGO_TASKS.length + 1), task.key));
const stepsOnly = (date: string, steps: number): ScoringReport => ({ id: `r${++seq}`, kind: "STEPS", date, status: "APPROVED", steps });
const user = (name: string, reports: ScoringReport[], isActive = true): DigestUser => ({
  id: name,
  name,
  avatarEmoji: "❄️",
  isActive,
  reports,
  adjustments: [],
});

const users: DigestUser[] = [
  // streak 3..10 Dec (bingo day 3 Dec counts) crossing into the week (7..13 Dec); bingo closed earlier and this week
  user("Аня", [
    ...["2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07"].map((d) => act(d)),
    act("2026-12-08", 10000),
    act("2026-12-09", 12000),
    act("2026-12-10"),
    bingo("2026-12-03", "birds"),
    bingo("2026-12-09", "hill"),
  ]),
  // ties with Аня for 4 active days this week; a steps-only day
  user("Боря", [act("2026-12-07", 30000), act("2026-12-08"), act("2026-12-09"), act("2026-12-10"), stepsOnly("2026-12-11", 5000)]),
  user("Вера", []),
  user("Гриша", ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"].map((d) => act(d, 20000)), false),
  user("Даня", [bingo("2026-12-02", "glide")]),
];

const base: Omit<DigestInput, "users"> = {
  questStart: "2026-12-01",
  questEnd: "2027-02-28",
  weekMonday: "2026-12-07",
  weekSunday: "2026-12-13",
  cutoff: "2026-12-13T20:00",
  today: "2026-12-13",
};

describe("computeDigest", () => {
  const d = computeDigest({ ...base, users });

  it("header", () => {
    expect(d.weekNumber).toBe(2);
    expect(d.daysLeft).toBe(77);
    expect(d.cutoff).toBe("2026-12-13T20:00");
  });

  it("top-5 with weekly delta, inactive excluded", () => {
    expect(d.top).toEqual([
      { name: "Аня", total: 24, delta: 15 }, // 8 days + 10 streak + 2 bingo; before the week: 4 + 2 + 3 = 9
      { name: "Боря", total: 6, delta: 6 },
      { name: "Даня", total: 4, delta: 0 },
      { name: "Вера", total: 0, delta: 0 },
    ]);
    expect(JSON.stringify(d)).not.toContain("Гриша");
  });

  it("most active lists ties", () => {
    expect(d.mostActive).toEqual({ names: ["Аня", "Боря"], days: 4 });
  });

  it("streak milestones within the week and Icebreaker title holders", () => {
    expect(d.streakMilestones).toEqual([
      { name: "Аня", type: "STREAK_5", date: "2026-12-07" },
      { name: "Аня", type: "STREAK_7", date: "2026-12-09" },
      { name: "Боря", type: "STREAK_3", date: "2026-12-09" },
    ]);
    expect(d.icebreakers).toEqual(["Аня"]);
  });

  it("bingo closed this week only", () => {
    expect(d.bingoClosed).toEqual([{ key: "hill", title: "Царь Горы", emoji: "🏔", names: ["Аня"] }]);
    expect(d.bingoMasters).toEqual([]);
  });

  it("lists only new bingo masters, including Monday and Sunday completions", () => {
    const d = computeDigest({
      ...base,
      weekMonday: "2026-12-14",
      weekSunday: "2026-12-20",
      today: "2026-12-20",
      cutoff: "2026-12-20T20:00",
      users: [
        user("Вера", [...fullBingo("2026-12-13"), act("2026-12-14"), bingo("2026-12-15", "thaw")]),
        user("Боря", fullBingo("2026-12-20")),
        user("Аня", fullBingo("2026-12-14")),
        user("Гриша", fullBingo("2026-12-21")),
        user("Даня", fullBingo("2026-12-15"), false),
      ],
    });
    expect(d.bingoMasters).toEqual(["Аня", "Боря"]);
  });

  it.each(["PENDING", "REJECTED"] as const)("does not announce 9/9 when the final task is %s", (status) => {
    const reports = fullBingo("2026-12-13");
    reports[reports.length - 1].status = status;
    expect(computeDigest({ ...base, users: [user("Аня", reports)] }).bingoMasters).toEqual([]);
  });

  it("steps", () => {
    expect(d.steps).toEqual({ weekTotal: 57000, top: [{ name: "Боря", steps: 35000 }, { name: "Аня", steps: 22000 }] });
  });

  it("participation counts active users only", () => {
    expect(d.participation).toEqual({ active: 2, total: 4 });
  });

  it("ignores reports dated after weekSunday", () => {
    const late = computeDigest({ ...base, users: [user("Юля", [act("2026-12-14"), act("2026-12-15"), act("2026-12-16")])] });
    expect(late.top[0]).toEqual({ name: "Юля", total: 0, delta: 0 });
    expect(late.mostActive).toBeNull();
  });

  it("Icebreaker title expires", () => {
    const later = computeDigest({ ...base, weekMonday: "2026-12-21", weekSunday: "2026-12-27", today: "2026-12-27", users });
    expect(later.icebreakers).toEqual([]);
    expect(later.weekNumber).toBe(4);
  });
});

describe("renderDigest", () => {
  it("announces a full bingo in its completion week without repeating it next week", () => {
    const users = [user("Аня", [...fullBingo("2026-12-13"), act("2026-12-15")])];
    const thisWeek = renderDigest(computeDigest({ ...base, users }));
    const nextWeek = renderDigest(computeDigest({
      ...base, weekMonday: "2026-12-14", weekSunday: "2026-12-20", today: "2026-12-20", cutoff: "2026-12-20T20:00", users,
    }));
    expect(thisWeek).toContain("🌟 Закрыли все 9/9 на этой неделе: Аня");
    expect(nextWeek).not.toContain("9/9");
  });

  it("renders every section", () => {
    const s = renderDigest(computeDigest({ ...base, users }), { comment: "Аня, ты машина!" });
    expect(s).toContain("Итоги недели 2 (по состоянию на 13 дек 20:00)");
    expect(s).toContain("До конца квеста 77 дней");
    expect(s).toContain("1. Аня — 24 ❄️ (+15)");
    expect(s).toContain("4. Вера — 0 ❄️ (0)");
    expect(s).toContain("Аня, Боря — 4 активных дня");
    expect(s).toContain("Аня — 7 дней (9 дек)");
    expect(s).toContain("🧊 Титул «Ледокол»: Аня");
    expect(s).toContain("🏔 «Царь Горы» — Аня");
    expect(s).toContain("Всего за неделю: 57 000");
    expect(s).toContain("1. Боря — 35 000");
    expect(s).toContain("👥 2 из 4 участников отметились на этой неделе");
    expect(s).toContain("💬 Комментарий недели: Аня, ты машина!");
    expect(s).not.toContain("📊 Таблица");
    expect(s).not.toContain("Гриша");
  });

  it("week with no reports renders gracefully", () => {
    const d = computeDigest({ ...base, weekMonday: "2026-12-14", weekSunday: "2026-12-20", today: "2026-12-20", users: [user("Даня", [bingo("2026-12-02", "glide")]), user("Вера", [])] });
    const s = renderDigest(d);
    expect(d.mostActive).toBeNull();
    expect(s).toContain("1. Даня — 4 ❄️ (0)");
    expect(s.match(/пока пусто/g)?.length).toBe(4);
    expect(s).toContain("👥 0 из 2 участников отметились на этой неделе");
    expect(s).not.toContain("Комментарий недели");
  });

  it("appends the site link when one is given", () => {
    const d = computeDigest({ ...base, users: [] });
    expect(renderDigest(d, { siteUrl: "https://tl-sport.ru" })).toContain("📊 Таблица, бинго и профиль: https://tl-sport.ru");
    expect(renderDigest(d, { siteUrl: "  " })).not.toContain("📊 Таблица");
  });

  it("no users at all", () => {
    const s = renderDigest(computeDigest({ ...base, users: [] }));
    expect(s).toContain("🏆 Топ-5\nпока пусто");
    expect(s).toContain("0 из 0 участников");
  });
});
