import { ReactNode, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { CalendarCheck, ChevronLeft, LucideIcon, Map, Music, Settings, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const TOOL_VIEWS = [
  "scoreFlashcards",
  "nameFlashcards",
  "fingeringHelper",
  "scales",
  "earTraining",
  "rhythm",
  "metronome",
  "placement",
] as const;
const VIEWS = ["today", "path", "tools", "settings", "session", ...TOOL_VIEWS] as const;
export type View = (typeof VIEWS)[number];

export const isView = (value: string): value is View =>
  (VIEWS as readonly string[]).includes(value);

const TABS: { view: View; icon: LucideIcon }[] = [
  { view: "today", icon: CalendarCheck },
  { view: "path", icon: Map },
  { view: "tools", icon: Wrench },
];

interface AppShellProps {
  view: View;
  onViewChange: (view: View) => void;
  children: ReactNode;
}

export const AppShell = ({ view, onViewChange, children }: AppShellProps) => {
  const { t } = useTranslation();
  const isTool = (TOOL_VIEWS as readonly string[]).includes(view);
  const activeTab = isTool ? "tools" : view;

  // A new screen starts at its top, not where the last one was scrolled to, and
  // takes the focus if the button that opened it is gone.
  const scroller = useRef<HTMLElement>(null);
  const shown = useRef(view);
  useEffect(() => {
    if (!scroller.current || shown.current === view) return;
    shown.current = view;
    scroller.current.scrollTop = 0;
    if (document.activeElement === document.body) scroller.current.focus();
  }, [view]);

  // In the header of phones; wide screens have it in the menu.
  const settings = (
    <Button
      variant={view === "settings" ? "secondary" : "ghost"}
      size="icon-lg"
      className="size-11"
      onClick={() => onViewChange("settings")}
      aria-label={t("nav.settings")}
      aria-current={view === "settings" ? "page" : undefined}
    >
      <Settings className="size-5" />
    </Button>
  );

  const logo = (
    <span className="rounded-lg bg-primary p-1.5 text-primary-foreground">
      <Music className="size-5" />
    </span>
  );

  const menuItem = ({ view: tab, icon: Icon }: (typeof TABS)[number], className?: string) => (
    <button
      key={tab}
      type="button"
      onClick={() => onViewChange(tab)}
      aria-current={activeTab === tab ? "page" : undefined}
      className={cn(
        "flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none focus-visible:ring-inset md:min-h-11 md:flex-none md:flex-row md:justify-start md:gap-3 md:rounded-lg md:px-3 md:text-sm",
        className,
        activeTab === tab
          ? "text-primary-strong md:bg-primary md:text-primary-foreground"
          : "text-muted-foreground hover:text-foreground md:hover:bg-accent",
      )}
    >
      <span
        className={cn(
          "rounded-full px-4 py-0.5 md:p-0",
          activeTab === tab && "bg-primary/25 md:bg-transparent",
        )}
      >
        <Icon className="size-6 md:size-5" strokeWidth={activeTab === tab ? 2.5 : 2} />
      </span>
      {t(`nav.${tab}`)}
    </button>
  );

  return (
    <div className="flex h-dvh flex-col bg-background text-foreground md:flex-row-reverse">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex min-h-14 items-center justify-between px-2 md:hidden">
          <span className="flex items-center gap-2 px-2 text-lg font-semibold">
            {logo}
            {t("app.title")}
          </span>
          {settings}
        </header>
        <main
          ref={scroller}
          tabIndex={-1}
          className="min-h-0 flex-1 overflow-auto p-4 outline-none sm:p-6"
        >
          {isTool && (
            <Button
              variant="ghost"
              className="-ml-2 mb-2 h-11"
              onClick={() => onViewChange("tools")}
            >
              <ChevronLeft className="size-5" />
              {t("nav.tools")}
            </Button>
          )}
          {children}
        </main>
      </div>

      {/* Tabs: along the bottom on phones, down the side on wide screens. */}
      <nav
        aria-label={t("nav.title")}
        className="flex border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:w-44 md:flex-col md:gap-1 md:border-t-0 md:border-r md:p-4"
      >
        <span className="hidden items-center gap-1.5 px-1.5 pb-5 text-lg font-semibold md:flex">
          {logo}
          {t("app.title")}
        </span>
        {TABS.map((tab) => menuItem(tab))}
        {menuItem({ view: "settings", icon: Settings }, "mt-auto hidden md:flex")}
      </nav>
    </div>
  );
};
