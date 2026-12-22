import { useTranslation } from "react-i18next";
import { ChevronRight, Drum, Ear, FileText, HandMetal, ListMusic, LucideIcon, Music, Timer } from "lucide-react";
import { View } from "@/shared/components";

type Tool = { view: View; icon: LucideIcon; key: string };

const SECTIONS: { key: string; tools: Tool[] }[] = [
  {
    key: "tools.lookUp",
    tools: [
      { view: "fingeringHelper", icon: HandMetal, key: "menu.fingeringHelper" },
      { view: "scales", icon: ListMusic, key: "menu.scales" },
    ],
  },
  {
    key: "tools.freePractice",
    tools: [
      { view: "scoreFlashcards", icon: Music, key: "menu.scoreFlashcards" },
      { view: "nameFlashcards", icon: FileText, key: "menu.nameFlashcards" },
      { view: "earTraining", icon: Ear, key: "menu.earTraining" },
      { view: "rhythm", icon: Drum, key: "menu.rhythm" },
      { view: "metronome", icon: Timer, key: "menu.metronome" },
    ],
  },
];

export const Tools = ({ onNavigate }: { onNavigate: (view: View) => void }) => {
  const { t } = useTranslation();
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6">
      <h1 className="text-3xl font-bold">{t("nav.tools")}</h1>
      {SECTIONS.map(({ key, tools }) => (
        <section key={key} className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-muted-foreground">{t(key)}</h2>
          {tools.map(({ view, icon: Icon, key: labels }) => (
            <button
              key={view}
              type="button"
              onClick={() => onNavigate(view)}
              className="flex items-center gap-4 rounded-2xl border border-border bg-card p-4 text-left transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <Icon className="size-6 shrink-0" />
              <span className="flex-1">
                <span className="block font-semibold">{t(`${labels}.title`)}</span>
                <span className="block text-sm text-muted-foreground">
                  {t(`${labels}.description`)}
                </span>
              </span>
              <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
            </button>
          ))}
        </section>
      ))}
    </div>
  );
};
