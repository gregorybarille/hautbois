import { useTranslation } from "react-i18next";
import { ChevronRight, Drum, Ear, FileText, HandMetal, ListMusic, ClipboardCheck, LucideIcon, Music, Timer } from "lucide-react";
import { cn } from "@/lib/utils";
import { View } from "@/shared/components";
import { FamilyId } from "@/shared/curriculum/curriculum";

type Tool = { view: View; icon: LucideIcon; key: string; family?: FamilyId };

const SECTIONS: { key: string; tools: Tool[] }[] = [
  {
    key: "tools.assess",
    tools: [{ view: "placement", icon: ClipboardCheck, key: "menu.placement" }],
  },
  {
    key: "tools.lookUp",
    tools: [
      { view: "fingeringHelper", icon: HandMetal, key: "menu.fingeringHelper", family: "instrument" },
      { view: "scales", icon: ListMusic, key: "menu.scales", family: "keys" },
    ],
  },
  {
    key: "tools.freePractice",
    tools: [
      { view: "scoreFlashcards", icon: Music, key: "menu.scoreFlashcards", family: "reading" },
      { view: "nameFlashcards", icon: FileText, key: "menu.nameFlashcards", family: "instrument" },
      { view: "earTraining", icon: Ear, key: "menu.earTraining", family: "ear" },
      { view: "rhythm", icon: Drum, key: "menu.rhythm", family: "rhythm" },
      { view: "metronome", icon: Timer, key: "menu.metronome", family: "rhythm" },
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
          {tools.map(({ view, icon: Icon, key: labels, family }) => (
            <button
              key={view}
              type="button"
              onClick={() => onNavigate(view)}
              className="flex items-center gap-4 rounded-2xl border border-border bg-card p-4 text-left shadow-box transition-colors hover:border-primary focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <span
                data-tone={family}
                className={cn(
                  "shrink-0 rounded-xl p-2.5",
                  family ? "bg-tint text-tone" : "bg-primary text-primary-foreground",
                )}
              >
                <Icon className="size-6" />
              </span>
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
