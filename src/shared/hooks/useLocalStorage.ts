import { useCallback, useEffect, useState } from "react";

// Persist a piece of state to localStorage, kept in sync across tabs.
export function useLocalStorage<T>(key: string, defaultValue: T) {
  const readValue = useCallback((): T => {
    if (typeof window === "undefined") return defaultValue;
    try {
      const item = window.localStorage.getItem(key);
      const parsed: unknown = item ? JSON.parse(item) : defaultValue;
      // Ignore a damaged value of another type (null, object for a list…).
      return typeof parsed === typeof defaultValue &&
        Array.isArray(parsed) === Array.isArray(defaultValue)
        ? (parsed as T)
        : defaultValue;
    } catch {
      return defaultValue;
    }
  }, [key, defaultValue]);

  const [value, setValue] = useState<T>(readValue);

  const setStoredValue = useCallback(
    (newValue: T | ((prev: T) => T)) => {
      setValue((prev) => {
        const resolved =
          newValue instanceof Function ? newValue(prev) : newValue;
        try {
          window.localStorage.setItem(key, JSON.stringify(resolved));
        } catch {
          // Ignore write errors (e.g. private mode / quota).
        }
        return resolved;
      });
    },
    [key],
  );

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === key) setValue(readValue());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [key, readValue]);

  return [value, setStoredValue] as const;
}
