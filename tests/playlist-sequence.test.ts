import { describe, expect, it } from "vitest";
import {
  formatSequenceRule,
  matchesSequenceStyle,
  parseSequence,
  parseStyleMap,
  validateSequenceCodes,
  validateSequenceSyntax,
  getSequenceRule,
  validateTandaForRule,
} from "../app/src/shared/playlist-sequence";

describe("playlist sequence parsing", () => {
  it("parses sequence tokens", () => {
    expect(parseSequence("3t 4w 3M")).toEqual([
      { count: 3, code: "T", alternatives: [{ count: 3, code: "T" }] },
      { count: 4, code: "W", alternatives: [{ count: 4, code: "W" }] },
      { count: 3, code: "M", alternatives: [{ count: 3, code: "M" }] },
    ]);
  });

  it("parses grouped alternatives", () => {
    expect(parseSequence("3t (2c 3m)")).toEqual([
      { count: 3, code: "T", alternatives: [{ count: 3, code: "T" }] },
      {
        count: 2,
        code: "C",
        alternatives: [
          { count: 2, code: "C" },
          { count: 3, code: "M" },
        ],
      },
    ]);
  });

  it("ignores invalid tokens", () => {
    expect(parseSequence("x 0t 3")).toEqual([]);
  });

  it("validates sequence syntax including unmatched brackets", () => {
    expect(validateSequenceSyntax("3t (2c 3m)").ok).toBe(true);
    expect(validateSequenceSyntax("3t (2c 3m").ok).toBe(false);
  });

  it("validates sequence codes against known style letters", () => {
    const parsed = parseSequence("3t (2c 3m) 3x");
    const result = validateSequenceCodes(parsed, ["T", "C", "M"]);
    expect(result.ok).toBe(false);
    expect(result.unknownCodes).toEqual(["X"]);
  });

  it("rejects wildcard-like codes when not configured", () => {
    const parsed = parseSequence("3t (2any 3x)");
    const result = validateSequenceCodes(parsed, ["T"]);
    expect(result.ok).toBe(false);
    expect(result.unknownCodes).toEqual(["ANY", "X"]);
  });

  it("accepts an asterisk as any style while enforcing its track count", () => {
    const [rule] = parseSequence("2*");
    expect(validateSequenceCodes([rule!], []).ok).toBe(true);
    expect(formatSequenceRule(rule!)).toBe("2*");
    expect(validateTandaForRule(2, ["Tango", "Milonga"], rule!, {})).toEqual({ ok: true });
    expect(validateTandaForRule(2, [], rule!, {})).toEqual({ ok: true });
    expect(validateTandaForRule(1, ["Tango"], rule!, {})).toEqual({ ok: false, reason: "count" });
    const [group] = parseSequence("(3T 2*)");
    expect(validateSequenceCodes([group!], ["T"]).ok).toBe(true);
    expect(validateTandaForRule(3, ["Milonga"], group!, { T: ["Tango"] })).toEqual({ ok: false, reason: "style" });
    expect(validateSequenceSyntax("2T*").ok).toBe(false);
  });

  it("requires every track to match a qualified sub-style", () => {
    const [rule] = parseSequence("(2T[Alternative Tango] 2*[Alternative])");
    const map = {
      T: ["Tango", "Tango - Alternative Tango", "Tango - Alternative"],
      M: ["Milonga", "Milonga - Alternative"],
    };
    expect(formatSequenceRule(rule!)).toBe("(2T[Alternative Tango] 2*[Alternative])");
    expect(validateTandaForRule(2, [], rule!, map, [
      "Tango - Alternative", "Milonga - Alternative",
    ]).ok).toBe(true);
    expect(validateTandaForRule(2, ["Tango - Alternative"], rule!, map, [
      "Tango - Alternative", "Tango - Traditional",
    ])).toEqual({ ok: false, reason: "style" });
    expect(validateTandaForRule(2, ["Tango - Alternative"], rule!, map).ok).toBe(false);
  });

  it("parses style maps", () => {
    expect(parseStyleMap("T=Tango;Tango Nuevo\nW=Vals, Waltz")).toEqual({
      T: ["Tango", "Nuevo Tango"],
      W: ["Vals", "Waltz"],
    });
  });

  it("validates tanda against rule", () => {
    const rule = { count: 3, code: "T", alternatives: [{ count: 3, code: "T" }] };
    const styleMap = { T: ["Tango"] };
    expect(validateTandaForRule(3, ["Tango"], rule, styleMap).ok).toBe(true);
    expect(validateTandaForRule(4, ["Tango"], rule, styleMap).ok).toBe(false);
    expect(validateTandaForRule(3, ["Milonga"], rule, styleMap).ok).toBe(false);
  });

  it("treats reordered style words as the same style", () => {
    const rule = { count: 3, code: "T", alternatives: [{ count: 3, code: "T" }] };
    const styleMap = parseStyleMap("T=Tango Nuevo");
    expect(validateTandaForRule(3, ["Nuevo Tango"], rule, styleMap).ok).toBe(true);
  });

  it("accepts any matching alternative in a group", () => {
    const rule = {
      count: 2,
      code: "C",
      alternatives: [
        { count: 2, code: "C" },
        { count: 3, code: "M" },
      ],
    };
    const styleMap = {
      C: ["Candombe"],
      M: ["Milonga"],
    };
    expect(validateTandaForRule(2, ["Candombe"], rule, styleMap).ok).toBe(true);
    expect(validateTandaForRule(3, ["Milonga"], rule, styleMap).ok).toBe(true);
    expect(validateTandaForRule(2, ["Milonga"], rule, styleMap).ok).toBe(false);
  });

  it("matches sub-style labels when style map uses raw family labels", () => {
    const rule = { count: 3, code: "T", alternatives: [{ count: 3, code: "T" }] };
    const styleMap = {
      T: ["Tango", "Tango - Nuevo", "Tango - Traditional"],
    };
    expect(validateTandaForRule(3, ["Tango - Nuevo"], rule, styleMap).ok).toBe(true);
  });

  it("accepts a Tango subtype in a one-track Tango, Vals or Milonga slot", () => {
    const [rule] = parseSequence("(1t 1v 1m)");
    const map = { T: ["Tango"], V: ["Vals"], M: ["Milonga"] };
    expect(matchesSequenceStyle("Tango - Contemporary", map.T)).toBe(true);
    expect(validateTandaForRule(1, ["Tango - Contemporary"], rule!, map)).toEqual({ ok: true });
    expect(validateTandaForRule(1, ["Candombe"], rule!, map)).toEqual({ ok: false, reason: "style" });
  });

  it("wraps sequence rules", () => {
    const sequence = parseSequence("3t 3w 3m");
    expect(getSequenceRule(sequence, 0)).toEqual({
      count: 3,
      code: "T",
      alternatives: [{ count: 3, code: "T" }],
    });
    expect(getSequenceRule(sequence, 3)).toEqual({
      count: 3,
      code: "T",
      alternatives: [{ count: 3, code: "T" }],
    });
    expect(getSequenceRule(sequence, 4)).toEqual({
      count: 3,
      code: "W",
      alternatives: [{ count: 3, code: "W" }],
    });
  });

  it("formats grouped rules for labels", () => {
    const sequence = parseSequence("3t (2c 3m)");
    expect(formatSequenceRule(sequence[0]!)).toBe("3T");
    expect(formatSequenceRule(sequence[1]!)).toBe("(2C 3M)");
  });
});
