// Short tunes for reading in groups, dictation and "find the
// wrong note", using only the range and the leaps of a level.
// Notes are named without the alterations of the key: the signature carries them.
// In minor the leading note is always raised, and written so.
import type { Clef } from "@/shared/components/music/MusicScore";
import { naturalsBetween, noteSemitone, parseNote, withSignature } from "@/shared/music/notes";
import { KEY_BY_NAME, Key, LevelId, READING, keyNotes, signatureOf } from "./curriculum";

const DO_MAJOR = KEY_BY_NAME["Do majeur"];
const keys = (majors: string[], minors: string[]) => [
  ...majors.map((root) => KEY_BY_NAME[`${root} majeur`]),
  ...minors.map((root) => KEY_BY_NAME[`${root} mineur`]),
];

// Keys of the tunes to listen to, learnt at the levels before.
export const TUNE_KEYS: Record<LevelId, Key[]> = {
  "1C1": [DO_MAJOR],
  "1C2": [DO_MAJOR],
  "1C3": [DO_MAJOR],
  "1C4": [DO_MAJOR],
  "2C1": keys(["Sol", "Fa", "Ré", "Si♭"], ["la", "ré", "mi", "sol"]),
  "2C2": keys(["Ré", "Si♭", "La", "Mi♭"], ["sol", "si", "fa#", "do"]),
  "2C3": keys(["La", "Mi♭", "Mi", "La♭"], ["fa#", "do", "do#", "fa"]),
  "2C4": keys(["Mi", "La♭", "Si", "Ré♭"], ["do#", "fa", "sol#", "si♭"]),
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

// Semitones of each leap: the others (tritone, augmented second...) are hard to sing.
const SINGABLE: Record<number, number[]> = {
  1: [1, 2],
  2: [3, 4],
  3: [5],
  4: [7],
  5: [8, 9],
  7: [12],
};

// The notes a tune may use, as written under the key signature.
const rangeOf = (level: LevelId, clef: Clef, heard: boolean, key: Key) => {
  const [low, high] = READING[level][clef]!;
  const range = naturalsBetween(heard ? Math.max(low, LOWEST_HEARD) : low, high);
  if (key.type === "major") return range;
  const leading = keyNotes(key)[6];
  const { base, accidental } = parseNote(leading)!;
  const written = accidental === 0 && signatureOf(key).includes(`${base}♭`) ? `${base}♮` : leading;
  return range.map((note) => (parseNote(note)!.base === base ? note.replace(base, written) : note));
};

// A tune starting on a note of the tonic chord, which is easy to place.
export function drawMelody(
  level: LevelId,
  clef: Clef,
  heard = false,
  key = DO_MAJOR,
  length = LENGTH[level],
): string[] {
  const range = rangeOf(level, clef, heard, key);
  const scale = keyNotes(key);
  const chord = [0, 2, 4].map((degree) => parseNote(scale[degree])!.base);
  const starts = range.flatMap((note, i) =>
    chord.includes(parseNote(note)!.base) ? [i] : [],
  );
  const semitones = range.map((note) => noteSemitone(inKey(note, key))!);
  for (;;) {
    const places = [pick(starts)];
    while (places.length < length) {
      const from = places[places.length - 1];
      const next = MOVES[level]
        .flatMap((move) => [from - move, from + move])
        .filter(
          (place) =>
            range[place] !== undefined &&
            SINGABLE[Math.abs(place - from)].includes(
              Math.abs(semitones[place] - semitones[from]),
            ),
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
  key = DO_MAJOR,
): { notes: string[]; index: number } {
  const range = rangeOf(level, clef, heard, key);
  const index = 1 + Math.floor(Math.random() * (notes.length - 1));
  const from = range.indexOf(notes[index]);
  const other = pick(
    [-2, -1, 1, 2].map((move) => range[from + move]).filter(Boolean),
  );
  return { notes: notes.map((note, i) => (i === index ? other : note)), index };
}
