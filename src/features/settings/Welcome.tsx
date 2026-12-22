import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { InstrumentId } from "@/shared/instruments";
import { LevelId } from "@/shared/curriculum/curriculum";
import { ProfileFields } from "./ProfileFields";

interface WelcomeProps {
  instrumentId: InstrumentId;
  onInstrumentChange: (id: InstrumentId) => void;
  onDone: (level: LevelId) => void;
  onTest: (level: LevelId) => void;
}

// First launch: the only two things the app needs to know.
export const Welcome = ({ instrumentId, onInstrumentChange, onDone, onTest }: WelcomeProps) => {
  const { t } = useTranslation();
  const [level, setLevel] = useState<LevelId>("1C1");
  return (
    <main className="h-dvh overflow-y-auto bg-background text-foreground">
      <div className="mx-auto flex min-h-full w-full max-w-md flex-col justify-center gap-7 p-6">
        <div>
          <h1 className="text-3xl font-bold">{t("welcome.title")}</h1>
          <p className="mt-2 text-muted-foreground">{t("welcome.text")}</p>
        </div>
        <ProfileFields
          instrumentId={instrumentId}
          level={level}
          onInstrumentChange={onInstrumentChange}
          onLevelChange={setLevel}
          onTest={() => onTest(level)}
        />
        <Button size="lg" className="h-14 text-lg" onClick={() => onDone(level)}>
          {t("welcome.start")}
        </Button>
      </div>
    </main>
  );
};
