// Short tunes of natural notes for reading in groups, dictation and "find the
// wrong note", using only the range and the leaps of a level.
// shortcut: naturals only, add key signatures to MusicScore to dictate in other keys.
import type { Clef } from "@/shared/components/music/MusicScore";
import { naturalsBetween, noteSemitone, parseNote } from "@/shared/music/notes";
import { LevelId, READING } from "./curriculum";

// Leaps in staff steps: 1 is a second, 2 a third, 4 a fifth...
const MOVES: Record<LevelId, number[]> = {
  "1C1": [1],
  "1C2": [1, 1, 2],
  "1C3": [1, 1, 2, 4],
  "1C4": [1, 1, 2, 3, 4, 7],
};
// A group must contain one of these: it is what the level adds.
const NEW_MOVES: Record<LevelId, number[]> = {
  "1C1": [1],
  "1C2": [2],
  "1C3": [4],
  "1C4": [3, 7],
};
const LENGTH: Record<LevelId, number> = { "1C1": 4, "1C2": 4, "1C3": 5, "1C4": 6 };

const pick = <T>(items: T[]): T => items[Math.floor(Math.random() * items.length)];

// Phone speakers barely play the notes below: tunes to listen to avoid them.
const LOWEST_HEARD = -12;

const rangeOf = (level: LevelId, clef: Clef, heard: boolean) => {
  const [low, high] = READING[level][clef];
  return naturalsBetween(heard ? Math.max(low, LOWEST_HEARD) : low, high);
};

// A tune starting on a note of the Do major chord, which is easy to place.
export function drawMelody(level: LevelId, clef: Clef, heard = false): string[] {
  const range = rangeOf(level, clef, heard);
  const starts = range.flatMap((note, i) =>
    ["Do", "Mi", "Sol"].includes(parseNote(note)!.base) ? [i] : [],
  );
  const semitone = (place: number) => noteSemitone(range[place])!;
  for (;;) {
    const places = [pick(starts)];
    while (places.length < LENGTH[level]) {
      const from = places[places.length - 1];
      const next = MOVES[level]
        .flatMap((move) => [from - move, from + move])
        .filter(
          (place) =>
            range[place] !== undefined &&
            Math.abs(semitone(place) - semitone(from)) !== 6, // no tritone
        );
      places.push(pick(next));
    }
    const leaps = places.slice(1).map((place, i) => Math.abs(place - places[i]));
    if (
      new Set(places).size > 2 &&
      leaps.some((leap) => NEW_MOVES[level].includes(leap)) &&
      !leaps.some((leap, i) => leap === 7 && leaps[i + 1] === 7)
    )
      return places.map((place) => range[place]);
  }
}

// The same tune with one note, never the first, moved by a second or a third.
export function alterMelody(
  notes: string[],
  level: LevelId,
  clef: Clef,
  heard = false,
): { notes: string[]; index: number } {
  const range = rangeOf(level, clef, heard);
  const index = 1 + Math.floor(Math.random() * (notes.length - 1));
  const from = range.indexOf(notes[index]);
  const other = pick(
    [-2, -1, 1, 2].map((move) => range[from + move]).filter(Boolean),
  );
  return { notes: notes.map((note, i) => (i === index ? other : note)), index };
}
