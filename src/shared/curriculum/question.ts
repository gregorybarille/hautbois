// Turns one curriculum item into a question, drawing anything random (root,
// notes, bar) once so the question stays the same while it is on screen.
import { TFunction } from "i18next";
import type { Clef } from "@/shared/components/music/MusicScore";
import { playSequence, playTones } from "@/shared/audio/synth";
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
  cellNotes,
  generatePattern,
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
import { shuffle } from "@/shared/srs/scheduler";
import {
  ALL_KEYS,
  ALL_TERMS,
  BASS,
  KEY_BY_NAME,
  Key,
  KeyFact,
  LEVEL_IDS,
  Skill,
  keyNotes,
} from "./curriculum";

export interface Option {
  id: string;
  label: string;
}

export interface Question {
  // choice: pick an option; reveal: recall, check, grade oneself; tap: a rhythm.
  kind: "choice" | "reveal" | "tap";
  prompt: string;
  text?: string;
  staff?: { notes: string[]; clef: Clef };
  chart?: string; // note whose fingering is the answer
  pattern?: RhythmPattern;
  bpm?: number;
  options: Option[];
  answer: string; // id of the right option
  answerLabel: string;
  // Plays the question, or how another option would sound.
  play?: (optionId?: string) => void;
  comparable?: boolean; // options have their own sound
}

const pick = <T>(items: T[]): T => items[Math.floor(Math.random() * items.length)];

// A sound in semitones from its root; a list inside the list is a chord.
type Sound = (number | number[])[];

const interval = (size: number): Sound => [0, size, [0, size]];
// Root position, with the bass that makes a cadence sound finished or not.
const TONIC = [-12, 0, 4, 7];
const SUBDOMINANT = [-7, 0, 5, 9];
const DOMINANT = [-5, -1, 2, 7];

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
    sound: () => [TONIC, SUBDOMINANT, DOMINANT, TONIC],
    rate: 1.3,
  },
  "cadence:demi": {
    label: "Demi-cadence",
    sound: () => [TONIC, SUBDOMINANT, TONIC, DOMINANT],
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
};

const WRITTEN: Record<string, { label: string; steps: number; sizes?: number[] }> = {
  "2": { label: "Seconde", steps: 1 },
  "2m": { label: "Seconde mineure", steps: 1, sizes: [1] },
  "2M": { label: "Seconde majeure", steps: 1, sizes: [2] },
  "3": { label: "Tierce", steps: 2 },
  "3m": { label: "Tierce mineure", steps: 2, sizes: [3] },
  "3M": { label: "Tierce majeure", steps: 2, sizes: [4] },
  "4": { label: "Quarte", steps: 3, sizes: [5] },
  "5": { label: "Quinte", steps: 4, sizes: [7] },
  "6": { label: "Sixte", steps: 5 },
  "7": { label: "Septième", steps: 6 },
  "8": { label: "Octave", steps: 7 },
};

function writtenNotes(id: string): string[] {
  const { steps, sizes } = WRITTEN[id];
  const notes = naturalsBetween(0, 19);
  const pairs = notes.slice(0, -steps).map((low, i) => [low, notes[i + steps]]);
  return pick(
    pairs.filter(
      ([low, high]) =>
        !sizes || sizes.includes(noteSemitone(high)! - noteSemitone(low)!),
    ),
  );
}

const FLATS = ["Si♭", "Mi♭"];
const SHARPS = ["Fa#", "Do#"];

function signature(key: Key): string {
  const notes = keyNotes(key, key.type === "major" ? "major" : "minor_natural");
  const of = (order: string[], one: string, many: string) => {
    const found = order.filter((note) => notes.includes(note));
    if (found.length === 0) return "";
    return `${found.length} ${found.length > 1 ? many : one} : ${found.join(", ")}`;
  };
  return (
    of(FLATS, "bémol", "bémols") || of(SHARPS, "dièse", "dièses") || "Rien à la clé"
  );
}

const relativeRoot = (key: Key) =>
  keyNotes(key, key.type === "major" ? "major" : "minor_natural")[
    key.type === "major" ? 5 : 2
  ];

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
    value: (k) => [0, 2, 4].map((i) => keyNotes(k)[i]).join(" – "),
  },
  accordDominante: {
    prompt: "Quel est l'accord de dominante ?",
    value: (k) => [4, 6, 1].map((i) => keyNotes(k)[i]).join(" – "),
  },
  relative: {
    prompt: "Quelle est sa tonalité relative ?",
    value: (k) =>
      k.type === "major"
        ? `${relativeRoot(k).toLowerCase()} mineur`
        : `${relativeRoot(k)} majeur`,
  },
};

const MAX_CHOICES = 4;

// The right answer among the pool, cut to a few choices, in the pool's order.
function choices(pool: Option[], answer: string, few: boolean): Option[] {
  const unique = pool.filter(
    (option, i) => pool.findIndex((o) => o.label === option.label) === i,
  );
  if (!few || unique.length <= MAX_CHOICES) return unique;
  const wrong = shuffle(unique.filter((o) => o.id !== answer)).slice(0, MAX_CHOICES - 1);
  return unique.filter((o) => o.id === answer || wrong.includes(o));
}

export function buildQuestion(
  skill: Skill,
  item: string,
  instrument: InstrumentConfig,
  t: TFunction,
  few = true, // fewer choices, for items still being learnt
): Question {
  const transpose = instrument.transpose ?? 0;
  const playNotes = (notes: string[]) =>
    playSequence(notes.map((n) => semitoneToFrequency(noteSemitone(n)! + transpose)));
  const choice = (
    pool: Option[],
    rest: Omit<Question, "kind" | "options" | "answer" | "answerLabel">,
    answer = item,
  ): Question => ({
    kind: "choice",
    options: choices(pool, answer, few),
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
  const poolIds = skill.pool ?? skill.items;

  switch (skill.deck) {
    case DECK.notes: {
      const bass = item.startsWith(BASS);
      const note = bass ? item.slice(BASS.length) : item;
      return choice(
        NOTE_BASES.map((base) => ({ id: base, label: base })),
        {
          prompt: "Quelle est cette note ?",
          staff: { notes: [note], clef: bass ? "fa" : "sol" },
          play: () => playNotes([note]),
        },
        parseNote(note)!.base,
      );
    }

    case DECK.written: {
      const notes = writtenNotes(item);
      return choice(
        poolIds.map((id) => ({ id, label: WRITTEN[id].label })),
        {
          prompt: "Quel est cet intervalle ?",
          staff: { notes, clef: "sol" },
          play: () => playNotes(notes),
        },
      );
    }

    case DECK.intervals:
      return heard(
        "Quel intervalle entendez-vous ?",
        poolIds.map((id) => ({ id, label: t(INTERVAL_BY_ID[id].labelKey) })),
        (id) => ({ sound: interval(Number(id)) }),
      );

    case DECK.ear:
      return heard(
        EAR_PROMPTS[item.split(":")[0]] ?? "Quel intervalle entendez-vous ?",
        poolIds.map((id) => ({ id, label: EAR[id].label })),
        (id) => ({ sound: EAR[id].sound(), rate: EAR[id].rate }),
      );

    case DECK.keys: {
      const [fact, name] = item.split("|") as [KeyFact, string];
      const { prompt, value } = KEY_FACTS[fact];
      const answer = value(KEY_BY_NAME[name]);
      const pool = [...new Set(ALL_KEYS.map(value))].map((v) => ({ id: v, label: v }));
      return choice(pool, { prompt, text: name }, answer);
    }

    case DECK.vocabulary: {
      const term = ALL_TERMS.find((entry) => entry.term === item)!;
      const pool = ALL_TERMS.filter(
        (entry) =>
          entry === term ||
          (LEVEL_IDS.indexOf(entry.level) <= LEVEL_IDS.indexOf(term.level) &&
            (!term.close || entry.close !== term.close)),
      ).map((entry) => ({ id: entry.term, label: entry.meaning }));
      // Always a few choices: the whole vocabulary would be a wall of text.
      return {
        ...choice(pool, { prompt: "Que veut dire ce terme ?", text: item }),
        options: choices(pool, item, true),
      };
    }

    case DECK.rhythm: {
      const cell = CELLS_BY_ID[item];
      const pattern = generatePattern(
        cell.ternary ? ["tBeat", "tEighths"] : ["quarter", "eighths"],
        item,
      );
      const bpm = cell.ternary ? 45 : 60;
      const beat = 60 / bpm;
      return {
        kind: "tap",
        prompt: "Tapez ce rythme après le décompte.",
        pattern,
        bpm,
        options: [],
        answer: item,
        answerLabel: t(cell.labelKey),
        play: () =>
          playTones(
            pattern.cells.flatMap(({ cell: c, beat: start }) =>
              cellNotes(c)
                .filter((n) => n.value > 0)
                .map((n) => ({
                  frequency: 660,
                  at: (start + n.at) * beat,
                  duration: (n.value / (c.ternary ? 1.5 : 1)) * beat * 0.9,
                })),
            ),
          ),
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
