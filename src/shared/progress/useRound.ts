import { useCallback, useEffect, useRef } from "react";
import { ExerciseId, recordSession } from "./history";

const newRound = () => ({
  answered: 0,
  correct: 0,
  savedAnswers: 0,
  savedAt: undefined as number | undefined,
});

// Counts the answers given since the last logged session. `flush` logs them to
// history and starts over; leaving the screen flushes too, so an unfinished
// round still counts toward the streak and daily goal.
export function useRound(exercise: ExerciseId) {
  const round = useRef(newRound());

  const save = useCallback(() => {
    const { correct, answered, savedAnswers, savedAt } = round.current;
    if (answered === savedAnswers) return;
    round.current.savedAt = recordSession(exercise, correct, answered, savedAt);
    round.current.savedAnswers = answered;
  }, [exercise]);

  const flush = useCallback(() => {
    save();
    round.current = newRound();
  }, [save]);

  const add = useCallback((correct: boolean): number => {
    // A round resumed on another day is a new session: both days count.
    const { savedAt } = round.current;
    if (savedAt && new Date(savedAt).toDateString() !== new Date().toDateString())
      round.current = newRound();
    if (correct) round.current.correct += 1;
    return ++round.current.answered;
  }, []);

  useEffect(() => {
    // A closed tab never unmounts, and phones may kill a hidden one: save as
    // soon as it is hidden. The round goes on if the player comes back.
    const onHide = () => document.visibilityState === "hidden" && save();
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      flush();
    };
  }, [save, flush]);

  return { add, flush };
}
