import { unsavedPlacement } from "@/shared/curriculum/placement";

// Everything the app keeps on this device, as a file to restore elsewhere.
// Other sites can share this storage: only the app's own keys are touched.
const APP = "musicaa";
// Not in the first copies: kept when a copy has none.
const DRILL_KEYS = ["ear-enabled-intervals", "rhythm-enabled-cells"];
const isOwnKey = (key: string) => /^(hautbois-|srs2-)/.test(key) || DRILL_KEYS.includes(key);

const ownKeys = () => Object.keys(window.localStorage).filter(isOwnKey);

export const exportBackup = (): string =>
  JSON.stringify({
    app: APP,
    data: {
      ...Object.fromEntries(ownKeys().map((key) => [key, window.localStorage.getItem(key)])),
      ...unsavedPlacement(),
    },
  });

// The saved values of a backup file, or null if it is not one.
export function readBackup(text: string): Record<string, string> | null {
  try {
    const { app, data } = JSON.parse(text);
    if (app !== APP || !data || typeof data !== "object") return null;
    const entries = Object.entries(data);
    const valid = entries.every(([key, value]) => isOwnKey(key) && typeof value === "string");
    return valid && entries.length > 0 ? (data as Record<string, string>) : null;
  } catch {
    return null;
  }
}

// Replaces what is on this device. If it does not fit, nothing changes.
export function restoreBackup(data: Record<string, string>): boolean {
  const replaceWith = (values: Record<string, string>) => {
    ownKeys().forEach((key) => window.localStorage.removeItem(key));
    Object.entries(values).forEach(([key, value]) => window.localStorage.setItem(key, value));
  };
  const before = Object.fromEntries(
    ownKeys().map((key) => [key, window.localStorage.getItem(key)!]),
  );
  try {
    const drills = Object.entries(before).filter(([key]) => DRILL_KEYS.includes(key));
    replaceWith({ ...Object.fromEntries(drills), ...data });
    return true;
  } catch {
    replaceWith(before);
    return false;
  }
}
