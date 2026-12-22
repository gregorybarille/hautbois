// Rhythm vocabulary and pattern generation for the tapping drills. A pattern is
// one bar, simple or compound, made of cells; onsets are absolute beat positions.

export interface RhythmCell {
  id: string;
  labelKey: string;
  // Written values in quarter notes, negative for a rest (-0.5: eighth rest).
  // 1/3 is an eighth note of a triplet.
  values: number[];
  ternary?: boolean; // the beat is a dotted quarter
  tie?: number; // index of the note tied to the next one
  // Number written over the group, and the value each note is drawn with.
  tuplet?: { count: number; written: number };
}

const cell = (
  id: string,
  values: number[],
  ternary = false,
  tie?: number,
  tuplet?: RhythmCell["tuplet"],
): RhythmCell => ({
  id,
  labelKey: `rhythm.cellTypes.${id}`,
  values,
  ternary,
  tie,
  tuplet,
});

export const RHYTHM_CELL_TYPES: RhythmCell[] = [
  cell("quarter", [1]),
  cell("rest", [-1]),
  cell("eighths", [0.5, 0.5]),
  cell("half", [2]),
  cell("dottedHalf", [3]),
  cell("whole", [4]),
  cell("halfRest", [-2]),
  cell("sixteenths", [0.25, 0.25, 0.25, 0.25]),
  cell("offbeat", [-0.5, 0.5]),
  cell("eighthRest", [0.5, -0.5]),
  cell("dotted", [0.75, 0.25]),
  cell("triplet", [1 / 3, 1 / 3, 1 / 3], false, undefined, {
    count: 3,
    written: 0.5,
  }),
  cell("eighthTwoSixteenths", [0.5, 0.25, 0.25]),
  cell("twoSixteenthsEighth", [0.25, 0.25, 0.5]),
  cell("dottedQuarter", [1.5, 0.5]),
  cell("syncopation", [0.5, 1, 0.5]),
  cell("tiedQuarters", [1, 1], false, 0),
  cell("tiedQuarterEighths", [1, 0.5, 0.5], false, 0),
  cell("tiedEighths", [0.5, 0.5, 0.5, 0.5], false, 1),
  cell("syncopette", [0.25, 0.5, 0.25]),
  cell("reverseDotted", [0.25, 0.75]),
  cell("quarterTriplet", [2 / 3, 2 / 3, 2 / 3], false, undefined, {
    count: 3,
    written: 1,
  }),
  cell("sixteenthRest", [-0.25, 0.25, 0.25, 0.25]),
  cell("offSixteenths", [-0.25, 0.25, -0.25, 0.25]),
  cell("tiedSixteenths", [0.5, 0.25, 0.25, 0.5, 0.5], false, 2),
  cell("tBeat", [1.5], true),
  cell("tHalf", [3], true),
  cell("tRest", [-1.5], true),
  cell("tEighths", [0.5, 0.5, 0.5], true),
  cell("tSixteenths", [0.25, 0.25, 0.25, 0.25, 0.25, 0.25], true),
  cell("tQuarterEighth", [1, 0.5], true),
  cell("tQuarterRest", [1, -0.5], true),
  cell("tSiciliana", [0.75, 0.25, 0.5], true),
  cell("tEighthRests", [0.5, -0.5, -0.5], true),
  cell("tRestEighths", [-0.5, 0.5, 0.5], true),
  cell("tRestEighth", [-1, 0.5], true),
  cell("tTied", [1.5, 0.5, 0.5, 0.5], true, 0),
  cell("tEighthTwoSixteenths", [0.5, 0.25, 0.25, 0.5], true),
  cell("tQuarterTwoSixteenths", [1, 0.25, 0.25], true),
  cell("tEighthQuarter", [0.5, 1], true),
  cell("tDuplet", [0.75, 0.75], true, undefined, { count: 2, written: 0.5 }),
];

// Cells so close to another rhythm that they are asked slowly, with a tolerance
// smaller than the gap between the two (a twelfth of a beat: 111 ms at 45 bpm).
const PRECISE_CELLS = [
  "syncopette",
  "reverseDotted",
  "quarterTriplet",
  "sixteenthRest",
  "offSixteenths",
  "tiedSixteenths",
  "tEighthTwoSixteenths",
  "tQuarterTwoSixteenths",
  "tEighthQuarter",
  "tDuplet",
];
const PRECISE_TOLERANCE_MS = 80;

// Told apart by a sixth of a beat or so (222 ms at 45 bpm): asked slowly too, but
// beginners keep a wider tolerance.
// shortcut: a triplet still accepts a syncopette, make it precise if that matters.
const CLOSE_CELLS = [
  "dotted",
  "triplet",
  "eighthTwoSixteenths",
  "twoSixteenthsEighth",
  "syncopation",
  "tiedEighths",
  "tEighths",
  "tQuarterEighth",
  "tSiciliana",
];
const CLOSE_TOLERANCE_MS = 150;

// The tolerance of a cell asked slowly, or undefined for the usual one.
export const slowTolerance = (id: string) =>
  PRECISE_CELLS.includes(id)
    ? PRECISE_TOLERANCE_MS
    : CLOSE_CELLS.includes(id)
      ? CLOSE_TOLERANCE_MS
      : undefined;

// Two-beat cells only written within one half of a 4/4 bar.
const HALF_BAR_CELLS = ["halfRest", "quarterTriplet"];

export const RHYTHM_CELL_TYPE_IDS = RHYTHM_CELL_TYPES.map((c) => c.id);
// What the free drill starts with.
export const DEFAULT_CELL_IDS = ["quarter", "rest", "eighths", "half", "sixteenths"];

// How the free drill lists them.
export const RHYTHM_GROUPS = [
  { id: "long", cells: ["quarter", "half", "dottedHalf", "whole"] },
  { id: "rests", cells: ["rest", "halfRest", "eighthRest", "offbeat", "sixteenthRest", "offSixteenths"] },
  {
    id: "short",
    cells: [
      "eighths",
      "dottedQuarter",
      "sixteenths",
      "eighthTwoSixteenths",
      "twoSixteenthsEighth",
      "dotted",
      "reverseDotted",
    ],
  },
  { id: "triplets", cells: ["triplet", "quarterTriplet"] },
  {
    id: "ties",
    cells: ["syncopation", "syncopette", "tiedQuarters", "tiedQuarterEighths", "tiedEighths", "tiedSixteenths"],
  },
  {
    id: "ternary",
    cells: [
      "tBeat",
      "tHalf",
      "tEighths",
      "tQuarterEighth",
      "tEighthQuarter",
      "tSixteenths",
      "tEighthTwoSixteenths",
      "tQuarterTwoSixteenths",
      "tSiciliana",
      "tTied",
      "tDuplet",
    ],
  },
  { id: "ternaryRests", cells: ["tRest", "tQuarterRest", "tRestEighth", "tEighthRests", "tRestEighths"] },
];

export const CELLS_BY_ID: Record<string, RhythmCell> = Object.fromEntries(
  RHYTHM_CELL_TYPES.map((c) => [c.id, c]),
);

export interface RhythmPattern {
  cells: { cell: RhythmCell; beat: number }[]; // with the beat each starts on
  onsets: number[]; // beat positions to tap (e.g. 0, 0.5, 1, 2.75)
  beats: number; // beats in the bar
  ternary: boolean; // the metre is compound: 6/8, 9/8...
  toleranceMs?: number; // how far a tap may be, if less than usual
}

// Length of one beat, in quarter notes.
export const beatValue = (ternary?: boolean) => (ternary ? 1.5 : 1);

// Each value of a cell with its position, in beats from the start of the cell.
export function cellNotes(c: RhythmCell): { value: number; at: number }[] {
  let at = 0;
  return c.values.map((value) => {
    const note = { value, at: at / beatValue(c.ternary) };
    at += Math.abs(value);
    return note;
  });
}

// The notes heard: no rests, and tied notes as one. Lengths are in beats.
export function cellSounds(c: RhythmCell): { at: number; length: number }[] {
  const notes = cellNotes(c);
  return notes.flatMap(({ value, at }, i) => {
    if (value < 0 || (c.tie !== undefined && i === c.tie + 1)) return [];
    const written = value + (i === c.tie ? notes[i + 1].value : 0);
    return [{ at, length: written / beatValue(c.ternary) }];
  });
}

export const cellBeats = (c: RhythmCell) =>
  Math.round(
    c.values.reduce((sum, v) => sum + Math.abs(v), 0) / beatValue(c.ternary),
  );

// The bar made of these cells, one after the other.
function barOf(chosen: RhythmCell[], beats: number, ternary: boolean): RhythmPattern {
  let beat = 0;
  const cells = chosen.map((c) => {
    const placed = { cell: c, beat };
    beat += cellBeats(c);
    return placed;
  });
  const onsets = cells.flatMap(({ cell: c, beat: start }) =>
    cellSounds(c).map((n) => start + n.at),
  );
  return { cells, onsets, beats, ternary };
}

// Whether a cell may start on this beat of the bar.
const fitsAt = (c: RhythmCell, beat: number) =>
  !HALF_BAR_CELLS.includes(c.id) || beat % 2 === 0;

const pick = <T>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

// Generate a bar from the given cell types (all if none are known), always
// with `required` in it if given. The first beat is a plain beat when there is
// room, so the count-in has a clear anchor.
export function generatePattern(
  cellTypeIds: string[],
  required?: string,
  barBeats?: number, // 4/4 or 6/8 by default
): RhythmPattern {
  const known = cellTypeIds.map((id) => CELLS_BY_ID[id]).filter(Boolean);
  const vocab = known.length > 0 ? known : RHYTHM_CELL_TYPES;
  const must = required ? CELLS_BY_ID[required] : undefined;
  const ternary = Boolean((must ?? pick(vocab)).ternary);
  const beats = barBeats ?? (ternary ? 2 : 4);
  const anchor = CELLS_BY_ID[ternary ? "tBeat" : "quarter"];
  const pool = vocab.filter((c) => Boolean(c.ternary) === ternary);
  // A cell as long as the bar leaves no room for the anchor.
  const drawn = must ?? pick(pool);
  const main = must || cellBeats(drawn) === beats ? drawn : undefined;

  // Retry until the bar has enough to tap.
  for (let attempt = 0; ; attempt++) {
    const chosen: RhythmCell[] = [];
    let left = beats - (main ? cellBeats(main) : 0);
    if (left > 0) {
      chosen.push(anchor);
      left -= 1;
    }
    while (left > 0) {
      const fitting = pool.filter(
        (c) => cellBeats(c) <= left && fitsAt(c, beats - left),
      );
      const next = fitting.length > 0 ? pick(fitting) : anchor;
      chosen.push(next);
      left -= cellBeats(next);
    }
    if (main) {
      const first = HALF_BAR_CELLS.includes(main.id)
        ? chosen.length
        : Math.min(1, chosen.length);
      const place = first + Math.floor(Math.random() * (chosen.length - first + 1));
      chosen.splice(place, 0, main);
    }

    const bar = barOf(chosen, beats, ternary);
    if (main || bar.onsets.length >= Math.max(2, beats - 1) || attempt >= 20) return bar;
  }
}

// Bars that differ from this one only where the given cell is, each with its own
// rhythm. A note held longer is not enough: it is too hard to hear.
export function similarPatterns(
  pattern: RhythmPattern,
  cellId: string,
  cellTypeIds: string[],
  count: number,
): RhythmPattern[] {
  const place = pattern.cells.map(({ cell: c }) => c.id).lastIndexOf(cellId);
  const { cell: replaced, beat: start } = pattern.cells[place];
  const pool = cellTypeIds
    .map((id) => CELLS_BY_ID[id])
    .filter((c) => c && Boolean(c.ternary) === pattern.ternary);
  const rhythmOf = ({ onsets }: RhythmPattern) => onsets.map((o) => o.toFixed(2)).join();
  const seen = new Set([rhythmOf(pattern)]);
  const similar: RhythmPattern[] = [];
  for (let attempt = 0; similar.length < count && attempt < 500; attempt++) {
    const chosen: RhythmCell[] = [];
    let left = cellBeats(replaced);
    while (left > 0) {
      const beat = start + cellBeats(replaced) - left;
      const next = pick(pool.filter((c) => cellBeats(c) <= left && fitsAt(c, beat)));
      chosen.push(next);
      left -= cellBeats(next);
    }
    const cells = pattern.cells.map(({ cell: c }) => c);
    cells.splice(place, 1, ...chosen);
    const bar = barOf(cells, pattern.beats, pattern.ternary);
    if (seen.has(rhythmOf(bar))) continue;
    seen.add(rhythmOf(bar));
    similar.push(bar);
  }
  return similar;
}

export interface OnsetResult {
  onset: number;
  hit: boolean;
}

export interface TapScore {
  hits: number;
  total: number;
  extra: number;
  score: number; // hits minus extra taps, never below 0
  meanErrorMs: number;
  perOnset: OnsetResult[];
  stray: number[]; // taps in the bar that match no note, in beats
}

// Score taps (ms from the bar's downbeat) against the expected onsets. The
// tolerance stays just under the bar's shortest note value (an eighth at
// most), so playing that much off never counts as right.
export function scoreTaps(
  onsets: number[],
  taps: number[],
  beatMs: number,
  beats = 4,
  maxTolerance = 220,
): TapScore {
  const marks = [...onsets, ...Array.from({ length: beats + 1 }, (_, i) => i)].sort(
    (a, b) => a - b,
  );
  const shortest = marks
    .slice(1)
    .map((mark, i) => mark - marks[i])
    .filter((gap) => gap > 0.01)
    .reduce((a, b) => Math.min(a, b), 0.5);
  const tolerance = Math.min(maxTolerance, 0.9 * shortest * beatMs);
  const used = new Set<number>();
  let errorSum = 0;

  const perOnset = onsets.map((onset) => {
    const errors = taps.map((tap, i) =>
      used.has(i) ? Infinity : Math.abs(tap - onset * beatMs),
    );
    const best = errors.indexOf(Math.min(...errors));
    const hit = best >= 0 && errors[best] <= tolerance;
    if (hit) {
      used.add(best);
      errorSum += errors[best];
    }
    return { onset, hit };
  });

  // Extra taps are those beyond the expected number, so a badly timed tap is
  // not punished twice. Unmatched taps on the last count-in beat or the next
  // downbeat are just the player keeping time.
  const barEnd = (beats - 0.125) * beatMs;
  const stray = taps.filter((tap, i) => !used.has(i) && tap >= 0 && tap < barEnd);
  const extra = Math.max(0, used.size + stray.length - onsets.length);
  const hits = used.size;

  return {
    hits,
    total: onsets.length,
    extra,
    score: Math.max(0, hits - extra),
    meanErrorMs: hits ? Math.round(errorSum / hits) : 0,
    perOnset,
    stray: stray.map((tap) => tap / beatMs),
  };
}

// Whether the cell being practised was played right. The rest of the bar is
// easy, so its notes alone must not be enough. A card about a metre has no cell:
// the whole bar is what is practised.
export function cellPassed(
  pattern: RhythmPattern,
  cellId: string,
  result: TapScore,
): boolean {
  if (!CELLS_BY_ID[cellId])
    return result.hits === result.total && result.stray.length === 0;
  const cellHit = pattern.cells
    .filter(({ cell: c }) => c.id === cellId)
    .every(({ cell: c, beat }) =>
      result.perOnset
        .filter(({ onset }) => onset >= beat && onset < beat + cellBeats(c))
        .every(({ hit }) => hit) &&
      // Striking a rest or a held note, even slightly early, is a mistake.
      !result.stray.some((at) => at >= beat - 0.1 && at < beat + cellBeats(c) - 0.1),
    );
  return cellHit && result.extra === 0 && result.score / result.total >= 0.8;
}
