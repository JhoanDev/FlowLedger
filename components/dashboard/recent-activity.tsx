"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { History, Inbox } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { SessionItem, SessionItemSkeleton } from "@/components/sessions/session-item";
import { duration, ease } from "@/lib/motion";
import type { ActivityEntry } from "@/types";

interface RecentActivityProps {
  data: ActivityEntry[] | null;
  isLoading: boolean;
  title?: string;
  emptyMessage?: string;
  /** Right side of the header (e.g. "back to recent"). */
  action?: React.ReactNode;
  /** Changes when the list source changes, to cross-fade between lists. */
  listKey?: string;
  onSessionDeleted?: () => void;
  /** Load failure: replaces the body with an error state. */
  error?: string | null;
  onRetry?: () => void;
}

export function RecentActivity({
  data,
  isLoading,
  title,
  emptyMessage,
  action,
  listKey = "recent",
  onSessionDeleted,
  error,
  onRetry,
}: RecentActivityProps) {
  const { t } = useTranslation();

  return (
    <Card className="flex min-h-[320px] flex-col md:h-full md:min-h-0">
      <CardHeader className="flex-row items-center justify-between gap-2">
        <CardTitle className="min-w-0">
          <History className="text-muted-foreground" />
          <span className="truncate">{title ?? t("dashboard.recentActivity")}</span>
        </CardTitle>
        {action}
      </CardHeader>
      <CardContent className="min-h-0 flex-1 px-2 pt-2 xl:px-3 xl:pt-2 md:overflow-y-auto">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={`${listKey}-${error ? "error" : isLoading ? "loading" : "ready"}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: duration.fast, ease: ease.out }}
            className="h-full"
          >
            {error ? (
              <ErrorState message={error} onRetry={onRetry} className="h-full" />
            ) : isLoading || !data ? (
              <div className="space-y-0.5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <SessionItemSkeleton key={i} />
                ))}
              </div>
            ) : data.length === 0 ? (
              <EmptyState icon={Inbox} title={emptyMessage ?? t("dashboard.noActivity")} className="h-full" size="sm" />
            ) : (
              <ul className="space-y-0.5">
                {data.map((activity) => (
                  <li key={activity.id}>
                    <SessionItem activity={activity} onDeleted={onSessionDeleted} />
                  </li>
                ))}
              </ul>
            )}
          </motion.div>
        </AnimatePresence>
      </CardContent>
    </Card>
  );
}
