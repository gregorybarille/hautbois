import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { ChoiceList, Customize } from "@/shared/components/Customize";
import { useLocalStorage } from "@/shared/hooks/useLocalStorage";
import { isAudioSupported } from "@/shared/audio/synth";
import { recordSession } from "@/shared/progress/history";
import {
  CELLS_BY_ID,
  DEFAULT_CELL_IDS,
  RHYTHM_GROUPS,
  TapScore,
  generatePattern,
} from "@/shared/music/rhythm";
import { RhythmTap } from "./RhythmTap";

// "6/8 : noire pointée" is under a 6/8 title already.
const cellName = (label: string) =>
  label.replace(/^6\/8 : (.)/, (_, first: string) => first.toUpperCase());

export const RhythmTrainer = () => {
  const { t } = useTranslation();
  const [bpm, setBpm] = useState(80);
  const [enabledIds, setEnabledIds] = useLocalStorage<string[]>(
    "rhythm-enabled-cells",
    DEFAULT_CELL_IDS,
  );
  const known = enabledIds.filter((id) => id in CELLS_BY_ID);
  const activeIds = known.length > 0 ? known : DEFAULT_CELL_IDS;
  const [round, setRound] = useState(() => ({
    key: 0,
    pattern: generatePattern(activeIds),
  }));

  const newPattern = (ids = activeIds) =>
    setRound(({ key }) => ({ key: key + 1, pattern: generatePattern(ids) }));

  const save = useCallback(
    (result: TapScore) => recordSession("rhythm", result.score, result.total),
    [],
  );

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
      <div>
        <h2 className="text-2xl font-bold text-foreground">
          {t("menu.rhythm.title")}
        </h2>
        <p className="text-muted-foreground">{t("rhythm.instructions")}</p>
      </div>

      {!isAudioSupported() && (
        <Alert variant="destructive">
          <AlertTitle>{t("rhythm.noAudioTitle")}</AlertTitle>
          <AlertDescription>{t("rhythm.noAudio")}</AlertDescription>
        </Alert>
      )}

      <RhythmTap key={round.key} pattern={round.pattern} bpm={bpm} onResult={save} />

      <Button variant="ghost" className="h-11 self-center" onClick={() => newPattern()}>
        <RefreshCw className="size-5" />
        {t("rhythm.newPattern")}
      </Button>

      <Customize>
        <label className="flex flex-col gap-2 text-sm font-medium">
          {t("rhythm.tempo")} : {bpm}
          <input
            type="range"
            min={40}
            max={160}
            value={bpm}
            onChange={(e) => setBpm(Number(e.target.value))}
            className="h-6 w-full cursor-pointer accent-primary"
          />
        </label>
        <ChoiceList
          label={t("rhythm.selectTypes")}
          groups={RHYTHM_GROUPS.map(({ id, cells }) => ({
            label: t(`rhythm.groups.${id}`),
            options: cells.map((cell) => ({ id: cell, label: cellName(t(CELLS_BY_ID[cell].labelKey)) })),
          }))}
          active={activeIds}
          onChange={(ids) => {
            setEnabledIds(ids);
            newPattern(ids);
          }}
        />
      </Customize>
    </div>
  );
};
