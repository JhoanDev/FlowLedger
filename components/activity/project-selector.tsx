"use client";

import { useTranslation } from "react-i18next";
import type { Project } from "@/types";
import { PillSkeletons, PillsEmpty, PillsError, SelectablePill } from "./selectable-pill";

interface ProjectSelectorProps {
  value: number | null;
  onChange: (projectId: number | null) => void;
  projects: Project[];
  isLoading: boolean;
  error?: string | null;
  onRetry?: () => void;
}

export function ProjectSelector({ value, onChange, projects, isLoading, error, onRetry }: ProjectSelectorProps) {
  const { t } = useTranslation();
  if (error) return <PillsError onRetry={onRetry} />;
  if (isLoading) return <PillSkeletons count={4} />;
  if (projects.length === 0) return <PillsEmpty message={t("session.noProjectsYet")} />;

  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={t("session.project")}>
      {projects.map((proj) => (
        <SelectablePill
          key={proj.id}
          label={proj.name}
          color={proj.color}
          selected={value === proj.id}
          onClick={() => onChange(value === proj.id ? null : proj.id)}
        />
      ))}
    </div>
  );
}
