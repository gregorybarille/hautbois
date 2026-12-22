// The level test. For each family it looks for the first year the student does
// not master, halving the years left at each probe of two or three questions.
import { shuffle } from "@/shared/srs/scheduler";
import { FAMILY_IDS, FamilyId, LEVEL_IDS, LevelId, Skill } from "./curriculum";
import { Step } from "./session";

const KEY = "hautbois-placement";
const PROBE = 2; // questions; one more when they disagree
const MAX_PROBES = 4; // for the eight years, wherever the test starts
const ENOUGH = 3; // families needed for an overall year
const MAX_ADVICE = 4; // subjects by family

export interface FamilyResult {
  year: number; // index in LEVEL_IDS of the first year not mastered, or its length
  missed: string[]; // skill ids
}
export type Placement = Partial<Record<FamilyId, FamilyResult>>;

const isResult = (value: unknown): value is FamilyResult => {
  const { year, missed } = (value ?? {}) as FamilyResult;
  return (
    Number.isInteger(year) &&
    year >= 0 &&
    year <= LEVEL_IDS.length &&
    Array.isArray(missed) &&
    missed.every((id) => typeof id === "string")
  );
};

// Each instrument has its own result; the other families share theirs.
const slot = (family: FamilyId, instrument: string) =>
  family === "instrument" ? `instrument:${instrument}` : family;

// The changes the browser refused to save (storage full or blocked), kept until
// the page closes. Only those: another tab may have saved the rest since.
let unsaved: Record<string, unknown> = {};

export const unsavedFamilies = (instrument: string) =>
  FAMILY_IDS.filter((family) => unsaved[slot(family, instrument)]);

// For the backup file, which reads the storage.
export const unsavedPlacement = (): Record<string, string> =>
  Object.keys(unsaved).length > 0 ? { [KEY]: JSON.stringify(loadAll()) } : {};

const loadAll = () => ({ ...loadStored(), ...unsaved });

function loadStored(): Record<string, unknown> {
  try {
    const data: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "{}");
    return data && typeof data === "object" ? (data as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function loadPlacement(instrument: string): Placement {
  const data = loadAll();
  return Object.fromEntries(
    FAMILY_IDS.map((family) => [family, data[slot(family, instrument)]]).filter(
      ([, result]) => isResult(result),
    ),
  );
}

function saveResult(
  instrument: string,
  family: FamilyId,
  result: FamilyResult,
  forget: FamilyId[],
) {
  // An undefined one is left out of the JSON.
  for (const old of forget) unsaved[slot(old, instrument)] = undefined;
  unsaved[slot(family, instrument)] = result;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(loadAll()));
    unsaved = {};
  } catch {
    // Kept in `unsaved`, with a warning on the results.
  }
}

const yearOf = (skill: Skill) => LEVEL_IDS.indexOf(skill.level!);

const testable = (skills: Skill[], family: FamilyId, audio: boolean) =>
  skills.filter((s) => s.level && s.family === family && (audio || !s.sound));

// The families that can be tested on this device.
export const testableFamilies = (skills: Skill[], audio: boolean) =>
  FAMILY_IDS.filter((family) => testable(skills, family, audio).length > 0);

// Asks one family, or those not tested yet (all of them once they are).
export function createPlacement(
  all: Skill[],
  instrument: string,
  only: FamilyId | undefined,
  level: LevelId,
  audio: boolean,
) {
  const possible = testableFamilies(all, audio);
  const saved = loadPlacement(instrument);
  const untested = possible.filter((family) => !saved[family]);
  const families = only
    ? possible.filter((family) => family === only)
    : untested.length > 0
      ? untested
      : possible;
  // The old results of a full retake go when its first family ends, so that it
  // can be stopped and resumed too.
  let forget = !only && untested.length === 0 ? possible : [];

  let index = -1;
  let skills: Skill[];
  let years: number[]; // that have something to ask
  let low: number; // the answer is between these two, as places in `years`
  let high: number;
  let year: number; // the one being asked, as a place in `years`
  let probes: number;
  let marks: boolean[];
  let missed: string[];
  let pool: Step[]; // left to ask in this probe

  const probe = (at: number): Step[] => {
    year = at;
    marks = [];
    // A different subject each time, then a different card.
    const decks = shuffle(skills.filter((s) => yearOf(s) === years[at])).map((skill) =>
      shuffle(skill.items).map((item): Step => ({ skill, item, mode: "ask" })),
    );
    const longest = Math.max(...decks.map((deck) => deck.length));
    pool = Array.from({ length: longest }, (_, i) =>
      decks.flatMap((deck) => deck[i] ?? []),
    ).flat();
    while (pool.length < PROBE) pool.push(...pool); // a single card
    return pool.splice(0, PROBE);
  };

  const nextFamily = (): Step[] => {
    index += 1;
    if (index >= families.length) return [];
    skills = testable(all, families[index], audio);
    years = [...new Set(skills.map(yearOf))].sort((a, b) => a - b);
    low = 0;
    high = years.length;
    probes = 0;
    missed = [];
    // The year before the student's own should be known.
    const before = years.filter((y) => y < LEVEL_IDS.indexOf(level)).length - 1;
    return probe(Math.max(0, before));
  };

  return {
    first: nextFamily(),
    // Marks a question; returns those to add, and how far the test is (0 to 1).
    answer(step: Step, correct: boolean): { steps: Step[]; progress: number } {
      const mark = (): Step[] => {
        marks.push(correct);
        if (!correct) missed = [...new Set([...missed, step.skill.id])];
        const right = marks.filter(Boolean).length;
        if (marks.length < PROBE) return [];
        // Without a card left, the draw is a fail: one just corrected proves nothing.
        if (marks.length === PROBE && right > 0 && right < PROBE && pool.length > 0)
          return pool.splice(0, 1);
        if (right * 2 > marks.length) low = year + 1;
        else high = year;
        probes += 1;
        if (low < high) return probe(Math.floor((low + high) / 2));
        saveResult(instrument, families[index], {
          year: years[low] ?? LEVEL_IDS.length,
          missed,
        }, forget);
        forget = [];
        return nextFamily();
      };
      const steps = mark();
      return {
        steps,
        progress:
          index < families.length ? (index + probes / MAX_PROBES) / families.length : 1,
      };
    },
  };
}

// The middle one of the families, or null when too few are tested. The
// instrument is apart: students mark themselves.
export function overallYear(results: Placement): number | null {
  const years = FAMILY_IDS.filter((family) => family !== "instrument")
    .flatMap((family) => results[family]?.year ?? [])
    .sort((a, b) => a - b);
  return years.length < ENOUGH ? null : years[Math.floor((years.length - 1) / 2)];
}

// Families behind the student's year, the furthest first, with what to practise.
export function weaknesses(results: Placement, level: LevelId, all: Skill[]) {
  const current = LEVEL_IDS.indexOf(level);
  return FAMILY_IDS.flatMap((family) => {
    const result = results[family];
    if (!result || result.year >= current) return [];
    const skills = all.filter((s) => s.level && s.family === family);
    const missed = skills.filter((s) => result.missed.includes(s.id) && yearOf(s) <= current);
    return [
      {
        family,
        year: result.year,
        skills: (missed.length > 0
          ? missed
          : skills.filter((s) => yearOf(s) === result.year)
        ).slice(0, MAX_ADVICE),
      },
    ];
  }).sort((a, b) => a.year - b.year);
}
