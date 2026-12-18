"use client";

import * as React from "react";
import { AppLayout } from "@/components/layout/app-layout";
import { LogbookCalendar } from "@/components/logbook/logbook-calendar";
import { SessionReviewList } from "@/components/logbook/session-review-list";
import { useLogbook } from "@/hooks/useLogbook";
import { useTranslation } from "react-i18next";

export default function LogbookPage() {
  const {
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
  } = useLogbook();
  const { t } = useTranslation();

  // Stacked layout (narrow): the list sits below the calendar, so bring it into view on pick.
  const listRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const list = listRef.current;
    if (!selectedDate || !list?.parentElement) return;
    const stacked = getComputedStyle(list.parentElement).gridTemplateColumns.split(" ").length === 1;
    if (!stacked) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    list.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }, [selectedDate]);

  return (
    <AppLayout title={t("logbook.title")} subtitle={t("logbook.subtitle")} fit>
      {/* Desktop: no page scroll. Calendar and day list share the height; the day list scrolls inside its card. */}
      <div className="grid grid-cols-1 gap-4 @4xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] desktop:min-h-0 desktop:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] desktop:grid-rows-[minmax(0,1fr)] xl:gap-6">
        <div className="min-h-0 min-w-0">
          <LogbookCalendar
            currentMonth={currentMonth}
            days={calendarDays}
            isLoading={isLoadingCalendar}
            error={calendarError}
            onRetry={retryCalendar}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            onNextMonth={nextMonth}
            onPrevMonth={prevMonth}
            onGoToToday={goToToday}
          />
        </div>

        <div ref={listRef} className="min-h-0 min-w-0 scroll-mt-2">
          <SessionReviewList
            date={selectedDate}
            activities={selectedActivities}
            isLoading={isLoadingActivities}
            error={activitiesError}
            onRetry={retryActivities}
            onSessionDeleted={refetchActivities}
          />
        </div>
      </div>
    </AppLayout>
  );
}
