import { ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";

// Settings of a free drill, folded away below the exercise.
export const Customize = ({ children }: { children: ReactNode }) => {
  const { t } = useTranslation();
  return (
    <details className="rounded-xl border border-border bg-card shadow-box">
      <summary className="cursor-pointer px-4 py-3 font-medium text-foreground">
        {t("common.customize")}
      </summary>
      <div className="flex flex-col gap-5 px-4 pb-4">{children}</div>
    </details>
  );
};

export interface ChoiceGroup {
  label: string;
  options: { id: string; label: string }[];
}

interface ChoiceListProps {
  label: string;
  groups: ChoiceGroup[];
  active: string[];
  onChange: (active: string[]) => void;
}

// Without case nor accents, to search.
const plain = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

// On/off choices in columns, of which at least one stays on.
export const ChoiceList = ({ label, groups, active, onChange }: ChoiceListProps) => {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  // "noires" also finds "Noire".
  const words = plain(search).split(/\s+/).map((word) => word.replace(/s$/, ""));
  const find = (withTitle: boolean) =>
    groups
      .map((group) => ({
        ...group,
        options: group.options.filter((option) => {
          const text = plain(withTitle ? `${group.label} ${option.label}` : option.label);
          return words.every((word) => text.includes(word));
        }),
      }))
      .filter((group) => group.options.length > 0);
  // A title only counts when no name matches: it would bring its whole column.
  const byName = find(false);
  const found = byName.length > 0 ? byName : find(true);

  const toggle = (id: string) => {
    const next = active.includes(id)
      ? active.filter((x) => x !== id)
      : [...active, id];
    if (next.length > 0) onChange(next);
  };

  return (
    <div role="group" aria-label={label} className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-medium">{label}</span>
        <span className="shrink-0 text-muted-foreground">
          {t("common.chosen", {
            count: active.length,
            total: groups.reduce((sum, group) => sum + group.options.length, 0),
          })}
        </span>
      </div>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t("common.search")}
          aria-label={t("common.search")}
          className="h-11 w-full rounded-lg border border-input bg-card pr-3 pl-9 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
      </div>
      <p role="status" className={found.length > 0 ? "sr-only" : "py-3 text-center text-sm text-muted-foreground"}>
        {found.length === 0 && t("common.noResult")}
      </p>
      {/* As many columns as fit: one on a phone, three on a wide screen. */}
      <div className="columns-[12rem] gap-4">
        {found.map((group) => (
          <fieldset key={group.label} className="mb-4 break-inside-avoid">
            <legend className="mb-1 w-full border-b border-border px-2 pb-1.5 text-sm font-semibold text-primary-strong">
              {group.label}
            </legend>
            {group.options.map((option) => (
              <label
                key={option.id}
                className={cn(
                  "flex min-h-10 cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm transition-colors hover:bg-accent has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                  active.includes(option.id) && "font-medium",
                )}
              >
                <input
                  type="checkbox"
                  checked={active.includes(option.id)}
                  onChange={() => toggle(option.id)}
                  className="size-4.5 shrink-0 cursor-pointer accent-primary outline-none"
                />
                {option.label}
              </label>
            ))}
          </fieldset>
        ))}
      </div>
    </div>
  );
};
