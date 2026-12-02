import { describe, expect, it } from "vitest";
import { decideAck, type SaveOutcome } from "./reactions";

const plain: SaveOutcome = { hadPriorReport: false, bingoOffer: false, bingoNeedsPhoto: false, videoTooLarge: false };

describe("decideAck", () => {
  it("acknowledges an ordinary save with a reaction", () => {
    expect(decideAck(plain)).toEqual({ kind: "reaction", emoji: "☃" });
  });

  it("uses a different reaction for a subsequent report for the same date", () => {
    expect(decideAck({ ...plain, hadPriorReport: true })).toEqual({ kind: "reaction", emoji: "👌" });
  });

  it("replies when the message has to carry the bingo button", () => {
    expect(decideAck({ ...plain, bingoOffer: true })).toEqual({ kind: "reply" });
  });

  it("replies when something has to be explained", () => {
    expect(decideAck({ ...plain, bingoNeedsPhoto: true })).toEqual({ kind: "reply" });
    expect(decideAck({ ...plain, videoTooLarge: true })).toEqual({ kind: "reply" });
  });

  it("prefers a reply over a reaction when both apply", () => {
    expect(decideAck({ ...plain, hadPriorReport: true, bingoOffer: true })).toEqual({ kind: "reply" });
  });
});
