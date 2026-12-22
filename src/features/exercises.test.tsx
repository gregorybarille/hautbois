// @vitest-environment jsdom
import { act, createRef, ReactNode } from "react";
import { createRoot, Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import "@/shared/i18n/config";
import { Button } from "@/components/ui/button";
import { TooltipProvider } from "@/components/ui/tooltip";
import { RhythmNotation } from "@/shared/components/music/RhythmNotation";
import { INSTRUMENTS } from "@/shared/instruments";
import { currentStreak, loadHistory, recordSession } from "@/shared/progress/history";
import { noteSemitone } from "@/shared/music/notes";
import { CELLS_BY_ID } from "@/shared/music/rhythm";
import { semitoneToFrequency } from "@/shared/music/theory";
import { saveDeck } from "@/shared/srs/scheduler";
import * as synth from "@/shared/audio/synth";
import * as questions from "@/shared/curriculum/question";
import { ThemeProvider } from "@/shared/theme/ThemeProvider";
import App from "@/App";
import { MusicScore } from "@/shared/components/music/MusicScore";
import { EarTraining } from "./ear-training";
import { FingeringHelper } from "./fingering-helper";
import { NameFlashcards } from "./name-flashcards";
import { exportBackup, readBackup, restoreBackup } from "@/shared/progress/backup";
import { Backup } from "./settings/Backup";
import { Path } from "./path";
import { Session } from "./session";
import { Today } from "./today";
import { ThemeToggle } from "@/shared/components";
import { RhythmTap, RhythmTrainer } from "./rhythm";
import { Scales } from "./scales";
import { ScoreFlashcards } from "./score-flashcards";

class FakeRecognition {
  static last: FakeRecognition;
  onresult!: (event: unknown) => void;
  onerror!: (event: unknown) => void;
  onend!: () => void;
  start = vi.fn();
  stop = vi.fn();
  constructor() {
    FakeRecognition.last = this;
  }
}

let root: Root;
let host: HTMLElement;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.stubGlobal("SpeechRecognition", FakeRecognition);
  vi.stubGlobal("AudioContext", undefined);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  localStorage.clear();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const show = (ui: ReactNode) =>
  act(() =>
    root.render(
      <ThemeProvider>
        <TooltipProvider>{ui}</TooltipProvider>
      </ThemeProvider>,
    ),
  );
const button = (label: string) =>
  [...host.querySelectorAll("button")].find(
    (b) => b.textContent?.trim() === label || b.ariaLabel === label,
  )!;
const click = (el: Element) =>
  act(() => el.dispatchEvent(new MouseEvent("click", { bubbles: true })));
// The session ignores double taps: each look at the clock is a second later.
const tapSlowly = () => {
  let clock = 0;
  vi.spyOn(performance, "now").mockImplementation(() => (clock += 1000));
};
const noop = () => {};
const sessionProps = {
  instrument: INSTRUMENTS.flute,
  level: "1C1" as const,
  onClose: noop,
  onAgain: noop,
};
const staffScroller = () =>
  host.querySelector("svg:not(.lucide)")!.parentElement!;
const micButton = () => host.querySelector(".lucide-mic")!.closest("button")!;

test("score flashcards: the microphone stops when the round ends", () => {
  show(<ScoreFlashcards instrument={INSTRUMENTS.oboe} />);
  click(micButton());
  for (let i = 0; i < 10; i++) click(button("Do"));
  expect(host.textContent).toContain("Exercice terminé");
  expect(FakeRecognition.last.stop).toHaveBeenCalled();
  FakeRecognition.last.onend();
  expect(FakeRecognition.last.start).toHaveBeenCalledTimes(1);
});

test("score flashcards: silence keeps voice input on", () => {
  show(<ScoreFlashcards instrument={INSTRUMENTS.oboe} />);
  click(micButton());
  act(() => {
    FakeRecognition.last.onerror({ error: "no-speech" });
    FakeRecognition.last.onend();
  });
  expect(host.textContent).not.toContain("no-speech");
  expect(FakeRecognition.last.start).toHaveBeenCalledTimes(2);
});

test("score flashcards: an unfinished round is logged once on leaving", () => {
  show(<ScoreFlashcards instrument={INSTRUMENTS.oboe} />);
  click(button("Do"));
  click(button("Do"));
  show(null);
  expect(loadHistory()).toMatchObject([{ exercise: "score", total: 2 }]);
});

test("score flashcards: drawing new notes keeps the answers for one session", () => {
  show(<ScoreFlashcards instrument={INSTRUMENTS.oboe} />);
  click(button("Do"));
  click(button("Générer de nouvelles notes"));
  expect(loadHistory()).toEqual([]);
  show(null);
  expect(loadHistory()).toMatchObject([{ exercise: "score", total: 1 }]);
});

test("score flashcards: a finished round is logged once", () => {
  show(<ScoreFlashcards instrument={INSTRUMENTS.oboe} />);
  for (let i = 0; i < 10; i++) click(button("Do"));
  show(null);
  expect(loadHistory()).toMatchObject([{ exercise: "score", total: 10 }]);
});

test("score flashcards: the staff follows the theme and the current note", () => {
  localStorage.setItem("hautbois-theme", "dark");
  show(<ScoreFlashcards instrument={INSTRUMENTS.oboe} />);
  const scroller = staffScroller();
  const box = scroller.parentElement!;
  expect(box.style.backgroundColor).toBe("rgb(15, 23, 42)");
  const before = scroller.scrollLeft;
  click(button("Do"));
  expect(scroller.scrollLeft).toBe(before + 70);
});

test("scales: the staff scrolls to the current note", () => {
  show(<Scales instrument={INSTRUMENTS.flute} />);
  const scroller = staffScroller();
  const before = scroller.scrollLeft;
  click(button("Note suivante"));
  expect(scroller.scrollLeft).toBe(before + 50);
});

const checkbox = (name: string) =>
  [...host.querySelectorAll("label")]
    .find((label) => label.textContent === name)!
    .querySelector("input")!;

test("ear training: switching off the current interval draws a new one", () => {
  localStorage.setItem("ear-enabled-intervals", '["7"]');
  show(<EarTraining />);
  click(checkbox("Octave"));
  click(checkbox("Quinte juste"));
  // The only answer left must be the right one.
  click(host.querySelector(".grid button")!);
  expect(host.textContent).toContain("Correct !");
});

test("ear training: feedback stays when its interval is switched off", () => {
  localStorage.setItem("ear-enabled-intervals", '["7"]');
  show(<EarTraining />);
  click(checkbox("Octave"));
  click([...host.querySelectorAll(".grid button")][0]);
  click(checkbox("Quinte juste"));
  expect(host.textContent).toContain("Correct !");
});

test("name flashcards: the next button draws exactly one card", () => {
  show(
    <NameFlashcards instrument={{ ...INSTRUMENTS.flute, notes: ["Do", "Ré"] }} />,
  );
  click(button("Suivant"));
  expect(host.querySelector(".font-black")!.textContent).toBe("Ré");
});

test("fingering guide: notes can be chosen with the keyboard", () => {
  show(<FingeringHelper instrument={INSTRUMENTS.flute} />);
  const note = host.querySelector('[role="button"][aria-label="Sol"]')!;
  expect(note.getAttribute("tabindex")).toBe("0");
  act(() =>
    note.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    ),
  );
  expect(note.getAttribute("aria-pressed")).toBe("true");
});

test("rhythm: holding the spacebar counts as one tap", () => {
  vi.useFakeTimers();
  vi.stubGlobal("AudioContext", class {
    state = "running";
    currentTime = 0;
    destination = {};
    createOscillator = () => ({ frequency: {}, connect: () => ({ connect() {} }), start() {}, stop() {} });
    createGain = () => ({ context: this, connect() {}, gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime() {} } });
  });
  localStorage.setItem("rhythm-enabled-cells", '["quarter"]');
  show(<RhythmTrainer />);
  click(button("Démarrer"));
  act(() => vi.advanceTimersByTime(3000)); // count-in at 80 BPM
  for (let i = 0; i < 40; i++) {
    act(() => {
      window.dispatchEvent(
        new KeyboardEvent("keydown", { code: "Space", repeat: i > 0 }),
      );
      vi.advanceTimersByTime(100);
    });
  }
  expect(host.textContent).toContain("1/4");
  expect(loadHistory()).toMatchObject([{ correct: 1, total: 4 }]);
});

const hide = (state: string) => {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue(
    state as DocumentVisibilityState,
  );
  document.dispatchEvent(new Event("visibilitychange"));
};

test("a hidden or closed tab saves the round, still as one session", () => {
  show(<ScoreFlashcards instrument={INSTRUMENTS.oboe} />);
  click(button("Do"));
  hide("hidden");
  expect(loadHistory()).toMatchObject([{ exercise: "score", total: 1 }]);
  hide("visible");
  click(button("Do"));
  show(null);
  expect(loadHistory()).toMatchObject([{ exercise: "score", total: 2 }]);
});

test("score flashcards: icon buttons have a name", () => {
  show(<ScoreFlashcards instrument={INSTRUMENTS.oboe} />);
  expect(button("Activer la dictée vocale")).toBeTruthy();
});

test("buttons accept a ref, which tooltips need to find their position", () => {
  const ref = createRef<HTMLButtonElement>();
  show(<Button ref={ref}>x</Button>);
  expect(ref.current?.tagName).toBe("BUTTON");
});

test.each(["null", '{"a":1}', "[null]", "5"])(
  "damaged saved data (%s) does not break a screen",
  (value) => {
    for (const key of [
      "hautbois-progress",
      "srs2-notes",
      "srs2-intervals",
      "ear-enabled-intervals",
      "rhythm-enabled-cells",
    ])
      localStorage.setItem(key, value);
    const props = { instrument: INSTRUMENTS.flute };
    for (const screen of [
      <Today {...props} level="1C1" onStart={noop} onTools={noop} onLevelChange={noop} />,
      <Path {...props} level="1C1" onLevelChange={noop} onPractise={noop} />,
      <Session {...sessionProps} />,
      <ScoreFlashcards instrument={INSTRUMENTS.oboe} />,
      <EarTraining />,
      <RhythmTrainer />,
    ]) {
      show(screen);
      expect(host.querySelector("h1, h2, p")).toBeTruthy();
    }
  },
);

test("scales: grading shows when the scale comes back", () => {
  show(<Scales instrument={INSTRUMENTS.flute} />);
  click(button("Su"));
  expect(host.textContent).toMatch(/Prochaine révision : \d\d\/\d\d\/\d{4}/);
});

test("a round left open overnight keeps the day it was played", () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 0, 5, 23) });
  show(<ScoreFlashcards instrument={INSTRUMENTS.oboe} />);
  click(button("Do"));
  hide("hidden");
  const monday = loadHistory();
  vi.setSystemTime(new Date(2026, 0, 6, 9));
  hide("hidden");
  expect(loadHistory()).toEqual(monday);
  click(button("Do"));
  show(null);
  expect(loadHistory()).toMatchObject([{ total: 1 }, { total: 1 }]);
});

test("scales: the guitar's chord charts are not shown as note fingerings", () => {
  show(<Scales instrument={INSTRUMENTS.guitar} />);
  expect(host.querySelector("aside")).toBeNull();
  show(<Scales instrument={INSTRUMENTS.piano} />);
  expect(host.querySelector("aside")).not.toBeNull();
});

test.each([
  ["oboe", 0],
  ["trumpet", -2],
  ["horn", -7],
] as const)("%s: written notes play at sounding pitch", (id, shift) => {
  tapSlowly();
  vi.stubGlobal("AudioContext", class {});
  const note = vi.spyOn(synth, "playFrequency").mockImplementation(() => {});
  const sequence = vi.spyOn(synth, "playSequence").mockReturnValue();
  const instrument = INSTRUMENTS[id];
  const middleDo = semitoneToFrequency(shift);

  show(<Scales instrument={instrument} />);
  click(button("Écouter la gamme"));
  expect(sequence.mock.lastCall![0][0]).toBeCloseTo(middleDo);
  click(button("Écouter la note"));
  expect(note).toHaveBeenLastCalledWith(middleDo);
  click(button("Note suivante"));
  expect(note).toHaveBeenLastCalledWith(semitoneToFrequency(2 + shift));

  saveDeck("srs2-notes", { Do: { box: 0, due: 1, reps: 1, lapses: 0 } });
  show(<ScoreFlashcards instrument={instrument} />);
  click(button("Écouter la note"));
  expect(note).toHaveBeenLastCalledWith(middleDo);

  saveDeck("srs2-notes", {});
  saveDeck("srs2-scales", { "Do|major": { box: 1, due: 1, reps: 1, lapses: 0 } });
  show(<Session {...sessionProps} instrument={instrument} skillId={`free-srs2-scales`} />);
  click(button("Révéler"));
  click(button("Écouter"));
  expect(sequence.mock.lastCall![0][0]).toBeCloseTo(middleDo);
});

test("progress: a long streak survives many sessions a day", () => {
  const day = 24 * 3600 * 1000;
  const now = new Date().setHours(12, 0, 0, 0);
  localStorage.setItem(
    "hautbois-progress",
    JSON.stringify(
      Array.from({ length: 2000 }, (_, i) => ({
        exercise: "rhythm",
        at: now - Math.floor((1999 - i) / 20) * day,
        correct: 4,
        total: 4,
      })),
    ),
  );
  recordSession("rhythm", 4, 4);
  expect(currentStreak(loadHistory())).toBe(100);
});

test("rhythm: an off-beat's rest sits on the beat, clear of its note", () => {
  show(
    <RhythmNotation
      pattern={{
        cells: [{ cell: CELLS_BY_ID.offbeat, beat: 0 }],
        onsets: [0.5],
        beats: 4,
        ternary: false,
      }}
      activeBeat={null}
      onsetStatus={() => null}
    />,
  );
  const x = (tag: string) => Number(host.querySelector(tag)!.getAttribute("cx"));
  expect(x("ellipse") - x("circle")).toBeGreaterThan(24);
});

test("name cards: the fingering window closes in French, back to its button", async () => {
  show(<NameFlashcards instrument={INSTRUMENTS.trumpet} />);
  const opener = button("Voir le doigté");
  opener.focus();
  click(opener);
  const close = [...document.querySelectorAll('[role="dialog"] button')].find(
    (b) => b.textContent === "Fermer",
  )!;
  expect(close).toBeDefined();
  click(close);
  await vi.waitFor(() => expect(document.activeElement).toBe(opener));
});


const step = () => host.querySelector("header span")!.textContent;

test("session: a mistake is graded once and comes back at the end", () => {
  const card = "tonique|Do majeur";
  saveDeck("srs2-keys", { [card]: { box: 3, due: 1, reps: 3, lapses: 0 } });
  const saved = () => JSON.parse(localStorage.getItem("srs2-keys")!)[card];
  show(<Session {...sessionProps} skillId="1C1-tonique" />);
  expect(step()).toBe("1/1");
  click(button("Ré"));
  expect(host.textContent).toContain("Raté");
  expect(saved()).toMatchObject({ box: 0, lapses: 1 });
  expect(step()).toBe("1/2");

  click(button("Suivant"));
  expect(host.textContent).toContain("À revoir");
  click(button("Do"));
  click(button("Suivant"));
  expect(host.textContent).toContain("Réponses justes : 0 sur 1");
  expect(saved()).toMatchObject({ box: 0, lapses: 1, reps: 4 });
});

test("session: leaving half-way logs the answers once", () => {
  saveDeck("srs2-notes", { Do: { box: 0, due: 1, reps: 1, lapses: 0 } });
  show(<Session {...sessionProps} skillId="1C1-sol" />);
  click(button("Do"));
  show(null);
  expect(loadHistory()).toMatchObject([{ exercise: "review", correct: 1, total: 1 }]);
});

test("session: a new card is shown with its answer, then asked", () => {
  tapSlowly();
  show(<Session {...sessionProps} skillId="1C1-tonique" />);
  expect(host.textContent).toContain("Do majeur");
  click(button("J'ai compris"));
  expect(host.textContent).toContain("Quelle est la tonique");
  click(button("Do"));
  click(button("Suivant"));
  expect(host.textContent).toContain("Séance terminée !");
  expect(host.textContent).toContain("Réponses justes : 1 sur 1");
});

test("app: the first launch asks for the level, then opens the day", () => {
  show(<App />);
  expect(host.textContent).toContain("Bienvenue");
  click(host.querySelector('input[value="1C2"]')!);
  click(button("C'est parti"));
  expect(host.textContent).toContain("Séance du jour");
  expect(localStorage.getItem("hautbois-level")).toBe('"1C2"');
});

test("app: tabs change the address, so the back button works", async () => {
  localStorage.setItem("hautbois-level", '"1C1"');
  show(<App />);
  await act(async () => {
    click(button("Parcours"));
    await new Promise((done) => setTimeout(done, 20));
  });
  expect(host.querySelector("h1")!.textContent).toBe("Parcours");
  await act(async () => {
    window.location.hash = "";
    await new Promise((done) => setTimeout(done, 20));
  });
  expect(host.querySelector("h1")!.textContent).toBe("Aujourd'hui");
});

test("the bass clef puts Fa grave on its line", () => {
  const cy = (note: string, clef: "sol" | "fa") => {
    show(<MusicScore notes={[note]} clef={clef} />);
    return host.querySelector("ellipse")!.getAttribute("cy");
  };
  // Second line from the top: Fa in the bass clef, Ré aigu in the treble.
  expect(cy("Fa Grave", "fa")).toBe(cy("Ré Aigu", "sol"));
});

test("today: coming back the next day offers a new session", () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 0, 5, 12) });
  recordSession("review", 1, 1);
  show(
    <Today
      instrument={INSTRUMENTS.flute}
      level="1C1"
      onStart={noop}
      onTools={noop}
      onLevelChange={noop}
    />,
  );
  expect(host.textContent).toContain("Faite");
  vi.setSystemTime(new Date(2026, 0, 6, 9));
  act(() => hide("visible"));
  expect(host.textContent).not.toContain("Faite");
});

test("session: starting a rhythm silences the example", () => {
  vi.stubGlobal("AudioContext", class {});
  for (const sound of ["playTones", "playClick"] as const)
    vi.spyOn(synth, sound).mockImplementation(() => {});
  vi.spyOn(synth, "outputLatencyMs").mockReturnValue(0);
  const stop = vi.spyOn(synth, "stopSequence").mockImplementation(() => {});
  saveDeck("srs2-rhythm", { sixteenths: { box: 1, due: 1, reps: 1, lapses: 0 } });
  show(<Session {...sessionProps} skillId="1C1-srs2-rhythm-sixteenths" />);
  click(button("Écouter"));
  stop.mockClear();
  click(button("Démarrer"));
  expect(stop).toHaveBeenCalled();
  expect(button("Écouter").disabled).toBe(true);
});

test("app: closing a session leaves no dead back press", async () => {
  const settle = () => new Promise((done) => setTimeout(done, 30));
  localStorage.setItem("hautbois-level", '"1C1"');
  window.location.hash = "tools";
  show(<App />);
  await act(async () => { await settle(); click(button("Aujourd'hui")); await settle(); });
  await act(async () => { click(button("Commencer")); await settle(); });
  await act(async () => { click(button("Quitter la séance")); await settle(); });
  expect(window.location.hash).toBe("#today");
  await act(async () => { window.history.back(); await settle(); });
  expect(window.location.hash).toBe("#tools");
});

test("app: a damaged address still opens", async () => {
  localStorage.setItem("hautbois-level", '"1C1"');
  await act(async () => {
    window.location.hash = "session/%";
    await new Promise((done) => setTimeout(done, 20));
  });
  show(<App />);
  expect(host.querySelector("h1")).toBeTruthy();
  window.location.hash = "";
});

const melodyCard = (item: string) =>
  saveDeck("srs2-melody", {
    [item]: { box: 1, due: 1, reps: 1, lapses: 0 },
    [item.replace("|sol", "|fa")]: { box: 1, due: 2, reps: 1, lapses: 0 },
  });
const savedMelodies = () =>
  Object.values(
    JSON.parse(localStorage.getItem("srs2-melody")!) as Record<string, { box: number }>,
  ).map(({ box }) => box);

test("session: a dictation can be corrected, then is graded as a whole", () => {
  vi.stubGlobal("AudioContext", class {});
  vi.spyOn(synth, "playSequence").mockImplementation(() => {});
  vi.spyOn(synth, "stopSequence").mockImplementation(() => {});
  melodyCard("dictee|1C2|sol");
  show(<Session {...sessionProps} level="1C2" skillId="1C2-dictee" />);
  const slots = () => [...host.querySelectorAll("ol li")].map((li) => li.textContent);
  const first = slots()[0]!;
  expect(slots()).toEqual([first, "", "", ""]);
  expect(host.querySelectorAll("ellipse")).toHaveLength(1);
  for (const note of ["Do", "Do", "Fa"]) click(button(note));
  click(button("Effacer la dernière note"));
  expect(slots()).toEqual([first, "Do", "Do", ""]);
  expect(button("Valider").disabled).toBe(true);
  click(button("Do"));
  click(button("Valider"));
  expect(host.textContent).toContain("Raté");
  expect(host.querySelectorAll("ellipse")).toHaveLength(4);
  const staff = host.querySelector("ellipse")!.closest("svg")!;
  expect(parseInt(staff.style.width)).toBeLessThanOrEqual(300); // fits a phone
  expect(savedMelodies().sort()).toEqual([0, 1]);
});

test("session: the wrong note is found by tapping it on the staff", () => {
  melodyCard("erreur|1C1|sol");
  vi.stubGlobal("AudioContext", class {});
  const play = vi.spyOn(synth, "playSequence").mockImplementation(() => {});
  show(<Session {...sessionProps} skillId="1C1-erreur" />);
  const played = play.mock.lastCall![0] as number[];
  const names = [...host.querySelectorAll('[role="button"]')];
  const written = names.map((n) =>
    semitoneToFrequency(noteSemitone(n.getAttribute("aria-label")!)!),
  );
  // The first question may be in either clef: names tell the pitch in both.
  const wrong = written.findIndex((f, i) => Math.abs(f - played[i]) > 0.01);
  click(names[wrong]);
  expect(host.textContent).toContain("Correct !");
  expect(savedMelodies().sort()).toEqual([1, 2]);
});

test("session: after a mistake, the wrong note is also named in words", () => {
  melodyCard("erreur|1C1|sol");
  vi.stubGlobal("AudioContext", class {});
  vi.spyOn(synth, "playSequence").mockImplementation(() => {});
  show(<Session {...sessionProps} skillId="1C1-erreur" />);
  click(host.querySelector('[role="button"]')!); // the first note is never wrong
  expect(host.textContent).toMatch(/Fausse note : la [234]e/);
});

test.each(["dictee|2C4", "groupe|2C4"])("session: the seven notes of %s fit on a phone", (id) => {
  vi.stubGlobal("AudioContext", class {});
  vi.spyOn(synth, "playSequence").mockImplementation(() => {});
  vi.spyOn(synth, "stopSequence").mockImplementation(() => {});
  const skillId = `2C4-${id.split("|")[0]}`;
  for (let i = 0; i < 10; i++) {
    show(<Session key={i} {...sessionProps} level="2C4" skillId={skillId} />); // shows the answer
    const heads = [...host.querySelectorAll("ellipse")].map((e) => Number(e.getAttribute("cx")));
    expect(heads).toHaveLength(7);
    expect(Math.max(...heads)).toBeLessThan(300);
  }
});

test("the notes of a triplet are evenly spaced", () => {
  const cells = [{ cell: CELLS_BY_ID.quarterTriplet, beat: 2 }];
  show(
    <RhythmNotation
      pattern={{ cells, onsets: [2, 8 / 3, 10 / 3], beats: 4, ternary: false }}
      activeBeat={null}
      onsetStatus={() => null}
    />,
  );
  const [a, b, c] = [...host.querySelectorAll("ellipse")].map((e) => Number(e.getAttribute("cx")));
  expect(c - b).toBeCloseTo(b - a);
});

test("session: a transposition shows the tune and its transposed version, each with its sound", () => {
  vi.stubGlobal("AudioContext", class {});
  const play = vi.spyOn(synth, "playSequence").mockImplementation(() => {});
  vi.spyOn(synth, "stopSequence").mockImplementation(() => {});
  show(<Session {...sessionProps} level="2C3" skillId="2C3-transpose" />);
  expect(host.querySelectorAll("ellipse")).toHaveLength(8);
  const original = play.mock.lastCall![0] as number[];
  click(button("Version transposée"));
  const moved = play.mock.lastCall![0] as number[];
  const shifts = moved.map((f, i) => Math.round(12 * Math.log2(f / original[i])));
  expect(new Set(shifts)).toEqual(new Set([2])); // Do to Ré
});

test("the staff names its notes with the alterations of the key", () => {
  show(<MusicScore notes={["Mi Aigu", "Sol"]} signature={["Si♭", "Mi♭"]} onNoteClick={noop} />);
  const names = [...host.querySelectorAll('[role="button"]')].map((n) => n.getAttribute("aria-label"));
  expect(names).toEqual(["Mi♭ Aigu", "Sol"]);
});

test("rhythm dictation: the written rhythms are hidden until asked, then chosen from", () => {
  vi.stubGlobal("AudioContext", class {});
  const play = vi.spyOn(synth, "playTones").mockImplementation(() => {});
  show(<Session {...sessionProps} skillId="1C1-rhythm-dictation" />);
  expect(host.querySelectorAll('svg[viewBox$="110"]')).toHaveLength(1); // taught
  while (button("J'ai compris")) click(button("J'ai compris"));
  expect(host.textContent).not.toContain("Démarrer"); // nothing to tap
  const choices = [...host.querySelectorAll("main .grid button")];
  expect(choices).toHaveLength(4);
  for (const choice of choices) expect(choice.ariaLabel ?? choice.getAttribute("aria-label")).toBeTruthy();
  expect(play).toHaveBeenCalled();
  click(choices[0]);
  expect(host.querySelector("[role=status]")).not.toBeNull();
});

const chooseFile = async (content: string) => {
  const input = host.querySelector<HTMLInputElement>("input[type=file]")!;
  Object.defineProperty(input, "files", { configurable: true, value: [{ text: async () => content }] });
  await act(async () => input.dispatchEvent(new Event("change", { bubbles: true })));
};
const dialogButton = (label: string) =>
  [...document.querySelectorAll("[role=dialog] button")].find((b) => b.textContent === label)!;

test("a copy of the progress is restored only once confirmed", async () => {
  saveDeck("srs2-notes", { Do: { box: 3, due: 1, reps: 3, lapses: 0 } });
  localStorage.setItem("hautbois-level", '"1C2"');
  const copy = exportBackup();
  saveDeck("srs2-notes", {});
  saveDeck("srs2-keys", { x: { box: 1, due: 1, reps: 1, lapses: 0 } });
  localStorage.setItem("another-site", "kept");
  const restored = vi.fn();
  show(<Backup onRestored={restored} />);

  await chooseFile(copy);
  click(dialogButton("Annuler"));
  expect(localStorage.getItem("srs2-notes")).toBe("{}");

  await chooseFile(copy);
  click(dialogButton("Remplacer"));
  expect(restored).toHaveBeenCalledOnce();
  expect(JSON.parse(localStorage.getItem("srs2-notes")!).Do.box).toBe(3);
  expect(localStorage.getItem("hautbois-level")).toBe('"1C2"');
  expect(localStorage.getItem("srs2-keys")).toBeNull();
  expect(localStorage.getItem("another-site")).toBe("kept");
});

test("a file that is not a copy is refused under the button", async () => {
  show(<Backup onRestored={noop} />);
  for (const text of [
    "", "null", "[]", "{}", '{"app":"musicaa","data":{}}',
    '{"app":"musicaa","data":{"another-site":"x"}}', '{"app":"musicaa","data":{"srs2-notes":3}}',
  ]) {
    await chooseFile(text);
    expect(host.querySelector("[role=alert]")?.textContent, text).toContain("n'est pas une copie");
    expect(document.querySelector("[role=dialog]")).toBeNull();
  }
});

test("a copy too big for the device changes nothing", () => {
  localStorage.setItem("srs2-notes", "old");
  const setItem = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key, value) {
    if (value === "big") throw new Error("quota");
    setItem.call(this, key, value);
  });
  expect(restoreBackup({ "srs2-keys": "new", "srs2-melody": "big" })).toBe(false);
  expect({ ...localStorage }).toEqual({ "srs2-notes": "old" });
});

const fakeAudio = (extra: object = {}) =>
  class {
    state = "running";
    currentTime = 0;
    destination = {};
    constructor() {
      Object.defineProperties(this, Object.getOwnPropertyDescriptors(extra));
    }
    createOscillator = () => ({ frequency: {}, connect: () => ({ connect() {} }), start() {}, stop() {} });
    createGain = () => ({ context: this, connect() {}, gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime() {} } });
  };

test("rhythm: the first attempt allows for the delay of the headphones", () => {
  vi.useFakeTimers();
  vi.stubGlobal("AudioContext", fakeAudio());
  // Unknown until the sound has started.
  let playing = false;
  vi.spyOn(synth, "playClick").mockImplementation(() => void (playing = true));
  vi.spyOn(synth, "outputLatencyMs").mockImplementation(() => (playing ? 300 : 0));
  const result = vi.fn();
  const pattern = {
    cells: [0, 1, 2, 3].map((beat) => ({ cell: CELLS_BY_ID.quarter, beat })),
    onsets: [0, 1, 2, 3],
    beats: 4,
    ternary: false,
  };
  show(<RhythmTap pattern={pattern} bpm={60} onResult={result} />);
  click(button("Démarrer"));
  act(() => vi.advanceTimersByTime(4300));
  for (let i = 0; i < 4; i++)
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "Space" }));
      vi.advanceTimersByTime(1000);
    });
  act(() => vi.advanceTimersByTime(1000));
  expect(result).toHaveBeenCalledOnce();
  expect(result.mock.lastCall![0]).toMatchObject({ hits: 4, meanErrorMs: 0 });
});

test("rhythm: the tap zone also works by a plain click, and counts a touch once", () => {
  vi.useFakeTimers();
  vi.stubGlobal("AudioContext", fakeAudio());
  vi.spyOn(synth, "playClick").mockImplementation(() => {});
  const result = vi.fn();
  const pattern = {
    cells: [0, 1].map((beat) => ({ cell: CELLS_BY_ID.quarter, beat })),
    onsets: [0, 1],
    beats: 2,
    ternary: false,
  };
  show(<RhythmTap pattern={pattern} bpm={60} onResult={result} />);
  click(button("Démarrer"));
  act(() => vi.advanceTimersByTime(2000));
  const zone = button("TAP");
  expect(document.activeElement).toBe(zone);
  click(zone);
  act(() => vi.advanceTimersByTime(1000));
  act(() => zone.dispatchEvent(new Event("pointerdown", { bubbles: true })));
  click(zone);
  act(() => vi.advanceTimersByTime(3000));
  expect(result.mock.lastCall![0]).toMatchObject({ hits: 2, extra: 0 });
});

test.each(Object.values(INSTRUMENTS))("fingering guide: every note of $id can be reached", (instrument) => {
  show(<FingeringHelper instrument={instrument} />);
  const shown = new Set<string>();
  const see = () => shown.add(host.querySelector("h3")!.textContent!);
  see();
  for (let i = 0; i < host.querySelectorAll("svg [role=button]").length; i++) {
    for (const sign of ["♭", "♯"]) {
      click(host.querySelectorAll("svg [role=button]")[i]);
      see();
      if (button(sign).disabled) continue;
      click(button(sign));
      see();
      const altered = host.querySelector("h3")!.textContent!.includes(sign === "♯" ? "#" : "♭");
      expect(button(sign).getAttribute("aria-pressed")).toBe(String(altered));
    }
  }
  expect(instrument.notes.filter((note) => !shown.has(note))).toEqual([]);
});

test("score flashcards: the notes are there at once, and a mistake is named in words", () => {
  const html = renderToString(
    <ThemeProvider>
      <TooltipProvider>
        <ScoreFlashcards instrument={INSTRUMENTS.oboe} />
      </TooltipProvider>
    </ThemeProvider>,
  );
  expect(html).not.toContain("Exercice terminé");
  show(<ScoreFlashcards instrument={INSTRUMENTS.oboe} />);
  const status = () => host.querySelector("[role=status]")!.textContent;
  expect(status()).toBe("");
  const first = status();
  for (let i = 0; i < 9; i++) click(button("Do"));
  expect(status()).not.toBe(first);
  expect(status()).toMatch(/^(Correct : Do|Raté : c'était (Ré|Mi|Fa|Sol|La|Si))$/);
});

test("score flashcards: the microphone switched off and on at once keeps listening", () => {
  show(<ScoreFlashcards instrument={INSTRUMENTS.oboe} />);
  const mic = () => host.querySelector(".lucide-mic, .lucide-mic-off")!.closest("button")!;
  click(mic());
  const { last } = FakeRecognition;
  click(mic());
  last.start.mockImplementationOnce(() => {
    throw new DOMException("already started", "InvalidStateError");
  });
  click(mic());
  expect(host.textContent).not.toContain("Impossible de démarrer");
  expect(mic().ariaLabel ?? mic().getAttribute("aria-label")).toBe("Arrêter la dictée");
  last.start.mockClear();
  act(() => last.onend());
  expect(last.start).toHaveBeenCalledOnce();
});

test("the theme is saved only once chosen", () => {
  show(<ThemeToggle />);
  expect(localStorage.getItem("hautbois-theme")).toBeNull();
  click(host.querySelector("button")!);
  expect(localStorage.getItem("hautbois-theme")).toBe("dark");
  expect(document.documentElement.classList.contains("dark")).toBe(true);
  click(host.querySelector("button")!);
  expect(localStorage.getItem("hautbois-theme")).toBe("light");
});

test("scales: the guitar sounds an octave below what is written", () => {
  vi.stubGlobal("AudioContext", fakeAudio());
  const play = vi.spyOn(synth, "playSequence").mockImplementation(() => {});
  show(<Scales instrument={INSTRUMENTS.guitar} />);
  click(button("Écouter la gamme"));
  expect(play.mock.lastCall![0][0]).toBeCloseTo(semitoneToFrequency(-12));
});

test("ear training: the next question keeps the keyboard on the screen", () => {
  vi.stubGlobal("AudioContext", fakeAudio());
  vi.spyOn(synth, "playInterval").mockImplementation(() => {});
  show(<EarTraining />);
  click(button("Octave"));
  click(button("Suivant"));
  expect(document.activeElement).toBe(button("Réécouter"));
});

test("app: opening a tool moves the focus to it", async () => {
  localStorage.setItem("hautbois-level", '"1C1"');
  window.location.hash = "tools";
  show(<App />);
  expect(document.activeElement).toBe(document.body);
  await act(async () => {
    window.location.hash = "scales";
    await new Promise((done) => setTimeout(done, 30));
  });
  expect(document.activeElement).toBe(host.querySelector("main"));
});

test("every fingering drawing has a name", () => {
  for (const { NoteChart, notes } of Object.values(INSTRUMENTS)) {
    show(<NoteChart note={notes[5]} />);
    expect(host.querySelector("svg[role=img]")?.getAttribute("aria-label")).toBeTruthy();
  }
});

test("a copy holds the settings of the free drills too", () => {
  localStorage.setItem("ear-enabled-intervals", '["3"]');
  localStorage.setItem("rhythm-enabled-cells", '["quarter"]');
  expect(readBackup(exportBackup())).toEqual({ ...localStorage });
});

test("rhythm: a held Enter key taps once, overlapping or lost touches count right", () => {
  vi.useFakeTimers();
  vi.stubGlobal("AudioContext", fakeAudio());
  vi.spyOn(synth, "playClick").mockImplementation(() => {});
  const result = vi.fn();
  const pattern = {
    cells: [0, 1, 2, 3].map((beat) => ({ cell: CELLS_BY_ID.quarter, beat })),
    onsets: [0, 1, 2, 3],
    beats: 4,
    ternary: false,
  };
  show(<RhythmTap pattern={pattern} bpm={60} onResult={result} />);
  click(button("Démarrer"));
  act(() => vi.advanceTimersByTime(4000));
  const zone = button("TAP");
  const send = (type: string) =>
    act(() => void zone.dispatchEvent(new Event(type, { bubbles: true })));
  // Enter: the browser clicks for each key down that is not cancelled.
  for (let i = 0; i < 5; i++) {
    const down = new KeyboardEvent("keydown", { key: "Enter", repeat: i > 0, bubbles: true, cancelable: true });
    act(() => void zone.dispatchEvent(down));
    if (!down.defaultPrevented) click(zone);
  }
  act(() => vi.advanceTimersByTime(1000));
  send("pointerdown");
  send("pointercancel"); // slid off: no click follows
  act(() => vi.advanceTimersByTime(1000));
  click(zone);
  act(() => vi.advanceTimersByTime(980));
  send("pointerdown"); // two fast touches, whose clicks come late
  act(() => vi.advanceTimersByTime(20));
  send("pointerdown");
  click(zone);
  click(zone);
  act(() => vi.advanceTimersByTime(2000));
  expect(result.mock.lastCall![0]).toMatchObject({ hits: 4, extra: 1 });
});

test("a copy without the settings of the free drills leaves them alone", () => {
  localStorage.setItem("ear-enabled-intervals", '["3"]');
  localStorage.setItem("srs2-keys", "{}");
  expect(restoreBackup({ "srs2-notes": "{}" })).toBe(true);
  expect({ ...localStorage }).toEqual({ "ear-enabled-intervals": '["3"]', "srs2-notes": "{}" });
});

test.each([
  [true, true, true],
  [true, false, false],
  [false, true, false],
])("dictation of notes and rhythm: rhythm %s and notes %s give %s", (rhythmRight, notesRight, passed) => {
  vi.stubGlobal("AudioContext", fakeAudio());
  vi.spyOn(synth, "playTones").mockImplementation(() => {});
  const built = vi.spyOn(questions, "buildQuestion");
  show(<Session {...sessionProps} level="2C1" skillId="2C1-rythmee" />);
  while (button("J'ai compris")) click(button("J'ai compris"));
  const { rhythm, sequence } = built.mock.results.slice(-1)[0].value as questions.Question;
  const bars = () => [...host.querySelectorAll("main .grid button")];
  expect(bars()).toHaveLength(4);
  expect(button("Valider")).toBeUndefined();
  const chosen = rhythm!.options.findIndex((o) => (o.id === rhythm!.answer) === rhythmRight);
  (bars()[chosen] as HTMLElement).focus();
  let announced: string | null = null;
  const title = host.querySelector("h1")!;
  title.addEventListener("focus", () => (announced = title.textContent));
  click(bars()[chosen]);
  expect(announced).toContain("Et les notes");
  expect(host.querySelector("[role=status]")!.textContent).toContain(rhythmRight ? "juste" : "raté");
  expect(document.activeElement?.tagName).toBe("H1");
  for (const note of sequence!.expected.slice(1))
    click(button(notesRight ? note : note === "Do" ? "Ré" : "Do"));
  click(button("Valider"));
  expect(host.querySelector("footer [role=status]")!.textContent).toBe(passed ? "Correct !" : "Raté");
  // The next dictation starts with its rhythm again.
  click(host.querySelector("footer button")!);
  expect(bars()).toHaveLength(4);
  expect(host.querySelector("h1")!.textContent).toContain("Quel est son rythme");
});

test("metronome: steady clicks, the first of each bar accented, changed on the way and stopped", async () => {
  vi.useFakeTimers();
  const clicks: { at: number; frequency: number }[] = [];
  const start = Date.now();
  const now = () => (Date.now() - start) / 1000;
  vi.stubGlobal("AudioContext", class {
    state = "running";
    destination = {};
    get currentTime() { return now(); }
    createOscillator = () => {
      const frequency = { value: 0 };
      return { frequency, connect: () => ({ connect() {} }), stop() {}, start: (at: number) => clicks.push({ at, frequency: frequency.value }) };
    };
    createGain = () => ({ context: this, connect() {}, disconnect() {}, gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime() {} } });
  });
  vi.resetModules(); // the audio context is made once per page
  const { Metronome } = await import("./metronome");
  localStorage.setItem("hautbois-metronome", '{"bpm":120,"beats":3}');
  show(<Metronome />);
  click(button("Démarrer"));
  act(() => vi.advanceTimersByTime(3000));
  expect(clicks.length).toBeGreaterThanOrEqual(6);
  clicks.slice(1).forEach((c, i) => expect(c.at - clicks[i].at).toBeCloseTo(0.5));
  expect(clicks.slice(0, 6).map((c) => c.frequency)).toEqual([1600, 1100, 1100, 1600, 1100, 1100]);
  for (let i = 0; i < 60; i++) click(button("Plus lent"));
  act(() => vi.advanceTimersByTime(4000));
  const [before, last] = clicks.slice(-2);
  expect(last.at - before.at).toBeCloseTo(1);
  click(button("Arrêter"));
  const { length } = clicks;
  act(() => vi.advanceTimersByTime(3000));
  expect(clicks).toHaveLength(length);
  expect(JSON.parse(localStorage.getItem("hautbois-metronome")!)).toEqual({ bpm: 60, beats: 3 });
});

test("metronome: goes on when the page is hidden, and after an interruption", async () => {
  vi.useFakeTimers();
  const clicks: number[] = [];
  let hidden = false;
  vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
  const setHidden = (value: boolean) =>
    act(() => {
      hidden = value;
      document.dispatchEvent(new Event("visibilitychange"));
    });
  const release = vi.fn();
  const request = vi.fn(async () => ({ release }));
  vi.stubGlobal("navigator", { language: "fr", wakeLock: { request } });
  const start = Date.now();
  let frozen: number | null = null; // the audio clock, when interrupted
  let lost = 0;
  const now = () => frozen ?? (Date.now() - start) / 1000 - lost;
  vi.stubGlobal("AudioContext", class {
    destination = {};
    get state() { return frozen === null ? "running" : "interrupted"; }
    get currentTime() { return now(); }
    resume = async () => {
      if (hidden || frozen === null) return;
      lost = (Date.now() - start) / 1000 - frozen;
      frozen = null;
    };
    createOscillator = () => ({ frequency: {}, connect: () => ({ connect() {} }), stop() {}, start: (at: number) => clicks.push(at) });
    createGain = () => ({ context: this, connect() {}, disconnect() {}, gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime() {} } });
  });
  vi.resetModules();
  const { Metronome } = await import("./metronome");
  localStorage.setItem("hautbois-metronome", '{"bpm":120,"beats":4}');
  show(<Metronome />);
  click(button("Démarrer"));
  act(() => vi.advanceTimersByTime(1000));
  const scheduled = clicks.length;
  setHidden(true);
  // Enough at once to wait for the next timer, up to a second later.
  expect(clicks.length).toBeGreaterThanOrEqual(scheduled + 2);
  frozen = now();
  act(() => vi.advanceTimersByTime(5000));
  const { length } = clicks;
  setHidden(false);
  await act(async () => vi.advanceTimersByTime(4000));
  expect(clicks.length).toBeGreaterThanOrEqual(length + 4);
  clicks.slice(1).forEach((at, i) => expect(at - clicks[i]).toBeCloseTo(0.5));
  expect(request).toHaveBeenCalledTimes(2);
  await act(async () => click(button("Arrêter")));
  expect(release).toHaveBeenCalledOnce();
});

test("customize: choices are searched without accents, and one always stays on", () => {
  localStorage.setItem("rhythm-enabled-cells", '["quarter","rest"]');
  show(<RhythmTrainer />);
  const field = host.querySelector<HTMLInputElement>("input[type=search]")!;
  const boxes = () => [...host.querySelectorAll<HTMLInputElement>("input[type=checkbox]")];
  const names = () => boxes().map((box) => box.parentElement!.textContent);
  const search = (text: string) =>
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, text);
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
  const saved = () => JSON.parse(localStorage.getItem("rhythm-enabled-cells")!);
  expect(boxes()).toHaveLength(41);
  search("LIEES noires");
  expect(names()).toEqual([
    "Deux noires liées",
    "Noire liée à deux croches",
    "Noire pointée liée à trois croches",
  ]);
  click(boxes()[0]);
  search("noires");
  expect(names()).toContain("Noire");
  expect(saved()).toEqual(["quarter", "rest", "tiedQuarters"]);
  search("6/8 pointe");
  expect(names()).toContain("Soupir pointé");
  expect(names()).not.toContain("Blanche");
  search("doubles");
  expect(names()).toContain("Six doubles-croches");
  expect(names()).not.toContain("Deux croches");
  search("silences");
  expect(names()).toContain("Demi-pause");
  search("xyz");
  expect(boxes()).toHaveLength(0);
  expect(host.textContent).toContain("Aucun résultat");
  search("");
  for (const box of boxes().filter((b) => b.checked)) click(box);
  expect(saved()).toHaveLength(1);
  expect(boxes().filter((b) => b.checked)).toHaveLength(1);
});

test("customize: every interval is offered once", () => {
  show(<EarTraining />);
  expect(host.querySelectorAll("input[type=checkbox]")).toHaveLength(12);
  expect(host.textContent).toContain("12 sur 12");
});

test("customize: spaces can be typed in the search while a rhythm runs", () => {
  vi.useFakeTimers();
  vi.stubGlobal("AudioContext", fakeAudio());
  vi.spyOn(synth, "playClick").mockImplementation(() => {});
  show(<RhythmTrainer />);
  click(button("Démarrer"));
  act(() => vi.advanceTimersByTime(500));
  const space = () => new KeyboardEvent("keydown", { code: "Space", bubbles: true, cancelable: true });
  const typed = space();
  act(() => host.querySelector("input[type=search]")!.dispatchEvent(typed));
  expect(typed.defaultPrevented).toBe(false);
  const tapped = space();
  act(() => document.body.dispatchEvent(tapped));
  expect(tapped.defaultPrevented).toBe(true);
});

test("level test: right and wrong answers leave the cards and the history alone", () => {
  vi.stubGlobal("AudioContext", fakeAudio());
  localStorage.setItem("hautbois-level", '"1C1"');
  window.location.hash = "session/test-ear";
  vi.spyOn(synth, "playSequence").mockImplementation(() => {});
  vi.spyOn(synth, "playTones").mockImplementation(() => {});
  const now = vi.spyOn(performance, "now").mockReturnValue(0);
  show(<App />);
  const keys = Object.keys(localStorage);
  let asked = 0;
  // A second tap on "Suivant" lands on this button.
  click(button("Je ne sais pas"));
  expect(host.querySelector("footer [role=status]")).toBeNull();
  let clock = 0;
  now.mockImplementation(() => (clock += 1000));
  while (button("Je ne sais pas") && asked < 20) {
    expect(host.querySelector("header")!.textContent).toContain("Oreille");
    click(button("Je ne sais pas"));
    expect(host.querySelector("footer [role=status]")!.textContent).toBe("Raté");
    expect(button("Votre réponse")).toBeUndefined();
    click(button("Suivant"));
    asked += 1;
  }
  expect(asked).toBe(2); // the first year is not known: nothing more to ask
  expect(host.textContent).toContain("Test terminé");
  expect(loadHistory()).toEqual([]);
  expect(Object.keys(localStorage).sort()).toEqual([...keys, "hautbois-placement"].sort());
  window.location.hash = "";
});

test("level test: skipping any kind of question shows its answer", () => {
  vi.stubGlobal("AudioContext", fakeAudio());
  vi.spyOn(synth, "playSequence").mockImplementation(() => {});
  vi.spyOn(synth, "playTones").mockImplementation(() => {});
  const built = vi.spyOn(questions, "buildQuestion");
  const kinds = new Set<string>();
  tapSlowly();
  for (let i = 0; i < 1000 && kinds.size < 6; i++) {
    localStorage.clear();
    act(() => root.unmount());
    root = createRoot(host);
    show(<Session {...sessionProps} level="2C4" test={(["reading", "rhythm", "ear"] as const)[i % 3]} />);
    const q = built.mock.results.slice(-1)[0].value as questions.Question;
    kinds.add(q.rhythm ? "full" : q.kind === "notes" && q.solution ? "dictation" : q.kind);
    click(button("Je ne sais pas"));
    if (q.sequence) {
      expect(host.textContent).toContain(q.answerLabel);
      expect(button("Valider")).toBeUndefined();
    }
    expect(host.querySelectorAll("main .grid button:not(:disabled)")).toHaveLength(0);
    expect(button("Suivant")).toBeDefined();
  }
  expect([...kinds].sort()).toEqual(["choice", "dictation", "full", "notes", "spot", "tap"]);
});

test("level test: skipping the notes shows the chosen rhythm once", () => {
  vi.stubGlobal("AudioContext", fakeAudio());
  vi.spyOn(synth, "playSequence").mockImplementation(() => {});
  vi.spyOn(synth, "playTones").mockImplementation(() => {});
  tapSlowly();
  const built = vi.spyOn(questions, "buildQuestion");
  for (let i = 0; i < 300; i++) {
    localStorage.clear();
    act(() => root.unmount());
    root = createRoot(host);
    show(<Session {...sessionProps} level="2C4" test="ear" />);
    if ((built.mock.results.slice(-1)[0].value as questions.Question).rhythm) break;
  }
  click(host.querySelector("main .grid button")!);
  const drawings = () => host.querySelectorAll("main svg:not(.lucide)").length;
  const before = drawings();
  click(button("Je ne sais pas"));
  expect(drawings()).toBe(before);
});

test("level test: nothing left to work on once all is mastered", () => {
  localStorage.setItem("hautbois-level", '"1C4"');
  const done = { year: 8, missed: [] };
  localStorage.setItem("hautbois-placement", JSON.stringify({ reading: done, keys: done, vocabulary: done }));
  window.location.hash = "placement";
  show(<App />);
  expect(host.textContent).toContain("Cycle 2 terminé");
  expect(host.textContent).not.toContain("l'année à travailler");
  window.location.hash = "";
});

test("level test: results, advice, and one year for the whole app", () => {
  vi.stubGlobal("AudioContext", fakeAudio());
  localStorage.setItem("hautbois-level", '"1C4"');
  localStorage.setItem(
    "hautbois-placement",
    JSON.stringify({
      reading: { year: 4, missed: [] },
      keys: { year: 2, missed: ["1C3-armure"] },
      vocabulary: { year: 2, missed: [] },
    }),
  );
  window.location.hash = "placement";
  show(<App />);
  expect(host.textContent).toContain("Niveau estiméCycle 1, 3e année");
  expect(button("Reprendre le test")).toBeDefined();
  const advice = () => [...host.querySelectorAll("section")][1];
  expect(advice().textContent).toContain("Tonalités");
  expect(advice().textContent).not.toContain("Lecture");
  click(button("Choisir l'année estimée : Cycle 1, 3e année"));
  expect(JSON.parse(localStorage.getItem("hautbois-level")!)).toBe("1C3");
  expect(advice().textContent).toContain("Aucune matière testée n'est en retard");
  window.location.hash = "";
});

test("level test: offered at the first launch", () => {
  window.location.hash = "";
  show(<App />);
  click([...host.querySelectorAll("label")].find((l) => l.textContent === "Cycle 1, 3e année")!.querySelector("input")!);
  click(button("Trouver mon année avec le test"));
  expect(JSON.parse(localStorage.getItem("hautbois-level")!)).toBe("1C3");
  act(() => void window.dispatchEvent(new HashChangeEvent("hashchange")));
  expect(window.location.hash).toBe("#placement");
  expect(button("Commencer le test")).toBeDefined();
  window.location.hash = "";
});

test("a second tap on the reveal button does not grade the card", () => {
  const now = vi.spyOn(performance, "now").mockReturnValue(0);
  show(<Session {...sessionProps} test="instrument" />);
  const title = () => host.querySelector("main")!.textContent;
  now.mockReturnValue(1000);
  click(button("Révéler"));
  const card = title();
  click(button("Su"));
  click(button("Pas su"));
  expect(button("Su")).toBeDefined();
  expect(title()).toBe(card);
  now.mockReturnValue(2000);
  click(button("Su"));
  // The next card: its answer is not revealed by that tap's double either.
  click(button("Révéler"));
  expect(button("Révéler")).toBeDefined();
  now.mockReturnValue(3000);
  click(button("Révéler"));
  expect(button("Su")).toBeDefined();
});

test("level test: results the browser cannot save are shown, with a warning", () => {
  localStorage.setItem("hautbois-level", '"1C1"');
  tapSlowly();
  const refused = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("full", "QuotaExceededError");
  });
  window.location.hash = "session/test-vocabulary";
  show(<App />);
  for (let i = 0; button("Je ne sais pas") && i < 20; i++) {
    click(button("Je ne sais pas"));
    click(button("Suivant"));
  }
  click(button("Voir les résultats"));
  act(() => void window.dispatchEvent(new HashChangeEvent("hashchange")));
  expect(button("Refaire : Vocabulaire")).toBeDefined();
  expect(host.textContent).toContain("n'a pas pu enregistrer ces résultats : Vocabulaire.");
  expect(JSON.parse(exportBackup()).data["hautbois-placement"]).toContain("vocabulary");
  // Saved with the next result, once there is room.
  refused.mockRestore();
  // Another tab saved something meanwhile.
  const other = { reading: { year: 5, missed: [] } };
  localStorage.setItem("hautbois-placement", JSON.stringify(other));
  window.location.hash = "session/test-keys";
  act(() => void window.dispatchEvent(new HashChangeEvent("hashchange")));
  for (let i = 0; button("Je ne sais pas") && i < 20; i++) {
    click(button("Je ne sais pas"));
    click(button("Suivant"));
  }
  click(button("Voir les résultats"));
  act(() => void window.dispatchEvent(new HashChangeEvent("hashchange")));
  expect(host.textContent).not.toContain("n'a pas pu enregistrer");
  expect(Object.keys(JSON.parse(localStorage.getItem("hautbois-placement")!)).sort()).toEqual(["keys", "reading", "vocabulary"]);
  window.location.hash = "";
});

test("progress bars tell their value to screen readers", () => {
  show(<Session {...sessionProps} test="vocabulary" />);
  const bar = host.querySelector("[role=progressbar]")!;
  expect(bar.getAttribute("aria-valuenow")).toBe("0");
  expect(bar.getAttribute("aria-valuetext")).toBe("0%");
});

test("a second tap on 'understood' does not skip the next new card", () => {
  const now = vi.spyOn(performance, "now").mockReturnValue(0);
  show(<Session {...sessionProps} skillId="1C1-sol" />);
  now.mockReturnValue(1000);
  const counter = () => host.querySelector("header")!.textContent;
  click(button("J'ai compris"));
  const second = counter();
  expect(button("J'ai compris")).toBeDefined();
  click(button("J'ai compris"));
  expect(counter()).toBe(second);
});
