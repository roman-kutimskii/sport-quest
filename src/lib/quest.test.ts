import { describe, expect, it } from "vitest";
import { BINGO_KEYS } from "./bingo";
import { computeNominations, type LeaderboardRow } from "./quest";
import { addDays, computeScore, type ScoringReport } from "./scoring";

const start = "2026-12-01";
function row(id: string, reports: ScoringReport[]): LeaderboardRow {
  return {
    user: { id, name: id, avatarEmoji: "🏃", isAdmin: false },
    rank: 1, pendingCount: 0,
    score: computeScore({ reports, adjustments: [], questStart: start, questEnd: "2027-02-28", today: "2027-02-28" }),
  };
}
const metrics = (outdoorSteps: number, outdoorMeters: number): ScoringReport => ({
  id: "track", kind: "STEPS", date: start, status: "APPROVED", outdoorSteps, outdoorMeters,
});

describe("winter nominations", () => {
  it("awards Yeti for outdoor walking or running measured in either unit", () => {
    const indoors = row("gym", [{ ...metrics(0, 0), steps: 30000 }]);
    expect(computeNominations([indoors]).yeti).toBeNull();
    for (const totals of [metrics(0, 5000), metrics(10000, 0), metrics(10000, 5000)]) {
      const outdoors = row("walker", [totals]);
      expect(computeNominations([indoors, outdoors]).yeti).toBe(outdoors);
    }
  });

  it("leaves Yeti to the organizer when the two metrics have different leaders", () => {
    const walkers = [row("steps", [metrics(11000, 0)]), row("distance", [metrics(8000, 7000)])];
    expect(computeNominations(walkers).yeti).toBeNull();
    expect(computeNominations([...walkers, row("both", [metrics(11000, 7000)])]).yeti?.user.id).toBe("both");
  });

  it("awards the first complete bingo card, breaking same-day ties by submission time", () => {
    const card = BINGO_KEYS.map((key, i): ScoringReport => ({
      id: key, kind: "BINGO", bingoKey: key, date: addDays(start, i), status: "APPROVED",
      createdAt: addDays(start, i) + "T08:00:00.000Z",
    }));
    const first = row("first", card);
    const later = row("later", card.map((r) => ({ ...r, createdAt: r.date + "T12:00:00.000Z" })));
    expect(computeNominations([row("partial", card.slice(1))]).bingoMaster).toBeNull();
    expect(computeNominations([later, first]).bingoMaster?.row).toBe(first);
  });
});
