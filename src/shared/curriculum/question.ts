// Turns one curriculum item into a question, drawing anything random (root,
// notes, bar) once so the question stays the same while it is on screen.
import { TFunction } from "i18next";
import type { Clef } from "@/shared/components/music/MusicScore";
import { Tone, playSequence, playTones } from "@/shared/audio/synth";
import { InstrumentConfig } from "@/shared/instruments";
import {
  NOTE_BASES,
  naturalsBetween,
  noteSemitone,
  parseNote,
} from "@/shared/music/notes";
import {
  CELLS_BY_ID,
  RhythmPattern,
  cellSounds,
  generatePattern,
  similarPatterns,
  slowTolerance,
} from "@/shared/music/rhythm";
import {
  INTERVAL_BY_ID,
  SCALE_TYPES_BY_ID,
  generateScale,
  randomIntervalRoot,
  scaleRootName,
  semitoneToFrequency,
} from "@/shared/music/theory";
import { DECK, parseScaleCardId } from "@/shared/srs/decks";
import { getCard, loadDeck, shuffle } from "@/shared/srs/scheduler";
import {
  ALL_TERMS,
  KEYS,
  KEY_BY_NAME,
  Key,
  KeyFact,
  LEVEL_IDS,
  LevelId,
  Skill,
  keyNotes,
  signatureOf,
  skillsFor,
} from "./curriculum";
import { TUNE_KEYS, alterMelody, drawMelody, inKey } from "./melody";

export interface Option {
  id: string;
  label: string;
  notes?: string[]; // shown on a staff instead of the label
  pattern?: RhythmPattern; // the same, for a rhythm
}

export interface Staff {
  notes: string[];
  clef: Clef;
  signature?: string[]; // alterations of the key; the notes are named without them
}

export interface Question {
  // choice: pick an option; reveal: recall, check, grade oneself; tap: a
  // rhythm; notes: name several notes; spot: tap the wrong note on the staff.
  kind: "choice" | "reveal" | "tap" | "notes" | "spot";
  prompt: string;
  text?: string;
  staff?: Staff;
  sequence?: { expected: string[]; given: number };
  // What the staff shows once the question is answered.
  solution?: Staff;
  // A second staff with its sound, shown with the answer.
  result?: { staff: Staff; play: () => void };
  chart?: string; // note whose fingering is the answer
  pattern?: RhythmPattern;
  bpm?: number;
  options: Option[];
  answer: string; // id of the right option
  answerLabel: string;
  // Plays the question, or how another option would sound.
  play?: (optionId?: string) => void;
  autoplay?: boolean; // the sound is the question
  comparable?: boolean; // options have their own sound
  playWritten?: () => void; // what the staff says, when it differs from play
}

const pick = <T>(items: T[]): T => items[Math.floor(Math.random() * items.length)];

// A sound in semitones from its root; a list inside the list is a chord.
type Sound = (number | number[])[];

const interval = (size: number): Sound => [0, size, [0, size]];
// Root position, with the bass that makes a cadence sound finished or not.
const TONIC = [-12, 0, 4, 7];
const SUBDOMINANT = [-7, 0, 5, 9];
const DOMINANT = [-5, -1, 2, 7];
const SUBMEDIANT = [-3, 0, 4, 9];

// Before any cadence, so that only its two last chords tell which it is.
const opening = () =>
  pick([[TONIC], [TONIC, SUBMEDIANT], [TONIC, SUBDOMINANT, TONIC]]);

const EAR: Record<string, { label: string; sound: () => Sound; rate?: number }> = {
  seconde: { label: "Seconde", sound: () => interval(pick([1, 2])) },
  tierce: { label: "Tierce", sound: () => interval(pick([3, 4])) },
  quinte: { label: "Quinte", sound: () => interval(7) },
  octave: { label: "Octave", sound: () => interval(12) },
  "cmp:1": { label: "Seconde mineure", sound: () => interval(1) },
  "cmp:2": { label: "Seconde majeure", sound: () => interval(2) },
  "cmp:3": { label: "Tierce mineure", sound: () => interval(3) },
  "cmp:4": { label: "Tierce majeure", sound: () => interval(4) },
  "cmp:5": { label: "Quarte juste", sound: () => interval(5) },
  "cmp:7": { label: "Quinte juste", sound: () => interval(7) },
  "accord:M": { label: "Accord majeur", sound: () => [[0, 4, 7]], rate: 0.6 },
  "accord:m": { label: "Accord mineur", sound: () => [[0, 3, 7]], rate: 0.6 },
  "accord:dim": { label: "Accord diminué", sound: () => [[0, 3, 6]], rate: 0.6 },
  "accord:aug": { label: "Accord augmenté", sound: () => [[0, 4, 8]], rate: 0.6 },
  "accord:7": {
    label: "Septième de dominante",
    sound: () => [[0, 4, 7, 10]],
    rate: 0.6,
  },
  "renversement:5": {
    label: "État fondamental (5)",
    sound: () => [0, 4, 7, [0, 4, 7]],
  },
  "renversement:6": {
    label: "Premier renversement (6)",
    sound: () => [0, 3, 8, [0, 3, 8]],
  },
  "renversement:64": {
    label: "Second renversement (6/4)",
    sound: () => [0, 5, 9, [0, 5, 9]],
  },
  "gamme:naturelle": {
    label: "Mineure naturelle",
    sound: () => SCALE_TYPES_BY_ID.minor_natural.intervals,
    rate: 3,
  },
  "gamme:harmonique": {
    label: "Mineure harmonique",
    sound: () => SCALE_TYPES_BY_ID.minor_harmonic.intervals,
    rate: 3,
  },
  "gamme:melodique": {
    label: "Mineure mélodique",
    sound: () => SCALE_TYPES_BY_ID.minor_melodic.intervals,
    rate: 3,
  },
  "phrase:conclusive": {
    label: "Conclusive (terminée)",
    sound: () => [TONIC, ...pick([[4, 5, 2, 0], [7, 4, 2, 0], [7, 5, -1, 0]])],
  },
  "phrase:suspensive": {
    label: "Suspensive (en attente)",
    sound: () => [TONIC, ...pick([[4, 5, 4, 2], [0, 4, 5, 7], [4, 2, 0, -1]])],
  },
  "cadence:parfaite": {
    label: "Cadence parfaite",
    sound: () => [...opening(), DOMINANT, TONIC],
    rate: 1.3,
  },
  "cadence:demi": {
    label: "Demi-cadence",
    sound: () => [...opening(), SUBDOMINANT, DOMINANT],
    rate: 1.3,
  },
  "cadence:plagale": {
    label: "Cadence plagale",
    sound: () => [...opening(), SUBDOMINANT, TONIC],
    rate: 1.3,
  },
  "cadence:rompue": {
    label: "Cadence rompue",
    sound: () => [...opening(), DOMINANT, SUBMEDIANT],
    rate: 1.3,
  },
  "pulse:binaire": {
    label: "Binaire (par 2)",
    sound: () => Array.from({ length: 12 }, (_, i) => (i % 2 ? 0 : 12)),
    rate: 4,
  },
  "pulse:ternaire": {
    label: "Ternaire (par 3)",
    sound: () => Array.from({ length: 12 }, (_, i) => (i % 3 ? 0 : 12)),
    rate: 4,
  },
};
const EAR_PROMPTS: Record<string, string> = {
  phrase: "Comment la phrase se termine-t-elle ?",
  cadence: "Quelle cadence entendez-vous ?",
  pulse: "Le rythme est-il binaire ou ternaire ?",
  accord: "Quel accord entendez-vous ?",
  renversement: "Dans quel état est cet accord majeur ?",
  gamme: "Quelle gamme mineure entendez-vous ?",
};

// Notes above the lowest, in staff steps, and their exact size in semitones.
interface Written {
  label: string;
  steps: number[];
  sizes?: number[];
  // Drawn as often as the natural notes, which offer too few examples or, by
  // being the only ones without an accidental, would give the answer away.
  examples?: string[];
}
const FOURTHS = ["Fa,Si♭", "Fa#,Si", "Si♭,Mi♭ Aigu", "Do#,Fa#"];
const AUGMENTED_FOURTHS = ["Do,Fa#", "Sol,Do# Aigu", "Mi♭,La", "Si♭,Mi Aigu"];
const FIFTHS = ["Mi♭,Si♭", "Si,Fa# Aigu", "Si♭,Fa Aigu", "Do#,Sol#"];
const DIMINISHED_FIFTHS = ["Mi,Si♭", "La,Mi♭ Aigu", "Fa#,Do Aigu", "Do#,Sol"];
const MAJOR = ["Ré,Fa#,La", "La,Do# Aigu,Mi Aigu", "Mi♭,Sol,Si♭", "Si♭,Ré Aigu,Fa Aigu"];
const MINOR = ["Do,Mi♭,Sol", "Sol,Si♭,Ré Aigu", "Fa#,La,Do# Aigu", "Si,Ré Aigu,Fa# Aigu"];
const DIMINISHED = ["Do#,Mi,Sol", "Mi,Sol,Si♭", "Fa#,La,Do Aigu", "La,Do Aigu,Mi♭ Aigu"];
const WRITTEN: Record<string, Written> = {
  "2": { label: "Seconde", steps: [1] },
  "2m": { label: "Seconde mineure", steps: [1], sizes: [1] },
  "2M": { label: "Seconde majeure", steps: [1], sizes: [2] },
  "3": { label: "Tierce", steps: [2] },
  "3m": { label: "Tierce mineure", steps: [2], sizes: [3] },
  "3M": { label: "Tierce majeure", steps: [2], sizes: [4] },
  "4": { label: "Quarte", steps: [3], sizes: [5] },
  "4J": { label: "Quarte juste", steps: [3], sizes: [5], examples: FOURTHS },
  "4A": { label: "Quarte augmentée", steps: [3], sizes: [6], examples: AUGMENTED_FOURTHS },
  "5": { label: "Quinte", steps: [4], sizes: [7] },
  "5J": { label: "Quinte juste", steps: [4], sizes: [7], examples: FIFTHS },
  "5d": { label: "Quinte diminuée", steps: [4], sizes: [6], examples: DIMINISHED_FIFTHS },
  "6": { label: "Sixte", steps: [5] },
  "6m": { label: "Sixte mineure", steps: [5], sizes: [8] },
  "6M": { label: "Sixte majeure", steps: [5], sizes: [9] },
  "7": { label: "Septième", steps: [6] },
  "7m": { label: "Septième mineure", steps: [6], sizes: [10] },
  "7M": { label: "Septième majeure", steps: [6], sizes: [11] },
  "8": { label: "Octave", steps: [7] },
  accM: { label: "Accord majeur", steps: [2, 4], sizes: [4, 7], examples: MAJOR },
  accm: { label: "Accord mineur", steps: [2, 4], sizes: [3, 7], examples: MINOR },
  accd: { label: "Accord diminué", steps: [2, 4], sizes: [3, 6], examples: DIMINISHED },
  inv5: { label: "État fondamental (5)", steps: [2, 4] },
  inv6: { label: "Premier renversement (6)", steps: [2, 5] },
  inv64: { label: "Second renversement (6/4)", steps: [3, 5] },
};

function writtenNotes(id: string): string[] {
  const { steps, sizes, examples } = WRITTEN[id];
  if (examples && Math.random() < 0.5) return pick(examples).split(",");
  const notes = naturalsBetween(0, 19);
  const groups = notes
    .slice(0, -Math.max(...steps))
    .map((low, i) => [low, ...steps.map((step) => notes[i + step])]);
  return pick(
    groups.filter(
      ([low, ...above]) =>
        !sizes ||
        above.every((n, i) => noteSemitone(n)! - noteSemitone(low)! === sizes[i]),
    ),
  );
}

function signature(key: Key): string {
  const notes = signatureOf(key);
  if (notes.length === 0) return "Rien à la clé";
  const name = notes[0].endsWith("♭") ? "bémol" : "dièse";
  return `${notes.length} ${name}${notes.length > 1 ? "s" : ""} : ${notes.join(", ")}`;
}

const relativeRoot = (key: Key) =>
  keyNotes(key, key.type === "major" ? "major" : "minor_natural")[
    key.type === "major" ? 5 : 2
  ];

const chordLabel = (notes: string[]) => notes.join(" – ");
const tonicChord = (key: Key) => [0, 2, 4].map((i) => keyNotes(key)[i]);
const SIGNS = ["♭♭", "♭", "", "#", "##"];

// The chord of the tonic, and others on the same note: its name must not be enough.
function chordsOnTonic(key: Key): string[] {
  const [root, third, fifth] = tonicChord(key).map((note) => parseNote(note)!);
  const other = key.type === "major" ? -1 : 1;
  return [[0, 0], [other, 0], [other, other], [0, -other]].map((moves) =>
    chordLabel(
      [root, third, fifth].map(
        ({ base, accidental }, i) => base + SIGNS[accidental + (moves[i - 1] ?? 0) + 2],
      ),
    ),
  );
}

const KEY_FACTS: Record<
  KeyFact,
  { prompt: string; value: (key: Key) => string }
> = {
  armure: { prompt: "Quelle est l'armure ?", value: signature },
  tonique: { prompt: "Quelle est la tonique ?", value: (k) => keyNotes(k)[0] },
  sensible: { prompt: "Quelle est la note sensible ?", value: (k) => keyNotes(k)[6] },
  dominante: { prompt: "Quelle est la dominante ?", value: (k) => keyNotes(k)[4] },
  accord: {
    prompt: "Quel est l'accord parfait de la tonique ?",
    value: (k) => chordLabel(tonicChord(k)),
  },
  accordDominante: {
    prompt: "Quel est l'accord de dominante ?",
    value: (k) => [4, 6, 1].map((i) => keyNotes(k)[i]).join(" – "),
  },
  accordSeptieme: {
    prompt: "Quel est l'accord de septième de dominante ?",
    value: (k) => [4, 6, 1, 3].map((i) => keyNotes(k)[i]).join(" – "),
  },
  lecture: {
    prompt: "Quelle tonalité majeure a cette armure ?",
    value: (k) => k.name,
  },
  relative: {
    prompt: "Quelle est sa tonalité relative ?",
    value: (k) =>
      k.type === "major"
        ? `${relativeRoot(k).toLowerCase()} mineur`
        : `${relativeRoot(k)} majeur`,
  },
};

// A bar of plain rhythms in the given metre: the bar's length is the lesson.
function metrePattern(metre: string): RhythmPattern {
  const [count, unit] = metre.split("/").map(Number);
  return unit === 8
    ? generatePattern(["tBeat", "tEighths", "tQuarterEighth"], undefined, count / 3)
    : generatePattern(
        // A half note alone would fill a bar of 2/4.
        ["quarter", "eighths", "rest", ...(count > 2 ? ["half"] : [])],
        undefined,
        count,
      );
}

// A bar with this cell among easy ones, and its tempo.
function cellBar(id: string): { pattern: RhythmPattern; bpm: number } {
  const { ternary } = CELLS_BY_ID[id];
  const pattern = generatePattern(ternary ? ["tBeat", "tEighths"] : ["quarter", "eighths"], id);
  return { pattern, bpm: ternary || slowTolerance(id) ? 45 : 60 };
}

const rhythmTones = (pattern: RhythmPattern, beat: number): Tone[] =>
  pattern.cells.flatMap(({ cell, beat: start }) =>
    cellSounds(cell).map((n) => ({
      frequency: 660,
      at: (start + n.at) * beat,
      duration: n.length * beat * 0.9,
    })),
  );

const MAX_CHOICES = 4;
const MANY_CHOICES = 8;

// The right answer among the pool, cut to a few choices, in the pool's order.
function choices(pool: Option[], answer: string, max: number): Option[] {
  const unique = pool.filter(
    (option, i) => pool.findIndex((o) => o.label === option.label) === i,
  );
  if (unique.length <= max) return unique;
  const wrong = shuffle(unique.filter((o) => o.id !== answer)).slice(0, max - 1);
  return unique.filter((o) => o.id === answer || wrong.includes(o));
}

export function buildQuestion(
  skill: Skill,
  item: string,
  instrument: InstrumentConfig,
  t: TFunction,
  few = true, // fewer choices, for items still being learnt
  teach = false, // shown with its answer, which is then the item itself
): Question {
  // Without whole octaves: phone speakers barely play the guitar's low notes.
  const transpose = (instrument.transpose ?? 0) % 12;
  const playNotes = (notes: string[]) =>
    playSequence(notes.map((n) => semitoneToFrequency(noteSemitone(n)! + transpose)));
  const choice = (
    pool: Option[],
    rest: Omit<Question, "kind" | "options" | "answer" | "answerLabel">,
    answer = item,
  ): Question => ({
    kind: "choice",
    options: choices(pool, answer, few ? MAX_CHOICES : MANY_CHOICES),
    answer,
    answerLabel: pool.find((o) => o.id === answer)?.label ?? answer,
    ...rest,
  });
  const heard = (
    prompt: string,
    pool: Option[],
    soundOf: (id: string) => { sound: Sound; rate?: number },
  ) => {
    const root = randomIntervalRoot();
    const sounds = Object.fromEntries(pool.map((o) => [o.id, soundOf(o.id)]));
    return choice(pool, {
      prompt,
      autoplay: true,
      comparable: true,
      play: (id = item) =>
        playSequence(
          sounds[id].sound.map((notes) =>
            [notes].flat().map((n) => semitoneToFrequency(root + n)),
          ),
          sounds[id].rate ?? 2,
        ),
    });
  };
  const transposition = (card: string): Question => {
    const root = card.split("|")[2];
    const key = KEY_BY_NAME[`${root} majeur`];
    const notes = drawMelody("1C2", "sol");
    const naturals = naturalsBetween(-24, 36);
    // To the nearest tonic: up to a fourth above, or else below.
    const up = NOTE_BASES.indexOf(parseNote(root)!.base);
    const shift = up > 3 ? up - 7 : up;
    const moved = notes.map((n) => naturals[naturals.indexOf(n) + shift]);
    const expected = moved.map((n) => parseNote(n)!.base);
    return {
      kind: "notes",
      prompt: `Mélodie en Do majeur. Nommez ses notes en ${root} majeur, sans les altérations de l'armure.`,
      staff: { notes, clef: "sol" },
      result: {
        staff: { notes: moved, clef: "sol", signature: signatureOf(key) },
        play: () => playNotes(moved.map((n) => inKey(n, key))),
      },
      sequence: { expected, given: 0 },
      options: [],
      answer: card,
      answerLabel: `En ${root} : ${expected.join(" – ")}`,
      play: () => playNotes(notes),
    };
  };
  const poolIds = skill.pool ?? skill.items;
  // Its answers, and those of the later skills already started that ask it too:
  // what they add would otherwise only be offered when it is right.
  const answersAmong = (all: object) => {
    const deck = loadDeck(skill.deck);
    const offered = skillsFor(instrument)
      .filter((s) => s.deck === skill.deck && s.items.some((id) => getCard(deck, id).reps > 0))
      .map((s) => s.pool ?? s.items)
      .filter((ids) => ids.includes(item))
      .concat(poolIds)
      .flat();
    return Object.keys(all).filter((id) => offered.includes(id));
  };

  switch (skill.deck) {
    case DECK.notes: {
      const [note, clef = "sol"] = item.split("|").reverse() as [string, Clef?];
      return choice(
        NOTE_BASES.map((base) => ({ id: base, label: base })),
        {
          prompt: "Quelle est cette note ?",
          staff: { notes: [note], clef },
          play: () => playNotes([note]),
        },
        parseNote(note)!.base,
      );
    }

    case DECK.written: {
      const notes = writtenNotes(item);
      return choice(
        answersAmong(WRITTEN)
          .sort((a, b) => WRITTEN[a].steps[0] - WRITTEN[b].steps[0])
          .map((id) => ({ id, label: WRITTEN[id].label })),
        {
          prompt: notes.length > 2 ? "Quel est cet accord ?" : "Quel est cet intervalle ?",
          staff: { notes, clef: "sol" },
          play: () => playNotes(notes),
        },
      );
    }

    case DECK.melody: {
      const [exercise, level, clef] = item.split("|") as [string, LevelId, Clef];
      if (exercise === "transpose") return transposition(item);
      const heardOnly = exercise !== "groupe";
      const key = heardOnly ? pick(TUNE_KEYS[level]) : KEY_BY_NAME["Do majeur"];
      const signature = signatureOf(key);
      const playTune = (tune: string[]) => playNotes(tune.map((n) => inKey(n, key)));
      const notes = drawMelody(level, clef, heardOnly, key);
      const names = notes.map((note) => parseNote(note)!.base);
      const base = {
        options: [],
        answer: item,
        answerLabel: names.join(" – "),
        staff: { notes, clef, signature },
        play: () => playTune(notes),
      };
      if (exercise === "groupe")
        return {
          ...base,
          kind: "notes",
          prompt: "Nommez les notes dans l'ordre.",
          sequence: { expected: names, given: 0 },
        };
      if (exercise === "dictee")
        return {
          ...base,
          kind: "notes",
          prompt: `Écoutez et retrouvez les notes${key.root === "Do" && key.type === "major" ? "" : `, en ${key.name}`}. La première est donnée.`,
          staff: { notes: notes.slice(0, 1), clef, signature },
          solution: base.staff,
          sequence: { expected: names, given: 1 },
          autoplay: true,
        };
      const other = alterMelody(notes, level, clef, heardOnly, key);
      if (exercise === "erreur")
        return {
          ...base,
          kind: "spot",
          prompt: "Une note jouée n'est pas celle qui est écrite. Touchez-la.",
          answer: String(other.index),
          answerLabel: `Fausse note : la ${other.index + 1}e`,
          play: () => playTune(other.notes),
          playWritten: () => playTune(notes),
          autoplay: true,
        };
      // Either may be played: the altered one is often recognisable by its shape.
      const tunes = shuffle([notes, other.notes]);
      const options = tunes.map((tune, i) => ({
        id: i ? "other" : "played",
        label: tune.map((note) => parseNote(note)!.base).join(" – "),
        notes: tune,
      }));
      return {
        ...base,
        answerLabel: options[0].label,
        staff: { notes: tunes[0], clef, signature },
        kind: "choice",
        prompt: "Quelle mélodie entendez-vous ?",
        options: shuffle(options),
        answer: "played",
        play: (id) => playTune(tunes[id === "other" ? 1 : 0]),
        autoplay: true,
        comparable: true,
      };
    }

    case DECK.intervals:
      return heard(
        "Quel intervalle entendez-vous ?",
        answersAmong(INTERVAL_BY_ID).map((id) => ({ id, label: t(INTERVAL_BY_ID[id].labelKey) })),
        (id) => ({ sound: interval(Number(id)) }),
      );

    case DECK.ear:
      return heard(
        EAR_PROMPTS[item.split(":")[0]] ?? "Quel intervalle entendez-vous ?",
        answersAmong(EAR).map((id) => ({ id, label: EAR[id].label })),
        (id) => ({ sound: EAR[id].sound(), rate: EAR[id].rate }),
      );

    case DECK.keys: {
      const [fact, name] = item.split("|") as [KeyFact, string];
      const { prompt, value } = KEY_FACTS[fact];
      const key = KEY_BY_NAME[name];
      const answer = value(key);
      // Keys met so far; for a relative or a signature, only of the same mode.
      const level = LEVEL_IDS.findIndex((id) => KEYS[id].includes(key));
      const keys = LEVEL_IDS.slice(0, Math.max(level, LEVEL_IDS.indexOf("1C4")) + 1)
        .flatMap((id) => KEYS[id])
        .filter((k) => !["relative", "lecture"].includes(fact) || k.type === key.type);
      const pool = (fact === "accord" ? shuffle(chordsOnTonic(key)) : [...new Set(keys.map(value))]).map((v) => ({ id: v, label: v }));
      return {
        ...choice(pool, { prompt }, answer),
        options: choices(pool, answer, few ? MAX_CHOICES : MANY_CHOICES),
        ...(fact === "lecture"
          ? { staff: { notes: [], clef: "sol", signature: signatureOf(key) } }
          : { text: name }),
      };
    }

    case DECK.vocabulary: {
      const term = ALL_TERMS.find((entry) => entry.term === item)!;
      const known = ALL_TERMS.filter(
        (entry) =>
          entry === term ||
          (LEVEL_IDS.indexOf(entry.level) <= LEVEL_IDS.indexOf(term.level) &&
            (!term.close || entry.close !== term.close)),
      );
      // Terms of the same topic when there are enough: others would stand out.
      const topic = known.filter((entry) => entry.topic === term.topic);
      const pool = (topic.length >= MAX_CHOICES ? topic : known).map((entry) => ({ id: entry.term, label: entry.meaning }));
      // Always a few choices: the whole vocabulary would be a wall of text.
      return {
        ...choice(pool, {
          prompt: term.prompt ?? "Que veut dire ce terme ?",
          text: item,
        }),
        options: choices(pool, item, MAX_CHOICES),
      };
    }

    case DECK.rhythm: {
      const metre = item.startsWith("metre:") ? item.slice("metre:".length).replace("-", "/") : undefined;
      const { pattern, bpm } = metre
        ? { pattern: metrePattern(metre), bpm: metre.endsWith("/8") ? 45 : 60 }
        : cellBar(item);
      pattern.toleranceMs = slowTolerance(item);
      return {
        kind: "tap",
        prompt: "Tapez ce rythme après le décompte.",
        pattern,
        bpm,
        options: [],
        answer: item,
        answerLabel: metre ? `Mesure à ${metre}` : t(CELLS_BY_ID[item].labelKey),
        play: () => playTones(rhythmTones(pattern, 60 / bpm)),
      };
    }

    case DECK.heardRhythm: {
      const { pattern, bpm } = cellBar(item);
      const beat = 60 / bpm;
      // Any bar may be played: the one with the new rhythm is easy to spot.
      const answer = teach ? "0" : String(Math.floor(Math.random() * MAX_CHOICES));
      const bars = [pattern, ...similarPatterns(pattern, item, poolIds, MAX_CHOICES - 1)];
      return {
        kind: "choice",
        prompt: "Une mesure de décompte, puis un rythme. Lequel entendez-vous ?",
        pattern,
        options: shuffle(
          bars.map((bar, i) => ({
            id: String(i),
            label: bar.cells.map(({ cell }) => t(cell.labelKey)).join(" – "),
            pattern: bar,
          })),
        ),
        answer,
        answerLabel: t(CELLS_BY_ID[item].labelKey),
        // The pulse goes on under the rhythm: silences could not be told without it.
        play: (id = answer) =>
          playTones([
            ...Array.from({ length: 2 * pattern.beats }, (_, i) => ({
              frequency: i % pattern.beats === 0 ? 1600 : 1100,
              at: i * beat,
              duration: 0.05,
            })),
            ...rhythmTones(bars[Number(id)], beat).map((tone) => ({
              ...tone,
              at: tone.at + pattern.beats * beat,
            })),
          ]),
        autoplay: true,
        comparable: true,
      };
    }

    case DECK.scales: {
      const { root, type } = parseScaleCardId(item)!;
      const notes = generateScale(root, type).map((n) => n.name);
      const name = `${scaleRootName(root, type)} ${t(SCALE_TYPES_BY_ID[type].labelKey)}`;
      return {
        kind: "reveal",
        prompt: "Rappelez-vous la gamme, puis vérifiez.",
        text: name,
        staff: { notes, clef: "sol" },
        options: [],
        answer: item,
        answerLabel: name,
        play: () => playNotes(notes),
      };
    }

    default: // fingerings
      return {
        kind: "reveal",
        prompt: instrument.chordCharts
          ? "Rappelez-vous l'accord, puis vérifiez."
          : "Rappelez-vous le doigté, puis vérifiez.",
        text: item,
        chart: item,
        options: [],
        answer: item,
        answerLabel: item,
      };
  }
}
