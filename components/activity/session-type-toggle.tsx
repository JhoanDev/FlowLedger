"use client";

import { BookOpen, Briefcase } from "lucide-react";
import { useTranslation } from "react-i18next";
import { SegmentedControl } from "@/components/ui/segmented-control";
import type { SessionType } from "@/types";

interface SessionTypeToggleProps {
  value: SessionType;
  onChange: (value: SessionType) => void;
}

/** Work/Study switch. Fill colour follows the parent's theme-work / theme-study class. */
export function SessionTypeToggle({ value, onChange }: SessionTypeToggleProps) {
  const { t } = useTranslation();
  return (
    <SegmentedControl<SessionType>
      fullWidth
      tone="primary"
      value={value}
      onChange={onChange}
      aria-label={t("session.sessionType")}
      options={[
        { value: "WORK", label: t("session.work"), icon: Briefcase },
        { value: "STUDY", label: t("session.study"), icon: BookOpen },
      ]}
    />
  );
}
