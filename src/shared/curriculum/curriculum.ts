// What a student learns, level by level: cycle 1 of French formation musicale,
// after the year-by-year syllabus of the Toulouse conservatoire. Each item is
// one spaced-repetition card; question.ts turns it into a question.
import { InstrumentConfig } from "@/shared/instruments";
import {
  naturalsBetween,
  noteSemitone,
  parseNote,
} from "@/shared/music/notes";
import { ScaleTypeId, generateScale } from "@/shared/music/theory";
import { DECK, parseScaleCardId } from "@/shared/srs/decks";
import { loadDeck } from "@/shared/srs/scheduler";

export const LEVEL_IDS = ["1C1", "1C2", "1C3", "1C4"] as const;
export type LevelId = (typeof LEVEL_IDS)[number];

export const FAMILY_IDS = [
  "reading",
  "rhythm",
  "ear",
  "keys",
  "vocabulary",
  "instrument",
] as const;
export type FamilyId = (typeof FAMILY_IDS)[number];

export interface Skill {
  id: string;
  // Not set for cards that only come from free practice.
  level?: LevelId;
  family: FamilyId;
  title: string;
  deck: string;
  items: string[];
  // Items offered as answers (the skill's own by default).
  pool?: string[];
  sound?: boolean; // cannot be practised without audio
}

// --- Reading: lowest and highest note of each year (C4 = 0) ---
export const READING: Record<LevelId, { sol: [number, number]; fa: [number, number] }> = {
  "1C1": { sol: [0, 12], fa: [-12, 0] },
  "1C2": { sol: [-1, 19], fa: [-17, 2] },
  "1C3": { sol: [-3, 21], fa: [-20, 4] },
  "1C4": { sol: [-5, 24], fa: [-24, 5] },
};

export const BASS = "fa|"; // prefix of the bass-clef cards of the notes deck

const previous = (level: LevelId): LevelId | undefined =>
  LEVEL_IDS[LEVEL_IDS.indexOf(level) - 1];

const plain = (note: string) => note.replace(/ .*/, "");

function readingSkills(level: LevelId): Skill[] {
  return (["sol", "fa"] as const).map((clef) => {
    const before = previous(level);
    const known = before ? naturalsBetween(...READING[before][clef]) : [];
    const range = naturalsBetween(...READING[level][clef]);
    const items = range.filter((note) => !known.includes(note));
    return {
      id: `${level}-${clef}`,
      level,
      family: "reading",
      title: before
        ? `Clé de ${clef} : plus grave et plus aigu`
        : `Clé de ${clef} : de Do à Do`,
      deck: DECK.notes,
      items: clef === "fa" ? items.map((note) => BASS + note) : items,
    };
  });
}

// --- Keys ---
export interface Key {
  root: string;
  type: ScaleTypeId;
  name: string;
}
const major = (root: string): Key => ({ root, type: "major", name: `${root} majeur` });
const minor = (root: string): Key => ({
  root,
  type: "minor_harmonic",
  name: `${root.toLowerCase()} mineur`,
});

const KEYS: Record<LevelId, Key[]> = {
  "1C1": [major("Do")],
  "1C2": [minor("La"), major("Fa"), minor("Ré")],
  "1C3": [major("Sol"), minor("Mi"), major("Ré")],
  "1C4": [major("Si♭"), minor("Sol"), minor("Si")],
};
export const ALL_KEYS = Object.values(KEYS).flat();
export const KEY_BY_NAME = Object.fromEntries(ALL_KEYS.map((k) => [k.name, k]));

// Note names of the key's scale, from the tonic to its octave.
export const keyNotes = (key: Key, type = key.type) =>
  generateScale(key.root, type).map((note) => plain(note.name));

export type KeyFact =
  | "armure"
  | "tonique"
  | "accord"
  | "relative"
  | "sensible"
  | "dominante"
  | "accordDominante";

const FACTS: Record<LevelId, [KeyFact, string][]> = {
  "1C1": [
    ["armure", "Armure"],
    ["tonique", "Tonique"],
    ["accord", "Accord parfait"],
  ],
  "1C2": [
    ["armure", "Armures"],
    ["relative", "Relatives"],
    ["sensible", "Note sensible"],
    ["accord", "Accords parfaits"],
  ],
  "1C3": [
    ["armure", "Armures"],
    ["dominante", "Dominante"],
    ["sensible", "Note sensible"],
  ],
  "1C4": [
    ["armure", "Armures"],
    ["relative", "Relatives"],
    ["accord", "Accord de tonique"],
    ["accordDominante", "Accord de dominante"],
  ],
};

const keySkills = (level: LevelId): Skill[] =>
  FACTS[level].map(([fact, title]) => ({
    id: `${level}-${fact}`,
    level,
    family: "keys",
    title: level === "1C1" ? `${title} de Do majeur` : title,
    deck: DECK.keys,
    items: KEYS[level].map((key) => `${fact}|${key.name}`),
  }));

// --- Vocabulary ---
export interface Term {
  term: string;
  meaning: string;
  // Terms too close in meaning to be offered as answers for one another.
  close?: string;
}

const VOCABULARY: Record<LevelId, [string, Term[]][]> = {
  "1C1": [
    [
      "Tempo",
      [
        { term: "Allegro", meaning: "Vif, joyeux", close: "fast" },
        { term: "Moderato", meaning: "Modéré" },
        { term: "Lento", meaning: "Lent", close: "slow" },
        { term: "Ritenuto", meaning: "En retenant le tempo", close: "slowing" },
        { term: "Rallentando", meaning: "En ralentissant peu à peu", close: "slowing" },
      ],
    ],
    [
      "Nuances",
      [
        { term: "Forte (f)", meaning: "Fort" },
        { term: "Mezzo forte (mf)", meaning: "Moyennement fort" },
        { term: "Piano (p)", meaning: "Doux" },
        { term: "Crescendo", meaning: "De plus en plus fort" },
        { term: "Decrescendo", meaning: "De moins en moins fort", close: "softer" },
        { term: "Diminuendo", meaning: "En diminuant le son", close: "softer" },
      ],
    ],
    [
      "Jeu et signes",
      [
        { term: "Staccato", meaning: "Piqué : notes détachées, courtes" },
        { term: "Legato", meaning: "Lié : notes jouées sans coupure" },
        { term: "Barre de reprise", meaning: "On rejoue le passage" },
      ],
    ],
  ],
  "1C2": [
    [
      "Tempo",
      [
        { term: "Presto", meaning: "Très rapide", close: "fast" },
        { term: "Andante", meaning: "Allant, au pas" },
        { term: "Largo", meaning: "Large, très lent", close: "slow" },
      ],
    ],
    [
      "Nuances et jeu",
      [
        { term: "Fortissimo (ff)", meaning: "Très fort" },
        { term: "Pianissimo (pp)", meaning: "Très doux" },
        { term: "Mezzo piano (mp)", meaning: "Moyennement doux" },
        { term: "Pizzicato", meaning: "Cordes pincées avec les doigts" },
        { term: "Arco", meaning: "Avec l'archet" },
      ],
    ],
  ],
  "1C3": [
    [
      "Tempo",
      [
        { term: "Adagio", meaning: "Lent, à l'aise", close: "slow" },
        { term: "Vivace", meaning: "Vif, animé", close: "fast" },
      ],
    ],
  ],
  "1C4": [
    [
      "Tempo et ornements",
      [
        { term: "Allegretto", meaning: "Un peu moins vif qu'allegro", close: "fast" },
        { term: "Trille", meaning: "Deux notes voisines alternées très vite" },
        { term: "Appoggiature", meaning: "Petite note appuyée avant la note principale" },
      ],
    ],
  ],
};
export const ALL_TERMS = LEVEL_IDS.flatMap((level) =>
  VOCABULARY[level].flatMap(([, terms]) => terms.map((term) => ({ ...term, level }))),
);

const vocabularySkills = (level: LevelId): Skill[] =>
  VOCABULARY[level].map(([title, terms], i) => ({
    id: `${level}-vocabulary-${i}`,
    level,
    family: "vocabulary",
    title,
    deck: DECK.vocabulary,
    items: terms.map((term) => term.term),
  }));

// --- Rhythm, ear and written intervals ---
type SkillSpec = [title: string, items: string[], pool?: string[]];

const RHYTHM: Record<LevelId, SkillSpec[]> = {
  "1C1": [
    ["Noire, croches, soupir", ["quarter", "eighths", "rest"]],
    ["Blanche, blanche pointée, ronde", ["half", "dottedHalf", "whole", "halfRest"]],
    ["Deux noires liées", ["tiedQuarters"]],
    ["Quatre doubles-croches", ["sixteenths"]],
    ["Mesure à 6/8", ["tBeat", "tEighths", "tHalf", "tRest", "tSixteenths"]],
  ],
  "1C2": [
    ["Contretemps, croche et demi-soupir", ["offbeat", "eighthRest"]],
    ["Croche pointée-double, triolet", ["dotted", "triplet"]],
    ["6/8 : noire-croche", ["tQuarterEighth"]],
  ],
  "1C3": [
    ["Croche-deux doubles, deux doubles-croche", ["eighthTwoSixteenths", "twoSixteenthsEighth"]],
    ["Noire pointée-croche", ["dottedQuarter", "tiedQuarterEighths"]],
    ["6/8 : sicilienne, noire et demi-soupir", ["tSiciliana", "tQuarterRest"]],
  ],
  "1C4": [
    ["Syncope et croches liées", ["syncopation", "tiedEighths"]],
    ["6/8 : croches et silences", ["tEighthRests", "tRestEighths", "tRestEighth"]],
    ["6/8 : noire pointée liée", ["tTied"]],
  ],
};

const EAR: Record<LevelId, SkillSpec[]> = {
  "1C1": [
    ["Seconde, tierce ou octave", ["seconde", "tierce", "octave"]],
    ["Fin de phrase", ["phrase:conclusive", "phrase:suspensive"]],
  ],
  "1C2": [
    ["Reconnaître la quinte", ["quinte"], ["seconde", "tierce", "quinte", "octave"]],
    ["Seconde majeure ou mineure", ["cmp:1", "cmp:2"]],
    ["Tierce majeure ou mineure", ["cmp:3", "cmp:4"]],
    ["Accord majeur ou mineur", ["accord:M", "accord:m"]],
  ],
  "1C3": [["Quarte ou quinte", ["cmp:5", "cmp:7"]]],
  "1C4": [["Cadences", ["cadence:parfaite", "cadence:demi"]]],
};

const CYCLE_INTERVALS = ["1", "2", "3", "4", "5", "7", "12"];
const INTERVALS: Partial<Record<LevelId, SkillSpec>> = {
  "1C3": ["Secondes, tierces et octave", ["1", "2", "3", "4", "12"]],
  "1C4": ["Tous les intervalles du cycle", ["5", "7"], CYCLE_INTERVALS],
};

const WRITTEN: Record<LevelId, SkillSpec> = {
  "1C1": ["Intervalles écrits : seconde, tierce, octave", ["2", "3", "8"]],
  "1C2": [
    "Intervalles écrits : majeur ou mineur, quinte",
    ["2m", "2M", "3m", "3M", "5"],
  ],
  "1C3": ["Intervalles écrits : quarte", ["4"], ["2m", "2M", "3m", "3M", "4", "5"]],
  "1C4": [
    "Intervalles écrits : sixte, septième",
    ["6", "7"],
    ["2", "3", "4", "5", "6", "7", "8"],
  ],
};

const specs = (
  level: LevelId,
  family: FamilyId,
  deck: string,
  list: SkillSpec[],
  sound = false,
): Skill[] =>
  list.map(([title, items, pool]) => ({
    id: `${level}-${deck}-${items[0]}`,
    level,
    family,
    title,
    deck,
    items,
    pool,
    sound,
  }));

// --- Tunes (see melody.ts): "<exercise>|<level>|<clef>" ---
const GROUPS: Record<LevelId, string> = {
  "1C1": "Groupes de notes conjointes",
  "1C2": "Groupes de notes avec tierces",
  "1C3": "Groupes de notes avec quintes",
  "1C4": "Groupes de notes avec quartes et octaves",
};

const melodySkill = (
  level: LevelId,
  family: FamilyId,
  title: string,
  exercise: string,
): Skill => ({
  id: `${level}-${exercise}`,
  level,
  family,
  title,
  deck: DECK.melody,
  items: ["sol", "fa"].map((clef) => `${exercise}|${level}|${clef}`),
  sound: exercise !== "groupe",
});

// --- Fingerings, in the range of the treble clef for the level ---
function fingeringSkill(level: LevelId, instrument: InstrumentConfig): Skill {
  const within = (l: LevelId) =>
    instrument.notes.filter((note) => {
      // The last level takes what lies beyond the staff's range.
      if (l === LEVEL_IDS[LEVEL_IDS.length - 1]) return true;
      const semitone = noteSemitone(note);
      const [low, high] = READING[l].sol;
      return (
        semitone !== null &&
        semitone >= low &&
        semitone <= high &&
        (l !== "1C1" || parseNote(note)?.accidental === 0)
      );
    });
  const before = previous(level);
  const known = before ? within(before) : [];
  return {
    id: `${level}-fingerings`,
    level,
    family: "instrument",
    title: instrument.chordCharts ? "Accords" : "Doigtés",
    deck: DECK.fingerings(instrument.id),
    items: within(level).filter((note) => !known.includes(note)),
  };
}

// Cards of the free drills that no level covers: reviewed once studied there.
function freeSkills(skills: Skill[]): Skill[] {
  const covered = (deck: string) =>
    skills.filter((s) => s.deck === deck).flatMap((s) => s.items);
  const scales = Object.keys(loadDeck(DECK.scales)).filter(parseScaleCardId);
  const rest = (deck: string, items: string[], family: FamilyId, sound = false) => ({
    id: `free-${deck}`,
    family,
    title: "",
    deck,
    items: items.filter((item) => !covered(deck).includes(item)),
    pool: sound ? items : undefined,
    sound,
  });
  return [
    rest(DECK.notes, naturalsBetween(-12, 23), "reading"),
    rest(
      DECK.intervals,
      Array.from({ length: 12 }, (_, i) => String(i + 1)),
      "ear",
      true,
    ),
    rest(DECK.scales, scales, "instrument"),
  ];
}

// Every skill for this instrument, in learning order.
export function skillsFor(instrument: InstrumentConfig): Skill[] {
  const skills = LEVEL_IDS.flatMap((level) => [
    ...readingSkills(level),
    melodySkill(level, "reading", GROUPS[level], "groupe"),
    ...specs(level, "reading", DECK.written, [WRITTEN[level]]),
    ...specs(level, "rhythm", DECK.rhythm, RHYTHM[level], true),
    ...(level === "1C1"
      ? specs(
          level,
          "rhythm",
          DECK.ear,
          [["Binaire ou ternaire à l'écoute", ["pulse:binaire", "pulse:ternaire"]]],
          true,
        )
      : []),
    ...specs(level, "ear", DECK.ear, EAR[level], true),
    melodySkill(level, "ear", "Trouver la fausse note", "erreur"),
    level === "1C1"
      ? melodySkill(level, "ear", "Reconnaître une mélodie", "fragment")
      : melodySkill(level, "ear", "Dictée de notes", "dictee"),
    ...(INTERVALS[level]
      ? specs(level, "ear", DECK.intervals, [INTERVALS[level]], true)
      : []),
    ...keySkills(level),
    ...vocabularySkills(level),
    fingeringSkill(level, instrument),
  ]).filter((skill) => skill.items.length > 0);
  return [...skills, ...freeSkills(skills)];
}

