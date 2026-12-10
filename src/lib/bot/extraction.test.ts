import { describe, expect, it } from "vitest";
import { z } from "zod";
import type { LlmClient } from "./llm";
import { buildSystemPrompt, coerceExtraction, decide, extractReport, parseJsonLoose, resolveDate, type Extraction, type PromptContext } from "./extraction";

const base: Extraction = {
  is_report: true, confidence: 0.9, date: null, activity_types: ["run"], steps: null,
  bingo_key: null, bingo_explicit: false, bingo_confidence: 0, summary_ru: "бег",
};

describe("coerceExtraction", () => {
  it("accepts the legacy single activity_type and a comma-joined string", () => {
    const legacy: Partial<typeof base> = { ...base };
    delete legacy.activity_types;
    expect(coerceExtraction({ ...legacy, activity_type: "run" }, []).activity_types).toEqual(["run"]);
    expect(coerceExtraction({ ...legacy, activity_type: null }, []).activity_types).toEqual([]);
    expect(coerceExtraction({ ...base, activity_types: "run, yoga" }, []).activity_types).toEqual(["run", "yoga"]);
  });
  it("nulls unknown activity types and bingo keys outside the open set", () => {
    const e = coerceExtraction({ ...base, activity_types: ["skiing"], bingo_key: "glide", bingo_explicit: true, bingo_confidence: 0.9 }, ["birds"]);
    expect(e.activity_types).toEqual([]);
    expect(e.bingo_key).toBeNull();
    expect(e.bingo_explicit).toBe(false);
    expect(e.bingo_confidence).toBe(0);
  });

  it("keeps valid enums (case-insensitive) and numeric-string steps", () => {
    const e = coerceExtraction({ ...base, activity_types: ["Ski", "skiing", "ski", "skate", "snowboard"], steps: "12 000", outdoor_steps: "7 300", outdoor_meters: "4 270", bingo_key: "GLIDE", bingo_explicit: true, bingo_confidence: 0.8 }, ["glide"]);
    expect(e.activity_types).toEqual(["ski", "skate", "snowboard"]);
    expect(e.outdoor_steps).toBe(7300);
    expect(e.outdoor_meters).toBe(4270);
    expect(e.steps).toBe(12000);
    expect(e.bingo_key).toBe("glide");
    expect(e.bingo_explicit).toBe(true);
  });

  it("keeps short walks as measured totals even when the model proposes a base activity", () => {
    const e = coerceExtraction({ ...base, activity_types: ["walk"], steps: 13000, outdoor_steps: 7000 }, []);
    expect(e.activity_types).toEqual([]);
    expect(e.outdoor_steps).toBe(7000);
  });

  it("throws ZodError on structural failure", () => {
    expect(() => coerceExtraction({ is_report: "yes" }, [])).toThrow(z.ZodError);
    expect(() => coerceExtraction({ ...base, date: "04.09.2026" }, [])).toThrow(z.ZodError);
  });
});

describe("parseJsonLoose", () => {
  it("strips fences and surrounding prose", () => {
    expect(parseJsonLoose('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(parseJsonLoose('Вот ответ: {"a":{"b":2}} готово')).toEqual({ a: { b: 2 } });
    expect(() => parseJsonLoose("nothing here")).toThrow();
  });
});

describe("decide", () => {
  // THRESHOLDS.ask == THRESHOLDS.save, so there is no «Это отчёт?» band: a message either saves
  // or is passed over in silence. The band comes back the moment `ask` is lowered again.
  it("bands by confidence", () => {
    expect(decide({ ...base, confidence: 0.75 }, []).action).toBe("save");
    expect(decide({ ...base, confidence: 0.74 }, []).action).toBe("skip");
    expect(decide({ ...base, confidence: 0.45 }, []).action).toBe("skip");
    expect(decide({ ...base, is_report: false, confidence: 0.99 }, ["photo"]).action).toBe("skip");
  });

  it("only records qualified activities, bingo or measured totals", () => {
    expect(decide({ ...base, activity_types: [] }, ["photo"]).action).toBe("skip");
    expect(decide({ ...base, activity_types: [], outdoor_meters: 900 }, []).action).toBe("save");

    expect(decide({ ...base, activity_types: [], steps: 12000 }, []).action).toBe("save");
  });

  it("bingo save / offer / none", () => {
    const b = { ...base, bingo_key: "glide" };
    expect(decide({ ...b, bingo_explicit: true, bingo_confidence: 0.8 }, ["photo"]).bingo).toBe("save");
    expect(decide({ ...b, bingo_explicit: true, bingo_confidence: 0.6 }, ["photo"]).bingo).toBe("offer");
    expect(decide({ ...b, bingo_explicit: false, bingo_confidence: 0.9 }, ["photo"]).bingo).toBe("offer");
    expect(decide({ ...b, bingo_explicit: false, bingo_confidence: 0.4 }, ["photo"]).bingo).toBe("none");
    expect(decide({ ...base, bingo_confidence: 0.9 }, ["photo"]).bingo).toBe("none");
  });

  it("accepts GPX for a tracked task and needs photos for birds and frost selfies", () => {
    const candidate = { ...base, bingo_explicit: true, bingo_confidence: 0.9 };
    expect(decide({ ...candidate, bingo_key: "glide" }, ["track"]).bingo).toBe("save");
    expect(decide({ ...candidate, bingo_key: "glide" }, ["video"]).bingo).toBe("none");
    for (const key of ["birds", "frost"]) {
      expect(decide({ ...candidate, bingo_key: key }, ["track", "video"])).toMatchObject({ bingo: "none", bingoNeedsPhotoNote: true });
      expect(decide({ ...candidate, bingo_key: key }, ["track", "photo"]).bingo).toBe("save");
    }
  });

  it("flags bingo without a photo", () => {
    const d = decide({ ...base, bingo_key: "glide", bingo_explicit: true, bingo_confidence: 0.9 }, []);
    expect(d.bingo).toBe("none");
    expect(d.bingoNeedsPhotoNote).toBe(true);
    expect(decide({ ...base, bingo_key: "glide", bingo_confidence: 0.3 }, []).bingoNeedsPhotoNote).toBe(false);
    expect(decide({ ...base, bingo_key: "glide", bingo_confidence: 0.9 }, ["photo"]).bingoNeedsPhotoNote).toBe(false);
  });
});

describe("resolveDate", () => {
  const q = ["2026-12-01", "2027-02-28", "2026-12-05"] as const;
  it("null date → message date", () => expect(resolveDate(base, "2026-12-04", ...q)).toEqual({ date: "2026-12-04" }));
  it("explicit date wins", () => expect(resolveDate({ ...base, date: "2026-12-02" }, "2026-12-04", ...q)).toEqual({ date: "2026-12-02" }));
  it("future", () => expect(resolveDate({ ...base, date: "2026-12-06" }, "2026-12-04", ...q)).toEqual({ error: "future" }));
  it("outside quest", () => {
    expect(resolveDate({ ...base, date: "2026-11-30" }, "2026-12-04", ...q)).toEqual({ error: "outside" });
    expect(resolveDate(base, "2026-11-30", ...q)).toEqual({ error: "outside" });
  });
});

const ctx: PromptContext = {
  todayDate: "2026-12-05", messageDate: "2026-12-04", messageTime: "21:15", questStart: "2026-12-01", questEnd: "2027-02-28",
  openBingoKeys: ["glide", "birds"], senderName: "Маша", text: "пробежала 5 км", mediaKinds: [], imageCount: 0, forwarded: false,
};

describe("buildSystemPrompt", () => {
  it("lists activities, marks closed bingo tasks and includes dates", () => {
    const p = buildSystemPrompt(ctx);
    expect(p).toContain('"run" — Бег');
    expect(p).toContain("тренировка любой длительности");
    expect(p).toContain("10 000 шагов");
    expect(p).toContain("outdoor_meters");
    expect(p).toContain("2026-12-04");
    expect(p).toContain("21:15");
    expect(p).toMatch(/"polar".*уже закрыто/);
    expect(p).not.toMatch(/"glide".*уже закрыто/);
    expect(p).toContain('"glide", "birds"');
  });

  it("files heavy physical work as «other» but not everyday chores", () => {
    const p = buildSystemPrompt(ctx);
    expect(p).toMatch(/ФИЗИЧЕСКИЙ ТРУД.*→ "other"/);
    expect(p).toMatch(/бытовые дела.*не активность/);
  });

  it("allows steps from a pedometer screenshot but not from kcal/BPM/distance", () => {
    const p = buildSystemPrompt(ctx);
    expect(p).toContain("СКРИНШОТ ШАГОМЕРА");
    expect(p).toMatch(/НИКОГДА не считай шагами.*килокалории.*пульс.*километры/);
  });
});

describe("extractReport", () => {
  it("retries once with the validation error appended", async () => {
    const calls: { user: unknown[] }[] = [];
    const llm: LlmClient = {
      async complete(input) {
        calls.push({ user: input.user });
        return { text: calls.length === 1 ? '{"is_report": "maybe"}' : '```json\n{"is_report":true,"confidence":0.9,"date":null,"activity_types":["run"],"steps":null,"bingo_key":null,"bingo_explicit":false,"bingo_confidence":0,"summary_ru":"бег 5 км"}\n```' };
      },
    };
    const { extraction } = await extractReport(llm, ctx, []);
    expect(extraction.activity_types).toEqual(["run"]);
    expect(calls).toHaveLength(2);
    const last = calls[1].user[calls[1].user.length - 1] as { type: string; text: string };
    expect(last.type).toBe("text");
    expect(last.text).toMatch(/is_report/);
  });

  it("throws after two bad answers", async () => {
    const llm: LlmClient = { async complete() { return { text: "not json" }; } };
    await expect(extractReport(llm, ctx, [])).rejects.toThrow(/twice/);
  });
});

