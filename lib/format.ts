/**
 * Locale-aware formatting helpers (Intl-based). Pure functions: pass `now`
 * explicitly (see hooks/use-now) so components stay render-pure.
 */

export type AppLocale = "pt-BR" | "en-US";

/* ─── Cached Intl formatters ───────────────────────────────────────
   Building an Intl formatter is far more expensive than using one, and
   toLocaleDateString() builds a new one on every call. Lists and grids
   format dozens of values per render, so formatters are memoized by
   locale + options. Output is identical to the uncached calls. */

const dateFormatters = new Map<string, Intl.DateTimeFormat>();
const numberFormatters = new Map<string, Intl.NumberFormat>();
const relativeFormatters = new Map<string, Intl.RelativeTimeFormat>();

function cached<F, O>(cache: Map<string, F>, locale: string, options: O, create: () => F): F {
  const key = `${locale}|${JSON.stringify(options)}`;
  let formatter = cache.get(key);
  if (!formatter) {
    formatter = create();
    cache.set(key, formatter);
  }
  return formatter;
}

export function getDateFormatter(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  return cached(dateFormatters, locale, options, () => new Intl.DateTimeFormat(locale, options));
}

export function getNumberFormatter(locale: string, options: Intl.NumberFormatOptions = {}): Intl.NumberFormat {
  return cached(numberFormatters, locale, options, () => new Intl.NumberFormat(locale, options));
}

function getRelativeFormatter(locale: string, options: Intl.RelativeTimeFormatOptions): Intl.RelativeTimeFormat {
  return cached(relativeFormatters, locale, options, () => new Intl.RelativeTimeFormat(locale, options));
}

/** Same output as `date.toLocaleDateString(locale, options)` (options must name date fields). */
export function formatDate(date: Date, locale: string, options: Intl.DateTimeFormatOptions): string {
  return getDateFormatter(locale, options).format(date);
}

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
  const value = getNumberFormatter(locale, { maximumFractionDigits: 1 }).format(hours);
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
    return capitalize(getRelativeFormatter(locale, { numeric: "auto" }).format(-diff, "day"), locale);
  }
  return formatShortDate(iso, locale, date.getFullYear() !== today.getFullYear());
}

export function formatShortDate(iso: string, locale: AppLocale, withYear = false): string {
  const date = iso.length === 10 ? parseLocalDate(iso) : new Date(iso);
  return formatDate(
    date,
    locale,
    withYear ? { day: "numeric", month: "short", year: "numeric" } : { day: "numeric", month: "short" }
  );
}

export function formatLongDate(date: Date, locale: AppLocale): string {
  return capitalize(
    formatDate(date, locale, { weekday: "long", day: "numeric", month: "long" }),
    locale
  );
}

export function formatTimeOfDay(iso: string, locale: AppLocale, hour12: boolean): string {
  return getDateFormatter(locale, { hour: "2-digit", minute: "2-digit", hour12 }).format(new Date(iso));
}
