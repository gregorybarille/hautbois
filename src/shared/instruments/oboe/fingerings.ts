export type KeyState = "open" | "closed" | "half";

export interface OboeKeys {
  // Left Hand
  octave1: boolean; // Thumb
  octave2: boolean; // Side
  octave3: boolean; // Side
  l1: KeyState; // Index
  l2: boolean; // Middle
  l3: boolean; // Ring
  gSharp: boolean; // Ab (Pinky)
  leftEb: boolean; // Side
  fKey: boolean; // Right ring finger, between R2 and R3
  lowB: boolean; // Pinky
  lowBb: boolean; // Pinky

  // Right Hand
  r1: boolean; // Index
  r2: boolean; // Middle
  r3: boolean; // Ring
  banana: boolean; // C alternate
  c: boolean; // Pinky
  cSharp: boolean; // Db (Pinky)
  rightEb: boolean; // Pinky
}

export const DEFAULT_KEYS: OboeKeys = {
  octave1: false,
  octave2: false,
  octave3: false,
  l1: "open",
  l2: false,
  l3: false,
  gSharp: false,
  leftEb: false,
  fKey: false,
  lowB: false,
  lowBb: false,
  r1: false,
  r2: false,
  r3: false,
  banana: false,
  c: false,
  cSharp: false,
  rightEb: false,
};

const L123 = { l1: "closed", l2: true, l3: true } as const;
const HALF23 = { l1: "half", l2: true, l3: true } as const;
const R123 = { r1: true, r2: true, r3: true };

// Conservatoire system, Si♭ grave (B♭3) to Sol suraigu (G6): the basic
// fingerings of the Woodwind Fingering Guide (wfg.woodwind.org). Its basic
// chart stops at Fa suraigu; Fa# and Sol suraigu are its first-listed ones.
export const OBOE_FINGERINGS: Record<string, Partial<OboeKeys>> = {
  // Low B♭ also closes the B pad
  "Si♭ Grave": { ...L123, ...R123, lowBb: true, lowB: true, c: true },
  "Si Grave": { ...L123, ...R123, lowB: true, c: true },
  Do: { ...L123, ...R123, c: true },
  "Do#": { ...L123, ...R123, cSharp: true },
  Ré: { ...L123, ...R123 },
  "Mi♭": { ...L123, ...R123, rightEb: true },
  Mi: { ...L123, r1: true, r2: true },
  // Fa de clé; alternative « fourche » : r1 + r3 (+ Mi♭ sans clé de résonance)
  Fa: { ...L123, r1: true, r2: true, fKey: true },
  "Fa#": { ...L123, r1: true },
  Sol: { ...L123 },
  "Sol#": { ...L123, gSharp: true },
  La: { l1: "closed", l2: true },
  "Si♭": { l1: "closed", l2: true, r1: true },
  Si: { l1: "closed" },
  "Do Aigu": { l1: "closed", r1: true },

  // Half-hole notes
  "Do# Aigu": { ...HALF23, ...R123, cSharp: true },
  "Ré Aigu": { ...HALF23, ...R123 },
  "Mi♭ Aigu": { ...HALF23, ...R123, rightEb: true },

  // First octave key (thumb)
  "Mi Aigu": { octave1: true, ...L123, r1: true, r2: true },
  "Fa Aigu": { octave1: true, ...L123, r1: true, r2: true, fKey: true },
  "Fa# Aigu": { octave1: true, ...L123, r1: true },
  "Sol Aigu": { octave1: true, ...L123 },
  "Sol# Aigu": { octave1: true, ...L123, gSharp: true },

  // Second octave key (side)
  "La Aigu": { octave2: true, l1: "closed", l2: true },
  "Si♭ Aigu": { octave2: true, l1: "closed", l2: true, r1: true },
  "Si Aigu": { octave2: true, l1: "closed" },
  "Do Suraigu": { octave2: true, l1: "closed", r1: true },

  // Third register
  "Do# Suraigu": { l2: true, l3: true, r1: true, c: true },
  "Ré Suraigu": { ...HALF23, c: true },
  "Mi♭ Suraigu": { ...HALF23, lowB: true, r2: true, r3: true },
  "Mi Suraigu": {
    octave1: true,
    ...HALF23,
    gSharp: true,
    r2: true,
    r3: true,
    rightEb: true,
  },
  "Fa Suraigu": {
    octave1: true,
    l1: "half",
    l2: true,
    gSharp: true,
    r2: true,
    r3: true,
    rightEb: true,
  },
  "Fa# Suraigu": {
    octave1: true,
    l1: "closed",
    l2: true,
    r1: true,
    r2: true,
    fKey: true,
  },
  "Sol Suraigu": { octave1: true, l1: "closed", l3: true, r1: true },
};
