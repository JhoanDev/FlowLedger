"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { FolderGit2, Tag as TagIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { AppLayout } from "@/components/layout/app-layout";
import { ListManager } from "@/components/projects/list-manager";
import { FilteredSessionsView } from "@/components/projects/filtered-sessions-view";
import { Card } from "@/components/ui/card";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { cn } from "@/lib/utils";
import { duration } from "@/lib/motion";
import { useAsync } from "@/hooks/use-async";
import { useToast } from "@/providers/toast-provider";
import { getProjects, createProject, updateProject, deleteProject, archiveProject, unarchiveProject } from "@/services/projects";
import { getTags, createTag, updateTag, deleteTag } from "@/services/tags";
import type { Project, Tag } from "@/types";
import { useIntent } from "@/lib/navigation-intent";

type Tab = "PROJECTS" | "TAGS";

export default function ProjectsPage() {
  const { t } = useTranslation();
  const toast = useToast();
  const [showArchived, setShowArchived] = React.useState(false);
  const projectsQuery = useAsync(() => getProjects(showArchived), [showArchived]);
  const tagsQuery = useAsync(getTags);

  const [projects, setProjects] = React.useState<Project[]>([]);
  const [tags, setTags] = React.useState<Tag[]>([]);
  const [activeTab, setActiveTab] = React.useState<Tab>("PROJECTS");
  const [selectedProjectId, setSelectedProjectId] = React.useState<number | null>(null);
  const [selectedTagId, setSelectedTagId] = React.useState<number | null>(null);

  // "Open project/tag X" from other screens (chips, rankings, goals...).
  useIntent("/projects", (intent) => {
    setActiveTab(intent.tab);
    if (intent.tab === "PROJECTS") setSelectedProjectId(intent.projectId ?? null);
    else setSelectedTagId(intent.tagId ?? null);
  });

  React.useEffect(() => {
    if (projectsQuery.data) setProjects(projectsQuery.data);
  }, [projectsQuery.data]);

  React.useEffect(() => {
    if (tagsQuery.data) setTags(tagsQuery.data);
  }, [tagsQuery.data]);

  /* Create / edit errors propagate to the ListManager (inline message). */
  const handleAddProject = async (name: string, color: string) => {
    const created = await createProject(name, color);
    setProjects((prev) => [...prev, created]);
    toast.success(t("projects.projectCreated"));
  };

  const handleEditProject = async (id: number, data: { name?: string; color?: string }) => {
    const updated = await updateProject(id, data);
    setProjects((prev) => prev.map((p) => (p.id === id ? updated : p)));
  };

  const handleRemoveProject = async (id: number) => {
    try {
      await deleteProject(id);
      setProjects((prev) => prev.filter((p) => p.id !== id));
      toast.success(t("projects.projectDeleted"));
    } catch (err) {
      toast.error(t("projects.deleteFailed"), t("toast.tryAgain"));
      throw err;
    }
  };

  const setProjectArchived = async (id: number, archived: boolean) => {
    try {
      await (archived ? archiveProject(id) : unarchiveProject(id));
    } catch (err) {
      toast.error(t("projects.archiveFailed"), err instanceof Error ? err.message : t("toast.tryAgain"));
      throw err;
    }
    setProjects((prev) =>
      !showArchived && archived
        ? prev.filter((p) => p.id !== id)
        : prev
            .map((p) => (p.id === id ? { ...p, archived } : p))
            .sort((a, b) => Number(a.archived) - Number(b.archived) || a.name.localeCompare(b.name))
    );
    if (archived && !showArchived) setSelectedProjectId((cur) => (cur === id ? null : cur));
  };

  const handleArchiveProject = async (id: number) => {
    await setProjectArchived(id, true);
    toast({
      title: t("projects.projectArchived"),
      variant: "success",
      action: { label: t("toast.undo"), onClick: () => setProjectArchived(id, false).then(() => projectsQuery.refetch(), () => {}) },
    });
  };

  const handleUnarchiveProject = async (id: number) => {
    await setProjectArchived(id, false);
    toast.success(t("projects.projectRestored"));
  };

  const handleAddTag = async (name: string, color: string) => {
    const created = await createTag(name, color);
    setTags((prev) => [...prev, created]);
    toast.success(t("projects.tagCreated"));
  };

  const handleEditTag = async (id: number, data: { name?: string; color?: string }) => {
    const updated = await updateTag(id, data);
    setTags((prev) => prev.map((x) => (x.id === id ? updated : x)));
  };

  const handleRemoveTag = async (id: number) => {
    try {
      await deleteTag(id);
      setTags((prev) => prev.filter((x) => x.id !== id));
      toast.success(t("projects.tagDeleted"));
    } catch (err) {
      toast.error(t("projects.deleteFailed"), t("toast.tryAgain"));
      throw err;
    }
  };

  const viewer = (() => {
    if (activeTab === "PROJECTS" && selectedProjectId !== null) {
      const p = projects.find((x) => x.id === selectedProjectId);
      if (p) return { type: "PROJECT" as const, id: p.id, name: p.name, color: p.color };
    }
    if (activeTab === "TAGS" && selectedTagId !== null) {
      const tag = tags.find((x) => x.id === selectedTagId);
      if (tag) return { type: "TAG" as const, id: tag.id, name: tag.name, color: tag.color };
    }
    return null;
  })();

  const count = (n: number) => <span className="ml-0.5 tabular-nums opacity-70">{n}</span>;

  return (
    <AppLayout title={t("projects.title")} subtitle={t("projects.clickToFilter")} fit>
      {/* Desktop: no page scroll. The registry and the session history sit side by side; each scrolls inside its card. */}
      <div className="grid grid-cols-1 gap-4 @4xl:grid-cols-[minmax(20rem,2fr)_3fr] desktop:min-h-0 desktop:grid-cols-[minmax(18rem,2fr)_3fr] desktop:grid-rows-[minmax(0,1fr)] xl:gap-6">
        <Card
          className={cn(
            "flex min-h-[26rem] flex-col desktop:h-full desktop:min-h-0 desktop:overflow-hidden",
            activeTab === "PROJECTS" ? "theme-work" : "theme-study"
          )}
        >
          <div className="shrink-0 p-4 xl:p-5">
            <SegmentedControl<Tab>
              fullWidth
              tone="primary"
              value={activeTab}
              onChange={setActiveTab}
              aria-label={t("projects.registry")}
              options={[
                { value: "PROJECTS", label: <>{t("projects.projects")}{!projectsQuery.error && count(projects.length)}</>, icon: FolderGit2 },
                { value: "TAGS", label: <>{t("projects.tags")}{!tagsQuery.error && count(tags.length)}</>, icon: TagIcon },
              ]}
            />
          </div>

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, x: activeTab === "PROJECTS" ? -8 : 8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: duration.base }}
              className="min-h-0 flex-1"
            >
              {activeTab === "PROJECTS" ? (
                <ListManager
                  kind="project"
                  items={projects}
                  isLoading={projectsQuery.isLoading}
                  error={projectsQuery.error}
                  onRetry={projectsQuery.refetch}
                  onAdd={handleAddProject}
                  onEdit={handleEditProject}
                  onRemove={handleRemoveProject}
                  onArchive={handleArchiveProject}
                  onUnarchive={handleUnarchiveProject}
                  showArchived={showArchived}
                  onShowArchivedChange={setShowArchived}
                  selectedId={selectedProjectId}
                  onSelect={setSelectedProjectId}
                />
              ) : (
                <ListManager
                  kind="tag"
                  items={tags}
                  isLoading={tagsQuery.isLoading}
                  error={tagsQuery.error}
                  onRetry={tagsQuery.refetch}
                  onAdd={handleAddTag}
                  onEdit={handleEditTag}
                  onRemove={handleRemoveTag}
                  selectedId={selectedTagId}
                  onSelect={setSelectedTagId}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </Card>

        <div className="min-h-0 min-w-0 desktop:h-full">
          <FilteredSessionsView
            type={viewer?.type ?? null}
            id={viewer?.id ?? null}
            itemName={viewer?.name ?? ""}
            itemColor={viewer?.color ?? ""}
            onClear={() => (activeTab === "PROJECTS" ? setSelectedProjectId(null) : setSelectedTagId(null))}
          />
        </div>
      </div>
    </AppLayout>
  );
}
