import { useState } from "react";
import { AppShell, View } from "./shared/components";
import { useLocalStorage } from "./shared/hooks/useLocalStorage";
import {
  DEFAULT_INSTRUMENT,
  INSTRUMENTS,
  InstrumentId,
} from "./shared/instruments";
import { Home } from "./features/home";
import { ScoreFlashcards } from "./features/score-flashcards";
import { NameFlashcards } from "./features/name-flashcards";
import { FingeringHelper } from "./features/fingering-helper";
import { Scales } from "./features/scales";
import { EarTraining } from "./features/ear-training";
import { RhythmTrainer } from "./features/rhythm";
import { ProgressView } from "./features/progress";
import { Review } from "./features/review";

function App() {
  const [view, setView] = useState<View>("home");
  const [instrumentId, setInstrumentId] = useLocalStorage<InstrumentId>(
    "hautbois-instrument",
    DEFAULT_INSTRUMENT,
  );
  // Guard against stale/garbage localStorage values
  const instrument = INSTRUMENTS[instrumentId] ?? INSTRUMENTS[DEFAULT_INSTRUMENT];

  return (
    <AppShell
      view={view}
      onViewChange={setView}
      instrumentId={instrument.id}
      onInstrumentChange={setInstrumentId}
    >
      {view === "home" && <Home onNavigate={setView} />}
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
      {view === "progress" && (
        <ProgressView instrument={instrument} onNavigate={setView} />
      )}
      {view === "review" && (
        <Review
          key={instrument.id}
          instrument={instrument}
          onNavigate={setView}
        />
      )}
    </AppShell>
  );
}

export default App;
