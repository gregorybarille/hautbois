import { useState, useSyncExternalStore } from "react";
import { AppShell, View, isView } from "./shared/components";
import { useLocalStorage } from "./shared/hooks/useLocalStorage";
import {
  DEFAULT_INSTRUMENT,
  INSTRUMENTS,
  InstrumentId,
} from "./shared/instruments";
import { FAMILY_IDS, LEVEL_IDS, LevelId } from "./shared/curriculum/curriculum";
import { Today } from "./features/today";
import { Path } from "./features/path";
import { Tools } from "./features/tools";
import { Settings, Welcome } from "./features/settings";
import { Session } from "./features/session";
import { ScoreFlashcards } from "./features/score-flashcards";
import { NameFlashcards } from "./features/name-flashcards";
import { FingeringHelper } from "./features/fingering-helper";
import { Scales } from "./features/scales";
import { EarTraining } from "./features/ear-training";
import { RhythmTrainer } from "./features/rhythm";
import { Metronome } from "./features/metronome";
import { PlacementTest } from "./features/placement";

// The screen lives in the address (#path, #session/<skill>), so the phone's
// back button works.
const subscribe = (onChange: () => void) => {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
};
const readHash = () => window.location.hash.slice(1);
let sessionOpenedHere = false;
const open = (view: View, skillId?: string) => {
  sessionOpenedHere = view === "session";
  window.location.hash = skillId ? `${view}/${skillId}` : view;
};
// Go back where the session was opened from, so "back" never reopens it. A
// session opened from a link has nowhere to go back to.
const closeSession = (fallback: View) => {
  if (sessionOpenedHere) window.history.back();
  else window.location.replace(`#${fallback}`);
  sessionOpenedHere = false;
};

function App() {
  const [name, skillId] = useSyncExternalStore(subscribe, readHash).split("/");
  const view: View = isView(name) ? name : "today";

  const [instrumentId, setInstrumentId] = useLocalStorage<InstrumentId>(
    "hautbois-instrument",
    DEFAULT_INSTRUMENT,
  );
  // Empty until the first launch questions are answered.
  const [savedLevel, setLevel] = useLocalStorage<LevelId | "">("hautbois-level", "");
  const [sessionKey, setSessionKey] = useState(0);

  // Guard against stale/garbage localStorage values
  const instrument = INSTRUMENTS[instrumentId] ?? INSTRUMENTS[DEFAULT_INSTRUMENT];
  const level = LEVEL_IDS.find((id) => id === savedLevel);

  if (!level)
    return (
      <Welcome
        instrumentId={instrument.id}
        onInstrumentChange={setInstrumentId}
        onDone={setLevel}
        onTest={(chosen) => {
          setLevel(chosen);
          open("placement");
        }}
      />
    );

  // #session/test for the level test, #session/test-ear for one family of it.
  const test =
    skillId === "test" ? "all" : FAMILY_IDS.find((family) => skillId === `test-${family}`);

  if (view === "session")
    return (
      <Session
        key={sessionKey}
        instrument={instrument}
        level={level}
        skillId={skillId}
        test={test}
        onClose={() => closeSession(test ? "placement" : skillId ? "path" : "today")}
        onAgain={() => setSessionKey((key) => key + 1)}
      />
    );

  return (
    <AppShell view={view} onViewChange={open}>
      {view === "today" && (
        <Today
          instrument={instrument}
          level={level}
          onStart={() => open("session")}
          onTools={() => open("tools")}
          onLevelChange={setLevel}
        />
      )}
      {view === "path" && (
        <Path
          instrument={instrument}
          level={level}
          onLevelChange={setLevel}
          onPractise={(id) => open("session", id)}
        />
      )}
      {view === "tools" && <Tools onNavigate={open} />}
      {view === "settings" && (
        <Settings
          instrumentId={instrument.id}
          level={level}
          onInstrumentChange={setInstrumentId}
          onLevelChange={setLevel}
          onTest={() => open("placement")}
        />
      )}
      {view === "placement" && (
        <PlacementTest
          instrument={instrument}
          level={level}
          onLevelChange={setLevel}
          onTest={(family) => open("session", family ? `test-${family}` : "test")}
          onPractise={(id) => open("session", id)}
        />
      )}
      {view === "scoreFlashcards" && <ScoreFlashcards instrument={instrument} />}
      {view === "nameFlashcards" && (
        <NameFlashcards key={instrument.id} instrument={instrument} />
      )}
      {view === "fingeringHelper" && (
        <FingeringHelper key={instrument.id} instrument={instrument} />
      )}
      {view === "scales" && <Scales instrument={instrument} />}
      {view === "earTraining" && <EarTraining />}
      {view === "rhythm" && <RhythmTrainer />}
      {view === "metronome" && <Metronome />}
    </AppShell>
  );
}

export default App;
