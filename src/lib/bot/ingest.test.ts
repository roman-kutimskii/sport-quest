import { describe, expect, it } from "vitest";
import { parseStoredExtraction, savedActivities } from "./ingest";

const stored = {
  is_report: true, confidence: 0.9, date: null, steps: null, bingo_key: null, bingo_explicit: false, bingo_confidence: 0,
  summary_ru: "бег", resolvedDate: "2026-09-05", proofUrls: [], hasMedia: false, videoTooLarge: false, text: "бег", mentions: [],
};

describe("parseStoredExtraction", () => {
  it("upgrades rows written with a single activity_type", () => {
    const e = parseStoredExtraction({ ...stored, activity_type: "run", savedActivityType: "run" });
    expect(e?.activity_types).toEqual(["run"]);
    expect(savedActivities(e!)).toEqual(["run"]);
    expect(parseStoredExtraction({ ...stored, activity_type: null })?.activity_types).toEqual([]);
  });

  it("keeps the array form as is", () => {
    const e = parseStoredExtraction({ ...stored, activity_types: ["run", "yoga"], savedActivityTypes: ["run", "yoga"] });
    expect(savedActivities(e!)).toEqual(["run", "yoga"]);
  });
});
