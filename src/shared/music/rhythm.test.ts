import { expect, test } from "vitest";
import { scoreTaps } from "./rhythm";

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
