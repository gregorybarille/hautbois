// Shared model for the app's French note-name convention:
// "Do", "Fa#", "Si♭", plus an optional register suffix (" Contre-grave",
// " Grave", " Aigu", " Suraigu", " Contre-aigu") giving the octave relative to the middle one (C4).
export type NoteBase = "Do" | "Ré" | "Mi" | "Fa" | "Sol" | "La" | "Si";
export type Register = "contre-grave" | "grave" | "middle" | "aigu" | "suraigu" | "contre-aigu";

// Octaves above the middle octave, and the name suffix, of each register.
const REGISTER_OCTAVES: Record<Register, number> = {
  "contre-grave": -2,
  grave: -1,
  middle: 0,
  aigu: 1,
  suraigu: 2,
  "contre-aigu": 3,
};
const REGISTER_SUFFIXES: Record<Register, string> = {
  "contre-grave": " Contre-grave",
  grave: " Grave",
  middle: "",
  aigu: " Aigu",
  suraigu: " Suraigu",
  "contre-aigu": " Contre-aigu",
};

export interface ParsedNote {
  base: NoteBase;
  accidental: -1 | 0 | 1 | 2; // ♭ / natural / # / ##
  register: Register;
}

// Treble-staff step of each base note in the middle octave.
// Step 0 = F5 (top line), +1 per half-space going down, so Do (C4) = 10.
const BASE_STEPS: Record<NoteBase, number> = {
  Do: 10,
  Ré: 9,
  Mi: 8,
  Fa: 7,
  Sol: 6,
  La: 5,
  Si: 4,
};

// Semitones above Do within one octave.
const BASE_SEMITONES: Record<NoteBase, number> = {
  Do: 0,
  Ré: 2,
  Mi: 4,
  Fa: 5,
  Sol: 7,
  La: 9,
  Si: 11,
};

export const NOTE_BASES = Object.keys(BASE_STEPS) as NoteBase[];

// Registers offered in the exercises' pickers; the others only exist in the
// fingering charts and in the bass clef.
export const REGISTERS: Register[] = ["grave", "middle", "aigu"];

// Apply a register to a plain (or already-accidental'd) note name, e.g.
// withRegister("Fa#", "aigu") -> "Fa# Aigu". "middle" is the unsuffixed form.
export function withRegister(name: string, register: Register): string {
  return name + REGISTER_SUFFIXES[register];
}

// Natural notes from one semitone to another (C4 = 0), low to high.
export const naturalsBetween = (low: number, high: number): string[] =>
  (Object.keys(REGISTER_SUFFIXES) as Register[])
    .flatMap((register) => NOTE_BASES.map((base) => withRegister(base, register)))
    .filter((name) => {
      const semitone = noteSemitone(name)!;
      return semitone >= low && semitone <= high;
    });

// The 12 pitch classes in ascending order, using the app's spelling
// convention (sharps for Do/Fa/Sol, flats for Mi/Si).
export const CHROMATIC_NOTES = [
  "Do",
  "Do#",
  "Ré",
  "Mi♭",
  "Mi",
  "Fa",
  "Fa#",
  "Sol",
  "Sol#",
  "La",
  "Si♭",
  "Si",
];

export function parseNote(name: string): ParsedNote | null {
  let rest = name;
  let register: Register = "middle";
  for (const [reg, suffix] of Object.entries(REGISTER_SUFFIXES)) {
    if (suffix && rest.endsWith(suffix)) {
      register = reg as Register;
      rest = rest.slice(0, -suffix.length);
      break;
    }
  }

  let accidental: ParsedNote["accidental"] = 0;
  if (rest.endsWith("♮")) {
    rest = rest.slice(0, -1); // cancels an alteration of the key
  } else if (rest.endsWith("♭")) {
    accidental = -1;
    rest = rest.slice(0, -1);
  } else if (rest.endsWith("##")) {
    accidental = 2;
    rest = rest.slice(0, -2);
  } else if (rest.endsWith("#")) {
    accidental = 1;
    rest = rest.slice(0, -1);
  }

  if (!(rest in BASE_STEPS)) return null;
  return { base: rest as NoteBase, accidental, register };
}

// The note as it sounds under a key signature ("Mi" with Mi♭ at the key: "Mi♭").
// A note with its own alteration ignores the key.
export function withSignature(note: string, signature: string[]): string {
  const base = parseNote(note)?.base;
  if (/[#♭♮]/.test(note)) return note;
  const altered = signature.find((name) => parseNote(name)!.base === base);
  return altered && base ? note.replace(base, altered) : note;
}

// Treble-staff step for a note name (see BASE_STEPS). Accidentals share the
// position of their natural. Returns null for unknown names.
export function noteStep(name: string): number | null {
  const parsed = parseNote(name);
  if (!parsed) return null;
  return BASE_STEPS[parsed.base] - 7 * REGISTER_OCTAVES[parsed.register];
}

// Semitone index relative to Do of the middle octave (C4 = 0).
// Returns null for unknown names.
export function noteSemitone(name: string): number | null {
  const parsed = parseNote(name);
  if (!parsed) return null;
  return (
    BASE_SEMITONES[parsed.base] +
    parsed.accidental +
    12 * REGISTER_OCTAVES[parsed.register]
  );
}
