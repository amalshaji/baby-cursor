"use client";

import { nanoid } from "nanoid";
import { useQueryState } from "nuqs";
import { useCallback } from "react";
import { filterOutIgnoredPaths } from "../lib/path-filters";
import {
	createProject,
	deleteProject,
	getFilesForProject,
	getProject,
	listProjects,
	markFileDeleted,
	type ProjectFileRecord,
	type ProjectRecord,
	putFile,
	putFilesBatch,
} from "../lib/projects-db";

export function useProjects() {
	const [projectId, setProjectId] = useQueryState("project");

	const setActiveProject = useCallback(
		async (id: string) => {
			await setProjectId(id);
		},
		[setProjectId]
	);

	const createNewProject = useCallback(
		async (
			name: string,
			description: string | undefined,
			files: { path: string; content: string }[]
		) => {
			const id = nanoid(12);
			await createProject({ id, name, description });
			await putFilesBatch(id, filterOutIgnoredPaths(files));
			await setActiveProject(id);
			return id;
		},
		[setActiveProject]
	);

	const listAllProjects = useCallback(async (): Promise<ProjectRecord[]> => {
		return listProjects();
	}, []);

	const loadProjectFiles = useCallback(
		async (id: string): Promise<ProjectFileRecord[]> => {
			return getFilesForProject(id);
		},
		[]
	);

	const saveFile = useCallback(
		async (id: string, path: string, content: string) => {
			await putFile(id, path, content);
		},
		[]
	);

	const deleteFileInProject = useCallback(async (id: string, path: string) => {
		// Mark deleted (tombstone) so it doesn't re-appear on load
		await markFileDeleted(id, path);
	}, []);

	const removeProject = useCallback(async (id: string) => {
		await deleteProject(id);
	}, []);

	const getProjectById = useCallback(async (id: string) => {
		return getProject(id);
	}, []);

	return {
		projectId,
		setProjectId: setActiveProject,
		createNewProject,
		listAllProjects,
		loadProjectFiles,
		saveFile,
		deleteFileInProject,
		removeProject,
		getProjectById,
	};
}
