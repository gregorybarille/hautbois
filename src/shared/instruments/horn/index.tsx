import { InstrumentConfig } from "../types";
import { ValveChart } from "../ValveChart";

// Cor double Fa/Si♭, written pitch in Fa, treble clef (C3–C6). The notes
// below, down to written F#2, are read in bass clef and are not charted.
// Value = pressed palettes, "T" = pouce (Si♭ side), "" = à vide.
// Usual convention: Fa side up to Sol, Si♭ side (pouce) from Sol# upward.
export const HORN_FINGERINGS: Record<string, string> = {
  "Do Grave": "",
  "Do# Grave": "123",
  "Ré Grave": "13",
  "Mi♭ Grave": "23",
  "Mi Grave": "12",
  "Fa Grave": "1",
  "Fa# Grave": "2",
  "Sol Grave": "",
  "Sol# Grave": "23",
  "La Grave": "12",
  "Si♭ Grave": "1",
  "Si Grave": "2",
  Do: "",
  "Do#": "12",
  Ré: "1",
  "Mi♭": "2",
  Mi: "",
  Fa: "1",
  "Fa#": "2",
  Sol: "",
  "Sol#": "T23",
  La: "T12",
  "Si♭": "T1",
  Si: "T2",
  "Do Aigu": "T",
  "Do# Aigu": "T23",
  "Ré Aigu": "T12",
  "Mi♭ Aigu": "T1",
  "Mi Aigu": "T2",
  "Fa Aigu": "T",
  "Fa# Aigu": "T2",
  "Sol Aigu": "T",
  "Sol# Aigu": "T23",
  "La Aigu": "T12",
  "Si♭ Aigu": "T1",
  "Si Aigu": "T2",
  "Do Suraigu": "T",
};

export const horn: InstrumentConfig = {
  id: "horn",
  labelKey: "instruments.horn",
  notes: Object.keys(HORN_FINGERINGS),
  layout: "tall",
  transpose: -7,
  NoteChart: ({ note, darkMode }) => (
    <ValveChart
      valves={["T", "1", "2", "3"]}
      pressed={HORN_FINGERINGS[note] ?? ""}
      darkMode={darkMode}
    />
  ),
};
