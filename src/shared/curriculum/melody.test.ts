import { expect, test } from "vitest";
import { naturalsBetween, noteSemitone, noteStep } from "@/shared/music/notes";
import { KEY_BY_NAME, LEVEL_IDS, READING } from "./curriculum";
import { TUNE_KEYS, alterMelody, drawMelody, inKey } from "./melody";

const LARGEST = { "1C1": 1, "1C2": 2, "1C3": 4, "1C4": 7, "2C1": 5, "2C2": 5, "2C3": 7, "2C4": 7 };

test.each(LEVEL_IDS)("%s tunes stay within the level's range and leaps", (level) => {
  for (const clef of ["sol", "fa"] as const) {
    const range = naturalsBetween(...READING[level][clef]);
    for (let i = 0; i < 200; i++) {
      const notes = drawMelody(level, clef);
      const places = notes.map((note) => range.indexOf(note));
      expect(Math.min(...places)).toBeGreaterThanOrEqual(0);
      places.slice(1).forEach((place, j) => {
        const leap = Math.abs(place - places[j]);
        expect(leap).toBeGreaterThan(0);
        expect(leap).toBeLessThanOrEqual(LARGEST[level]);
      });

      const other = alterMelody(notes, level, clef);
      const changed = notes.flatMap((note, j) => (note !== other.notes[j] ? [j] : []));
      expect(changed).toEqual([other.index]);
      expect(other.index).toBeGreaterThan(0);
      expect(range).toContain(other.notes[other.index]);
    }
  }
});

const draws = (level: (typeof LEVEL_IDS)[number], heard = false) =>
  (["sol", "fa"] as const).flatMap((clef) =>
    Array.from({ length: 300 }, () => {
      const notes = drawMelody(level, clef, heard);
      const range = naturalsBetween(...READING[level][clef]);
      const places = notes.map((note) => range.indexOf(note));
      const semitones = notes.map((note) => noteSemitone(note)!);
      const gaps = (of: number[]) => of.slice(1).map((x, i) => Math.abs(x - of[i]));
      return { notes, clef, semitones, leaps: gaps(places), sizes: gaps(semitones) };
    }),
  );

test.each(LEVEL_IDS)("%s tunes have at least three different notes", (level) => {
  for (const { notes } of draws(level))
    expect(new Set(notes).size, notes.join()).toBeGreaterThan(2);
});

test.each([
  ["1C2", [2]],
  ["1C3", [4]],
  ["1C4", [3, 7]],
  ["2C1", [5]],
] as const)("%s tunes contain a leap that is new at that level", (level, fresh) => {
  for (const { notes, leaps } of draws(level))
    expect(leaps.some((l) => (fresh as readonly number[]).includes(l)), notes.join()).toBe(true);
});

test.each(LEVEL_IDS)("%s tunes have no tritone and no two octaves in a row", (level) => {
  for (const { notes, leaps, sizes } of draws(level)) {
    expect(sizes, notes.join()).not.toContain(6);
    expect(leaps.some((l, i) => l === 7 && leaps[i + 1] === 7), notes.join()).toBe(false);
  }
});

test.each(LEVEL_IDS)("%s tunes to listen to stay out of the lowest notes", (level) => {
  for (const { notes, clef, semitones } of draws(level, true)) {
    expect(Math.min(...semitones), notes.join()).toBeGreaterThanOrEqual(-12);
    const other = alterMelody(notes, level, clef, true).notes;
    expect(Math.min(...other.map((n) => noteSemitone(n)!))).toBeGreaterThanOrEqual(-12);
  }
});

test.each(LEVEL_IDS)("%s tunes sound in their key, without a tritone", (level) => {
  for (const key of TUNE_KEYS[level])
    for (let i = 0; i < 100; i++) {
      const sounds = drawMelody(level, "sol", true, key).map((n) => noteSemitone(inKey(n, key))!);
      const tonic = noteSemitone(key.root)!;
      const degrees = sounds.map((n) => (((n - tonic) % 12) + 12) % 12);
      const minor = key.type !== "major";
      expect(minor ? [0, 3, 7] : [0, 4, 7]).toContain(degrees[0]);
      // In minor, the leading note is raised.
      const scale = minor ? [0, 2, 3, 5, 7, 8, 11] : [0, 2, 4, 5, 7, 9, 11];
      for (const degree of degrees) expect(scale).toContain(degree);
      for (let j = 1; j < sounds.length; j++)
        expect(Math.abs(sounds[j] - sounds[j - 1])).not.toBe(6);
    }
});

test.each([
  ["la mineur", "Sol#", "Sol#"],
  ["do mineur", "Si♮", "Si"], // Si♭ is at the key
  ["sol# mineur", "Fa##", "Fa##"], // Fa# is at the key
])("in %s the leading note is written %s", (name, written, sounding) => {
  const key = KEY_BY_NAME[name];
  const base = written.replace(/[#♮]/g, "");
  const drawn = Array.from({ length: 200 }, () => {
    const notes = drawMelody("2C1", "sol", true, key);
    return [...notes, ...alterMelody(notes, "2C1", "sol", true, key).notes];
  }).flat();
  const leading = drawn.filter((note) => note.startsWith(base));
  expect(leading.length).toBeGreaterThan(0);
  for (const note of leading) {
    expect(note.split(" ")[0]).toBe(written);
    expect(noteSemitone(inKey(note, key))).toBe(noteSemitone(note.replace(written, sounding)));
  }
});

test.each(LEVEL_IDS.slice(4))("%s tunes in minor are easy to sing: no augmented second", (level) => {
  const minors = TUNE_KEYS[level].filter((key) => key.type !== "major");
  expect(minors.length).toBeGreaterThan(0);
  for (const key of minors)
    for (let i = 0; i < 100; i++) {
      const notes = drawMelody(level, "sol", true, key);
      const steps = notes.map((n) => noteStep(n)!);
      const sounds = notes.map((n) => noteSemitone(inKey(n, key))!);
      for (let j = 1; j < notes.length; j++)
        if (Math.abs(steps[j] - steps[j - 1]) === 1)
          expect(Math.abs(sounds[j] - sounds[j - 1]), notes.join()).toBeLessThan(3);
    }
});
