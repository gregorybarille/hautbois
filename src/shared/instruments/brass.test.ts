import { describe, expect, it } from "vitest";
import { noteSemitone } from "../music/notes";
import { TRUMPET_FINGERINGS } from "./trumpet";
import { HORN_FINGERINGS } from "./horn";

describe.each([
  ["trumpet", TRUMPET_FINGERINGS, /^1?2?3?$/],
  ["horn", HORN_FINGERINGS, /^T?1?2?3?$/],
])("%s fingerings", (_name, table, pattern) => {
  it("covers a contiguous chromatic range with valid valve combos", () => {
    const semitones = Object.keys(table).map(noteSemitone);
    semitones.forEach((s, i) => expect(s).toBe(semitones[0]! + i));
    Object.values(table).forEach((f) => expect(f).toMatch(pattern));
  });
});
