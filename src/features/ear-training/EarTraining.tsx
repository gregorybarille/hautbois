import { useState } from "react";
import { useTranslation } from "react-i18next";
import { RotateCcw, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { ChoiceGrid, FeedbackRow } from "@/shared/components/quiz";
import { cn } from "@/lib/utils";
import {
  INTERVALS,
  INTERVAL_IDS,
  randomIntervalRoot,
} from "@/shared/music/theory";
import { isAudioSupported, playInterval } from "@/shared/audio/synth";
import { pickWeighted, review } from "@/shared/srs/scheduler";
import { DECK } from "@/shared/srs/decks";
import { useRound } from "@/shared/progress/useRound";
import { useLocalStorage } from "@/shared/hooks/useLocalStorage";

interface Question {
  semitones: number; // interval size
  root: number; // root semitone
}

interface Answer {
  chosen: number; // chosen interval size
  correct: boolean;
}

const playQuestion = (q: Question) => playInterval(q.root, q.semitones);

export const EarTraining = () => {
  const { t } = useTranslation();
  const audioOk = isAudioSupported();

  // Which interval types are in play; persisted so a chosen subset (e.g.
  // just seconds/thirds for a beginner) sticks across visits.
  const [enabledIds, setEnabledIds] = useLocalStorage<string[]>(
    "ear-enabled-intervals",
    INTERVAL_IDS,
  );
  const activeIds = enabledIds.length > 0 ? enabledIds : INTERVAL_IDS;
  const activeIntervals = INTERVALS.filter((i) =>
    activeIds.includes(String(i.semitones)),
  );

  const makeQuestion = (ids: string[]): Question => ({
    semitones: Number(pickWeighted(DECK.intervals, ids)),
    root: randomIntervalRoot(),
  });

  // The first question isn't auto-played (audio needs a user gesture).
  const [question, setQuestion] = useState<Question>(() => makeQuestion(activeIds));
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [score, setScore] = useState({ correct: 0, incorrect: 0 });
  // Log history in rounds of 10 answered questions.
  const round = useRound("ear");

  const nextQuestion = (ids: string[] = activeIds) => {
    const q = makeQuestion(ids);
    setQuestion(q);
    setAnswer(null);
    playQuestion(q);
  };

  const toggleInterval = (id: string) => {
    const has = activeIds.includes(id);
    if (has && activeIds.length === 1) return; // keep at least one enabled
    const next = has ? activeIds.filter((x) => x !== id) : [...activeIds, id];
    setEnabledIds(next);
    // The current question's answer button just disappeared.
    if (!answer && has && id === String(question.semitones)) nextQuestion(next);
  };

  const handleAnswer = (chosen: number) => {
    if (answer) return;
    const correct = chosen === question.semitones;
    setAnswer({ chosen, correct });
    setScore((prev) => ({
      correct: prev.correct + (correct ? 1 : 0),
      incorrect: prev.incorrect + (correct ? 0 : 1),
    }));
    review(DECK.intervals, String(question.semitones), correct);

    if (round.add(correct) >= 10) round.flush();
  };

  const choiceAnswer = answer
    ? { chosen: String(answer.chosen), correct: answer.correct }
    : null;

  return (
    <div className="mx-auto flex h-full w-full max-w-2xl flex-col gap-5">
      <div>
        <h2 className="text-2xl font-bold text-foreground">
          {t("menu.earTraining.title")}
        </h2>
        <p className="text-muted-foreground">{t("ear.instructions")}</p>
      </div>

      {/* Which interval types to practice */}
      <div className="flex flex-col gap-2">
        <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {t("ear.selectIntervals")}
        </span>
        <div className="flex flex-wrap gap-2">
          {INTERVALS.map((interval) => {
            const id = String(interval.semitones);
            const active = activeIds.includes(id);
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                onClick={() => toggleInterval(id)}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                  active
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border text-muted-foreground hover:bg-muted",
                )}
              >
                {t(interval.labelKey)}
              </button>
            );
          })}
        </div>
      </div>

      {!audioOk && (
        <Alert variant="destructive">
          <AlertTitle>{t("ear.noAudioTitle")}</AlertTitle>
          <AlertDescription>{t("ear.noAudio")}</AlertDescription>
        </Alert>
      )}

      <div className="flex items-center justify-between">
        <div className="flex gap-2">
          <Badge className="bg-green-600 text-white">✓ {score.correct}</Badge>
          <Badge variant="destructive">✗ {score.incorrect}</Badge>
        </div>
      </div>

      {/* Replay */}
      <div className="flex justify-center">
        <Button
          size="lg"
          onClick={() => playQuestion(question)}
          disabled={!audioOk}
          className="h-16 rounded-full px-8 text-lg"
        >
          <Volume2 className="size-6" />
          {t("ear.replay")}
        </Button>
      </div>

      {/* Interval choices */}
      <ChoiceGrid
        options={activeIntervals}
        getId={(interval) => String(interval.semitones)}
        getLabel={(interval) => t(interval.labelKey)}
        correctId={String(question.semitones)}
        answer={choiceAnswer}
        onAnswer={(id) => handleAnswer(Number(id))}
        className="grid-cols-2 sm:grid-cols-3"
      />

      {/* Feedback + next */}
      <FeedbackRow
        answer={choiceAnswer}
        onNext={() => nextQuestion()}
        t={t}
        idle={
          <Button variant="ghost" onClick={() => nextQuestion()} disabled={!audioOk}>
            <RotateCcw className="size-4" />
            {t("ear.skip")}
          </Button>
        }
      />
    </div>
  );
};
