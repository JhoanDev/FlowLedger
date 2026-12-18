"use client";

import * as React from "react";
import { getSettings, updateSettings } from "@/services/settingsService";
import type { AppSettings, ThemeOption, LanguageOption } from "@/types";
import i18n from "@/lib/i18n";

interface SettingsContextType {
  settings: AppSettings | null;
  isLoading: boolean;
  /** Reading the saved settings failed; the defaults are in use. */
  loadError: string | null;
  updateSetting: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => Promise<void>;
}

const SettingsContext = React.createContext<SettingsContextType | undefined>(undefined);

/** Same defaults the backend seeds in `migrations.rs`. */
const DEFAULT_SETTINGS: AppSettings = {
  theme: "system",
  language: "en",
  timeFormat: "24h",
  dateFormat: "BR",
  strictModeDefault: false,
  notificationsEnabled: true,
};

function applyThemeClass(theme: ThemeOption) {
  const root = window.document.documentElement;
  const resolved =
    theme === "system"
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light"
      : theme;
  root.classList.remove("light", "dark");
  root.classList.add(resolved);
  root.style.colorScheme = resolved;
}

function applyLanguage(language: LanguageOption) {
  // Map the app's LanguageOption to i18n locale keys. A saved value we no
  // longer ship (e.g. "es") falls back to English.
  const localeMap: Record<LanguageOption, string> = {
    en: "en",
    pt: "pt-BR",
  };
  const locale = localeMap[language] ?? localeMap.en;
  i18n.changeLanguage(locale);
  window.document.documentElement.lang = locale;
}

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = React.useState<AppSettings | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let mounted = true;
    const apply = (data: AppSettings) => {
      setSettings(data);
      applyThemeClass(data.theme);
      applyLanguage(data.language);
    };
    getSettings()
      .then((data) => {
        if (mounted) apply(data);
      })
      .catch((err) => {
        // Never leave the app stuck on the splash: start with the defaults.
        console.error("Failed to load settings:", err);
        if (mounted) {
          setLoadError(err instanceof Error ? err.message : String(err));
          apply(DEFAULT_SETTINGS);
        }
      })
      .finally(() => {
        if (mounted) setIsLoading(false);
      });
    return () => { mounted = false; };
  }, []);

  // While on "system", follow live OS light/dark changes.
  const theme = settings?.theme;
  React.useEffect(() => {
    if (theme !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyThemeClass("system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [theme]);

  const updateSetting = async <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    if (!settings) return;
    
    // Optimistic update
    const newSettings = { ...settings, [key]: value };
    setSettings(newSettings);
    
    if (key === "theme") {
      applyThemeClass(value as ThemeOption);
    }
    if (key === "language") {
      applyLanguage(value as LanguageOption);
    }

    try {
      await updateSettings(newSettings);
    } catch (e) {
      console.error("Failed to update setting:", e);
      // Revert everything the optimistic update touched, then let the caller report it.
      setSettings(settings);
      if (key === "theme") applyThemeClass(settings.theme);
      if (key === "language") applyLanguage(settings.language);
      throw e;
    }
  };

  return (
    <SettingsContext.Provider value={{ settings, isLoading, loadError, updateSetting }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const context = React.useContext(SettingsContext);
  if (context === undefined) {
    throw new Error("useSettings must be used within a SettingsProvider");
  }
  return context;
}

