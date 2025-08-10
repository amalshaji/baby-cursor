import { openDB, type IDBPDatabase } from 'idb';
import { filterOutIgnoredPaths, isIgnoredPath } from './path-filters';

export interface ProjectRecord {
  id: string;
  name: string;
  description?: string;
  createdAt: number;
  updatedAt: number;
  lastOpenedAt: number;
}

export interface ProjectFileRecord {
  projectId: string;
  path: string; // absolute from root e.g. /src/index.ts
  content: string;
  updatedAt: number;
  isDeleted?: boolean;
}

type ProjectsDB = IDBPDatabase<unknown>;

const DB_NAME = 'baby-cursor-projects';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const STORE_FILES = 'files';

async function getDB(): Promise<ProjectsDB> {
  return openDB(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_FILES)) {
        const files = db.createObjectStore(STORE_FILES, { keyPath: ['projectId', 'path'] });
        // Useful index to list files per project
        files.createIndex('byProject', 'projectId', { unique: false });
      }
    },
  });
}

export async function listProjects(): Promise<ProjectRecord[]> {
  const db = await getDB();
  const tx = db.transaction(STORE_PROJECTS);
  const store = tx.objectStore(STORE_PROJECTS);
  const all = await store.getAll();
  return (all as ProjectRecord[]).sort((a, b) => (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0));
}

export async function getProject(projectId: string): Promise<ProjectRecord | undefined> {
  const db = await getDB();
  return (await db.get(STORE_PROJECTS, projectId)) as ProjectRecord | undefined;
}

export async function createProject(input: { id: string; name: string; description?: string }): Promise<ProjectRecord> {
  const now = Date.now();
  const record: ProjectRecord = {
    id: input.id,
    name: input.name,
    description: input.description,
    createdAt: now,
    updatedAt: now,
    lastOpenedAt: now,
  };
  const db = await getDB();
  const tx = db.transaction(STORE_PROJECTS, 'readwrite');
  await tx.objectStore(STORE_PROJECTS).put(record);
  await tx.done;
  return record;
}

export async function updateProject(projectId: string, update: Partial<Omit<ProjectRecord, 'id'>>): Promise<void> {
  const db = await getDB();
  const existing = (await db.get(STORE_PROJECTS, projectId)) as ProjectRecord | undefined;
  if (!existing) return;
  const next = { ...existing, ...update, updatedAt: Date.now() } satisfies ProjectRecord;
  const tx = db.transaction(STORE_PROJECTS, 'readwrite');
  await tx.objectStore(STORE_PROJECTS).put(next);
  await tx.done;
}

export async function deleteProject(projectId: string): Promise<void> {
  const db = await getDB();
  const tx = db.transaction([STORE_PROJECTS, STORE_FILES], 'readwrite');
  await tx.objectStore(STORE_PROJECTS).delete(projectId);
  // delete all files for this project
  const idx = tx.objectStore(STORE_FILES).index('byProject');
  let cursor = await idx.openCursor(IDBKeyRange.only(projectId));
  while (cursor) {
    await cursor.delete();
    cursor = await cursor.continue();
  }
  await tx.done;
}

export async function getFilesForProject(projectId: string): Promise<ProjectFileRecord[]> {
  const db = await getDB();
  const tx = db.transaction(STORE_FILES);
  const idx = tx.store.index('byProject');
  const out: ProjectFileRecord[] = [];
  let cursor = await idx.openCursor(IDBKeyRange.only(projectId));
  while (cursor) {
    const value = cursor.value as ProjectFileRecord;
    if (!value.isDeleted && !isIgnoredPath(value.path)) {
      out.push(value);
    }
    cursor = await cursor.continue();
  }
  return out;
}

export async function putFilesBatch(projectId: string, files: { path: string; content: string }[]): Promise<void> {
  const db = await getDB();
  const filtered = filterOutIgnoredPaths(files);
  if (filtered.length === 0) return;
  const now = Date.now();
  const tx = db.transaction(STORE_FILES, 'readwrite');
  const store = tx.store;
  for (const f of filtered) {
    const rec: ProjectFileRecord = { projectId, path: f.path, content: f.content, updatedAt: now };
    await store.put(rec);
  }
  await tx.done;
}

export async function putFile(projectId: string, path: string, content: string): Promise<void> {
  if (isIgnoredPath(path)) return;
  const db = await getDB();
  const now = Date.now();
  const rec: ProjectFileRecord = { projectId, path, content, updatedAt: now };
  await db.put(STORE_FILES, rec);
}

export async function markFileDeleted(projectId: string, path: string): Promise<void> {
  if (isIgnoredPath(path)) return;
  const db = await getDB();
  const key = [projectId, path];
  const existing = (await db.get(STORE_FILES, key)) as ProjectFileRecord | undefined;
  if (!existing) {
    // create a tombstone so we don't re-create on load
    const tombstone: ProjectFileRecord = { projectId, path, content: '', updatedAt: Date.now(), isDeleted: true };
    await db.put(STORE_FILES, tombstone);
    return;
  }
  existing.isDeleted = true;
  existing.updatedAt = Date.now();
  await db.put(STORE_FILES, existing);
}


