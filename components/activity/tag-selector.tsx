"use client";

import { useTranslation } from "react-i18next";
import type { Tag } from "@/types";
import { PillSkeletons, PillsEmpty, SelectablePill } from "./selectable-pill";

interface TagSelectorProps {
  selectedIds: number[];
  onChange: (ids: number[]) => void;
  tags: Tag[];
  isLoading: boolean;
}

export function TagSelector({ selectedIds, onChange, tags, isLoading }: TagSelectorProps) {
  const { t } = useTranslation();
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
