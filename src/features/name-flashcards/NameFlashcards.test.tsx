import { expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ThemeProvider } from "@/shared/theme/ThemeProvider";
import { INSTRUMENTS } from "@/shared/instruments";
import { NameFlashcards } from "./NameFlashcards";

const card = (note: string) =>
  renderToStaticMarkup(
    <ThemeProvider>
      <NameFlashcards instrument={{ ...INSTRUMENTS.flute, notes: [note] }} />
    </ThemeProvider>,
  );
const arrows = (html: string, direction: string) =>
  html.split(`lucide-arrow-${direction}-right`).length - 1;

it.each([
  ["Do Grave", "down", 1],
  ["Do Aigu", "up", 1],
  ["Do Suraigu", "up", 2],
  ["Do Contre-aigu", "up", 3],
])("shows %s as the note name and arrows", (note, direction, count) => {
  const html = card(note);
  expect(html).not.toContain(note);
  expect(arrows(html, direction)).toBe(count);
});
