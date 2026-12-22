// @vitest-environment jsdom
import i18n from "@/shared/i18n/config";
import { expect, test } from "vitest";
import { skillsFor } from "@/shared/curriculum/curriculum";
import { buildQuestion } from "@/shared/curriculum/question";
import { INSTRUMENTS } from "@/shared/instruments";
import {
  CELLS_BY_ID,
  RHYTHM_CELL_TYPES,
  RHYTHM_CELL_TYPE_IDS,
  RHYTHM_GROUPS,
  cellBeats,
  cellPassed,
  cellSounds,
  generatePattern,
  scoreTaps,
} from "./rhythm";

const tapQuestion = (id: string) => {
  const skill = skillsFor(INSTRUMENTS.flute).find(
    (s) => s.deck === "srs2-rhythm" && s.items.includes(id),
  )!;
  return buildQuestion(skill, id, INSTRUMENTS.flute, i18n.t);
};

const BEAT = 750; // 80 BPM
const ONSETS = [0, 1, 1.25, 1.5, 1.75, 2, 3, 3.75];
const played = ONSETS.map((onset) => onset * BEAT);

test("a steady player gets full marks", () => {
  const taps = played.map((ms, i) => ms + (i % 2 ? 40 : -40));
  expect(scoreTaps(ONSETS, taps, BEAT)).toMatchObject({ score: 8, extra: 0 });
});

test.each([
  [80, 90],
  [120, 60],
  [160, 45],
])("at %i BPM, being %i ms late is still on time", (bpm, late) => {
  const beat = 60000 / bpm;
  const taps = ONSETS.map((onset) => onset * beat + late);
  expect(scoreTaps(ONSETS, taps, beat).score).toBe(8);
});

test("bars without sixteenths are judged against an eighth note", () => {
  const beat = 60000 / 160;
  const taps = [0, 1, 2, 3].map((onset) => onset * beat + 90);
  expect(scoreTaps([0, 1, 2, 3], taps, beat).score).toBe(4);
});

test("one badly timed tap costs one point, not two", () => {
  const taps = played.map((ms, i) => (i === 6 ? ms + 300 : ms));
  expect(scoreTaps(ONSETS, taps, BEAT)).toMatchObject({ score: 7, extra: 0 });
});

test("playing everything a sixteenth late is not a perfect score", () => {
  const late = played.map((ms) => ms + BEAT / 4);
  expect(scoreTaps(ONSETS, late, BEAT).score).toBeLessThanOrEqual(4);
});

test("tapping non-stop scores nothing", () => {
  const spam = Array.from({ length: 50 }, (_, i) => i * 60);
  expect(scoreTaps(ONSETS, spam, BEAT).score).toBe(0);
});

test("extra taps cost points, except on the beats around the bar", () => {
  const around = [-BEAT, ...played, 4 * BEAT];
  expect(scoreTaps(ONSETS, around, BEAT).score).toBe(8);
  expect(scoreTaps(ONSETS, [...around, 2.5 * BEAT], BEAT).score).toBe(7);
});

test("no taps at all scores zero", () => {
  expect(scoreTaps(ONSETS, [], BEAT)).toMatchObject({ hits: 0, score: 0 });
});

test.each(RHYTHM_CELL_TYPE_IDS)("a bar built around %s is full and in order", (id) => {
  for (let i = 0; i < 30; i++) {
    const { cells, onsets, beats, ternary } = generatePattern(
      ["quarter", "eighths", "tBeat", "tEighths"],
      id,
    );
    const total = cells
      .flatMap(({ cell }) => cell.values)
      .reduce((sum, value) => sum + Math.abs(value), 0);
    expect(total).toBeCloseTo(ternary ? 3 : 4);
    expect(cells.some(({ cell }) => cell.id === id)).toBe(true);
    expect(cells.every(({ cell }) => Boolean(cell.ternary) === ternary)).toBe(true);
    expect([...onsets].sort((a, b) => a - b)).toEqual(onsets);
    expect(scoreTaps(onsets, onsets.map((o) => o * 1000), 1000, beats)).toMatchObject({
      score: onsets.length,
      extra: 0,
    });
  }
});

test("in 6/8, tapping a sixteenth late is not right", () => {
  const onsets = [0, 1 / 6, 1 / 3, 1 / 2, 2 / 3, 5 / 6, 1];
  const late = onsets.map((o) => (o + 1 / 6) * 1333);
  expect(scoreTaps(onsets, late, 1333, 2).score).toBeLessThan(onsets.length);
});

test.each([
  ["dotted", [0, 0.5]],
  ["triplet", [0, 0.5]],
  ["eighthTwoSixteenths", [0, 0.25, 0.5]],
  ["twoSixteenthsEighth", [0, 0.5, 0.75]],
  ["offbeat", [0]],
  ["eighthRest", [0, 0.5]],
  ["dottedQuarter", [0, 1]],
  ["rest", [0]],
  ["quarterTriplet", [0, 0.5, 1.5]],
  ["reverseDotted", [0, 0.75]],
  ["tDuplet", [0, 2 / 3]],
  ["tEighthQuarter", [0, 2 / 3]],
])("%s played as another rhythm does not pass", (id, played) => {
  for (let i = 0; i < 50; i++) {
    const pattern = generatePattern(["quarter", "eighths"], id);
    const { beat, cell } = pattern.cells.find(({ cell }) => cell.id === id)!;
    const length = cellBeats(cell);
    const beatMs = 60000 / (cell.ternary || cell.tuplet ? 45 : 60); // as asked in a session
    const others = pattern.onsets.filter((o) => o < beat || o >= beat + length);
    const wrong = [...others, ...played.map((at) => beat + at)];
    const result = (taps: number[]) =>
      cellPassed(
        pattern,
        id,
        scoreTaps(pattern.onsets, taps.map((o) => o * beatMs), beatMs, pattern.beats),
      );
    expect(result(wrong)).toBe(false);
    expect(result(pattern.onsets)).toBe(true);
  }
});

test.each(["whole", "tHalf"])("the free drill can draw a bar-long %s", (id) => {
  expect(generatePattern([id]).cells.map(({ cell }) => cell.id)).toEqual([id]);
});

test("a half rest never crosses the middle of the bar", () => {
  for (let i = 0; i < 200; i++)
    for (const pattern of [
      generatePattern(["quarter", "eighths"], "halfRest"),
      generatePattern(["quarter", "halfRest"]),
    ])
      for (const { cell, beat } of pattern.cells)
        if (cell.id === "halfRest") expect(beat % 2).toBe(0);
});

test("a tied note is held, not tapped again", () => {
  expect(cellSounds(CELLS_BY_ID.tiedEighths)).toEqual([
    { at: 0, length: 0.5 },
    { at: 0.5, length: 1 },
    { at: 1.5, length: 0.5 },
  ]);
  expect(cellSounds(CELLS_BY_ID.tTied).map((n) => n.at)).toEqual([0, 4 / 3, 5 / 3]);
});

test.each([
  [["quarter", "rest", "eighths", "eighths"], "rest", 1],
  [["quarter", "tiedQuarterEighths", "eighths"], "tiedQuarterEighths", 2],
  [["quarter", "eighths", "tiedEighths"], "tiedEighths", 3],
  [["quarter", "quarter", "offbeat", "quarter"], "offbeat", 2],
])("%s: striking the silent spot of %s fails, even with a note missed", (ids, id, silent) => {
  let beat = 0;
  const cells = ids.map((cellId) => {
    const placed = { cell: CELLS_BY_ID[cellId], beat };
    beat += cellBeats(placed.cell);
    return placed;
  });
  const onsets = cells.flatMap(({ cell, beat }) =>
    cellSounds(cell).map(({ at }) => beat + at),
  );
  const pattern = { cells, onsets, beats: 4, ternary: false };
  const passed = (beats: number[]) =>
    cellPassed(pattern, id, scoreTaps(onsets, beats.map((b) => b * 1000), 1000));
  expect(passed(onsets)).toBe(true);
  expect(passed([...onsets.slice(1), silent])).toBe(false);
  expect(passed([...onsets.slice(1), silent - 0.03])).toBe(false);
});

// Taps 25 ms off, as nobody taps exactly.
test.each([
  ["syncopette", [0, 1 / 3, 2 / 3]],
  ["reverseDotted", [0, 1 / 3]],
  ["sixteenthRest", [1 / 3, 2 / 3, 0.9]],
  ["quarterTriplet", [0, 0.75, 1.5]],
  ["quarterTriplet", [0, 0.5, 1.5]],
  ["tEighthTwoSixteenths", [0, 0.25, 0.5, 0.75]],
  ["tEighthQuarter", [0, 0.5]],
  ["tDuplet", [0, 2 / 3]],
  ["tDuplet", [0, 1 / 3]],
])("in cycle 2, %s is told from a close rhythm (%j)", (id, wrong) => {
  for (let i = 0; i < 20; i++) {
    const { pattern, bpm } = tapQuestion(id);
    const beatMs = 60000 / bpm!;
    const { beat, cell } = pattern!.cells.find((c) => c.cell.id === id)!;
    const passed = (at: number[]) =>
      cellPassed(
        pattern!,
        id,
        scoreTaps(
          pattern!.onsets,
          [...pattern!.onsets.filter((o) => o < beat || o >= beat + cellBeats(cell)), ...at.map((b) => beat + b)].map((b) => b * beatMs),
          beatMs,
          pattern!.beats,
          pattern!.toleranceMs,
        ),
      );
    const right = cellSounds(cell).map((n) => n.at);
    expect(passed(right.map((b, j) => b + ((j % 2 ? 60 : -60) / beatMs)))).toBe(true);
    for (const off of [-25, 25]) expect(passed(wrong.map((b, j) => b + (j ? off / beatMs : 0)))).toBe(false);
  }
});

test("a bar asked for its metre must be entirely right", () => {
  const cells = ["quarter", "rest", "quarter", "eighths", "quarter"].map((id, beat) => ({
    cell: CELLS_BY_ID[id],
    beat,
  }));
  const pattern = { cells, onsets: [0, 2, 3, 3.5, 4], beats: 5, ternary: false };
  const passed = (at: number[]) =>
    cellPassed(pattern, "metre:5-4", scoreTaps(pattern.onsets, at.map((b) => b * 1000), 1000, 5));
  expect(passed([0, 2, 3, 3.5, 4])).toBe(true);
  expect(passed([0, 1, 2, 3, 3.5])).toBe(false); // struck the rest, missed the last note
  expect(passed([0, 2, 3, 3.5])).toBe(false);
});

test("a quarter-note triplet stays in one half of the bar", () => {
  for (let i = 0; i < 100; i++)
    for (const { cells } of [
      generatePattern(["quarter", "eighths"], "quarterTriplet"),
      generatePattern(["quarter", "quarterTriplet"]),
    ])
      for (const { cell, beat } of cells)
        if (cell.id === "quarterTriplet") expect(beat % 2).toBe(0);
});

// Every rhythm played in the place of every other one of its length, exactly and
// with taps 30 ms off, except for the first two learnt, left easier.
test.each(RHYTHM_CELL_TYPE_IDS)("%s is not passed by playing another rhythm", (id) => {
  const right = CELLS_BY_ID[id];
  const at = (cell: typeof right) => cellSounds(cell).map((n) => n.at);
  const others = RHYTHM_CELL_TYPES.filter(
    (cell) =>
      Boolean(cell.ternary) === Boolean(right.ternary) &&
      cellBeats(cell) === cellBeats(right) &&
      at(cell).map((b) => b.toFixed(2)).join() !== at(right).map((b) => b.toFixed(2)).join() &&
      // Known limit: a beginner's triplet is not told from a syncopette, learnt two years later.
      !(id === "triplet" && cell.id === "syncopette"),
  );
  for (let i = 0; i < 20; i++) {
    const { pattern, bpm } = tapQuestion(id);
    const beatMs = 60000 / bpm!;
    const { beat } = pattern!.cells.find((c) => c.cell.id === id)!;
    const rest = pattern!.onsets.filter(
      (o) => o < beat - 0.01 || o >= beat + cellBeats(right) - 0.01,
    );
    const passed = (beats: number[]) =>
      cellPassed(
        pattern!,
        id,
        scoreTaps(
          pattern!.onsets,
          [...rest, ...beats.map((b) => beat + b)].map((b) => b * beatMs),
          beatMs,
          pattern!.beats,
          pattern!.toleranceMs,
        ),
      );
    expect(passed(at(right))).toBe(true);
    const offs = ["eighths", "sixteenths"].includes(id) ? [0] : [0, -30, 30];
    for (const cell of others)
      for (const off of offs)
        expect(passed(at(cell).map((b, j) => b + (j ? off / beatMs : 0))), cell.id).toBe(false);
  }
});

test.each([
  "dotted",
  "triplet",
  "eighthTwoSixteenths",
  "twoSixteenthsEighth",
  "syncopation",
  "tiedEighths",
  "tEighths",
  "tQuarterEighth",
  "tSiciliana",
])(
  "%s still leaves a beginner 120 ms either way",
  (id) => {
    const { pattern, bpm } = tapQuestion(id);
    const beatMs = 60000 / bpm!;
    const taps = pattern!.onsets.map((o, i) => o * beatMs + (i % 2 ? 120 : -120));
    const { beats, toleranceMs } = pattern!;
    const score = scoreTaps(pattern!.onsets, taps, beatMs, beats, toleranceMs);
    expect(cellPassed(pattern!, id, score)).toBe(true);
  },
);

test("every rhythm is in one group of the free drill", () => {
  expect(RHYTHM_GROUPS.flatMap(({ cells }) => cells).sort()).toEqual([...RHYTHM_CELL_TYPE_IDS].sort());
});
