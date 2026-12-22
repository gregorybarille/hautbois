// @vitest-environment jsdom
import { act, createRef, ReactNode } from "react";
import { createRoot, Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import "@/shared/i18n/config";
import { Button } from "@/components/ui/button";
import { TooltipProvider } from "@/components/ui/tooltip";
import { INSTRUMENTS } from "@/shared/instruments";
import { loadHistory } from "@/shared/progress/history";
import { saveDeck } from "@/shared/srs/scheduler";
import * as synth from "@/shared/audio/synth";
import { ThemeProvider } from "@/shared/theme/ThemeProvider";
import { EarTraining } from "./ear-training";
import { FingeringHelper } from "./fingering-helper";
import { Home } from "./home";
import { NameFlashcards } from "./name-flashcards";
import { ProgressView } from "./progress";
import { Review } from "./review";
import { RhythmTrainer } from "./rhythm";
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
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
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
const staffScroller = () =>
  host.querySelector("svg:not(.lucide)")!.parentElement!;
const micButton = () => host.querySelector(".lucide-mic")!.closest("button")!;

test("score flashcards: the microphone stops when the round ends", () => {
  show(<ScoreFlashcards />);
  click(micButton());
  for (let i = 0; i < 10; i++) click(button("Do"));
  expect(host.textContent).toContain("Exercice terminé");
  expect(FakeRecognition.last.stop).toHaveBeenCalled();
  FakeRecognition.last.onend();
  expect(FakeRecognition.last.start).toHaveBeenCalledTimes(1);
});

test("score flashcards: silence keeps voice input on", () => {
  show(<ScoreFlashcards />);
  click(micButton());
  act(() => {
    FakeRecognition.last.onerror({ error: "no-speech" });
    FakeRecognition.last.onend();
  });
  expect(host.textContent).not.toContain("no-speech");
  expect(FakeRecognition.last.start).toHaveBeenCalledTimes(2);
});

test("score flashcards: an unfinished round is logged once on leaving", () => {
  show(<ScoreFlashcards />);
  click(button("Do"));
  click(button("Do"));
  show(null);
  expect(loadHistory()).toMatchObject([{ exercise: "score", total: 2 }]);
});

test("score flashcards: drawing new notes keeps the answers for one session", () => {
  show(<ScoreFlashcards />);
  click(button("Do"));
  click(button("Générer de nouvelles notes"));
  expect(loadHistory()).toEqual([]);
  show(null);
  expect(loadHistory()).toMatchObject([{ exercise: "score", total: 1 }]);
});

test("score flashcards: a finished round is logged once", () => {
  show(<ScoreFlashcards />);
  for (let i = 0; i < 10; i++) click(button("Do"));
  show(null);
  expect(loadHistory()).toMatchObject([{ exercise: "score", total: 10 }]);
});

test("score flashcards: the staff follows the theme and the current note", () => {
  localStorage.setItem("hautbois-theme", "dark");
  show(<ScoreFlashcards />);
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

test("review: an unfinished session is logged once on leaving", () => {
  show(<Review instrument={INSTRUMENTS.flute} onNavigate={() => {}} />);
  const reveal = button("Révéler");
  if (reveal) {
    click(reveal);
    click(button("Su"));
  } else {
    click(host.querySelector(".grid button")!);
  }
  show(null);
  expect(loadHistory()).toMatchObject([{ exercise: "review", total: 1 }]);
});

test("ear training: switching off the current interval draws a new one", () => {
  localStorage.setItem("ear-enabled-intervals", '["7"]');
  show(<EarTraining />);
  click(button("Octave"));
  click(button("Quinte juste"));
  // The only answer left must be the right one.
  click(host.querySelector(".grid button")!);
  expect(host.textContent).toContain("Correct !");
});

test("ear training: feedback stays when its interval is switched off", () => {
  localStorage.setItem("ear-enabled-intervals", '["7"]');
  show(<EarTraining />);
  click(button("Octave"));
  click([...host.querySelectorAll(".grid button")][0]);
  click(button("Quinte juste"));
  expect(host.textContent).toContain("Correct !");
});

test("progress: shows the round that was just left", () => {
  show(<ScoreFlashcards />);
  click(button("Do"));
  show(<ProgressView instrument={INSTRUMENTS.flute} onNavigate={() => {}} />);
  expect(host.textContent).toContain("1 sessions");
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

test("home: the daily review has a card", () => {
  const onNavigate = vi.fn();
  show(<Home onNavigate={onNavigate} />);
  const title = [...host.querySelectorAll("*")].find(
    (e) => e.childElementCount === 0 && e.textContent === "Révision du jour",
  )!;
  click(title);
  expect(onNavigate).toHaveBeenCalledWith("review");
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
  show(<ScoreFlashcards />);
  click(button("Do"));
  hide("hidden");
  expect(loadHistory()).toMatchObject([{ exercise: "score", total: 1 }]);
  hide("visible");
  click(button("Do"));
  show(null);
  expect(loadHistory()).toMatchObject([{ exercise: "score", total: 2 }]);
});

test("score flashcards: icon buttons have a name", () => {
  show(<ScoreFlashcards />);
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
    const props = { instrument: INSTRUMENTS.flute, onNavigate: () => {} };
    for (const screen of [
      <ProgressView {...props} />,
      <Review {...props} />,
      <ScoreFlashcards />,
      <EarTraining />,
      <RhythmTrainer />,
    ]) {
      show(screen);
      expect(host.querySelector("h2, p")).toBeTruthy();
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
  show(<ScoreFlashcards />);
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

test("review: an interval following a scale is not silenced", () => {
  const later = { box: 1, due: Date.now() + 1e9, reps: 1, lapses: 0 };
  const due = { ...later, due: 1 };
  const all = (ids: string[], card = later) =>
    Object.fromEntries(ids.map((id) => [id, card]));
  saveDeck("srs2-notes", all(["Do", "Ré", "Mi", "Fa", "Sol", "La", "Si"]));
  saveDeck("srs2-intervals", {
    ...all(Array.from({ length: 12 }, (_, i) => String(i + 1))),
    7: due,
  });
  saveDeck("srs2-scales", { "Do|major": due });
  // Interval root, then a first shuffle that swaps the two cards and a second
  // that keeps them: the scale comes first.
  vi.spyOn(Math, "random")
    .mockReturnValue(0.99)
    .mockReturnValueOnce(0.5)
    .mockReturnValueOnce(0);
  const calls: string[] = [];
  vi.spyOn(synth, "playInterval").mockImplementation(() => void calls.push("play"));
  vi.spyOn(synth, "stopSequence").mockImplementation(() => void calls.push("stop"));
  show(
    <Review
      instrument={{ ...INSTRUMENTS.flute, notes: [] }}
      onNavigate={() => {}}
    />,
  );
  click(button("Révéler"));
  calls.length = 0;
  click(button("Su"));
  expect(calls).toEqual(["stop", "play"]);
});
