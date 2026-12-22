import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Check, ChevronDown, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  FAMILY_IDS,
  LEVEL_IDS,
  LevelId,
  Skill,
  skillsFor,
} from "@/shared/curriculum/curriculum";
import { progressOf } from "@/shared/curriculum/session";
import { InstrumentConfig } from "@/shared/instruments";

interface PathProps {
  instrument: InstrumentConfig;
  level: LevelId;
  onLevelChange: (level: LevelId) => void;
  onPractise: (skillId: string) => void;
}

export const Path = ({ instrument, level, onLevelChange, onPractise }: PathProps) => {
  const { t } = useTranslation();
  const skills = useMemo(() => skillsFor(instrument), [instrument]);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      <div>
        <h1 className="text-3xl font-bold">{t("nav.path")}</h1>
        <p className="mt-1 text-muted-foreground">{t("path.hint")}</p>
      </div>

      {LEVEL_IDS.map((id) => {
        const ofLevel = skills.filter((s) => s.level === id);
        const { learnt, total } = progressOf(ofLevel);
        return (
          <details
            key={`${id}-${id === level}`}
            open={id === level}
            className="group rounded-2xl border border-border bg-card shadow-box"
          >
            <summary className="flex cursor-pointer list-none flex-col gap-3 p-5 [&::-webkit-details-marker]:hidden">
              <span className="flex items-center gap-2">
                <span className="text-lg font-semibold">{t(`levels.${id}`)}</span>
                {id === level && <Badge>{t("path.current")}</Badge>}
                <ChevronDown className="ml-auto size-5 text-muted-foreground transition-transform group-open:rotate-180" />
              </span>
              <Progress
                value={(learnt / total) * 100}
                className="h-2"
                aria-label={t(`levels.${id}`)}
              />
              <span className="text-sm text-muted-foreground">
                {t("path.learnt", { count: learnt, total })}
              </span>
            </summary>

            <div className="flex flex-col gap-5 px-3 pb-5">
              {id !== level && (
                <Button
                  variant="outline"
                  className="mx-2 h-11"
                  onClick={() => onLevelChange(id)}
                >
                  {t("path.choose")}
                </Button>
              )}
              {FAMILY_IDS.map((family) => (
                <section key={family}>
                  <h2
                    data-tone={family}
                    className="mx-2 mb-1 w-fit rounded-full bg-tint px-3 py-1 text-sm font-semibold text-tone"
                  >
                    {t(`families.${family}`)}
                  </h2>
                  {ofLevel
                    .filter((s) => s.family === family)
                    .map((skill) => (
                      <SkillRow key={skill.id} skill={skill} onPractise={onPractise} />
                    ))}
                </section>
              ))}
            </div>
          </details>
        );
      })}
    </div>
  );
};

const SkillRow = ({
  skill,
  onPractise,
}: {
  skill: Skill;
  onPractise: (skillId: string) => void;
}) => {
  const { t } = useTranslation();
  const { started, learnt, total } = progressOf([skill]);
  const state = learnt === total ? "learnt" : started > 0 ? "started" : "new";
  return (
    <button
      type="button"
      onClick={() => onPractise(skill.id)}
      className="flex min-h-12 w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <span className="flex-1 font-medium">{skill.title}</span>
      <span
        className={
          state === "learnt"
            ? "flex items-center gap-1 text-sm text-green-700 dark:text-green-400"
            : "text-sm text-muted-foreground"
        }
      >
        {state === "learnt" && <Check className="size-4" />}
        {state === "started" ? `${learnt}/${total}` : t(`path.states.${state}`)}
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
    </button>
  );
};
