"use client";

import { useQueryState } from 'nuqs';
import { nanoid } from 'nanoid';
import { useCallback } from 'react';
import {
    createProject,
    getProject,
    deleteProject,
    getFilesForProject,
    listProjects,
    markFileDeleted,
    putFile,
    putFilesBatch,
    getAllActivitiesForProject,
    type ProjectFileRecord,
    type ProjectRecord,
} from '../lib/projects-db';
import type { AgentActivity } from '../types';
import { filterOutIgnoredPaths } from '../lib/path-filters';

export function useProjects() {
    const [projectId, setProjectId] = useQueryState('project');

    const setActiveProject = useCallback(async (id: string) => {
        await setProjectId(id);
    }, [setProjectId]);

    const createNewProject = useCallback(async (name: string, description: string | undefined, files: { path: string; content: string }[]) => {
        const id = nanoid(12);
        await createProject({ id, name, description });
        await putFilesBatch(id, filterOutIgnoredPaths(files));
        await setActiveProject(id);
        return id;
    }, [setActiveProject]);

    const listAllProjects = useCallback(async (): Promise<ProjectRecord[]> => {
        return listProjects();
    }, []);

    const loadProjectFiles = useCallback(async (id: string): Promise<ProjectFileRecord[]> => {
        return getFilesForProject(id);
    }, []);

    const loadProjectActivities = useCallback(async (id: string): Promise<AgentActivity[]> => {
        return getAllActivitiesForProject(id);
    }, []);

    const saveFile = useCallback(async (id: string, path: string, content: string) => {
        await putFile(id, path, content);
    }, []);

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
        loadProjectActivities,
        saveFile,
        deleteFileInProject,
        removeProject,
        getProjectById,
    };
}


