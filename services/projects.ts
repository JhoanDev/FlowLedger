import type { Project } from "@/types";
import { invokeTauri, isTauri } from "@/services/tauri";
import { mockProjects } from "@/mocks/projects";

const SIMULATED_DELAY = 300;

let nextId = Math.max(...mockProjects.map((p) => p.id)) + 1;

/** Active projects; with `includeArchived`, archived ones come last. */
export async function getProjects(includeArchived = false): Promise<Project[]> {
  if (isTauri()) return invokeTauri<Project[]>("get_projects", { includeArchived });

  await new Promise((r) => setTimeout(r, SIMULATED_DELAY));
  const list = includeArchived ? [...mockProjects] : mockProjects.filter((p) => !p.archived);
  return list.sort((a, b) => Number(a.archived) - Number(b.archived) || a.name.localeCompare(b.name));
}

export async function createProject(
  name: string,
  color: string = "#8b5cf6"
): Promise<Project> {
  if (isTauri()) return invokeTauri<Project>("create_project", { name, color });

  await new Promise((r) => setTimeout(r, SIMULATED_DELAY));
  const newProject: Project = {
    id: nextId++,
    name,
    color,
    archived: false,
    createdAt: new Date().toISOString(),
  };
  mockProjects.push(newProject);
  return newProject;
}

export async function updateProject(
  id: number,
  data: { name?: string; color?: string }
): Promise<Project> {
  if (isTauri()) return invokeTauri<Project>("update_project", { id, ...data });

  await new Promise((r) => setTimeout(r, SIMULATED_DELAY));
  const project = mockProjects.find((p) => p.id === id);
  if (!project) throw new Error(`Project ${id} not found`);
  if (data.name !== undefined) project.name = data.name;
  if (data.color !== undefined) project.color = data.color;
  return { ...project };
}

export async function deleteProject(id: number): Promise<void> {
  if (isTauri()) return invokeTauri<void>("delete_project", { id });

  await new Promise((r) => setTimeout(r, SIMULATED_DELAY));
  const idx = mockProjects.findIndex((p) => p.id === id);
  if (idx !== -1) mockProjects.splice(idx, 1);
}

export async function archiveProject(id: number): Promise<void> {
  if (isTauri()) return invokeTauri<void>("archive_project", { id });

  await new Promise((r) => setTimeout(r, SIMULATED_DELAY));
  const project = mockProjects.find((p) => p.id === id);
  if (project) project.archived = true;
}

export async function unarchiveProject(id: number): Promise<void> {
  if (isTauri()) return invokeTauri<void>("unarchive_project", { id });

  await new Promise((r) => setTimeout(r, SIMULATED_DELAY));
  const project = mockProjects.find((p) => p.id === id);
  if (project) project.archived = false;
}
