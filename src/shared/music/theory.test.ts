import { expect, test } from "vitest";
import { NOTE_BASES, noteSemitone, parseNote } from "./notes";
import { SCALE_ROOTS, SCALE_TYPES, generateScale } from "./theory";

const names = (root: string) => generateScale(root, "major").map((n) => n.name);

test("spells a major scale by degree", () => {
  expect(names("Fa#")).toEqual(["Fa#", "Sol#", "La#", "Si", "Do# Aigu", "Ré# Aigu", "Mi# Aigu", "Fa# Aigu"]);
});

test("keeps the degree spelling in the grave register", () => {
  expect(names("Fa# Grave")).toEqual(["Fa# Grave", "Sol# Grave", "La# Grave", "Si Grave", "Do#", "Ré#", "Mi#", "Fa#"]);
});

test("every degree gets its own letter and names the right pitch", () => {
  for (const { id, degrees } of SCALE_TYPES) {
    if (!degrees) continue;
    for (const root of SCALE_ROOTS) {
      for (const suffix of ["", " Grave"]) {
        const scale = generateScale(root + suffix, id);
        const letters = scale.map((n) => NOTE_BASES.indexOf(parseNote(n.name)!.base));
        expect(letters, `${root} ${id}`).toEqual(degrees.map((d) => (letters[0] + d) % 7));
        expect(scale.map((n) => noteSemitone(n.name))).toEqual(scale.map((n) => n.semitone));
      }
    }
  }
});

test("Sol# is La♭ in major and keeps its double sharp in minor", () => {
  expect(names("Sol#")).toEqual(["La♭", "Si♭", "Do Aigu", "Ré♭ Aigu", "Mi♭ Aigu", "Fa Aigu", "Sol Aigu", "La♭ Aigu"]);
  expect(generateScale("Sol#", "minor_harmonic").map((n) => n.name)[6]).toBe("Fa## Aigu");
});
