// @vitest-environment jsdom
import i18n from "@/shared/i18n/config";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import * as synth from "@/shared/audio/synth";
import { noteSemitone, withSignature } from "@/shared/music/notes";
import { cellBeats, slowTolerance } from "@/shared/music/rhythm";
import { semitoneToFrequency } from "@/shared/music/theory";
import { INSTRUMENTS } from "@/shared/instruments";
import { Deck, saveDeck } from "@/shared/srs/scheduler";
import { LEVEL_IDS, skillsFor } from "./curriculum";
import { buildQuestion } from "./question";
import { planDay, planSteps, progressOf } from "./session";

beforeEach(() => localStorage.clear());
afterEach(() => void vi.restoreAllMocks());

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
  ["armure|La majeur", "3 dièses : Fa#, Do#, Sol#"],
  ["armure|do mineur", "3 bémols : Si♭, Mi♭, La♭"],
  ["armure|fa mineur", "4 bémols : Si♭, Mi♭, La♭, Ré♭"],
  ["armure|sol# mineur", "5 dièses : Fa#, Do#, Sol#, Ré#, La#"],
  ["armure|Sol♭ majeur", "6 bémols : Si♭, Mi♭, La♭, Ré♭, Sol♭, Do♭"],
  ["armure|la# mineur", "7 dièses : Fa#, Do#, Sol#, Ré#, La#, Mi#, Si#"],
  ["armure|la♭ mineur", "7 bémols : Si♭, Mi♭, La♭, Ré♭, Sol♭, Do♭, Fa♭"],
  ["relative|Mi♭ majeur", "do mineur"],
  ["relative|do# mineur", "Mi majeur"],
  ["relative|Ré♭ majeur", "si♭ mineur"],
  ["relative|Do♭ majeur", "la♭ mineur"],
  ["sensible|fa# mineur", "Mi#"],
  ["accordDominante|fa mineur", "Do – Mi – Sol"],
  ["accordSeptieme|Si majeur", "Fa# – La# – Do# – Mi"],
  ["accordSeptieme|sol# mineur", "Ré# – Fa## – La# – Do#"],
  ["accordSeptieme|si♭ mineur", "Fa – La – Do – Mi♭"],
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
      .filter((s) => s.level && s.deck.startsWith("srs2-fingerings"))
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
  expect(lastBasses("cadence:demi")).toEqual([5, 7]);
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

test("each C clef is taught once, on and just around the staff", () => {
  const items = (id: string) => skills.find((s) => s.id === id)?.items;
  expect(items("2C1-ut3")![0]).toBe("ut3|Ré Grave");
  expect(items("2C1-ut3")!.slice(-1)[0]).toBe("ut3|Si");
  expect(items("2C2-ut4")![0]).toBe("ut4|Si Contre-grave");
  expect(items("2C2-ut4")!.slice(-1)[0]).toBe("ut4|Sol");
  expect(items("2C4-ut1")![0]).toBe("ut1|La Grave");
  expect(items("2C4-ut1")!.slice(-1)[0]).toBe("ut1|Fa Aigu");
  expect(items("2C1-sol")).toBeUndefined();
  expect(items("2C2-ut3")).toBeUndefined();
  expect(question("ut3|Do").staff).toEqual({ notes: ["Do"], clef: "ut3" });
  expect(question("fa|Do").answer).toBe("Do");
});

test("the scales of cycle 2 use each letter once", () => {
  const scales = skills.filter((s) => s.level && s.deck === "srs2-scales");
  for (const item of scales.flatMap((s) => s.items)) {
    const letters = question(item).staff!.notes.map((n) => n.match(/^[^#♭ ]+/)![0]);
    expect(new Set(letters).size, item).toBe(7);
    expect(letters[7], item).toBe(letters[0]);
  }
  expect(question("Sol#|major").text).toBe("La♭ Majeure");
});

test("a transposed tune keeps its intervals", () => {
  for (const root of ["Ré", "Fa", "Sol", "Si♭", "La", "Mi♭"]) {
    const level = ["La", "Mi♭"].includes(root) ? "2C4" : "2C3";
    for (let i = 0; i < 30; i++) {
      const { staff, result, sequence } = question(`transpose|${level}|${root}`);
      const altered = (note: string) => {
        const base = note.replace(/ .*/, "");
        const sign = result!.staff.signature!.find((s) => s.startsWith(base));
        return noteSemitone(sign ? note.replace(base, sign) : note)!;
      };
      const shifts = staff!.notes.map((n, j) => altered(result!.staff.notes[j]) - noteSemitone(n)!);
      expect(new Set(shifts).size, root).toBe(1);
      expect((shifts[0] + 12) % 12).toBe(noteSemitone(root)! % 12);
      expect(sequence!.expected).toEqual(result!.staff.notes.map((n) => n.replace(/ .*/, "")));
    }
  }
});

test("an exercise in a metre fills a bar of that metre", () => {
  const beats = { "2/4": 2, "3/4": 3, "5/4": 5, "9/8": 3, "12/8": 4 };
  for (const [metre, count] of Object.entries(beats))
    for (let i = 0; i < 30; i++) {
      const { pattern } = question(`metre:${metre.replace("/", "-")}`);
      expect(pattern).toMatchObject({ beats: count, ternary: metre.endsWith("8") });
      const last = pattern!.cells.slice(-1)[0];
      expect(last.beat + cellBeats(last.cell)).toBe(count);
      expect(pattern!.onsets.length).toBeGreaterThan(1);
    }
});

test("the new cadences end on the right chords", () => {
  vi.spyOn(Math, "random").mockReturnValue(0);
  const play = vi.spyOn(synth, "playSequence").mockImplementation(() => {});
  const lastBasses = (item: string) => {
    question(item).play!();
    return (play.mock.lastCall![0] as number[][])
      .slice(-2)
      .map((c) => Math.round(12 * Math.log2(Math.min(...c) / semitoneToFrequency(-9)) + 24) % 12);
  };
  expect(lastBasses("cadence:plagale")).toEqual([5, 0]);
  expect(lastBasses("cadence:rompue")).toEqual([7, 9]);
});

test("a term is asked among others of its topic", () => {
  for (let i = 0; i < 20; i++)
    for (const { label } of question("Baroque").options) expect(label).toMatch(/siècle|environ/);
});

test("a skill can be opened from its address", () => {
  // App.tsx splits "#session/<skill>" on the slash.
  for (const skill of skills) expect(skill.id).not.toContain("/");
});

test("altered intervals and chords are drawn on several notes, and none alone", () => {
  const drawn = (id: string) =>
    new Set(Array.from({ length: 200 }, () => question(id).staff!.notes.join()));
  for (const id of ["4A", "5d", "accd"]) expect(drawn(id).size, id).toBeGreaterThan(2);
  // An accidental must not give the answer away.
  for (const id of ["4J", "5J", "accM", "accm"])
    expect([...drawn(id)].some((notes) => /[#♭]/.test(notes)), id).toBe(true);
  const sizes: Record<string, number[]> = {
    "4J": [5], "5J": [7], "4A": [6], "5d": [6], accM: [4, 7], accm: [3, 7], accd: [3, 6],
  };
  for (const [id, expected] of Object.entries(sizes))
    for (const notes of drawn(id)) {
      const [low, ...above] = notes.split(",").map((n) => noteSemitone(n)!);
      expect(above.map((n) => n - low), notes).toEqual(expected);
      const letters = notes.split(",").map((n) => "DRMFSL".indexOf(n[0]) + (n.startsWith("Si") ? 2 : 0));
      const steps = letters.slice(1).map((l) => (l - letters[0] + 7) % 7);
      const written = { "4": [3], "5": [4], a: [2, 4] }[id[0]];
      expect(steps, notes).toEqual(written);
    }
});

test("no answer repeats a word of its term", () => {
  for (const skill of skills.filter((s) => s.level?.startsWith("2") && s.family === "vocabulary"))
    for (const item of skill.items) {
      const { answerLabel } = question(item);
      for (const word of item.toLowerCase().match(/[a-zà-ÿ]{5,}/g) ?? [])
        expect(answerLabel.toLowerCase(), item).not.toContain(word);
    }
});

test("a rhythm dictation offers four rhythms already met, all heard differently", () => {
  const played = vi.spyOn(synth, "playTones").mockImplementation(() => {});
  LEVEL_IDS.forEach((level, i) => {
    const skill = skills.find((s) => s.id === `${level}-rhythm-dictation`)!;
    const met = skills
      .filter((s) => s.deck === "srs2-rhythm" && LEVEL_IDS.indexOf(s.level!) <= i)
      .flatMap((s) => s.items);
    for (const item of skill.items)
      for (let n = 0; n < 20; n++) {
        const q = buildQuestion(skill, item, flute, i18n.t);
        expect(q.options, item).toHaveLength(4);
        const heard = q.options.map(({ id, pattern }) => {
          const { cells, beats, onsets } = pattern!;
          expect(beats).toBe(q.pattern!.beats);
          expect(cells.reduce((sum, { cell }) => sum + cellBeats(cell), 0)).toBe(beats);
          for (const { cell } of cells) {
            expect(Boolean(cell.ternary)).toBe(q.pattern!.ternary);
            if (!["tBeat", "tEighths"].includes(cell.id)) expect(met).toContain(cell.id);
          }
          // What is heard is what is written, after a bar of clicks.
          q.play!(id);
          const beat = 60 / (q.pattern!.ternary ? 45 : slowTolerance(item) ? 45 : 60);
          const notes = played.mock.lastCall![0].filter((tone) => tone.frequency === 660);
          expect(notes.map((tone) => (tone.at / beat - beats).toFixed(2))).toEqual(
            onsets.map((o) => o.toFixed(2)),
          );
          return onsets.map((o) => o.toFixed(2)).join();
        });
        expect(new Set(heard).size, item).toBe(4);
        const taught = buildQuestion(skill, item, flute, i18n.t, true, true);
        expect(taught.options.find((o) => o.id === taught.answer)!.pattern).toBe(taught.pattern);
        expect(taught.pattern!.cells.map(({ cell }) => cell.id)).toContain(item);
        q.play!();
        const asked = played.mock.lastCall![0];
        q.play!(q.answer);
        expect(asked).toEqual(played.mock.lastCall![0]);
      }
  });
});

test("a rhythm dictation cannot be answered by looking", () => {
  vi.spyOn(synth, "playTones").mockImplementation(() => {});
  for (const level of LEVEL_IDS) {
    const skill = skills.find((s) => s.id === `${level}-rhythm-dictation`)!;
    const wins = { newest: 0, shortest: 0 };
    const total = 1500;
    for (let n = 0; n < total; n++) {
      const q = buildQuestion(skill, skill.items[n % skill.items.length], flute, i18n.t);
      const cells = (o: (typeof q.options)[number]) => o.pattern!.cells.map(({ cell }) => cell.id);
      const newest = q.options.find((o) => cells(o).some((id) => skill.items.includes(id)))!;
      const shortest = [...q.options].sort((a, b) => cells(a).length - cells(b).length)[0];
      wins.newest += Number(newest.id === q.answer);
      wins.shortest += Number(shortest.id === q.answer);
    }
    expect(wins.newest / total, level).toBeLessThan(0.32); // 0.25 by chance
    expect(wins.shortest / total, level).toBeLessThan(0.32);
  }
});

test.each([
  ["srs2-ear", "quinte", ["seconde", "tierce", "octave"]],
  ["srs2-ear", "accord:7", ["accord:M", "accord:dim"]],
  ["srs2-ear", "cadence:plagale", ["cadence:parfaite", "cadence:demi"]],
  ["srs2-intervals", "6", ["5", "7", "8"]],
  ["srs2-written", "7", ["2", "3", "8"]],
])("%s: once met, %s is also a wrong answer of older cards", (deck, met, older) => {
  const offered = (item: string) =>
    Array.from({ length: 60 }, () => {
      const skill = skills.find((s) => s.deck === deck && s.items.includes(item))!;
      return buildQuestion(skill, item, flute, i18n.t).options.map((o) => o.id);
    }).flat();
  const unseen = older.filter((item) => offered(item).includes(met));
  expect(unseen).toEqual([]);
  saveDeck(deck, studied([met], 1));
  for (const item of older) expect(offered(item), item).toContain(met);
});

test("the chord of the tonic is chosen among chords on the same note", () => {
  const cards = skills.flatMap((s) => s.items).filter((item) => item.startsWith("accord|"));
  expect(cards.length).toBeGreaterThan(5);
  for (const card of cards) {
    const { options, answerLabel } = question(card);
    expect(options, card).toHaveLength(4);
    expect(new Set(options.map((o) => o.label.split(" – ")[0])).size, card).toBe(1);
    expect(options.map((o) => o.label)).toContain(answerLabel);
  }
  expect(question("accord|Fa majeur").options.map((o) => o.label).sort()).toEqual(
    ["Fa – La – Do", "Fa – La – Do#", "Fa – La♭ – Do", "Fa – La♭ – Do♭"].sort(),
  );
  expect(question("accord|ré mineur").answerLabel).toBe("Ré – Fa – La");
});

test.each([["4J", "4A"], ["5J", "5d"], ["accM", "accm"], ["accm", "accd"]])(
  "written %s and %s have an accidental as often",
  (a, b) => {
    const altered = (id: string) =>
      Array.from({ length: 1500 }, () => question(id).staff!.notes.join()).filter((notes) =>
        /[#♭]/.test(notes),
      ).length / 1500;
    expect(Math.abs(altered(a) - altered(b))).toBeLessThan(0.08);
  },
);

test("cadences only differ by their two last chords", () => {
  const play = vi.spyOn(synth, "playSequence").mockImplementation(() => {});
  const openings = (item: string) => {
    const seen = new Set<string>();
    for (let i = 0; i < 100; i++) {
      question(item).play!();
      const chords = play.mock.lastCall![0] as number[][];
      seen.add(chords.slice(0, -2).map((c) => c.map((f) => (f / chords[0][0]).toFixed(2))).join("|"));
    }
    return [...seen].sort();
  };
  const [first, ...others] = ["parfaite", "demi", "plagale", "rompue"].map((c) => openings(`cadence:${c}`));
  expect(first.length).toBeGreaterThan(1);
  for (const other of others) expect(other).toEqual(first);
});

test("what is played in a session is never an octave from what is written", () => {
  const play = vi.spyOn(synth, "playSequence").mockImplementation(() => {});
  const guitar = INSTRUMENTS.guitar;
  const reading = skillsFor(guitar).find((s) => s.id === "1C1-sol")!;
  buildQuestion(reading, "Do", guitar, i18n.t).play!();
  expect(play.mock.lastCall![0]).toEqual([semitoneToFrequency(0)]);
});

test("the place of the right answer says nothing, for the chord of the tonic", () => {
  const places = Array.from({ length: 200 }, () => {
    const { options, answer } = question("accord|Fa majeur");
    return options.findIndex((o) => o.id === answer);
  });
  expect(new Set(places).size).toBe(4);
});

test("written intervals are offered from the smallest, never too many", () => {
  const labels = (item: string) => question(item, false).options.map((o) => o.label);
  expect(labels("2m")).toEqual([
    "Seconde mineure", "Seconde majeure", "Tierce mineure", "Tierce majeure", "Quinte",
  ]);
  for (const skill of skills) saveDeck(skill.deck, studied(skill.items, 1));
  for (const skill of skills.filter((s) => /written|ear|intervals/.test(s.deck)))
    for (const item of skill.items)
      expect(buildQuestion(skill, item, flute, i18n.t, false).options.length, item).toBeLessThanOrEqual(8);
});

test("a metre heard has its bass on the first beat of each bar", () => {
  const play = vi.spyOn(synth, "playSequence").mockImplementation(() => {});
  for (const beats of [2, 3, 4, 5]) {
    question(`temps:${beats}`).play!();
    const chords = play.mock.lastCall![0] as number[][];
    for (let i = 0; i < 100; i++) {
      question(`temps:${beats}`).play!();
      const lowest = Math.min(...(play.mock.lastCall![0] as number[][]).flat());
      expect(lowest).toBeGreaterThan(semitoneToFrequency(-12.5));
    }
    const basses = chords.slice(0, -1).flatMap((chord, i) => (chord.length === 1 ? [i] : []));
    expect(basses).toEqual(basses.map((_, bar) => bar * beats));
    expect((chords.length - 1) % beats).toBe(0);
    expect(basses.length).toBeGreaterThan(2);
  }
});

test("finding a key: the first note is in the chord of each key offered, and the tune ends on its tonic", () => {
  const play = vi.spyOn(synth, "playSequence").mockImplementation(() => {});
  const right = new Set<number>();
  for (const level of ["2C2", "2C3", "2C4"])
    for (let i = 0; i < 100; i++) {
      const q = question(`tonalite|${level}|sol`);
      expect(q.options).toHaveLength(4);
      right.add(q.options.findIndex((o) => o.id === q.answer));
      const first = noteSemitone(q.staff!.notes[0])!;
      const tunes = q.options.map(({ id }) => {
        q.play!(id);
        const sounds = (play.mock.lastCall![0] as (number | number[])[]).map((f) =>
          [f].flat().map((x) => Math.round(12 * Math.log2(x / semitoneToFrequency(0)))),
        );
        expect(sounds[0]).toEqual([first]);
        const [[tonic], chord] = sounds.slice(-2);
        expect((((tonic - noteSemitone(id.split(" ")[0].replace(/^./, (c) => c.toUpperCase()))!) % 12) + 12) % 12, id).toBe(0);
        const third = id.endsWith("majeur") ? 4 : 3;
        expect(chord).toEqual([tonic, tonic + third, tonic + 7]);
        expect(Math.min(...sounds.flat())).toBeGreaterThanOrEqual(-12);
        return sounds.join();
      });
      expect(new Set(tunes).size).toBe(4);
    }
  expect(right.size).toBe(4);
});

test("a dictation of notes and rhythm: four rhythms, and a note for each sound", () => {
  const played = vi.spyOn(synth, "playTones").mockImplementation(() => {});
  for (const level of ["2C1", "2C2", "2C3", "2C4"])
    for (const clef of ["sol", "fa"])
      for (let i = 0; i < 40; i++) {
        const q = question(`rythmee|${level}|${clef}`);
        const { options, answer } = q.rhythm!;
        expect(new Set(options.map((o) => o.pattern!.onsets.map((x) => x.toFixed(2)).join())).size).toBe(4);
        for (const { pattern } of options) {
          expect(pattern!.onsets.length).toBeGreaterThanOrEqual(4);
          expect(pattern!.onsets.length).toBeLessThanOrEqual(7);
        }
        const right = options.find((o) => o.id === answer)!.pattern!;
        expect(q.pattern).toBe(right);
        expect(q.sequence!.expected).toHaveLength(right.onsets.length);
        expect(q.solution!.notes).toHaveLength(right.onsets.length);
        q.play!();
        const tones = played.mock.lastCall![0].slice(2 * right.beats);
        const beat = played.mock.lastCall![0][1].at;
        const slow = options.some((o) => o.pattern!.cells.some(({ cell }) => slowTolerance(cell.id)));
        if (slow) expect(beat).toBeCloseTo(60 / 45);
        expect(tones.map((tone) => (tone.at / beat - right.beats).toFixed(2))).toEqual(
          right.onsets.map((x) => x.toFixed(2)),
        );
        expect(tones.map((tone) => tone.frequency)).toEqual(
          q.solution!.notes.map((n) => semitoneToFrequency(noteSemitone(withSignature(n, q.solution!.signature!))!)),
        );
      }
});
