import { expect, test } from "vitest";
import { RHYTHM_CELL_TYPE_IDS, cellPassed, generatePattern, scoreTaps } from "./rhythm";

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
])("%s played as another rhythm does not pass", (id, played) => {
  for (let i = 0; i < 50; i++) {
    const pattern = generatePattern(["quarter", "eighths"], id);
    const { beat } = pattern.cells.find(({ cell }) => cell.id === id)!;
    const length = id === "dottedQuarter" ? 2 : 1;
    const others = pattern.onsets.filter((o) => o < beat || o >= beat + length);
    const wrong = [...others, ...played.map((at) => beat + at)];
    const result = (taps: number[]) =>
      cellPassed(pattern, id, scoreTaps(pattern.onsets, taps.map((o) => o * 1000), 1000));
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
