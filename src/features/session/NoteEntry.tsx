import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Delete } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { NOTE_BASES } from "@/shared/music/notes";

interface NoteEntryProps {
  expected: string[]; // note names, without register
  given: number; // how many of the first notes are filled in
  onDone: (correct: boolean) => void;
}

// Names several notes in order, with a chance to correct before checking.
export const NoteEntry = ({ expected, given, onDone }: NoteEntryProps) => {
  const { t } = useTranslation();
  const [entered, setEntered] = useState(() => expected.slice(0, given));
  const [checked, setChecked] = useState(false);
  const full = entered.length === expected.length;

  const check = () => {
    setChecked(true);
    onDone(entered.every((note, i) => note === expected[i]));
  };

  return (
    <>
      <ol className="flex justify-center gap-1.5" aria-label={t("session.yourNotes")}>
        {expected.map((right, i) => {
          const wrong = checked && entered[i] !== right;
          return (
            <li
              key={i}
              className={cn(
                "flex min-h-14 min-w-0 max-w-16 flex-1 flex-col items-center justify-center rounded-xl border-2 text-base font-semibold",
                i === entered.length ? "border-primary-strong bg-accent" : "border-border",
                checked && !wrong && "border-green-500 text-green-700 dark:text-green-300",
                wrong && "border-red-500",
              )}
            >
              <span className={wrong ? "text-red-700 line-through dark:text-red-300" : ""}>
                {entered[i] ?? ""}
              </span>
              {wrong && (
                <span className="text-green-700 dark:text-green-300">{right}</span>
              )}
            </li>
          );
        })}
      </ol>
      {!checked && (
        <>
          <div className="grid grid-cols-4 gap-2.5">
            {NOTE_BASES.map((note) => (
              <Button
                key={note}
                variant="outline"
                className="h-14 text-base font-semibold"
                disabled={full}
                onClick={() => setEntered([...entered, note])}
              >
                {note}
              </Button>
            ))}
            <Button
              variant="ghost"
              className="h-14"
              aria-label={t("session.erase")}
              disabled={entered.length <= given}
              onClick={() => setEntered(entered.slice(0, -1))}
            >
              <Delete className="size-6" />
            </Button>
          </div>
          <Button size="lg" className="h-13 text-base" disabled={!full} onClick={check}>
            {t("session.check")}
          </Button>
        </>
      )}
    </>
  );
};
