// @vitest-environment jsdom
import i18n from "@/shared/i18n/config";
import { beforeEach, expect, test, vi } from "vitest";
import * as synth from "@/shared/audio/synth";
import { semitoneToFrequency } from "@/shared/music/theory";
import { INSTRUMENTS } from "@/shared/instruments";
import { Deck, saveDeck } from "@/shared/srs/scheduler";
import { LEVEL_IDS, skillsFor } from "./curriculum";
import { buildQuestion } from "./question";
import { planDay, planSteps, progressOf } from "./session";

beforeEach(() => localStorage.clear());

const flute = INSTRUMENTS.flute;
const skills = skillsFor(flute);
const question = (item: string, few = true) => {
  const skill = skills.find((s) => s.items.includes(item))!;
  return buildQuestion(skill, item, flute, i18n.t, few);
};
const answerTo = (item: string) => question(item).answer;

test("no card belongs to two skills, and skill ids are unique", () => {
  for (const instrument of Object.values(INSTRUMENTS)) {
    const all = skillsFor(instrument);
    const cards = all.flatMap((s) => s.items.map((item) => `${s.deck} ${item}`));
    expect(new Set(cards).size).toBe(cards.length);
    expect(new Set(all.map((s) => s.id)).size).toBe(all.length);
  }
});

test("every card makes a question with its answer among distinct choices", () => {
  for (const skill of skills)
    for (const item of skill.items)
      for (const few of [true, false]) {
        const q = buildQuestion(skill, item, flute, i18n.t, few);
        expect(q.answerLabel, item).not.toMatch(/^$|\./);
        if (q.kind !== "choice") continue;
        const labels = q.options.map((o) => o.label);
        expect(q.options.map((o) => o.id), item).toContain(q.answer);
        expect(new Set(labels).size, item).toBe(labels.length);
        expect(labels.length, item).toBeGreaterThan(1);
        if (few) expect(labels.length, item).toBeLessThanOrEqual(4);
      }
});

test("the reading ranges are those of the syllabus", () => {
  const items = (id: string) => skills.find((s) => s.id === id)!.items;
  expect(items("1C1-sol")).toEqual(["Do", "Ré", "Mi", "Fa", "Sol", "La", "Si", "Do Aigu"]);
  expect(items("1C1-fa")[0]).toBe("fa|Do Grave");
  expect(items("1C2-sol")).toEqual(["Si Grave", "Ré Aigu", "Mi Aigu", "Fa Aigu", "Sol Aigu"]);
  expect(items("1C4-sol")).toEqual(["Sol Grave", "Si Aigu", "Do Suraigu"]);
  expect(items("1C4-fa")).toEqual(["fa|Do Contre-grave", "fa|Ré Contre-grave", "fa|Fa"]);
});

test.each([
  ["armure|Do majeur", "Rien à la clé"],
  ["armure|la mineur", "Rien à la clé"],
  ["armure|Fa majeur", "1 bémol : Si♭"],
  ["armure|ré mineur", "1 bémol : Si♭"],
  ["armure|mi mineur", "1 dièse : Fa#"],
  ["armure|Ré majeur", "2 dièses : Fa#, Do#"],
  ["armure|Si♭ majeur", "2 bémols : Si♭, Mi♭"],
  ["armure|sol mineur", "2 bémols : Si♭, Mi♭"],
  ["armure|si mineur", "2 dièses : Fa#, Do#"],
  ["relative|la mineur", "Do majeur"],
  ["relative|Fa majeur", "ré mineur"],
  ["relative|Si♭ majeur", "sol mineur"],
  ["relative|si mineur", "Ré majeur"],
  ["sensible|la mineur", "Sol#"],
  ["sensible|Ré majeur", "Do#"],
  ["dominante|mi mineur", "Si"],
  ["accord|ré mineur", "Ré – Fa – La"],
  ["accordDominante|sol mineur", "Ré – Fa# – La"],
])("%s: %s", (item, expected) => expect(answerTo(item)).toBe(expected));

test("terms that are nearly synonyms are never offered together", () => {
  for (let i = 0; i < 50; i++) {
    const labels = question("Largo", false).options.map((o) => o.label);
    expect(labels).not.toContain("Lent");
  }
});

const studied = (items: string[], due: number, box = 1): Deck =>
  Object.fromEntries(items.map((item) => [item, { box, due, reps: 1, lapses: 0 }]));

test("a first day teaches a few cards before asking them", () => {
  const plan = planDay(skills, "1C1", true);
  expect(plan.due).toEqual([]);
  expect(plan.fresh).toHaveLength(2);
  const steps = planSteps(plan);
  steps.forEach((step, i) => {
    if (step.mode !== "ask") return;
    const taught = steps.findIndex((s) => s.mode === "teach" && s.item === step.item);
    expect(taught).toBeGreaterThanOrEqual(0);
    expect(taught).toBeLessThan(i);
  });
});

test("the day brings back due cards of any level and new ones of this level only", () => {
  saveDeck("srs2-notes", studied(["Do", "Ré"], 1));
  const plan = planDay(skills, "1C3", true);
  expect(plan.due.map((c) => c.item).sort()).toEqual(["Do", "Ré"]);
  expect(plan.fresh.every(({ skill }) => skill.level === "1C3")).toBe(true);
});

test("a family left behind comes first the next time", () => {
  const [first] = planDay(skills, "1C1", true).fresh;
  saveDeck(first.skill.deck, studied(first.items, Date.now() + 1e9));
  const next = planDay(skills, "1C1", true).fresh;
  expect(next.map(({ skill }) => skill.family)).not.toContain(first.skill.family);
});

test("saved cards from free practice are still reviewed", () => {
  saveDeck("srs2-intervals", studied(["6"], 1));
  saveDeck("srs2-scales", studied(["Sol# Grave|major"], 1));
  const all = skillsFor(flute);
  const plan = planDay(all, "1C1", true);
  expect(plan.due.map((c) => c.item).sort()).toEqual(["6", "Sol# Grave|major"]);
  const scale = plan.due.find((c) => c.item.includes("|"))!;
  expect(buildQuestion(scale.skill, scale.item, flute, i18n.t).text).toBe(
    "La♭ Grave Majeure",
  );
});

test("without audio, nothing that must be heard is planned", () => {
  saveDeck("srs2-intervals", studied(["3"], 1));
  const plan = planDay(skills, "1C1", false);
  expect(plan.due).toEqual([]);
  expect(plan.fresh.some(({ skill }) => skill.sound)).toBe(false);
});

test("a card is learnt once recalled after a day", () => {
  const reading = skills.filter((s) => s.id === "1C1-sol");
  saveDeck("srs2-notes", { ...studied(["Do"], 1, 3), ...studied(["Ré"], 1, 2) });
  expect(progressOf(reading)).toEqual({ total: 8, started: 2, learnt: 1 });
});

test("every level has something in every family", () => {
  for (const level of LEVEL_IDS)
    expect(new Set(skills.filter((s) => s.level === level).map((s) => s.family)).size).toBe(6);
});

test("every fingering of every instrument is taught at some level", () => {
  for (const instrument of Object.values(INSTRUMENTS)) {
    const taught = skillsFor(instrument)
      .filter((s) => s.level && s.family === "instrument")
      .flatMap((s) => s.items);
    expect([...taught].sort()).toEqual([...instrument.notes].sort());
  }
});

test("cadences have the root of their last chords in the bass", () => {
  vi.spyOn(Math, "random").mockReturnValue(0);
  const play = vi.spyOn(synth, "playSequence").mockImplementation(() => {});
  const lastBasses = (item: string) => {
    question(item).play!();
    const root = semitoneToFrequency(-9);
    return (play.mock.lastCall![0] as number[][])
      .slice(-2)
      .map((chord) => Math.round(12 * Math.log2(Math.min(...chord) / root) + 24) % 12);
  };
  expect(lastBasses("cadence:parfaite")).toEqual([7, 0]);
  expect(lastBasses("cadence:demi")).toEqual([0, 7]);
  vi.restoreAllMocks();
});

test("the melody played cannot be guessed from its shape", () => {
  const stepwise = (label: string) => {
    const places = label.split(" – ").map((n) => "Do Ré Mi Fa Sol La Si".split(" ").indexOf(n));
    return places.slice(1).every((p, i) => [1, 6].includes(Math.abs(p - places[i])));
  };
  let guessed = 0;
  for (let i = 0; i < 400; i++) {
    const q = question("fragment|1C1|sol");
    const played = q.options.find((o) => o.id === q.answer)!;
    expect(q.answerLabel).toBe(played.label);
    expect(q.staff!.notes).toEqual(played.notes);
    if (stepwise(played.label)) guessed++;
  }
  expect(guessed).toBeLessThan(300);
});
