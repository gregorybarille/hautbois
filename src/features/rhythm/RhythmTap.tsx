import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Play, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useTheme } from "@/shared/theme/ThemeProvider";
import {
  isAudioSupported,
  outputLatencyMs,
  playClick,
  stopSequence,
} from "@/shared/audio/synth";
import { RhythmNotation } from "@/shared/components/music/RhythmNotation";
import { RhythmPattern, TapScore, scoreTaps } from "@/shared/music/rhythm";

type Phase = "idle" | "countin" | "playing" | "done";

// Taps are accepted slightly outside the recording bar, so an anticipated
// downbeat or a late final off-beat still lands inside the scoring tolerance
// (which is capped at 220 ms in scoreTaps()).
const TAP_WINDOW_PAD_MS = 250;

interface RhythmTapProps {
  pattern: RhythmPattern; // give a new `key` with a new pattern
  bpm: number;
  onResult: (score: TapScore) => void;
  onListen?: () => void; // plays the rhythm as an example
}

// One bar to tap after a count-in, with its notation and score.
export const RhythmTap = ({ pattern, bpm, onResult, onListen }: RhythmTapProps) => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const audioOk = isAudioSupported();
  const { beats } = pattern;

  const [phase, setPhase] = useState<Phase>("idle");
  const [countBeat, setCountBeat] = useState(0);
  const [activeBeat, setActiveBeat] = useState<number | null>(null);
  const [tapFlash, setTapFlash] = useState(0);
  const [result, setResult] = useState<TapScore | null>(null);

  const timeouts = useRef<number[]>([]);
  const taps = useRef<number[]>([]);
  const recordStart = useRef<number>(0);
  const accepting = useRef(false);
  const zone = useRef<HTMLButtonElement>(null);
  const pressed = useRef(0); // touches whose click is still to come

  const clearTimers = useCallback(() => {
    timeouts.current.forEach((id) => window.clearTimeout(id));
    timeouts.current = [];
  }, []);

  const after = useCallback((ms: number, fn: () => void) => {
    timeouts.current.push(window.setTimeout(fn, ms));
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const evaluate = useCallback(
    (beatMs: number, latency: number) => {
      const scored = scoreTaps(
        pattern.onsets,
        taps.current.map((tap) => tap - recordStart.current - latency),
        beatMs,
        pattern.beats,
        pattern.toleranceMs,
      );
      setResult(scored);
      onResult(scored);
    },
    [pattern, onResult],
  );

  const start = useCallback(() => {
    clearTimers();
    stopSequence();
    taps.current = [];
    pressed.current = 0;
    accepting.current = false;
    setResult(null);
    setActiveBeat(null);
    setPhase("countin");

    const beatMs = 60000 / bpm;

    // Count-in bar
    for (let i = 0; i < beats; i++) {
      after(i * beatMs, () => {
        playClick(i === 0);
        setCountBeat(i + 1);
      });
    }

    // Open the tap window just before the recording bar, so anticipated
    // first-beat taps aren't dropped.
    after(Math.max(0, beats * beatMs - TAP_WINDOW_PAD_MS), () => {
      accepting.current = true;
    });

    // Recording bar
    after(beats * beatMs, () => {
      recordStart.current = performance.now();
      setPhase("playing");
      setCountBeat(0);
      // Clicks are heard late by the output latency; players tap to what they
      // hear, so expected times and the closing of the tap window shift by it.
      // Read now: browsers give 0 until something has been played.
      const latency = outputLatencyMs();
      // Keep accepting taps for the padding window before scoring.
      after(beats * beatMs + TAP_WINDOW_PAD_MS + latency, () => {
        accepting.current = false;
        setPhase("done");
        evaluate(beatMs, latency);
      });
    });
    for (let i = 0; i < beats; i++) {
      after((beats + i) * beatMs, () => {
        playClick(i === 0);
        setActiveBeat(i);
      });
    }

    after(2 * beats * beatMs, () => setActiveBeat(null));
  }, [bpm, beats, after, clearTimers, evaluate]);

  const tap = useCallback(() => {
    if (!accepting.current) return;
    taps.current.push(performance.now());
    setTapFlash((f) => f + 1);
  }, []);

  // The start button is disabled meanwhile and would lose the focus.
  useEffect(() => {
    if (phase === "countin") zone.current?.focus({ preventScroll: true });
  }, [phase]);

  // Spacebar taps while recording (the count-in is included so taps in the
  // pre-bar padding window register; tap() gates on accepting itself).
  useEffect(() => {
    if (phase !== "playing" && phase !== "countin") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement && e.target.type === "search") return;
      if (e.code === "Space") {
        e.preventDefault();
        if (!e.repeat) tap();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, tap]);

  const onsetStatus = (onset: number): "hit" | "miss" | null => {
    if (!result) return null;
    const r = result.perOnset.find((o) => o.onset === onset);
    return r ? (r.hit ? "hit" : "miss") : null;
  };

  const running = phase === "countin" || phase === "playing";
  const scorePct = result
    ? Math.round((result.score / Math.max(1, result.total)) * 100)
    : 0;

  return (
    <>
      <div className="rounded-2xl border border-border bg-card p-2 dark:bg-slate-900">
        <RhythmNotation
          pattern={pattern}
          activeBeat={activeBeat}
          onsetStatus={onsetStatus}
          darkMode={theme === "dark"}
        />
      </div>

      {/* Count-in / tap zone */}
      <button
        ref={zone}
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          pressed.current += 1;
          tap();
        }}
        // Assistive tools and the Enter key only send a click.
        onClick={() => {
          if (pressed.current > 0) pressed.current -= 1;
          else tap();
        }}
        onPointerCancel={() => (pressed.current = 0)}
        onKeyDown={(e) => e.key === "Enter" && e.repeat && e.preventDefault()}
        // Firefox clicks when the space bar is released, which has tapped already.
        onKeyUp={(e) => e.code === "Space" && e.preventDefault()}
        disabled={!running}
        className={cn(
          "flex h-32 select-none flex-col items-center justify-center rounded-2xl border-2 text-lg font-semibold transition-colors",
          phase === "playing"
            ? "border-primary bg-primary/5 text-foreground active:bg-primary/15"
            : "border-dashed border-border text-muted-foreground",
        )}
      >
        {phase === "countin" && (
          <span className="text-5xl font-bold text-primary">{countBeat}</span>
        )}
        {phase === "playing" && (
          <span key={tapFlash} className="animate-in zoom-in-50 duration-100">
            {t("rhythm.tapHere")}
          </span>
        )}
        {(phase === "idle" || phase === "done") && (
          <span>{t("rhythm.tapHint")}</span>
        )}
      </button>

      {/* Result */}
      {phase === "done" && result && (
        <div className="flex flex-wrap items-center justify-center gap-3 text-center">
          <Badge variant="outline">
            {result.hits}/{result.total}
          </Badge>
          <span className="text-lg font-semibold text-foreground">
            {scorePct}%
          </span>
          <span className="text-sm text-muted-foreground">
            {t("rhythm.meanError")} : {result.meanErrorMs} ms
          </span>
          {result.extra > 0 && (
            <span className="text-sm text-red-600 dark:text-red-400">
              +{result.extra} {t("rhythm.extra")}
            </span>
          )}
        </div>
      )}

      <div className="flex justify-center gap-3">
        {onListen && (
          <Button
            variant="outline"
            className="h-12 px-6"
            onClick={onListen}
            disabled={!audioOk || running}
          >
            <Volume2 className="size-5" />
            {t("session.listen")}
          </Button>
        )}
        <Button
          size="lg"
          variant={phase === "done" ? "outline" : "default"}
          className="h-12 px-8"
          onClick={start}
          disabled={!audioOk || running}
        >
          <Play className="size-5" />
          {phase === "done" ? t("rhythm.retry") : t("rhythm.start")}
        </Button>
      </div>
    </>
  );
};
