import { useEffect, useMemo, useReducer } from "react";
import { useTranslation } from "react-i18next";
import { Check, Flame, Play, RefreshCw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { isAudioSupported } from "@/shared/audio/synth";
import { LEVEL_IDS, LevelId, skillsFor } from "@/shared/curriculum/curriculum";
import { planDay, progressOf } from "@/shared/curriculum/session";
import { InstrumentConfig } from "@/shared/instruments";
import { currentStreak, loadHistory, practisedToday } from "@/shared/progress/history";

interface TodayProps {
  instrument: InstrumentConfig;
  level: LevelId;
  onStart: () => void;
  onTools: () => void;
  onLevelChange: (level: LevelId) => void;
}

export const Today = ({
  instrument,
  level,
  onStart,
  onTools,
  onLevelChange,
}: TodayProps) => {
  const { t } = useTranslation();
  const skills = useMemo(() => skillsFor(instrument), [instrument]);
  // Cards become due, and days change, while the app stays open.
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  const plan = planDay(skills, level, isAudioSupported());
  const progress = progressOf(skills.filter((s) => s.level === level));
  const history = loadHistory();
  const streak = currentStreak(history);
  const doneToday = practisedToday(history);
  const empty = plan.due.length === 0 && plan.fresh.length === 0;
  const nextLevel = LEVEL_IDS[LEVEL_IDS.indexOf(level) + 1];

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-5">
      <h1 className="text-3xl font-bold">{t("nav.today")}</h1>

      <Card className="gap-0 p-0">
        <div className="flex items-center justify-between gap-3 bg-primary px-5 py-4 text-primary-foreground">
          <h2 className="text-xl font-semibold">
            {empty ? t("today.allDone") : t("today.session")}
          </h2>
          {doneToday && (
            <span className="flex items-center gap-1 text-sm font-semibold">
              <Check className="size-4" />
              {t("today.done")}
            </span>
          )}
        </div>

        <div className="flex flex-col gap-5 p-5 text-base">
          {empty ? (
            <p className="text-muted-foreground">{t("today.comeBack")}</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {plan.due.length > 0 && (
                <li className="flex items-center gap-3">
                  <span className="shrink-0 rounded-xl bg-secondary p-2 text-secondary-foreground">
                    <RefreshCw className="size-5" />
                  </span>
                  {t("today.reviews", { count: plan.due.length })}
                </li>
              )}
              {plan.fresh.map(({ skill }) => (
                <li key={skill.id} className="flex items-center gap-3">
                  <span data-tone={skill.family} className="shrink-0 rounded-xl bg-tint p-2 text-tone">
                    <Sparkles className="size-5" />
                  </span>
                  <span>
                    {t("today.new")} : {skill.title}
                  </span>
                </li>
              ))}
            </ul>
          )}

          {empty ? (
            <Button size="lg" variant="outline" className="h-14 text-lg" onClick={onTools}>
              {t("today.freePractice")}
            </Button>
          ) : (
            <Button size="lg" className="h-14 text-lg" onClick={onStart}>
              <Play className="size-5" />
              {doneToday ? t("today.again") : t("today.start")}
            </Button>
          )}
        </div>
      </Card>

      {nextLevel && progress.started === progress.total && (
        <Card className="gap-3 p-5">
          <p>{t("today.levelSeen", { level })}</p>
          <Button variant="outline" className="h-11" onClick={() => onLevelChange(nextLevel)}>
            {t("today.nextLevel", { level: nextLevel })}
          </Button>
        </Card>
      )}

      <div className="flex flex-col gap-2 px-1">
        <div className="flex justify-between text-sm">
          <span className="font-medium">{t(`levels.${level}`)}</span>
          <span className="text-muted-foreground">
            {t("path.learnt", { count: progress.learnt, total: progress.total })}
          </span>
        </div>
        <Progress
          value={(progress.learnt / progress.total) * 100}
          className="h-2.5"
          aria-label={t(`levels.${level}`)}
        />
      </div>

      {streak > 0 && (
        <p className="flex items-center gap-2 px-1 font-medium">
          <Flame className="size-5 text-orange-500" />
          {t("today.streak", { count: streak })}
        </p>
      )}
    </div>
  );
};
