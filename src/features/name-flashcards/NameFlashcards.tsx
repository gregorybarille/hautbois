import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Info, ArrowUpRight, ArrowDownRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useTheme } from "@/shared/theme/ThemeProvider";
import { InstrumentConfig } from "../../shared/instruments";

// Arrows shown for each register above the middle octave.
const UP_ARROWS: Record<string, number> = {
  Aigu: 1,
  Suraigu: 2,
  "Contre-aigu": 3,
};

interface NameFlashcardsProps {
  instrument: InstrumentConfig;
}

export const NameFlashcards = ({ instrument }: NameFlashcardsProps) => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const NOTES = instrument.notes;
  const [currentNote, setCurrentNote] = useState<string>(NOTES[0]);
  const [isFingeringVisible, setIsFingeringVisible] = useState(false);

  const nextNote = () => {
    let nextIndex;
    do {
      nextIndex = Math.floor(Math.random() * NOTES.length);
    } while (NOTES[nextIndex] === currentNote && NOTES.length > 1);

    setCurrentNote(NOTES[nextIndex]);
    setIsFingeringVisible(false);
  };

  const renderNoteDisplay = (noteStr: string) => {
    // "Do Suraigu" -> "Do" + one arrow per octave away from the middle one
    const [noteName, register] = noteStr.split(" ");
    if (!register) return <span>{noteStr}</span>;
    const Arrow = register === "Grave" ? ArrowDownRight : ArrowUpRight;
    return (
      <span className="relative inline-flex items-center">
        <span>{noteName}</span>
        <span className="absolute left-full ml-2 flex -space-x-12">
          {Array.from({ length: UP_ARROWS[register] ?? 1 }, (_, i) => (
            <Arrow
              key={i}
              className={
                register === "Grave"
                  ? "size-20 text-red-500"
                  : "size-20 text-blue-500"
              }
              strokeWidth={2}
            />
          ))}
        </span>
      </span>
    );
  };

  return (
    <div className="mx-auto flex h-full w-full max-w-xl flex-col">
      <h2 className="mb-6 text-center text-2xl font-bold text-foreground sm:text-3xl">
        {t("menu.nameFlashcards.title")}
      </h2>

      <Dialog open={isFingeringVisible} onOpenChange={setIsFingeringVisible}>
        <div className="flex min-h-0 flex-1 items-center justify-center">
          <Card
            onClick={nextNote}
            className="relative flex aspect-[4/3] max-h-[60vh] w-full cursor-pointer items-center justify-center p-0 transition-colors select-none hover:border-primary/40"
          >
            <DialogTrigger asChild>
              <Button
                variant="ghost"
                size="icon-lg"
                onClick={(e) => e.stopPropagation()}
                aria-label={t("common.showFingering")}
                className="absolute top-4 right-4 z-10 rounded-full text-blue-600 dark:text-blue-400"
              >
                <Info className="size-6" />
              </Button>
            </DialogTrigger>
            <span className="text-7xl leading-none font-black text-blue-600 sm:text-8xl dark:text-blue-400">
              {renderNoteDisplay(currentNote)}
            </span>
            {/* No onClick: the click bubbles up to the card. */}
            <Button
              variant="ghost"
              className="absolute bottom-4 tracking-widest text-muted-foreground uppercase"
            >
              {t("common.next")}
            </Button>
          </Card>
        </div>

        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-xl">
              Doigté : {currentNote}
            </DialogTitle>
          </DialogHeader>
          <div className="flex max-h-[70vh] justify-center overflow-auto rounded-xl bg-card p-4">
            <instrument.NoteChart
              note={currentNote}
              height={360}
              darkMode={theme === "dark"}
            />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};
