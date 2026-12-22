// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";

afterEach(() => void vi.useRealTimers());
import { Deck, dueItems, review, saveDeck, selectPractice } from "./scheduler";

const card = (due: number, box = 1) => ({ box, due, reps: 1, lapses: 0 });

test("dueItems returns studied, overdue cards soonest first", () => {
  const now = Date.now();
  const deck: Deck = { a: card(now - 10), b: card(now - 1000), c: card(now + 60_000) };
  expect(dueItems(deck, ["a", "b", "c", "new"])).toEqual(["b", "a"]);
});

test("selectPractice fills the round without back-to-back repeats", () => {
  const round = selectPractice({}, ["Do", "Ré"], 10);
  expect(round).toHaveLength(10);
  round.slice(1).forEach((id, i) => expect(id).not.toBe(round[i]));
});

test("a correct answer only moves a card up once it is due", () => {
  localStorage.clear();
  const first = review("k", "Do", true).Do;
  expect(first.box).toBe(1);
  expect(review("k", "Do", true).Do).toEqual(first);

  saveDeck("k", { Do: { ...first, due: Date.now() - 1 } });
  expect(review("k", "Do", true).Do.box).toBe(2);
  expect(review("k", "Do", false).Do.box).toBe(0); // a mistake always counts
});

test("a card due tomorrow is due from the start of the day", () => {
  localStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 2, 28, 18) }); // the clocks change on the 29th
  saveDeck("k", { Do: card(0), Ré: card(0, 2) });
  review("k", "Do", true);
  review("k", "Ré", true);
  expect(dueItems("k", ["Do", "Ré"])).toEqual([]);
  vi.setSystemTime(new Date(2026, 2, 28, 23, 59));
  expect(dueItems("k", ["Do", "Ré"])).toEqual([]);
  vi.setSystemTime(new Date(2026, 2, 29, 7));
  expect(dueItems("k", ["Do", "Ré"])).toEqual(["Do"]);
  vi.setSystemTime(new Date(2026, 2, 30, 23));
  expect(dueItems("k", ["Do", "Ré"])).toEqual(["Do"]);
  vi.setSystemTime(new Date(2026, 2, 31, 7));
  expect(dueItems("k", ["Do", "Ré"])).toEqual(["Do", "Ré"]);
});

test("a card answered just before midnight is not due minutes later", () => {
  localStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 0, 5, 23, 56) });
  saveDeck("k", { Do: card(0) });
  review("k", "Do", true);
  vi.setSystemTime(new Date(2026, 0, 6, 0, 30));
  expect(dueItems("k", ["Do"])).toEqual([]);
  vi.setSystemTime(new Date(2026, 0, 6, 7));
  expect(dueItems("k", ["Do"])).toEqual(["Do"]);
});
