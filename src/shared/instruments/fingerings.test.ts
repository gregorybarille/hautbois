import { describe, expect, it } from "vitest";
import { noteSemitone, noteStep } from "../music/notes";
import { TRUMPET_FINGERINGS } from "./trumpet";
import { HORN_FINGERINGS } from "./horn";
import { OBOE_FINGERINGS } from "./oboe/fingerings";
import { FLUTE_FINGERINGS } from "./flute/fingerings";

it("places the registers above Aigu", () => {
  expect(noteSemitone("Do Suraigu")).toBe(24);
  expect(noteSemitone("Si♭ Suraigu")).toBe(34);
  expect(noteSemitone("Do Contre-aigu")).toBe(36);
  expect(noteStep("Do Suraigu")).toBe(-4);
  expect(noteStep("Do Contre-aigu")).toBe(-11);
});

// Charted range of each table, in semitones from middle Do (C4 = 0).
describe.each([
  ["oboe", OBOE_FINGERINGS, "Si♭ Grave", "Sol Suraigu"],
  ["flute", FLUTE_FINGERINGS, "Do", "Do Contre-aigu"],
  ["trumpet", TRUMPET_FINGERINGS, "Fa# Grave", "Do Suraigu"],
  ["horn", HORN_FINGERINGS, "Do Grave", "Do Suraigu"],
])("%s fingerings", (_name, table, lowest, highest) => {
  it(`covers every semitone from ${lowest} to ${highest}`, () => {
    const names = Object.keys(table);
    expect(names[0]).toBe(lowest);
    expect(names[names.length - 1]).toBe(highest);
    const semitones = names.map(noteSemitone);
    semitones.forEach((s, i) => expect(s).toBe(semitones[0]! + i));
  });
});

// Semitones each valve lowers the open tube by.
const LOWERING: Record<string, number> = { "1": 2, "2": 1, "3": 3 };
// Notes of the harmonic series above a fundamental (harmonics 2-16).
const harmonics = (fundamental: number) =>
  Array.from({ length: 15 }, (_, i) =>
    fundamental + Math.round(12 * Math.log2(i + 2)),
  );

// A valve combo is right when the note, raised by what the valves lower,
// lands on a harmonic of the open tube. Fundamentals are written pitches.
describe.each([
  ["trumpet", TRUMPET_FINGERINGS, /^1?2?3?$/, -12, -12], // written Do (C3)
  ["horn", HORN_FINGERINGS, /^T?1?2?3?$/, -24, -19], // Fa side C2, Si♭ side F2
])("%s valves", (_name, table, pattern, fundamental, thumbFundamental) => {
  it.each(Object.entries(table))("%s = %s", (note, combo) => {
    expect(combo).toMatch(pattern);
    const valves = combo.replace("T", "");
    const open =
      noteSemitone(note)! +
      [...valves].reduce((sum, v) => sum + LOWERING[v], 0);
    expect(
      harmonics(combo.startsWith("T") ? thumbFundamental : fundamental),
    ).toContain(open);
  });
});

// Basic fingerings of the Woodwind Fingering Guide (wfg.woodwind.org).
describe("oboe", () => {
  const pressed = (note: string) =>
    Object.entries(OBOE_FINGERINGS[note])
      .filter(([, v]) => v === true || v === "closed" || v === "half")
      .map(([k, v]) => (v === "half" ? "half" : k))
      .sort();

  it.each([
    ["Do#", ["cSharp", "l1", "l2", "l3", "r1", "r2", "r3"]], // 123|123C#
    ["Fa", ["fKey", "l1", "l2", "l3", "r1", "r2"]], // 123|12F-
    ["Fa#", ["l1", "l2", "l3", "r1"]], // 123|1--
    ["Do Aigu", ["l1", "r1"]], // 1--|1--
    ["Mi Aigu", ["l1", "l2", "l3", "octave1", "r1", "r2"]], // I 123|12-
    ["Fa Aigu", ["fKey", "l1", "l2", "l3", "octave1", "r1", "r2"]],
    ["Sol Aigu", ["l1", "l2", "l3", "octave1"]], // I 123|---
    ["La Aigu", ["l1", "l2", "octave2"]], // II 12-|---
    ["Ré Suraigu", ["c", "half", "l2", "l3"]], // 023|---C
  ])("%s", (note, keys) => expect(pressed(note)).toEqual(keys));
});

describe("flute third octave", () => {
  const pressed = (note: string) =>
    Object.keys(FLUTE_FINGERINGS[note]).sort();

  it.each([
    ["Ré Suraigu", ["dSharp", "l2", "l3", "thumbB"]], // T -23|---Eb
    ["Si♭ Suraigu", ["r1", "thumbB", "trillD"]], // T ---|1D--
    ["Si Suraigu", ["l1", "l3", "thumbB", "trillDSharp"]], // B 1-3|--D#-
    ["Do Contre-aigu", ["gSharp", "l1", "l2", "l3", "r1"]], // 123G#|1--
  ])("%s", (note, keys) => expect(pressed(note)).toEqual(keys));
});
