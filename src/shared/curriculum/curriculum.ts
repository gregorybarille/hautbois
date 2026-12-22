// What a student learns, level by level: cycles 1 and 2 of French formation
// musicale. Cycle 1 follows the year-by-year syllabus of the Toulouse
// conservatoire. Cycle 2 follows the skills Paris expects at its end; no common
// year-by-year syllabus exists, so their order here is ours. Each item is one
// spaced-repetition card; question.ts turns it into a question.
import type { Clef } from "@/shared/components/music/MusicScore";
import { InstrumentConfig } from "@/shared/instruments";
import {
  naturalsBetween,
  noteSemitone,
  parseNote,
} from "@/shared/music/notes";
import { ScaleTypeId, generateScale } from "@/shared/music/theory";
import { DECK, parseScaleCardId, scaleCardId } from "@/shared/srs/decks";
import { loadDeck } from "@/shared/srs/scheduler";

export const LEVEL_IDS = [
  "1C1",
  "1C2",
  "1C3",
  "1C4",
  "2C1",
  "2C2",
  "2C3",
  "2C4",
] as const;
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
type Range = [low: number, high: number];
type Ranges = { sol: Range; fa: Range } & Partial<Record<Clef, Range>>;

// The C clefs go one ledger line beyond the staff.
const END_OF_CYCLE_1: Ranges = { sol: [-5, 24], fa: [-24, 5] };
const UT3: Range = [-10, 11];
const UT4: Range = [-13, 7];
const UT1: Range = [-3, 17];

export const READING: Record<LevelId, Ranges> = {
  "1C1": { sol: [0, 12], fa: [-12, 0] },
  "1C2": { sol: [-1, 19], fa: [-17, 2] },
  "1C3": { sol: [-3, 21], fa: [-20, 4] },
  "1C4": END_OF_CYCLE_1,
  "2C1": { ...END_OF_CYCLE_1, ut3: UT3 },
  "2C2": { ...END_OF_CYCLE_1, ut3: UT3, ut4: UT4 },
  "2C3": { ...END_OF_CYCLE_1, ut3: UT3, ut4: UT4 },
  "2C4": { ...END_OF_CYCLE_1, ut3: UT3, ut4: UT4, ut1: UT1 },
};

const CLEF_NAMES: Record<Clef, string> = {
  sol: "Clé de sol",
  fa: "Clé de fa",
  ut1: "Clé d'ut 1re ligne",
  ut3: "Clé d'ut 3e ligne",
  ut4: "Clé d'ut 4e ligne",
};
const clefsOf = (level: LevelId) => Object.keys(READING[level]) as Clef[];

const previous = (level: LevelId): LevelId | undefined =>
  LEVEL_IDS[LEVEL_IDS.indexOf(level) - 1];

const plain = (note: string) => note.replace(/ .*/, "");

function readingSkills(level: LevelId): Skill[] {
  return clefsOf(level).map((clef) => {
    const before = previous(level);
    const seen = before && READING[before][clef];
    const known = seen ? naturalsBetween(...seen) : [];
    const range = naturalsBetween(...READING[level][clef]!);
    const items = range.filter((note) => !known.includes(note));
    return {
      id: `${level}-${clef}`,
      level,
      family: "reading",
      title: `${CLEF_NAMES[clef]}${
        seen ? " : plus grave et plus aigu" : before ? "" : " : de Do à Do"
      }`,
      deck: DECK.notes,
      // Treble cards have no prefix: they are older than the other clefs.
      items: clef === "sol" ? items : items.map((note) => `${clef}|${note}`),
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

export const KEYS: Record<LevelId, Key[]> = {
  "1C1": [major("Do")],
  "1C2": [minor("La"), major("Fa"), minor("Ré")],
  "1C3": [major("Sol"), minor("Mi"), major("Ré")],
  "1C4": [major("Si♭"), minor("Sol"), minor("Si")],
  "2C1": [major("La"), minor("Fa#"), major("Mi♭"), minor("Do")],
  "2C2": [major("Mi"), minor("Do#"), major("La♭"), minor("Fa")],
  "2C3": [major("Si"), minor("Sol#"), major("Ré♭"), minor("Si♭")],
  "2C4": [
    major("Fa#"),
    minor("Ré#"),
    major("Sol♭"),
    minor("Mi♭"),
    major("Do#"),
    minor("La#"),
    major("Do♭"),
    minor("La♭"),
  ],
};
export const ALL_KEYS = Object.values(KEYS).flat();
export const KEY_BY_NAME = Object.fromEntries(ALL_KEYS.map((k) => [k.name, k]));

// Note names of the key's scale, from the tonic to its octave.
export const keyNotes = (key: Key, type = key.type) =>
  generateScale(key.root, type).map((note) => plain(note.name));

const FLATS = ["Si♭", "Mi♭", "La♭", "Ré♭", "Sol♭", "Do♭", "Fa♭"];
const SHARPS = ["Fa#", "Do#", "Sol#", "Ré#", "La#", "Mi#", "Si#"];

// The key signature, in the order it is written.
export function signatureOf(key: Key): string[] {
  const notes = keyNotes(key, key.type === "major" ? "major" : "minor_natural");
  return [...FLATS, ...SHARPS].filter((note) => notes.includes(note));
}

export type KeyFact =
  | "armure"
  | "lecture"
  | "tonique"
  | "accord"
  | "relative"
  | "sensible"
  | "dominante"
  | "accordDominante"
  | "accordSeptieme";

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
  "2C1": [
    ["armure", "Armures à trois altérations"],
    ["lecture", "Reconnaître une armure"],
    ["relative", "Relatives"],
    ["sensible", "Note sensible"],
  ],
  "2C2": [
    ["armure", "Armures à quatre altérations"],
    ["lecture", "Reconnaître une armure"],
    ["relative", "Relatives"],
    ["accordDominante", "Accord de dominante"],
  ],
  "2C3": [
    ["armure", "Armures à cinq altérations"],
    ["lecture", "Reconnaître une armure"],
    ["relative", "Relatives"],
    ["accordSeptieme", "Accord de septième de dominante"],
  ],
  "2C4": [
    ["armure", "Armures à six et sept altérations"],
    ["lecture", "Reconnaître une armure"],
    ["relative", "Relatives"],
  ],
};

const keySkills = (level: LevelId): Skill[] =>
  FACTS[level].map(([fact, title]) => ({
    id: `${level}-${fact}`,
    level,
    family: "keys",
    title: level === "1C1" ? `${title} de Do majeur` : title,
    deck: DECK.keys,
    // A signature alone names a major key; its relative has the same one.
    items: KEYS[level]
      .filter((key) => fact !== "lecture" || key.type === "major")
      .map((key) => `${fact}|${key.name}`),
  }));

// --- Vocabulary ---
export interface Term {
  term: string;
  meaning: string;
  // Terms too close in meaning to be offered as answers for one another.
  close?: string;
}

const VOCABULARY: Record<LevelId, [title: string, terms: Term[], prompt?: string][]> = {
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
  "2C1": [
    [
      "Expression",
      [
        { term: "Cantabile", meaning: "Chantant" },
        { term: "Dolce", meaning: "Avec douceur" },
        { term: "Espressivo", meaning: "Expressif" },
        { term: "Maestoso", meaning: "Majestueux" },
        { term: "Con fuoco", meaning: "Avec feu" },
        { term: "Leggiero", meaning: "Léger" },
      ],
    ],
    [
      "Articulations et effets",
      [
        { term: "Tenuto", meaning: "Note tenue pendant toute sa valeur" },
        { term: "Marcato", meaning: "Marqué, chaque note accentuée", close: "accent" },
        { term: "Sforzando (sfz)", meaning: "Accent fort et soudain", close: "accent" },
        { term: "Point d'orgue", meaning: "Son ou silence prolongé à volonté" },
        { term: "Con sordino", meaning: "Avec la sourdine" },
        { term: "Tremolo", meaning: "Même note répétée très vite" },
      ],
    ],
  ],
  "2C2": [
    [
      "Changements de tempo",
      [
        { term: "Accelerando", meaning: "En accélérant peu à peu", close: "faster" },
        { term: "Più mosso", meaning: "Plus animé", close: "faster" },
        { term: "Meno mosso", meaning: "Moins animé" },
        { term: "A tempo", meaning: "Retour à la vitesse de départ" },
        { term: "Rubato", meaning: "Tempo souple, librement étiré" },
        { term: "Poco a poco", meaning: "Peu à peu" },
      ],
    ],
    [
      "Degrés de la gamme",
      [
        { term: "Tonique", meaning: "1er degré" },
        { term: "Sus-tonique", meaning: "2e degré" },
        { term: "Médiante", meaning: "3e degré" },
        { term: "Sous-dominante", meaning: "4e degré" },
        { term: "Dominante", meaning: "5e degré" },
        { term: "Sus-dominante", meaning: "6e degré" },
        { term: "Sensible", meaning: "7e degré, un demi-ton sous la tonique" },
      ],
      "Quel est ce degré ?",
    ],
    [
      "Ornements",
      [
        { term: "Mordant", meaning: "Aller-retour rapide vers la note voisine" },
        { term: "Gruppetto", meaning: "Petit groupe de notes tournant autour de la note" },
        { term: "Accord arpégé", meaning: "Notes jouées l'une après l'autre, très vite" },
        { term: "Glissando", meaning: "Glissement d'une note à une autre" },
      ],
    ],
  ],
  "2C3": [
    [
      "Instruments transpositeurs",
      [
        { term: "Clarinette en Si♭", meaning: "Un ton plus bas" },
        { term: "Cor en Fa", meaning: "Une quinte plus bas" },
        { term: "Saxophone alto en Mi♭", meaning: "Une sixte majeure plus bas" },
        { term: "Contrebasse", meaning: "Une octave plus bas" },
        { term: "Piccolo", meaning: "Une octave plus haut" },
      ],
      "Comment sonne-t-il par rapport à la note écrite ?",
    ],
    [
      "Formations",
      [
        { term: "Quatuor à cordes", meaning: "Deux violons, alto, violoncelle" },
        { term: "Trio à cordes", meaning: "Violon, alto, violoncelle" },
        { term: "Trio d'anches", meaning: "Hautbois, clarinette, basson" },
        { term: "Quintette à vent", meaning: "Flûte, hautbois, clarinette, cor, basson" },
        { term: "Quintette de cuivres", meaning: "Deux trompettes, cor, trombone, tuba" },
      ],
      "Quels instruments la composent ?",
    ],
  ],
  "2C4": [
    [
      "Formes",
      [
        { term: "Rondo", meaning: "Un refrain revient entre des couplets" },
        { term: "Forme sonate", meaning: "Exposition, développement, réexposition" },
        { term: "Thème et variations", meaning: "Une mélodie reprise et transformée" },
        { term: "Fugue", meaning: "Un sujet entre tour à tour à chaque voix" },
        { term: "Suite", meaning: "Une série de danses" },
      ],
      "Comment cette forme est-elle construite ?",
    ],
    [
      "Périodes",
      [
        { term: "Renaissance", meaning: "XVe et XVIe siècles : Josquin des Prés" },
        { term: "Baroque", meaning: "De 1600 à 1750 environ : Bach, Vivaldi" },
        { term: "Classique", meaning: "De 1750 à 1820 environ : Haydn, Mozart" },
        { term: "Romantique", meaning: "XIXe siècle : Chopin, Brahms" },
        { term: "Moderne", meaning: "Début du XXe siècle : Debussy, Stravinsky" },
      ],
      "À quand remonte cette période ?",
    ],
    [
      "Chiffrage des accords",
      [
        { term: "Chiffrage 5", meaning: "Accord parfait, état fondamental" },
        { term: "Chiffrage 6", meaning: "Accord parfait, premier renversement" },
        { term: "Chiffrage 6/4", meaning: "Accord parfait, second renversement" },
        { term: "Chiffrage 7/+", meaning: "Septième de dominante, état fondamental" },
        { term: "Chiffrage +6", meaning: "Septième de dominante, deuxième renversement" },
        { term: "Chiffrage +4", meaning: "Septième de dominante, troisième renversement" },
      ],
      "Quel accord ce chiffrage indique-t-il ?",
    ],
  ],
};
export const ALL_TERMS = LEVEL_IDS.flatMap((level) =>
  VOCABULARY[level].flatMap(([title, terms, prompt]) =>
    terms.map((term) => ({ ...term, level, topic: `${level} ${title}`, prompt })),
  ),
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
  "2C1": [
    ["Syncopette, double-croche pointée", ["syncopette", "reverseDotted"]],
    ["Mesures à 2/4 et 3/4", ["metre:2-4", "metre:3-4"]],
    ["6/8 : doubles-croches", ["tEighthTwoSixteenths", "tQuarterTwoSixteenths"]],
  ],
  "2C2": [
    ["Triolet de noires", ["quarterTriplet"]],
    ["6/8 : croche-noire, duolet", ["tEighthQuarter", "tDuplet"]],
    ["Mesure à 9/8", ["metre:9-8"]],
  ],
  "2C3": [
    ["Quart de soupir", ["sixteenthRest"]],
    ["Mesure à 12/8", ["metre:12-8"]],
  ],
  "2C4": [
    ["Contretemps de doubles, doubles liées", ["offSixteenths", "tiedSixteenths"]],
    ["Mesure à 5/4", ["metre:5-4"]],
  ],
};

const cellsOf = (level: LevelId) =>
  RHYTHM[level].flatMap(([, items]) => items).filter((id) => !id.startsWith("metre:"));

// The rhythms met by the end of a level.
export const rhythmsMet = (level: LevelId) =>
  LEVEL_IDS.slice(0, LEVEL_IDS.indexOf(level) + 1).flatMap(cellsOf);

// The rhythms of the level, to find by ear among those met so far.
const rhythmDictationSkill = (level: LevelId): Skill => ({
  id: `${level}-rhythm-dictation`,
  level,
  family: "ear",
  title: "Dictée de rythme",
  deck: DECK.heardRhythm,
  items: cellsOf(level),
  pool: rhythmsMet(level),
  sound: true,
});

const TIMES = ["temps:2", "temps:3", "temps:4"];
const CHORDS = ["accord:M", "accord:m", "accord:dim", "accord:aug"];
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
  "2C1": [["Mesure à l'écoute : 2, 3 ou 4 temps", TIMES]],
  "2C2": [
    ["Accords diminué et augmenté", ["accord:dim", "accord:aug"], CHORDS],
    ["Gammes mineures", ["gamme:naturelle", "gamme:harmonique", "gamme:melodique"]],
  ],
  "2C3": [
    ["Septième de dominante", ["accord:7"], [...CHORDS, "accord:7"]],
    [
      "Cadences plagale et rompue",
      ["cadence:plagale", "cadence:rompue"],
      ["cadence:parfaite", "cadence:demi", "cadence:plagale", "cadence:rompue"],
    ],
  ],
  "2C4": [
    [
      "Renversements de l'accord majeur",
      ["renversement:5", "renversement:6", "renversement:64"],
    ],
    ["Mesure à l'écoute : 5 temps", ["temps:5"], [...TIMES, "temps:5"]],
  ],
};

const CYCLE_INTERVALS = ["1", "2", "3", "4", "5", "7", "12"];
const SIXTHS_SEVENTHS = ["8", "9", "10", "11"];
const INTERVALS: Partial<Record<LevelId, SkillSpec>> = {
  "1C3": ["Secondes, tierces et octave", ["1", "2", "3", "4", "12"]],
  "1C4": ["Tous les intervalles du cycle", ["5", "7"], CYCLE_INTERVALS],
  "2C1": ["Sixtes et septièmes", SIXTHS_SEVENTHS, ["4", "5", "7", ...SIXTHS_SEVENTHS, "12"]],
  "2C2": ["Triton", ["6"], ["4", "5", "6", "7", "8"]],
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
  "2C1": ["Intervalles écrits : sixtes, septièmes", ["6m", "6M", "7m", "7M"]],
  "2C2": ["Quartes et quintes écrites, justes ou non", ["4A", "5d", "4J", "5J"]],
  "2C3": ["Accords écrits : majeur, mineur, diminué", ["accM", "accm", "accd"]],
  "2C4": ["Accords écrits : renversements", ["inv5", "inv6", "inv64"]],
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

// Intervals, chords and cadences, written or heard. The same for every instrument.
export const CHOICE_SKILLS: Skill[] = LEVEL_IDS.flatMap((level) => [
  ...specs(level, "reading", DECK.written, [WRITTEN[level]]),
  ...specs(level, "ear", DECK.ear, EAR[level], true),
  ...(INTERVALS[level] ? specs(level, "ear", DECK.intervals, [INTERVALS[level]], true) : []),
]);
const choiceSkills = (level: LevelId, deck: string) =>
  CHOICE_SKILLS.filter((s) => s.level === level && s.deck === deck);

// --- Tunes (see melody.ts): "<exercise>|<level>|<clef>" ---
const GROUPS: Record<LevelId, string> = {
  "1C1": "Groupes de notes conjointes",
  "1C2": "Groupes de notes avec tierces",
  "1C3": "Groupes de notes avec quintes",
  "1C4": "Groupes de notes avec quartes et octaves",
  "2C1": "Groupes de notes avec sixtes",
  "2C2": "Groupes de notes en quatre clés",
  "2C3": "Longs groupes de notes en quatre clés",
  "2C4": "Longs groupes de notes en cinq clés",
};

const melodySkill = (
  level: LevelId,
  family: FamilyId,
  title: string,
  exercise: string,
  // Tunes to listen to stay in the two usual clefs.
  clefs: string[] = exercise === "groupe" ? clefsOf(level) : ["sol", "fa"],
): Skill => ({
  id: `${level}-${exercise}`,
  level,
  family,
  title,
  deck: DECK.melody,
  items: clefs.map((clef) => `${exercise}|${level}|${clef}`),
  sound: exercise !== "groupe",
});

// Major keys to transpose a tune in Do majeur to: "transpose|<level>|<root>".
const TRANSPOSE: Partial<Record<LevelId, string[]>> = {
  "2C3": ["Ré", "Fa", "Sol", "Si♭"],
  "2C4": ["La", "Mi♭"],
};
const transposeSkill = (level: LevelId): Skill => ({
  id: `${level}-transpose`,
  level,
  family: "reading",
  title: "Transposer une mélodie",
  deck: DECK.melody,
  items: (TRANSPOSE[level] ?? []).map((root) => `transpose|${level}|${root}`),
});

// --- Scales of the keys of cycle 2, on the instrument ---
const SCALES: Partial<Record<LevelId, string>> = {
  "2C1": "Gammes à trois altérations",
  "2C2": "Gammes à quatre altérations",
  "2C3": "Gammes à cinq altérations",
  "2C4": "Gammes à six et sept altérations",
};
const scaleSkill = (level: LevelId): Skill => ({
  id: `${level}-scales`,
  level,
  family: "instrument",
  title: SCALES[level] ?? "",
  deck: DECK.scales,
  items: SCALES[level]
    ? KEYS[level].flatMap(({ root, type }) =>
        type === "major"
          ? // The scales tool has always saved La♭ majeur as Sol#.
            [scaleCardId(root.replace("La♭", "Sol#"), type)]
          : [scaleCardId(root, type), scaleCardId(root, "minor_melodic")],
      )
    : [],
});

// --- Fingerings, in the range of the treble clef for the level ---
function fingeringSkill(level: LevelId, instrument: InstrumentConfig): Skill {
  const within = (l: LevelId) =>
    instrument.notes.filter((note) => {
      // The end of cycle 1 takes what lies beyond the staff's range.
      if (READING[l].sol === END_OF_CYCLE_1.sol) return true;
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
    ...choiceSkills(level, DECK.written),
    transposeSkill(level),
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
    ...choiceSkills(level, DECK.ear),
    melodySkill(level, "ear", "Trouver la fausse note", "erreur"),
    level === "1C1"
      ? melodySkill(level, "ear", "Reconnaître une mélodie", "fragment")
      : melodySkill(level, "ear", "Dictée de notes", "dictee"),
    rhythmDictationSkill(level),
    ...(level.startsWith("2")
      ? [melodySkill(level, "ear", "Dictée de notes et de rythme", "rythmee")]
      : []),
    // From the 2nd year: earlier, too few keys share a note.
    ...(["2C2", "2C3", "2C4"].includes(level)
      ? [melodySkill(level, "ear", "Trouver la tonalité", "tonalite", ["sol"])]
      : []),
    ...choiceSkills(level, DECK.intervals),
    ...keySkills(level),
    ...vocabularySkills(level),
    fingeringSkill(level, instrument),
    scaleSkill(level),
  ]).filter((skill) => skill.items.length > 0);
  return [...skills, ...freeSkills(skills)];
}

