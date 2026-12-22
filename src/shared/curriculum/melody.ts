// Short tunes of natural notes for reading in groups, dictation and "find the
// wrong note", using only the range and the leaps of a level.
// Notes are named without the alterations of the key: the signature carries them.
// shortcut: major keys only, add the raised leading note to dictate in minor.
import type { Clef } from "@/shared/components/music/MusicScore";
import { naturalsBetween, noteSemitone, parseNote, withSignature } from "@/shared/music/notes";
import { KEY_BY_NAME, Key, LevelId, READING, keyNotes, signatureOf } from "./curriculum";

const DO_MAJOR = KEY_BY_NAME["Do majeur"];
const majors = (...roots: string[]) => roots.map((root) => KEY_BY_NAME[`${root} majeur`]);

// Keys of the tunes to listen to.
export const TUNE_KEYS: Record<LevelId, Key[]> = {
  "1C1": [DO_MAJOR],
  "1C2": [DO_MAJOR],
  "1C3": [DO_MAJOR],
  "1C4": [DO_MAJOR],
  "2C1": majors("Sol", "Fa", "Ré", "Si♭"),
  "2C2": majors("Ré", "Si♭", "La", "Mi♭"),
  "2C3": majors("La", "Mi♭", "Mi", "La♭"),
  "2C4": majors("Mi", "La♭", "Si", "Ré♭"),
};

// The note as it sounds in the key.
export const inKey = (note: string, key: Key) => withSignature(note, signatureOf(key));

// Leaps in staff steps: 1 is a second, 2 a third, 4 a fifth...
const MOVES: Record<LevelId, number[]> = {
  "1C1": [1],
  "1C2": [1, 1, 2],
  "1C3": [1, 1, 2, 4],
  "1C4": [1, 1, 2, 3, 4, 7],
  "2C1": [1, 1, 2, 3, 4, 5],
  "2C2": [1, 1, 2, 3, 4, 5],
  "2C3": [1, 1, 2, 3, 4, 5, 7],
  "2C4": [1, 1, 2, 3, 4, 5, 7],
};
// A group must contain one of these: it is what the level adds.
const NEW_MOVES: Record<LevelId, number[]> = {
  "1C1": [1],
  "1C2": [2],
  "1C3": [4],
  "1C4": [3, 7],
  "2C1": [5],
  "2C2": [3, 4, 5],
  "2C3": [3, 4, 5, 7],
  "2C4": [3, 4, 5, 7],
};
const LENGTH: Record<LevelId, number> = {
  "1C1": 4,
  "1C2": 4,
  "1C3": 5,
  "1C4": 6,
  "2C1": 6,
  "2C2": 6,
  "2C3": 7,
  "2C4": 7,
};

const pick = <T>(items: T[]): T => items[Math.floor(Math.random() * items.length)];

// Phone speakers barely play the notes below: tunes to listen to avoid them.
const LOWEST_HEARD = -12;

const rangeOf = (level: LevelId, clef: Clef, heard: boolean) => {
  const [low, high] = READING[level][clef]!;
  return naturalsBetween(heard ? Math.max(low, LOWEST_HEARD) : low, high);
};

// A tune starting on a note of the tonic chord, which is easy to place.
export function drawMelody(
  level: LevelId,
  clef: Clef,
  heard = false,
  key = DO_MAJOR,
): string[] {
  const range = rangeOf(level, clef, heard);
  const scale = keyNotes(key);
  const chord = [0, 2, 4].map((degree) => parseNote(scale[degree])!.base);
  const starts = range.flatMap((note, i) =>
    chord.includes(parseNote(note)!.base) ? [i] : [],
  );
  const semitones = range.map((note) => noteSemitone(inKey(note, key))!);
  for (;;) {
    const places = [pick(starts)];
    while (places.length < LENGTH[level]) {
      const from = places[places.length - 1];
      const next = MOVES[level]
        .flatMap((move) => [from - move, from + move])
        .filter(
          (place) =>
            range[place] !== undefined &&
            Math.abs(semitones[place] - semitones[from]) !== 6, // no tritone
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
