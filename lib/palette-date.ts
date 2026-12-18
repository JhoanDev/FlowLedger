import { toLocalISODate } from "@/lib/format";
import type { DateFormatOption } from "@/types";

const normalize = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

/** Words understood as "today / yesterday / the day before", per language. */
const RELATIVE_WORDS: Record<string, number> = {
  today: 0,
  hoje: 0,
  hoy: 0,
  yesterday: 1,
  ontem: 1,
  ayer: 1,
  anteontem: 2,
};

function isRealDate(y: number, m: number, d: number): boolean {
  const date = new Date(y, m - 1, d, 12);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}

/**
 * Reads a date typed in the command palette and returns it as YYYY-MM-DD,
 * or null when the text is not a date. Accepts "today"/"yesterday" (and pt/es
 * equivalents), `YYYY-MM-DD`, and `d/m`, `d/m/yy`, `d/m/yyyy` (or `m/d` with
 * the US format). `/`, `-` and `.` work as separators; a missing year means
 * the current one.
 */
export function parsePaletteDate(query: string, now: Date, format: DateFormatOption): string | null {
  const q = normalize(query);
  if (!q) return null;

  if (q in RELATIVE_WORDS) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - RELATIVE_WORDS[q], 12);
    return toLocalISODate(d);
  }

  const iso = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(q);
  if (iso) {
    const [y, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
    return isRealDate(y, m, d) ? toLocalISODate(new Date(y, m - 1, d, 12)) : null;
  }

  const short = /^(\d{1,2})[-/.](\d{1,2})(?:[-/.](\d{2}|\d{4}))?$/.exec(q);
  if (!short) return null;
  const [a, b] = [Number(short[1]), Number(short[2])];
  const [day, month] = format === "BR" ? [a, b] : [b, a];
  let year = now.getFullYear();
  if (short[3]) year = short[3].length === 2 ? 2000 + Number(short[3]) : Number(short[3]);
  return isRealDate(year, month, day) ? toLocalISODate(new Date(year, month - 1, day, 12)) : null;
}
