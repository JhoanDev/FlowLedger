/**
 * Locale-aware formatting helpers (Intl-based). Pure functions: pass `now`
 * explicitly (see hooks/use-now) so components stay render-pure.
 */

export type AppLocale = "pt-BR" | "en-US";

export function resolveLocale(language: string | undefined): AppLocale {
  return language?.toLowerCase().startsWith("pt") ? "pt-BR" : "en-US";
}

/** "2h 05m", "45m", "<1m". */
export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m`;
  if (m > 0) return `${m}m`;
  return "<1m";
}

/** Decimal hours with at most one fraction digit: "35.8h" / "35,8h". */
export function formatHours(hours: number, locale: AppLocale): string {
  const value = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(hours);
  return `${value}h`;
}

/** YYYY-MM-DD in the user's local timezone (matches SQLite `localtime`). */
export function toLocalISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Parses a YYYY-MM-DD string as local noon (DST/timezone safe). */
export function parseLocalDate(isoDate: string): Date {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1, 12);
}

/** Whole calendar days between two instants, in local time. */
export function calendarDayDiff(from: Date, to: Date): number {
  const a = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const b = new Date(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

function capitalize(s: string, locale: AppLocale): string {
  return s.charAt(0).toLocaleUpperCase(locale) + s.slice(1);
}

/** "Today", "Yesterday", "3 days ago", else "Mar 8" (with year if not current). */
export function formatRelativeDate(iso: string, locale: AppLocale, now: number): string {
  const date = new Date(iso);
  const today = new Date(now);
  const diff = calendarDayDiff(date, today);
  if (diff >= 0 && diff < 7) {
    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
    return capitalize(rtf.format(-diff, "day"), locale);
  }
  return formatShortDate(iso, locale, date.getFullYear() !== today.getFullYear());
}

export function formatShortDate(iso: string, locale: AppLocale, withYear = false): string {
  const date = iso.length === 10 ? parseLocalDate(iso) : new Date(iso);
  return date.toLocaleDateString(locale, {
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
  });
}

export function formatLongDate(date: Date, locale: AppLocale): string {
  return capitalize(
    date.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" }),
    locale
  );
}

export function formatTimeOfDay(iso: string, locale: AppLocale, hour12: boolean): string {
  return new Date(iso).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", hour12 });
}
