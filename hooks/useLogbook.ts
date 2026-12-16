import { useState, useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { getCalendarDays, type CalendarDay } from "@/services/logbookService";
import { getActivitiesByDate } from "@/services/dashboard"; // Reuse detailed sessions fetcher
import type { ActivityEntry } from "@/types";
import { isTauri } from "@/services/tauri";
import { parseLocalDate, toLocalISODate } from "@/lib/format";
import { consumeIntent, subscribeIntent } from "@/lib/navigation-intent";

const errorMessage = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** The browser preview's mock data lives in March 2026; the desktop uses the real date. */
const referenceNow = () => (isTauri() ? new Date() : new Date("2026-03-18T00:00:00Z"));
const monthOf = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
/** Month of a local calendar day ("YYYY-MM-DD"), in the same UTC-midnight form. */
const monthOfDay = (isoDate: string) => {
  const d = parseLocalDate(isoDate);
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), 1));
};

/** Rendered by the static export (no Tauri there): the client corrects it after hydration. */
const PRERENDER_MONTH = new Date(Date.UTC(2026, 2, 1));

export function useLogbook() {
  const [currentMonth, setCurrentMonth] = useState<Date>(PRERENDER_MONTH);
  const [monthReady, setMonthReady] = useState(false);

  // Picking the month needs isTauri(), which differs between the prerendered
  // HTML and the client: decide after hydration, before the first paint.
  // An "open day X" intent (heatmap, consistency grid...) wins over today.
  // The consumed intent is kept in a ref: StrictMode runs this effect twice
  // and the second run must see the same intent, not "no intent".
  const initialIntent = useRef<ReturnType<typeof consumeIntent<"/logbook">> | undefined>(undefined);
  useLayoutEffect(() => {
    if (initialIntent.current === undefined) initialIntent.current = consumeIntent("/logbook");
    const intent = initialIntent.current;
    setCurrentMonth(intent ? monthOfDay(intent.date) : monthOf(referenceNow()));
    if (intent) setSelectedDate(intent.date);
    setMonthReady(true);
  }, []);

  // Same intent while the Logbook is already open.
  useEffect(
    () =>
      subscribeIntent("/logbook", (intent) => {
        setCurrentMonth(monthOfDay(intent.date));
        setSelectedDate(intent.date);
      }),
    []
  );

  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const [calendarDays, setCalendarDays] = useState<CalendarDay[]>([]);
  const [isLoadingCalendar, setIsLoadingCalendar] = useState(true);
  const [calendarError, setCalendarError] = useState<string | null>(null);

  const [selectedActivities, setSelectedActivities] = useState<ActivityEntry[]>([]);
  const [isLoadingActivities, setIsLoadingActivities] = useState(false);
  const [activitiesError, setActivitiesError] = useState<string | null>(null);

  // Ignore responses that arrive after the month/day changed again.
  const monthRequest = useRef(0);
  const dayRequest = useRef(0);

  /** `quiet` refreshes without the skeleton (after a deletion). */
  const loadMonth = useCallback(async (month: Date, quiet = false) => {
    const id = ++monthRequest.current;
    if (!quiet) setIsLoadingCalendar(true);
    setCalendarError(null);
    try {
      const days = await getCalendarDays(month.getUTCFullYear(), month.getUTCMonth());
      if (id === monthRequest.current) setCalendarDays(days);
    } catch (err) {
      console.error("Failed to fetch calendar days:", err);
      if (id === monthRequest.current) setCalendarError(errorMessage(err));
    } finally {
      if (id === monthRequest.current) setIsLoadingCalendar(false);
    }
  }, []);

  const loadActivities = useCallback(async (date: string | null) => {
    const id = ++dayRequest.current;
    setActivitiesError(null);
    if (!date) {
      setSelectedActivities([]);
      setIsLoadingActivities(false);
      return;
    }
    setIsLoadingActivities(true);
    try {
      const activities = await getActivitiesByDate(date);
      if (id === dayRequest.current) setSelectedActivities(activities);
    } catch (err) {
      console.error("Failed to fetch activities:", err);
      if (id === dayRequest.current) {
        setSelectedActivities([]);
        setActivitiesError(errorMessage(err));
      }
    } finally {
      if (id === dayRequest.current) setIsLoadingActivities(false);
    }
  }, []);

  // Fetch Calendar Days for the Month
  useEffect(() => {
    if (monthReady) loadMonth(currentMonth);
  }, [currentMonth, monthReady, loadMonth]);

  // Fetch Session Activities for Selected Date
  useEffect(() => {
    loadActivities(selectedDate);
  }, [selectedDate, loadActivities]);

  const nextMonth = useCallback(() => {
    setCurrentMonth((prev) => new Date(Date.UTC(prev.getUTCFullYear(), prev.getUTCMonth() + 1, 1)));
    setSelectedDate(null);
  }, []);

  const prevMonth = useCallback(() => {
    setCurrentMonth((prev) => new Date(Date.UTC(prev.getUTCFullYear(), prev.getUTCMonth() - 1, 1)));
    setSelectedDate(null);
  }, []);

  const goToToday = useCallback(() => {
    const now = referenceNow();
    setCurrentMonth(monthOf(now));
    // Local calendar date (toISOString() is UTC and can be off by one near midnight).
    setSelectedDate(isTauri() ? toLocalISODate(now) : now.toISOString().split("T")[0]);
  }, []);

  /** After a deletion: refresh the day list and the month totals. */
  const refetchActivities = useCallback(async () => {
    await loadActivities(selectedDate);
    await loadMonth(currentMonth, true);
  }, [selectedDate, currentMonth, loadActivities, loadMonth]);

  const retryCalendar = useCallback(() => loadMonth(currentMonth), [currentMonth, loadMonth]);
  const retryActivities = useCallback(() => loadActivities(selectedDate), [selectedDate, loadActivities]);

  return {
    currentMonth,
    calendarDays,
    isLoadingCalendar,
    calendarError,
    retryCalendar,
    selectedDate,
    setSelectedDate,
    selectedActivities,
    isLoadingActivities,
    activitiesError,
    retryActivities,
    nextMonth,
    prevMonth,
    goToToday,
    refetchActivities,
  };
}
