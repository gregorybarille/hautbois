import { useTranslation } from "react-i18next";
import { ThemeToggle } from "@/shared/components";
import { Backup } from "./Backup";
import { Profile, ProfileFields } from "./ProfileFields";

export const Settings = (profile: Profile) => {
  const { t } = useTranslation();
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-7">
      <h1 className="text-3xl font-bold">{t("nav.settings")}</h1>
      <ProfileFields {...profile} />
      <div className="flex items-center justify-between">
        <span className="font-semibold">{t("settings.theme")}</span>
        <ThemeToggle />
      </div>
      <Backup onRestored={() => window.location.reload()} />
    </div>
  );
};
