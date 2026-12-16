"use client";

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

  return (
    <AppLayout title={t("logbook.title")} subtitle={t("logbook.subtitle")}>
      <div className="grid h-auto w-full grid-cols-1 gap-4 lg:h-full lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] xl:gap-6">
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

        <div className="min-h-0 min-w-0">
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
