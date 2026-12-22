// @vitest-environment jsdom
import { beforeEach, expect, test } from "vitest";
import { INSTRUMENTS } from "@/shared/instruments";
import { FAMILY_IDS, FamilyId, LEVEL_IDS, skillsFor } from "./curriculum";
import { createPlacement, loadPlacement, overallYear, weaknesses } from "./placement";
import { Step } from "./session";

beforeEach(() => localStorage.clear());

const yearOf = (step: Step) => LEVEL_IDS.indexOf(step.skill.level!);

// Answers the whole test; returns the questions asked.
function take(
  answer: (step: Step, i: number) => boolean,
  { only, level = "1C1", audio = true, instrument = "flute" }: {
    only?: FamilyId;
    level?: (typeof LEVEL_IDS)[number];
    audio?: boolean;
    instrument?: keyof typeof INSTRUMENTS;
  } = {},
) {
  const run = createPlacement(skillsFor(INSTRUMENTS[instrument]), instrument, only, level, audio);
  const steps = [...run.first];
  let progress = 0;
  for (let i = 0; i < steps.length; i++) {
    const next = run.answer(steps[i], answer(steps[i], i));
    expect(next.progress).toBeGreaterThanOrEqual(progress);
    progress = next.progress;
    steps.push(...next.steps);
    expect(steps.length).toBeLessThan(100);
  }
  if (steps.length > 0) expect(progress).toBe(1);
  return steps;
}

test.each(FAMILY_IDS)("%s: finds the true year, wherever the test starts", (family) => {
  for (const instrument of ["flute", "guitar", "piano"] as const) {
    const years = new Set(
      skillsFor(INSTRUMENTS[instrument])
        .filter((s) => s.level && s.family === family)
        .map((s) => LEVEL_IDS.indexOf(s.level!)),
    );
    for (const level of LEVEL_IDS)
      for (let known = 0; known <= LEVEL_IDS.length; known++) {
        const steps = take((step) => yearOf(step) < known, { only: family, level, instrument });
        // A year without content cannot be told from the next one that has some.
        const expected = [...years].filter((y) => y >= known).sort((a, b) => a - b)[0] ?? 8;
        expect(loadPlacement(instrument)[family]!.year).toBe(expected);
        expect(steps.length).toBeLessThanOrEqual(8); // four probes of two
        expect(new Set(steps.map(yearOf)).size).toBe(steps.length / 2);
        expect(steps.every((s) => s.skill.family === family)).toBe(true);
      }
  }
});

test("a year is asked on two subjects, and a third question settles a draw", () => {
  const steps = take((_, i) => i !== 0, { only: "reading" });
  // Wrong then right at the first year: one more question there, which passes it.
  expect(steps.slice(0, 3).map(yearOf)).toEqual([0, 0, 0]);
  expect(yearOf(steps[3])).toBeGreaterThan(0);
  expect(steps[0].skill.id).not.toBe(steps[1].skill.id);
  take((_, i) => i === 0, { only: "reading" });
  expect(loadPlacement("flute").reading!.year).toBe(0);
});

test("each family is saved when it ends, and the test resumes with the others", () => {
  const all = skillsFor(INSTRUMENTS.flute);
  const run = createPlacement(all, "flute", undefined, "1C1", true);
  const steps = [...run.first];
  for (let i = 0; steps[i].skill.family === "reading"; i++)
    steps.push(...run.answer(steps[i], false).steps);
  expect(Object.keys(loadPlacement("flute"))).toEqual(["reading"]);
  const rest = take(() => true);
  expect(new Set(rest.map((s) => s.skill.family))).toEqual(new Set(FAMILY_IDS.slice(1)));
  // Once all are tested, the whole test starts again.
  expect(take(() => true)[0].skill.family).toBe("reading");
  // Fingerings of another instrument are another matter.
  expect(loadPlacement("oboe").instrument).toBeUndefined();
  expect(loadPlacement("oboe").reading).toBeDefined();
});

test("without sound, only what can be asked is", () => {
  const steps = take(() => true, { audio: false });
  expect(steps.some((s) => s.skill.sound)).toBe(false);
  expect(Object.keys(loadPlacement("flute"))).toEqual(["reading", "keys", "vocabulary", "instrument"]);
});

test("the overall year is the middle one, without the instrument", () => {
  const at = (year: number) => ({ year, missed: [] });
  expect(overallYear({ reading: at(1), ear: at(2), instrument: at(8) })).toBeNull();
  expect(overallYear({ reading: at(6), ear: at(1), keys: at(3), instrument: at(8) })).toBe(3);
  expect(
    overallYear({ reading: at(6), ear: at(0), keys: at(3), rhythm: at(4), vocabulary: at(5) }),
  ).toBe(4);
});

test("advice: the families behind the year, the furthest first", () => {
  const all = skillsFor(INSTRUMENTS.flute);
  const ear = all.filter((s) => s.family === "ear" && s.level);
  const results = {
    reading: { year: 3, missed: [] },
    rhythm: { year: 2, missed: [] },
    ear: { year: 1, missed: [ear.find((s) => s.level === "1C2")!.id, ear.find((s) => s.level === "2C4")!.id] },
  };
  const weak = weaknesses(results, "1C4", all);
  expect(weak.map((w) => w.family)).toEqual(["ear", "rhythm"]);
  expect(weak[0].skills.map((s) => s.level)).toEqual(["1C2"]); // not what is above the year
  expect(weak[1].skills.length).toBeGreaterThan(0); // the subjects of the year to work on
  expect(weak[1].skills.every((s) => s.level === "1C3" && s.family === "rhythm")).toBe(true);
  expect(weaknesses(results, "1C1", all)).toEqual([]);
});

test.each(["{", "null", "3", '{"ear":{"year":99,"missed":[]},"keys":{"year":2},"reading":{"year":1,"missed":["a"]}}'])(
  "damaged results are ignored: %s",
  (saved) => {
    localStorage.setItem("hautbois-placement", saved);
    expect(Object.keys(loadPlacement("flute"))).toEqual(saved.length > 5 ? ["reading"] : []);
  },
);

test("a draw is never settled by a question already corrected", () => {
  // A year of two cards only.
  const skill = { id: "a", level: "1C1" as const, family: "vocabulary" as const, title: "", deck: "d", items: ["x", "y"] };
  const run = createPlacement([skill], "flute", "vocabulary", "1C1", true);
  expect(run.answer(run.first[0], false).steps).toEqual([]);
  expect(run.answer(run.first[1], true).steps).toEqual([]);
  expect(loadPlacement("flute").vocabulary!.year).toBe(0);
  // A single card still makes a probe.
  const alone = createPlacement([{ ...skill, items: ["x"] }], "flute", "vocabulary", "1C1", true);
  expect(alone.first).toHaveLength(2);
});

test("each instrument keeps its own result", () => {
  take(() => true, { only: "instrument", instrument: "flute" });
  take(() => false, { only: "instrument", instrument: "oboe" });
  take(() => true, { only: "reading", instrument: "oboe" });
  expect(loadPlacement("flute").instrument!.year).toBe(8);
  expect(loadPlacement("oboe").instrument!.year).toBe(0);
});

test("a full retake can be stopped and resumed", () => {
  take(() => true);
  const run = createPlacement(skillsFor(INSTRUMENTS.flute), "flute", undefined, "1C1", true);
  expect(Object.keys(loadPlacement("flute"))).toHaveLength(6); // kept until a family ends
  const steps = [...run.first];
  for (let i = 0; steps[i].skill.family === "reading"; i++)
    steps.push(...run.answer(steps[i], false).steps);
  expect(loadPlacement("flute")).toEqual({ reading: expect.objectContaining({ year: 0 }) });
  expect(take(() => true)[0].skill.family).toBe("rhythm");
});
