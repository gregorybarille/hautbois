import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, Eye, Volume2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { MusicScore } from "@/shared/components/music/MusicScore";
import { RhythmNotation } from "@/shared/components/music/RhythmNotation";
import { ChoiceAnswer, ChoiceGrid, FeedbackRow } from "@/shared/components/quiz";
import { RhythmTap } from "@/features/rhythm";
import { NoteEntry } from "./NoteEntry";
import { useTheme } from "@/shared/theme/ThemeProvider";
import { isAudioSupported, stopSequence } from "@/shared/audio/synth";
import { getCard, loadDeck, review } from "@/shared/srs/scheduler";
import { useRound } from "@/shared/progress/useRound";
import { InstrumentConfig } from "@/shared/instruments";
import { RhythmPattern, TapScore, cellPassed } from "@/shared/music/rhythm";
import { FamilyId, LevelId, skillsFor } from "@/shared/curriculum/curriculum";
import { Staff, buildQuestion } from "@/shared/curriculum/question";
import { createPlacement } from "@/shared/curriculum/placement";
import { Plan, Step, planDay, planSkill, planSteps } from "@/shared/curriculum/session";

const FEW_CHOICES_BELOW_BOX = 2;
const MAX_RETRIES = 2;
const SKIPPED = "?"; // chosen by "I don't know" in the level test
const DOUBLE_TAP_MS = 500;

interface SessionProps {
  instrument: InstrumentConfig;
  level: LevelId;
  skillId?: string; // practise this skill only
  // The level test, of one family or of those left: nothing is reviewed.
  test?: FamilyId | "all";
  onClose: () => void;
  onAgain: () => void;
}

// Long tunes are drawn closer together, so that the last note shows on a phone.
const PHONE_STAFF_WIDTH = 290;
const spacingFor = ({ notes, signature = [] }: Staff) =>
  Math.min(
    notes.length > 2 ? 48 : 80,
    (PHONE_STAFF_WIDTH - 60 - 10 * signature.length) / Math.max(1, notes.length - 1),
  );

export const Session = ({
  instrument,
  level,
  skillId,
  test,
  onClose,
  onAgain,
}: SessionProps) => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const darkMode = theme === "dark";
  const audioOk = isAudioSupported();

  // Planned once: answers given on the way must not reshuffle the session.
  const [placement] = useState(
    () =>
      test &&
      createPlacement(
        skillsFor(instrument),
        instrument.id,
        test === "all" ? undefined : test,
        level,
        audioOk,
      ),
  );
  const [testProgress, setTestProgress] = useState(0);
  const [plan] = useState<Plan>(() => {
    if (placement) return { due: [], fresh: [] };
    const skills = skillsFor(instrument);
    const skill = skills.find((s) => s.id === skillId);
    if (skill) return skill.sound && !audioOk ? { due: [], fresh: [] } : planSkill(skill);
    return planDay(skills, level, audioOk);
  });
  const [steps, setSteps] = useState<Step[]>(() => placement?.first ?? planSteps(plan));
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState<ChoiceAnswer | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [rhythm, setRhythm] = useState<ChoiceAnswer | null>(null); // chosen before the notes
  const [score, setScore] = useState({ correct: 0, total: 0 });

  const step = steps[index] as Step | undefined;
  const question = useMemo(() => {
    if (!step) return null;
    const { box } = getCard(loadDeck(step.skill.deck), step.item);
    return buildQuestion(
      step.skill,
      step.item,
      instrument,
      t,
      !placement && box < FEW_CHOICES_BELOW_BOX,
      step.mode === "teach",
    );
  }, [step, instrument, t, placement]);

  const { add: addToRound, flush: flushRound } = useRound("review");
  const done = !step;
  useEffect(() => {
    if (done) flushRound();
  }, [done, flushRound]);

  // Play each new sound once; a note on the staff stays silent until asked, as
  // hearing it is not the exercise.
  const heading = useRef<HTMLHeadingElement>(null);
  // The button of the chosen rhythm goes away, and the title changes.
  useEffect(() => {
    if (rhythm) heading.current?.focus();
  }, [rhythm]);
  // A button may replace the one just tapped: a second tap must not press it.
  const shownAt = useRef(0);
  const isDoubleTap = () => performance.now() - shownAt.current <= DOUBLE_TAP_MS;
  useEffect(() => {
    shownAt.current = performance.now();
    heading.current?.focus();
    if (question?.play && (question.autoplay || step?.mode === "teach")) question.play();
    return stopSequence;
  }, [question, step]);

  const grade = useCallback(
    (chosen: string, correct: boolean) => {
      if (!step || answer) return;
      setAnswer({ chosen, correct });
      if (placement) {
        const { steps: more, progress } = placement.answer(step, correct);
        setSteps((all) => [...all, ...more]);
        setTestProgress(progress);
        return;
      }
      if (step.mode === "ask") {
        review(step.skill.deck, step.item, correct);
        addToRound(correct);
        setScore((s) => ({ correct: s.correct + Number(correct), total: s.total + 1 }));
      }
      if (correct) return;
      setSteps((all) => {
        const retries = all.filter(
          (s) => s.mode === "retry" && s.item === step.item && s.skill === step.skill,
        );
        return retries.length < MAX_RETRIES ? [...all, { ...step, mode: "retry" }] : all;
      });
    },
    [step, answer, addToRound, placement],
  );

  const gradeTap = useCallback(
    (result: TapScore) => {
      if (step && question?.pattern)
        grade("", cellPassed(question.pattern, step.item, result));
    },
    [grade, step, question],
  );

  const next = () => {
    setIndex((i) => i + 1);
    setAnswer(null);
    setRevealed(false);
    setRhythm(null);
  };

  const learnt = plan.fresh.map(({ skill, items }) => ({ skill, count: items.length }));

  if (!step || !question) {
    return (
      <div className="mx-auto flex h-dvh w-full max-w-md flex-col items-center justify-center gap-6 p-6 text-center">
        {steps.length === 0 ? (
          <h1 className="text-2xl font-bold">{t("session.nothing")}</h1>
        ) : (
          <>
            <h1 className="text-3xl font-bold">
              {t(placement ? "placement.finished" : "session.finished")}
            </h1>
            {!placement && (
              <p className="text-lg text-muted-foreground">{t("session.score", score)}</p>
            )}
            {learnt.length > 0 && (
              <div className="w-full rounded-2xl border border-border p-5 text-left">
                <p className="mb-2 font-semibold">{t("session.discovered")}</p>
                <ul className="flex flex-col gap-1 text-muted-foreground">
                  {learnt.map(({ skill, count }) => (
                    <li key={skill.id}>
                      {skill.title} ({count})
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
        <Button size="lg" className="h-13 w-full text-base" onClick={onClose}>
          {t(placement ? "placement.results" : "session.close")}
        </Button>
        {steps.length > 0 && !placement && (
          <Button variant="ghost" className="h-11" onClick={onAgain}>
            {t("session.again")}
          </Button>
        )}
      </div>
    );
  }

  const teaching = step.mode === "teach";
  const showAnswer = teaching || revealed;
  const skipped = answer?.chosen === SKIPPED;
  const choosingRhythm =
    question.rhythm && !teaching && !rhythm && !skipped ? question.rhythm : undefined;
  const staff = choosingRhythm
    ? undefined
    : ((answer || teaching) && question.solution) || question.staff;
  const bar = (pattern: RhythmPattern, highlight?: string) => (
    <RhythmNotation
      pattern={pattern}
      activeBeat={null}
      onsetStatus={() => null}
      darkMode={darkMode}
      highlight={highlight}
    />
  );
  const stavesToChoose = !teaching && question.options.some((o) => o.notes || o.pattern);
  const wrong = answer !== null && !answer.correct;

  return (
    <div data-tone={step.skill.family} className="flex h-dvh flex-col bg-background text-foreground">
      <header className="mx-auto flex w-full max-w-2xl items-center gap-3 p-3">
        <Button
          variant="ghost"
          size="icon-lg"
          className="size-11"
          onClick={onClose}
          aria-label={t("session.quit")}
        >
          <X className="size-6" />
        </Button>
        <Progress
          value={placement ? testProgress * 100 : (index / steps.length) * 100}
          className="h-2.5"
          aria-label={t("session.progress")}
        />
        <span className="shrink-0 rounded-full bg-tint px-3 py-1 text-sm font-semibold whitespace-nowrap text-tone tabular-nums">
          {placement ? t(`families.${step.skill.family}`) : `${index + 1}/${steps.length}`}
        </span>
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col gap-5 p-4">
          <div className="flex flex-wrap items-center gap-2">
            {teaching && <Badge className="bg-tone text-tint">{t("session.new")}</Badge>}
            {step.mode === "retry" && <Badge variant="outline">{t("session.retry")}</Badge>}
            <h1 ref={heading} tabIndex={-1} className="text-xl font-semibold outline-none">
              {(teaching ? step.skill.title : (choosingRhythm ?? question).prompt).replace(/ ([?:])/g, "\u00a0$1")}
            </h1>
          </div>

          {question.text && (
            <p className="py-4 text-center text-4xl font-bold">{question.text}</p>
          )}

          {staff && !stavesToChoose && (question.kind !== "reveal" || showAnswer) && (
            <MusicScore
              notes={staff.notes}
              clef={staff.clef}
              signature={staff.signature}
              noteSpacing={spacingFor(staff)}
              onNoteClick={
                question.kind === "spot" && !teaching && !answer
                  ? (_, i) => grade(String(i), String(i) === question.answer)
                  : undefined
              }
              noteColor={(_, i) => {
                if (question.kind !== "spot" || !(teaching || answer)) return undefined;
                if (String(i) === question.answer) return "#22c55e";
                return String(i) === answer?.chosen ? "#ef4444" : undefined;
              }}
              darkMode={darkMode}
            />
          )}

          {question.chart && showAnswer && (
            <div className="flex justify-center">
              <instrument.NoteChart note={question.chart} height={340} darkMode={darkMode} />
            </div>
          )}

          {question.pattern &&
            (teaching || (skipped && !rhythm && question.kind !== "choice") ? (
              <div className="rounded-2xl border border-border bg-card p-2 dark:bg-slate-900">
                {bar(question.pattern, step.item)}
              </div>
            ) : question.kind === "tap" && (
              <RhythmTap
                key={index}
                pattern={question.pattern}
                bpm={question.bpm!}
                onResult={gradeTap}
                onListen={() => question.play!()}
              />
            ))}

          {audioOk &&
            question.play &&
            (teaching || revealed || !["tap", "reveal"].includes(question.kind)) && (
            <Button
              variant={question.autoplay && !answer ? "default" : "outline"}
              className="h-12 self-center rounded-full px-6"
              onClick={() => question.play!()}
            >
              <Volume2 className="size-5" />
              {t("session.listen")}
            </Button>
          )}

          {(teaching || (skipped && question.sequence)) && question.kind !== "reveal" && (
            <p className="py-2 text-center text-3xl font-bold">{question.answerLabel}</p>
          )}

          {!teaching && question.kind === "choice" && (
            <ChoiceGrid
              options={question.options}
              getId={(option) => option.id}
              getLabel={(option) =>
                option.pattern ? (
                  bar(option.pattern)
                ) : option.notes && question.staff ? (
                  <MusicScore
                    notes={option.notes}
                    clef={question.staff.clef}
                    darkMode={darkMode}
                  />
                ) : (
                  option.label
                )
              }
              getName={stavesToChoose ? (option) => option.label : undefined}
              correctId={question.answer}
              answer={answer}
              onAnswer={(id) => grade(id, id === question.answer)}
              className={
                question.options.some((o) => o.label.length > 5)
                  ? "grid-cols-1 sm:grid-cols-2"
                  : "grid-cols-4"
              }
            />
          )}

          {choosingRhythm && (
            <ChoiceGrid
              options={choosingRhythm.options}
              getId={(option) => option.id}
              getLabel={(option) => bar(option.pattern!)}
              getName={(option) => option.label}
              correctId={choosingRhythm.answer}
              answer={null}
              onAnswer={(id) =>
                setRhythm({ chosen: id, correct: id === choosingRhythm.answer })
              }
              className="grid-cols-1 sm:grid-cols-2"
            />
          )}

          {rhythm && (
            <div>
              <p
                role="status"
                className={cn(
                  "text-center font-medium",
                  rhythm.correct
                    ? "text-green-700 dark:text-green-300"
                    : "text-red-700 dark:text-red-300",
                )}
              >
                {t(rhythm.correct ? "session.rhythmRight" : "session.rhythmWrong")}
              </p>
              {bar(question.pattern!)}
            </div>
          )}

          {!teaching && !choosingRhythm && !skipped && question.sequence && (
            <NoteEntry
              key={index}
              {...question.sequence}
              onDone={(correct) => grade("", correct && rhythm?.correct !== false)}
            />
          )}

          {question.result && (teaching || answer) && (
            <>
              <MusicScore
                notes={question.result.staff.notes}
                clef={question.result.staff.clef}
                signature={question.result.staff.signature}
                noteSpacing={spacingFor(question.result.staff)}
                darkMode={darkMode}
              />
              <Button
                variant="outline"
                className="h-11 self-center"
                onClick={question.result.play}
              >
                <Volume2 className="size-4" />
                {t("session.hearTransposed")}
              </Button>
            </>
          )}

          {wrong && question.kind === "spot" && (
            <p role="status" className="text-center font-medium">
              {question.answerLabel}
            </p>
          )}

          {answer && question.playWritten && (
            <Button
              variant="outline"
              className="h-11 self-center"
              onClick={question.playWritten}
            >
              <Volume2 className="size-4" />
              {t("session.hearWritten")}
            </Button>
          )}

          {wrong && !skipped && question.comparable && (
            <div className="flex flex-wrap justify-center gap-2">
              <Button
                variant="outline"
                className="h-11"
                onClick={() => question.play!(answer.chosen)}
              >
                <Volume2 className="size-4" />
                {t("session.hearYours")}
              </Button>
              <Button variant="outline" className="h-11" onClick={() => question.play!()}>
                <Volume2 className="size-4" />
                {t("session.hearRight")}
              </Button>
            </div>
          )}
        </div>
      </main>

      <footer className="mx-auto w-full max-w-2xl p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {teaching ? (
          <Button size="lg" className="h-13 w-full text-base" onClick={() => !isDoubleTap() && next()}>
            {t("session.understood")}
          </Button>
        ) : question.kind !== "reveal" ? (
          <FeedbackRow
            answer={answer}
            onNext={next}
            t={t}
            // A late tap on the space bar would press the button.
            focusNext={question.kind !== "tap" || skipped}
            idle={
              placement && (
                <Button
                  variant="outline"
                  className="h-11 text-base"
                  onClick={() => {
                    if (!isDoubleTap()) grade(SKIPPED, false);
                  }}
                >
                  {t("placement.dontKnow")}
                </Button>
              )
            }
          />
        ) : !revealed ? (
          <Button
            size="lg"
            className="h-13 w-full text-base"
            onClick={() => {
              if (isDoubleTap()) return;
              shownAt.current = performance.now();
              setRevealed(true);
            }}
          >
            <Eye className="size-5" />
            {t("review.reveal")}
          </Button>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <Button
              variant="outline"
              className="h-13 border-red-500/40 text-base text-red-600 dark:text-red-400"
              onClick={() => {
                if (isDoubleTap()) return;
                grade("", false);
                next();
              }}
            >
              <X className="size-5" />
              {t("review.dontKnow")}
            </Button>
            <Button
              className="h-13 bg-green-700 text-base text-white hover:bg-green-800"
              onClick={() => {
                if (isDoubleTap()) return;
                grade(step.item, true);
                next();
              }}
            >
              <Check className="size-5" />
              {t("review.know")}
            </Button>
          </div>
        )}
      </footer>
    </div>
  );
};
