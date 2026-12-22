import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Minus, Play, Plus, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { cn } from "@/lib/utils";
import { isAudioSupported, startMetronome } from "@/shared/audio/synth";
import { useLocalStorage } from "@/shared/hooks/useLocalStorage";

const SLOWEST = 40;
const FASTEST = 208;
const METRES = [2, 3, 4, 5, 6];
const DEFAULTS = { bpm: 80, beats: 4 };

export const Metronome = () => {
  const { t } = useTranslation();
  const audioOk = isAudioSupported();
  const [saved, setSaved] = useLocalStorage("hautbois-metronome", DEFAULTS);
  const bpm = saved.bpm >= SLOWEST && saved.bpm <= FASTEST ? saved.bpm : DEFAULTS.bpm;
  const beats = METRES.includes(saved.beats) ? saved.beats : DEFAULTS.beats;
  const [playing, setPlaying] = useState(false);
  const [beat, setBeat] = useState<number | null>(null);

  const settings = useRef({ bpm, beats });
  useEffect(() => {
    settings.current = { bpm, beats };
  }, [bpm, beats]);

  useEffect(() => {
    if (!playing) return;
    const stop = startMetronome(() => settings.current, setBeat);
    // A phone that goes to sleep stops the clicks. The lock is lost each time
    // the page is hidden.
    let screen: Promise<WakeLockSentinel | undefined> | undefined;
    const keepAwake = () => {
      if (!document.hidden)
        screen = navigator.wakeLock?.request("screen").catch(() => undefined);
    };
    keepAwake();
    document.addEventListener("visibilitychange", keepAwake);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", keepAwake);
      setBeat(null);
      void screen?.then((lock) => lock?.release());
    };
  }, [playing]);

  const setBpm = (value: number) =>
    setSaved({ beats, bpm: Math.min(FASTEST, Math.max(SLOWEST, value)) });

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-7">
      <h2 className="text-2xl font-bold">{t("menu.metronome.title")}</h2>

      {!audioOk && (
        <Alert variant="destructive">
          <AlertTitle>{t("ear.noAudioTitle")}</AlertTitle>
          <AlertDescription>{t("ear.noAudio")}</AlertDescription>
        </Alert>
      )}

      <div className="flex justify-center gap-3" aria-hidden>
        {Array.from({ length: beats }, (_, i) => (
          <span
            key={i}
            className={cn(
              "size-8 rounded-full border-2",
              i === beat ? "border-primary bg-primary" : "border-border",
            )}
          />
        ))}
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <Button
            variant="outline"
            className="size-13 rounded-full"
            aria-label={t("metronome.slower")}
            onClick={() => setBpm(bpm - 1)}
          >
            <Minus className="size-5" />
          </Button>
          <span className="text-6xl font-bold tabular-nums">{bpm}</span>
          <Button
            variant="outline"
            className="size-13 rounded-full"
            aria-label={t("metronome.faster")}
            onClick={() => setBpm(bpm + 1)}
          >
            <Plus className="size-5" />
          </Button>
        </div>
        <input
          type="range"
          aria-label={t("metronome.tempo")}
          min={SLOWEST}
          max={FASTEST}
          value={bpm}
          onChange={(e) => setBpm(Number(e.target.value))}
          className="h-8 w-full cursor-pointer accent-primary-strong"
        />
      </div>

      <div role="group" aria-label={t("metronome.beats")} className="flex flex-col gap-2">
        <span className="text-sm font-medium">{t("metronome.beats")}</span>
        <div className="grid grid-cols-5 gap-2">
          {METRES.map((count) => (
            <Button
              key={count}
              variant={count === beats ? "default" : "outline"}
              aria-pressed={count === beats}
              className="h-12 text-lg"
              onClick={() => setSaved({ bpm, beats: count })}
            >
              {count}
            </Button>
          ))}
        </div>
      </div>

      <Button
        size="lg"
        className="h-14 text-lg"
        disabled={!audioOk}
        onClick={() => setPlaying(!playing)}
      >
        {playing ? <Square className="size-5" /> : <Play className="size-5" />}
        {t(playing ? "metronome.stop" : "rhythm.start")}
      </Button>
    </div>
  );
};
