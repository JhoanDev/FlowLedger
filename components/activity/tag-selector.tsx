"use client";

import { useTranslation } from "react-i18next";
import type { Tag } from "@/types";
import { PillSkeletons, PillsEmpty, PillsError, SelectablePill } from "./selectable-pill";

interface TagSelectorProps {
  selectedIds: number[];
  onChange: (ids: number[]) => void;
  tags: Tag[];
  isLoading: boolean;
  error?: string | null;
  onRetry?: () => void;
}

export function TagSelector({ selectedIds, onChange, tags, isLoading, error, onRetry }: TagSelectorProps) {
  const { t } = useTranslation();
  if (error) return <PillsError onRetry={onRetry} />;
  if (isLoading) return <PillSkeletons count={6} />;
  if (tags.length === 0) return <PillsEmpty message={t("session.noTagsYet")} />;

  const toggle = (id: number) =>
    onChange(selectedIds.includes(id) ? selectedIds.filter((x) => x !== id) : [...selectedIds, id]);

  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={t("session.tags")}>
      {tags.map((tag) => (
        <SelectablePill
          key={tag.id}
          label={tag.name}
          color={tag.color}
          selected={selectedIds.includes(tag.id)}
          onClick={() => toggle(tag.id)}
        />
      ))}
    </div>
  );
}
