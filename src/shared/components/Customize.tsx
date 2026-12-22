import { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";

// Settings of a free drill, folded away below the exercise.
export const Customize = ({ children }: { children: ReactNode }) => {
  const { t } = useTranslation();
  return (
    <details className="rounded-xl border border-border">
      <summary className="cursor-pointer px-4 py-3 font-medium text-foreground">
        {t("common.customize")}
      </summary>
      <div className="flex flex-col gap-5 px-4 pb-4">{children}</div>
    </details>
  );
};

interface ChipsProps {
  label: string;
  options: { id: string; label: string }[];
  active: string[];
  onChange: (active: string[]) => void;
}

// On/off choices, of which at least one stays on.
export const Chips = ({ label, options, active, onChange }: ChipsProps) => {
  const toggle = (id: string) => {
    const next = active.includes(id)
      ? active.filter((x) => x !== id)
      : [...active, id];
    if (next.length > 0) onChange(next);
  };
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-2">
      <span className="text-sm font-medium">{label}</span>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={active.includes(option.id)}
            onClick={() => toggle(option.id)}
            className={cn(
              "min-h-10 rounded-full border px-4 text-sm font-medium transition-colors",
              active.includes(option.id)
                ? "border-primary bg-primary/10 text-primary"
                : "border-border text-muted-foreground hover:bg-muted",
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
};
