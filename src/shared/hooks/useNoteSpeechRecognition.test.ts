import { expect, it } from "vitest";
import { findSpokenNote } from "./useNoteSpeechRecognition";

it.each([
  ["c'est sol", "Sol"],
  ["la note est si", "Si"],
  ["Ré", "Ré"],
  ["dos", "Do"],
  ["c'est la", "La"],
  ["sol là", "Sol"],
  ["do ré mi", "Do"],
  ["dodo", "Do"],
  ["bonjour", undefined],
])("hears %s as %s", (heard, note) => {
  expect(findSpokenNote(heard)).toBe(note);
});
