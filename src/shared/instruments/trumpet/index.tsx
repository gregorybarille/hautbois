import { InstrumentConfig } from "../types";
import { ValveChart } from "../ValveChart";

// Trompette en Si♭, written pitch (F#3–C6). Value = pressed pistons, "" = à vide.
export const TRUMPET_FINGERINGS: Record<string, string> = {
  "Fa# Grave": "123",
  "Sol Grave": "13",
  "Sol# Grave": "23",
  "La Grave": "12",
  "Si♭ Grave": "1",
  "Si Grave": "2",
  Do: "",
  "Do#": "123",
  Ré: "13",
  "Mi♭": "23",
  Mi: "12",
  Fa: "1",
  "Fa#": "2",
  Sol: "",
  "Sol#": "23",
  La: "12",
  "Si♭": "1",
  Si: "2",
  "Do Aigu": "",
  "Do# Aigu": "12",
  "Ré Aigu": "1",
  "Mi♭ Aigu": "2",
  "Mi Aigu": "",
  "Fa Aigu": "1",
  "Fa# Aigu": "2",
  "Sol Aigu": "",
  "Sol# Aigu": "23",
  "La Aigu": "12",
  "Si♭ Aigu": "1",
  "Si Aigu": "2",
  "Do Suraigu": "",
};

export const trumpet: InstrumentConfig = {
  id: "trumpet",
  labelKey: "instruments.trumpet",
  notes: Object.keys(TRUMPET_FINGERINGS),
  layout: "tall",
  transpose: -2,
  NoteChart: ({ note, darkMode }) => (
    <ValveChart
      valves={["1", "2", "3"]}
      pressed={TRUMPET_FINGERINGS[note] ?? ""}
      darkMode={darkMode}
    />
  ),
};
