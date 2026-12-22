import { useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Download, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { exportBackup, readBackup, restoreBackup } from "@/shared/progress/backup";

function download() {
  const url = URL.createObjectURL(new Blob([exportBackup()], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `musicaa-${new Date().toLocaleDateString("sv")}.json`; // 2026-12-22
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

// Saves the progress to a file, and restores it on this device or another.
// `onRestored` must reload the app: it holds some of the replaced values.
export const Backup = ({ onRestored }: { onRestored: () => void }) => {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const [chosen, setChosen] = useState<Record<string, string> | null>(null);
  const [error, setError] = useState("");

  const choose = async (file?: File) => {
    if (!file) return;
    const data = readBackup(await file.text().catch(() => ""));
    setError(data ? "" : t("backup.invalid"));
    setChosen(data);
  };

  const restore = () => {
    if (restoreBackup(chosen!)) return onRestored();
    setChosen(null);
    setError(t("backup.full"));
  };

  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-semibold">{t("backup.title")}</h2>
      <p className="text-sm text-muted-foreground">{t("backup.hint")}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <Button variant="outline" className="h-12" onClick={download}>
          <Download className="size-5" />
          {t("backup.save")}
        </Button>
        <Button
          variant="outline"
          className="h-12"
          aria-describedby={error ? errorId : undefined}
          onClick={() => input.current?.click()}
        >
          <Upload className="size-5" />
          {t("backup.restore")}
        </Button>
      </div>
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          void choose(e.target.files?.[0]);
          e.target.value = ""; // the same file can be chosen again
        }}
      />
      {error && (
        <p id={errorId} role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
      <Dialog open={chosen !== null} onOpenChange={(open) => !open && setChosen(null)}>
        <DialogContent aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle className="pr-8 text-lg leading-snug">{t("backup.confirm")}</DialogTitle>
          </DialogHeader>
          <p className="text-base">{t("backup.warning")}</p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" className="h-12" onClick={() => setChosen(null)}>
              {t("backup.cancel")}
            </Button>
            <Button className="h-12" onClick={restore}>
              {t("backup.replace")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
};
