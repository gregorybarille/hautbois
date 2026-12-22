import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { ChevronRight, ClipboardCheck } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { isAudioSupported } from "@/shared/audio/synth";
import { FAMILY_IDS, FamilyId, LEVEL_IDS, LevelId, skillsFor } from "@/shared/curriculum/curriculum";
import {
  loadPlacement,
  overallYear,
  testableFamilies,
  unsavedFamilies,
  weaknesses,
} from "@/shared/curriculum/placement";
import { InstrumentConfig } from "@/shared/instruments";

interface PlacementTestProps {
  instrument: InstrumentConfig;
  level: LevelId;
  onLevelChange: (level: LevelId) => void;
  onTest: (family?: FamilyId) => void;
  onPractise: (skillId: string) => void;
}

// Starts the level test, then shows its results and what to work on.
export const PlacementTest = ({
  instrument,
  level,
  onLevelChange,
  onTest,
  onPractise,
}: PlacementTestProps) => {
  const { t } = useTranslation();
  const skills = useMemo(() => skillsFor(instrument), [instrument]);
  const results = loadPlacement(instrument.id);
  const possible = testableFamilies(skills, isAudioSupported());
  const left = possible.filter((family) => !results[family]);
  const unsaved = unsavedFamilies(instrument.id);
  const started = Object.keys(results).length > 0;
  const overall = overallYear(results);
  const estimated = overall === null ? undefined : LEVEL_IDS[Math.min(overall, LEVEL_IDS.length - 1)];
  const weak = weaknesses(results, level, skills);
  const yearName = (year: number) =>
    year < LEVEL_IDS.length ? t(`levels.${LEVEL_IDS[year]}`) : t("placement.allMastered");

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6">
      <div>
        <h1 className="text-3xl font-bold">{t("placement.title")}</h1>
        <p className="mt-1 text-muted-foreground">{t("placement.intro")}</p>
      </div>

      {possible.length < FAMILY_IDS.length && (
        <Alert>
          <AlertDescription className="text-current">{t("placement.noAudio")}</AlertDescription>
        </Alert>
      )}

      {unsaved.length > 0 && (
        <Alert>
          <AlertDescription className="text-current">
            {t("placement.notSaved", {
              subjects: unsaved.map((family) => t(`families.${family}`)).join(", "),
            })}
          </AlertDescription>
        </Alert>
      )}

      {started && (
        <Card className="gap-0 p-0">
          <h2 className="bg-primary px-5 py-3 text-base font-semibold text-primary-foreground">
            {t("placement.overall")}
          </h2>
          <div className="flex flex-col gap-1 p-5">
            <p className={overall === null ? "" : "text-2xl font-bold"}>
              {overall === null ? t("placement.tooFew") : yearName(overall)}
            </p>
            {overall !== null && (
              <p className="text-muted-foreground">
                {overall < LEVEL_IDS.length && `${t("placement.toWorkOn")} `}
                {t("placement.estimate")}
              </p>
            )}
          </div>
        </Card>
      )}

      <Button
        size="lg"
        className="h-14 text-lg"
        variant={started && left.length === 0 ? "outline" : "default"}
        onClick={() => onTest()}
      >
        <ClipboardCheck className="size-5" />
        {t(!started ? "placement.start" : left.length > 0 ? "placement.resume" : "placement.again")}
      </Button>

      {started && (
        <>
          <section className="flex flex-col gap-3">
            <h2 className="text-xl font-semibold">{t("placement.details")}</h2>
            {FAMILY_IDS.map((family) => {
              const result = results[family];
              const name = t(`families.${family}`);
              const action = t(result ? "placement.redo" : "placement.test");
              return (
                <Card key={family} className="flex-row items-center gap-3 p-4">
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <h3
                      data-tone={family}
                      className="w-fit rounded-full bg-tint px-3 py-1 text-sm font-semibold text-tone"
                    >
                      {name}
                    </h3>
                    <p className="text-base font-medium">
                      {result ? yearName(result.year) : t("placement.notTested")}
                    </p>
                    {result && (
                      <Progress
                        value={(result.year / LEVEL_IDS.length) * 100}
                        className="h-2"
                        aria-label={name}
                      />
                    )}
                    {family === "instrument" && (
                      <p className="text-muted-foreground">{t("placement.selfAssessed")}</p>
                    )}
                  </div>
                  {possible.includes(family) && (
                    <Button
                      variant="outline"
                      className="h-11"
                      aria-label={`${action} : ${name}`}
                      onClick={() => onTest(family)}
                    >
                      {action}
                    </Button>
                  )}
                </Card>
              );
            })}
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="text-xl font-semibold">{t("placement.advice")}</h2>
            <label className="flex flex-col gap-1.5">
              <span className="font-medium">{t("placement.actualYear")}</span>
              <Select value={level} onValueChange={(id) => onLevelChange(id as LevelId)}>
                <SelectTrigger className="h-11! w-full text-base">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LEVEL_IDS.map((id) => (
                    <SelectItem key={id} value={id}>
                      {t(`levels.${id}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
            <p className="text-sm text-muted-foreground">{t("placement.actualYearHint")}</p>
            {estimated && estimated !== level && (
              <Button
                variant="outline"
                className="h-auto min-h-11 whitespace-normal"
                onClick={() => onLevelChange(estimated)}
              >
                {t("placement.useEstimate", { year: t(`levels.${estimated}`) })}
              </Button>
            )}
            {weak.length === 0 && <p>{t("placement.noWeakness")}</p>}
            {weak.map(({ family, year, skills: toWork }) => (
              <Card key={family} className="gap-2 p-4">
                <h3
                  data-tone={family}
                  className="w-fit rounded-full bg-tint px-3 py-1 text-sm font-semibold text-tone"
                >
                  {t(`families.${family}`)}
                </h3>
                <p className="text-base">{t("placement.behind", { year: yearName(year) })}</p>
                <div>
                  {toWork.map((skill) => (
                    <button
                      key={skill.id}
                      type="button"
                      onClick={() => onPractise(skill.id)}
                      className="flex min-h-12 w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-base transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                    >
                      <span className="flex-1">
                        <span className="block font-medium">{skill.title}</span>
                        <span className="block text-sm text-muted-foreground">
                          {t(`levels.${skill.level}`)}
                        </span>
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                    </button>
                  ))}
                </div>
              </Card>
            ))}
          </section>
        </>
      )}
    </div>
  );
};
