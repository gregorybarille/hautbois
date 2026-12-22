import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronLeft, ChevronRight, Play, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useTheme } from "@/shared/theme/ThemeProvider";
import { cn } from "@/lib/utils";
import { MusicScore } from "@/shared/components/music/MusicScore";
import { REGISTERS, Register, withRegister } from "@/shared/music/notes";
import {
  SCALE_ROOTS,
  SCALE_TYPES,
  ScaleNote,
  ScaleTypeId,
  generateScale,
  scaleRootName,
  semitoneToFrequency,
  semitoneToName,
} from "@/shared/music/theory";
import {
  isAudioSupported,
  playFrequency,
  playSequence,
  stopSequence,
} from "@/shared/audio/synth";
import { review } from "@/shared/srs/scheduler";
import { DECK, scaleCardId } from "@/shared/srs/decks";
import { InstrumentConfig } from "@/shared/instruments";

interface ScalesProps {
  instrument: InstrumentConfig;
}

const STEP_COLOR = "#3b82f6";
// An aigu-rooted scale climbs past Si Aigu, the top of the app's range.
const SCALE_REGISTERS = REGISTERS.filter((r) => r !== "aigu");

export const Scales = ({ instrument }: ScalesProps) => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const darkMode = theme === "dark";
  const audioOk = isAudioSupported();

  const [root, setRoot] = useState<string>("Do");
  const [type, setType] = useState<ScaleTypeId>("major");
  const [register, setRegister] = useState<Register>("middle");
  const [index, setIndex] = useState(0);
  // When the scale just graded comes back for review.
  const [nextReview, setNextReview] = useState<number | null>(null);

  // Leaving the screen or changing scale cuts the one still playing.
  useEffect(() => stopSequence, [root, type, register]);

  // Reset per-scale state in the same event as the selection, so no render
  // ever sees a cursor pointing into the previous scale.
  const selectScale = (
    nextRoot: string,
    nextType: ScaleTypeId,
    nextRegister: Register = register,
  ) => {
    setRoot(nextRoot);
    setType(nextType);
    setRegister(nextRegister);
    setIndex(0);
    setNextReview(null);
  };

  const effectiveRoot = useMemo(
    () => withRegister(root, register),
    [root, register],
  );

  const scale = useMemo(
    () => generateScale(effectiveRoot, type),
    [effectiveRoot, type],
  );
  const noteNames = useMemo(() => scale.map((n) => n.name), [scale]);

  const current = scale[index];
  // Fingerings are keyed by the chromatic spelling (Si♭, not La#).
  const chartNote = current ? semitoneToName(current.semitone) : "";
  const fingeringAvailable = instrument.notes.includes(chartNote);
  const isWide = instrument.layout === "wide";

  const frequency = (n: ScaleNote) =>
    semitoneToFrequency(n.semitone + (instrument.transpose ?? 0));

  const playScale = () => {
    playSequence(scale.map(frequency));
  };

  const playCurrent = () => {
    if (current) playFrequency(frequency(current));
  };

  const goTo = (next: number) => {
    const clamped = Math.max(0, Math.min(scale.length - 1, next));
    setIndex(clamped);
    playFrequency(frequency(scale[clamped]));
  };

  const markReviewed = (known: boolean) => {
    const id = scaleCardId(effectiveRoot, type);
    setNextReview(review(DECK.scales, id, known)[id].due);
  };

  return (
    <div className="mx-auto flex h-full w-full max-w-6xl flex-col">
      <h2 className="mb-4 shrink-0 text-2xl font-semibold text-foreground">
        {t("menu.scales.title")}
      </h2>

      {/* Controls */}
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {t("scales.root")}
          </span>
          <Select value={root} onValueChange={(v) => selectScale(v, type)}>
            <SelectTrigger className="w-28">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SCALE_ROOTS.map((r) => (
                <SelectItem key={r} value={r}>
                  {scaleRootName(r, type)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {t("scales.type")}
          </span>
          <Select
            value={type}
            onValueChange={(v) => selectScale(root, v as ScaleTypeId)}
          >
            <SelectTrigger className="w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SCALE_TYPES.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {t(s.labelKey)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {t("common.register")}
          </span>
          <Select
            value={register}
            onValueChange={(v) => selectScale(root, type, v as Register)}
          >
            <SelectTrigger className="w-28">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SCALE_REGISTERS.map((r) => (
                <SelectItem key={r} value={r}>
                  {t(`common.registers.${r}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>

        {audioOk && (
          <div className="flex flex-col gap-1">
            <span
              aria-hidden="true"
              className="text-xs font-semibold tracking-wide text-transparent uppercase select-none"
            >
              {t("scales.play")}
            </span>
            <Button variant="outline" onClick={playScale}>
              <Play className="size-4 fill-green-600 text-green-600 dark:fill-green-500 dark:text-green-500" />
              {t("scales.play")}
            </Button>
          </div>
        )}
      </div>

      {/* Self-assessment for spaced repetition */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">{t("scales.review")}</span>
        {nextReview !== null ? (
          <span className="text-sm font-medium text-green-600 dark:text-green-400">
            {t("scales.reviewed", {
              date: new Date(nextReview).toLocaleString("fr-FR", {
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              }),
            })}
          </span>
        ) : (
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => markReviewed(false)}
            >
              {t("scales.dontKnow")}
            </Button>
            <Button size="sm" onClick={() => markReviewed(true)}>
              {t("scales.know")}
            </Button>
          </>
        )}
      </div>

      <div
        className={cn(
          "flex min-h-0 min-w-0 flex-1 gap-6",
          isWide ? "flex-col" : "flex-col lg:flex-row lg:items-stretch",
        )}
      >
        {/* Staff + stepper, top-aligned like the fingering guide */}
        <section className="flex min-w-0 flex-1 flex-col pt-2">
          <MusicScore
            notes={noteNames}
            activeIndex={index}
            noteColor={(_, i) => (i === index ? STEP_COLOR : undefined)}
            onNoteClick={(note) => goTo(noteNames.indexOf(note))}
            darkMode={darkMode}
          />

          {/* Stepper */}
          <div className="mt-5 flex items-center justify-center gap-4">
            <Button
              variant="outline"
              size="icon-lg"
              onClick={() => goTo(index - 1)}
              disabled={index === 0}
              aria-label={t("scales.prev")}
            >
              <ChevronLeft className="size-5" />
            </Button>
            <div className="flex min-w-28 flex-col items-center">
              <span className="text-2xl font-semibold text-foreground">
                {current?.name}
              </span>
              <span className="text-xs text-muted-foreground">
                {index + 1} / {scale.length}
              </span>
            </div>
            <Button
              variant="outline"
              size="icon-lg"
              onClick={() => goTo(index + 1)}
              disabled={index === scale.length - 1}
              aria-label={t("scales.next")}
            >
              <ChevronRight className="size-5" />
            </Button>
            {audioOk && (
              <Button
                variant="ghost"
                size="icon-lg"
                onClick={playCurrent}
                aria-label={t("scales.playNote")}
              >
                <Volume2 className="size-5" />
              </Button>
            )}
          </div>
        </section>

        {/* Fingering for the current note */}
        {!instrument.chordCharts && (
          <aside
            className={cn(
              "flex min-h-0 flex-col items-center p-4",
              isWide ? "w-full shrink-0" : "shrink-0 lg:w-72",
            )}
          >
            <h3 className="mb-3 shrink-0 text-3xl font-semibold text-foreground">
              {current?.name}
            </h3>
            <div className="flex min-h-0 w-full flex-1 items-center justify-center">
              {fingeringAvailable ? (
                <instrument.NoteChart
                  note={chartNote}
                  height={isWide ? 200 : 650}
                  darkMode={darkMode}
                />
              ) : (
                <p className="max-w-48 text-center text-sm text-muted-foreground">
                  {t("scales.noFingering")}
                </p>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
