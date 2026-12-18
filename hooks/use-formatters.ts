import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useSettings } from "@/providers/settings-provider";
import {
  formatDuration,
  formatDayMonth,
  formatHours,
  formatLongDate,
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
  const order = settings?.dateFormat ?? "BR";

  return useMemo(
    () => ({
      locale,
      hour12,
      duration: formatDuration,
      hours: (h: number) => formatHours(h, locale),
      dateFormat: order,
      relativeDate: (iso: string, now: number) => formatRelativeDate(iso, locale, now, order),
      shortDate: (iso: string, withYear?: boolean) => formatShortDate(iso, locale, withYear, order),
      /** "Wednesday, March 18" / "Wednesday, 18 March" (preference-aware). */
      longDate: (date: Date) => formatLongDate(date, locale, order),
      /** "Wed, Mar 18" / "Wed, 18 Mar"; `long` spells weekday and month out. */
      dayMonth: (date: Date, opts?: { long?: boolean }) =>
        formatDayMonth(date, locale, order, opts?.long ? { weekday: "long", month: "long" } : { weekday: "short" }),
      /** "Mar 18" / "18 Mar" without weekday. */
      dayMonthShort: (date: Date) => formatDayMonth(date, locale, order),
      time: (iso: string) => formatTimeOfDay(iso, locale, hour12),
    }),
    [locale, hour12, order]
  );
}
