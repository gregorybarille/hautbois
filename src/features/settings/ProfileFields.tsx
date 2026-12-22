import { useTranslation } from "react-i18next";
import { ClipboardCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { INSTRUMENTS, INSTRUMENT_IDS, InstrumentId } from "@/shared/instruments";
import { LEVEL_IDS, LevelId } from "@/shared/curriculum/curriculum";

export interface Profile {
  instrumentId: InstrumentId;
  level: LevelId;
  onInstrumentChange: (id: InstrumentId) => void;
  onLevelChange: (level: LevelId) => void;
  onTest: () => void; // the level test, to find the year
}

interface RadioGroupProps<T extends string> {
  name: string;
  legend: string;
  options: { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
}

function RadioGroup<T extends string>({
  name,
  legend,
  options,
  value,
  onChange,
}: RadioGroupProps<T>) {
  return (
    <fieldset>
      <legend className="mb-2 font-semibold">{legend}</legend>
      <div className="grid grid-cols-2 gap-2">
        {options.map((option) => (
          <label
            key={option.id}
            className={cn(
              "flex min-h-12 cursor-pointer items-center rounded-xl border px-4 py-2 font-medium transition-colors has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
              option.id === value
                ? "border-primary bg-primary text-primary-foreground"
                : "border-input bg-card shadow-xs hover:border-primary hover:bg-accent",
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.id}
              checked={option.id === value}
              onChange={() => onChange(option.id)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

// Instrument and level, asked on the first launch and changed in the settings.
export const ProfileFields = ({
  instrumentId,
  level,
  onInstrumentChange,
  onLevelChange,
  onTest,
}: Profile) => {
  const { t } = useTranslation();
  return (
    <>
      <RadioGroup
        name="instrument"
        legend={t("settings.instrument")}
        options={INSTRUMENT_IDS.map((id) => ({ id, label: t(INSTRUMENTS[id].labelKey) }))}
        value={instrumentId}
        onChange={onInstrumentChange}
      />
      <div>
        <RadioGroup
          name="level"
          legend={t("settings.level")}
          options={LEVEL_IDS.map((id) => ({ id, label: t(`levels.${id}`) }))}
          value={level}
          onChange={onLevelChange}
        />
        <p className="mt-2 text-sm text-muted-foreground">{t("settings.levelHint")}</p>
        <Button variant="outline" className="mt-3 h-11 w-full" onClick={onTest}>
          <ClipboardCheck className="size-5" />
          {t("placement.findYear")}
        </Button>
      </div>
    </>
  );
};
