"use client";

import * as React from "react";

const ELDER_MODE_STORAGE_KEY = "careos_elder_mode";
const ELDER_MODE_CLASS = "elder-friendly";

interface ElderModeContextValue {
  isElderMode: boolean;
  setElderMode: (enabled: boolean) => void;
  toggleElderMode: () => void;
}

const ElderModeContext = React.createContext<ElderModeContextValue>({
  isElderMode: false,
  setElderMode: () => {},
  toggleElderMode: () => {},
});

function readStoredElderMode(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const stored = window.localStorage?.getItem(ELDER_MODE_STORAGE_KEY);
    if (stored === "true" || stored === "false") {
      return stored === "true";
    }
  } catch {
    // Fall back to cookie check if localStorage is restricted.
  }
  const match = document.cookie.match(/(?:^|;\s*)careos_elder_mode=(true|false)/);
  return match?.[1] === "true";
}

function applyElderModeToDom(enabled: boolean): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.classList.toggle(ELDER_MODE_CLASS, enabled);
  if (enabled) {
    root.setAttribute("data-elder-mode", "true");
  } else {
    root.removeAttribute("data-elder-mode");
  }
}

export function ElderModeProvider({ children }: { children: React.ReactNode }) {
  const [isElderMode, setIsElderModeState] = React.useState(false);

  React.useEffect(() => {
    const initial = readStoredElderMode();
    setIsElderModeState(initial);
    applyElderModeToDom(initial);
  }, []);

  const setElderMode = React.useCallback((enabled: boolean) => {
    setIsElderModeState(enabled);
    applyElderModeToDom(enabled);
    if (typeof window !== "undefined") {
      try {
        window.localStorage?.setItem(ELDER_MODE_STORAGE_KEY, String(enabled));
      } catch {
        // Ignore storage quota errors in restricted sandboxes.
      }
      document.cookie = `careos_elder_mode=${String(enabled)}; path=/; max-age=31536000; SameSite=Lax`;
    }
  }, []);

  const toggleElderMode = React.useCallback(() => {
    setElderModeStateAndPersist(setIsElderModeState, setElderMode);
  }, [setElderMode]);

  const value = React.useMemo(
    () => ({ isElderMode, setElderMode, toggleElderMode }),
    [isElderMode, setElderMode, toggleElderMode]
  );

  return <ElderModeContext.Provider value={value}>{children}</ElderModeContext.Provider>;
}

function setElderModeStateAndPersist(
  setState: React.Dispatch<React.SetStateAction<boolean>>,
  persist: (enabled: boolean) => void
) {
  setState((prev) => {
    const next = !prev;
    persist(next);
    return next;
  });
}

export function useElderMode(): ElderModeContextValue {
  return React.useContext(ElderModeContext);
}
