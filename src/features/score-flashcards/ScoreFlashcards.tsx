import { useState, useCallback, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { RefreshCw, Mic, MicOff, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { MusicScore } from "../../shared/components/music/MusicScore";
import { NOTE_BASES, REGISTERS, Register, noteSemitone, parseNote, withRegister } from "../../shared/music/notes";
import { semitoneToFrequency } from "../../shared/music/theory";
import { InstrumentConfig } from "../../shared/instruments";
import { isAudioSupported, playFrequency } from "../../shared/audio/synth";
import { useNoteSpeechRecognition } from "../../shared/hooks/useNoteSpeechRecognition";
import { review, selectPractice } from "../../shared/srs/scheduler";
import { DECK } from "../../shared/srs/decks";
import { useRound } from "../../shared/progress/useRound";
import { useTheme } from "@/shared/theme/ThemeProvider";

// Notes naturelles uniquement (Do, Ré, Mi, Fa, Sol, La, Si)
const NATURAL_NOTES: string[] = NOTE_BASES;

const STATUS_COLORS = {
  current: "#3b82f6",
  correct: "#22c55e",
  incorrect: "#ef4444",
};

interface NoteResult {
  note: string; // base name (Do..Si), used for grading
  pitch: string; // register-applied name (e.g. "Do Grave"), used for display, audio and SRS
  status: "pending" | "correct" | "incorrect";
}

// 10 notes, les moins maîtrisées d'abord
const drawNotes = (register: Register): NoteResult[] =>
  selectPractice(
    DECK.notes,
    NATURAL_NOTES.map((note) => withRegister(note, register)),
    10,
  ).map((pitch) => ({ note: parseNote(pitch)!.base, pitch, status: "pending" }));

interface ScoreFlashcardsProps {
  instrument: InstrumentConfig;
}

export const ScoreFlashcards = ({ instrument }: ScoreFlashcardsProps) => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const audioOk = isAudioSupported();
  const [register, setRegister] = useState<Register>("middle");
  const [generatedNotes, setGeneratedNotes] = useState(() => drawNotes(register));
  const [currentNoteIndex, setCurrentNoteIndex] = useState(0);
  const [score, setScore] = useState({ correct: 0, incorrect: 0 });
  const { add: addToRound, flush: flushRound } = useRound("score");

  const generateNotes = (reg: Register = register) => {
    setGeneratedNotes(drawNotes(reg));
    setCurrentNoteIndex(0);
    setScore({ correct: 0, incorrect: 0 });
  };

  const handleRegisterChange = (value: Register) => {
    setRegister(value);
    generateNotes(value);
  };

  const playCurrent = () => {
    const current = generatedNotes[currentNoteIndex];
    if (!current) return;
    const semitone = noteSemitone(current.pitch);
    if (semitone === null) return;
    playFrequency(semitoneToFrequency(semitone + (instrument.transpose ?? 0)));
  };

  // Vérifier la réponse
  const checkAnswer = useCallback(
    (selectedNote: string) => {
      if (currentNoteIndex >= generatedNotes.length) return;

      const { note: currentNote, pitch } = generatedNotes[currentNoteIndex];
      const isCorrect = selectedNote === currentNote;

      const newNotes = [...generatedNotes];
      newNotes[currentNoteIndex] = {
        ...newNotes[currentNoteIndex],
        status: isCorrect ? "correct" : "incorrect",
      };
      setGeneratedNotes(newNotes);

      // Mettre à jour la répétition espacée (persistée)
      review(DECK.notes, pitch, isCorrect);
      addToRound(isCorrect);

      // Mettre à jour le score
      setScore((prev) => ({
        correct: prev.correct + (isCorrect ? 1 : 0),
        incorrect: prev.incorrect + (isCorrect ? 0 : 1),
      }));

      // Passer à la note suivante directement
      setCurrentNoteIndex((prev) => prev + 1);
    },
    [currentNoteIndex, generatedNotes, addToRound],
  );

  const voice = useNoteSpeechRecognition(checkAnswer);
  const voiceLabel = voice.listening
    ? "Arrêter la dictée"
    : "Activer la dictée vocale";

  // Calcul de la progression
  const progress = generatedNotes.length
    ? (currentNoteIndex / generatedNotes.length) * 100
    : 0;
  const isComplete = currentNoteIndex >= generatedNotes.length;
  const previous = generatedNotes[currentNoteIndex - 1];

  // End of round: log it and release the microphone, whose button is gone.
  useEffect(() => {
    if (!isComplete) return;
    flushRound();
    if (voice.listening) voice.toggle();
  }, [isComplete, flushRound, voice]);

  return (
    <div className="mx-auto flex h-full w-full max-w-3xl flex-col gap-4">
      <div>
        <h2 className="text-2xl font-bold text-foreground">
          {t("menu.scoreFlashcards.title")}
        </h2>
        <p className="text-muted-foreground">
          Dictez ou cliquez sur la note correspondante
        </p>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {t("common.register")}
          </span>
          <Select
            value={register}
            onValueChange={(v) => handleRegisterChange(v as Register)}
          >
            <SelectTrigger className="w-28">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {REGISTERS.map((r) => (
                <SelectItem key={r} value={r}>
                  {t(`common.registers.${r}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
      </div>

      {!voice.supported && (
        <Alert className="text-amber-600 dark:text-amber-400">
          <AlertTitle>Dictée vocale non disponible</AlertTitle>
          <AlertDescription>
            Votre navigateur ne supporte pas la reconnaissance vocale. Utilisez
            les boutons pour répondre.
          </AlertDescription>
        </Alert>
      )}

      {voice.error && (
        <Alert variant="destructive">
          <AlertTitle>Erreur de dictée vocale</AlertTitle>
          <AlertDescription>
            {voice.error}. Utilisez les boutons pour répondre.
          </AlertDescription>
        </Alert>
      )}

      {/* Progression */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-foreground">
            Progression : {currentNoteIndex} / {generatedNotes.length}
          </span>
          <div className="flex gap-2">
            <Badge className="bg-green-600 text-white">✓ {score.correct}</Badge>
            <Badge variant="destructive">✗ {score.incorrect}</Badge>
          </div>
        </div>
        <Progress value={progress} className="h-2.5" />
      </div>

      {/* Partition musicale */}
      <div className="shrink-0 overflow-hidden rounded-2xl border-2 border-blue-500 bg-slate-50 p-4 dark:bg-slate-900">
        <MusicScore
          notes={generatedNotes.map((n) => n.pitch)}
          noteSpacing={70}
          activeIndex={currentNoteIndex}
          darkMode={theme === "dark"}
          noteColor={(_, index) => {
            if (index === currentNoteIndex) return STATUS_COLORS.current;
            const status = generatedNotes[index]?.status;
            return status === "pending" ? undefined : STATUS_COLORS[status];
          }}
        />
      </div>

      <p role="status" className="min-h-6 text-center font-medium">
        {previous &&
          (previous.status === "correct"
            ? `Correct : ${previous.note}`
            : `Raté : c'était ${previous.note}`)}
      </p>

      {/* Sélection de notes */}
      {!isComplete ? (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  onClick={voice.toggle}
                  aria-label={voiceLabel}
                  size="icon-lg"
                  disabled={!voice.supported}
                  variant={voice.listening ? "default" : "secondary"}
                  className={
                    voice.listening
                      ? "size-13 rounded-full bg-red-600 text-white hover:bg-red-600/90"
                      : "size-13 rounded-full text-blue-600 dark:text-blue-400"
                  }
                >
                  {voice.listening ? (
                    <MicOff className="size-6" />
                  ) : (
                    <Mic className="size-6" />
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                {voiceLabel}
              </TooltipContent>
            </Tooltip>

            {audioOk && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    onClick={playCurrent}
                    aria-label={t("scales.playNote")}
                    size="icon-lg"
                    variant="secondary"
                    className="size-13 rounded-full text-blue-600 dark:text-blue-400"
                  >
                    <Volume2 className="size-6" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{t("scales.playNote")}</TooltipContent>
              </Tooltip>
            )}

            {voice.transcript && (
              <div className="rounded-lg border-2 border-blue-500 bg-blue-50 px-4 py-2 text-center dark:bg-blue-950/40">
                <span className="text-sm text-muted-foreground">
                  🎤 Vous dites :{" "}
                </span>
                <span className="text-base font-medium text-blue-700 dark:text-blue-300">
                  {voice.transcript}
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-4 gap-2.5 sm:grid-cols-7">
            {NATURAL_NOTES.map((note) => (
              <Button
                key={note}
                onClick={() => checkAnswer(note)}
                variant="secondary"
                className="h-16 text-xl font-bold text-blue-700 dark:text-blue-300"
              >
                {note}
              </Button>
            ))}
          </div>

          <div className="flex justify-center">
            <Button variant="outline" onClick={() => generateNotes()}>
              <RefreshCw className="size-5" />
              Générer de nouvelles notes
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-5">
          <div className="rounded-xl border border-green-500/30 bg-green-50 p-8 text-center dark:bg-green-950/40">
            <p className="mb-3 text-xl font-bold text-green-800 dark:text-green-300">
              ✅ Exercice terminé !
            </p>
            <p className="mb-3 text-lg font-medium text-foreground">
              Score final : {score.correct} / {generatedNotes.length}
            </p>
            <p className="text-muted-foreground">
              Taux de réussite :{" "}
              {Math.round((score.correct / generatedNotes.length) * 100)}%
            </p>
          </div>

          <Button size="lg" autoFocus onClick={() => generateNotes()}>
            <RefreshCw className="size-6" />
            Nouvelle série
          </Button>
        </div>
      )}
    </div>
  );
};
