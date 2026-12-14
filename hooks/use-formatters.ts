import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useSettings } from "@/providers/settings-provider";
import {
  formatDuration,
  formatHours,
  formatRelativeDate,
  formatShortDate,
  formatTimeOfDay,
  resolveLocale,
} from "@/lib/format";

/** Formatters bound to the UI language and the 12h/24h preference. */
export function useFormatters() {
  const { i18n } = useTranslation();
  const { settings } = useSettings();
  const locale = resolveLocale(i18n.language);
  const hour12 = settings?.timeFormat === "12h";

  return useMemo(
    () => ({
      locale,
      hour12,
      duration: formatDuration,
      hours: (h: number) => formatHours(h, locale),
      relativeDate: (iso: string, now: number) => formatRelativeDate(iso, locale, now),
      shortDate: (iso: string, withYear?: boolean) => formatShortDate(iso, locale, withYear),
      time: (iso: string) => formatTimeOfDay(iso, locale, hour12),
    }),
    [locale, hour12]
  );
}
