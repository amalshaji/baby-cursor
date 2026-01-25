import type { ChatMessage, AgentActivity } from '@/app/types';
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
const DB_VERSION = 5;
const STORE_PROJECTS = 'projects';
const STORE_FILES = 'files';
const STORE_MESSAGES = 'messages';
const STORE_ACTIVITIES = 'activities';

async function getDB(): Promise<ProjectsDB> {
  return openDB(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_FILES)) {
        const files = db.createObjectStore(STORE_FILES, { keyPath: ['projectId', 'path'] });
        files.createIndex('byProject', 'projectId', { unique: false });
      }
      // Drop legacy checkpoints store if present
      if (db.objectStoreNames.contains('checkpoints')) {
        db.deleteObjectStore('checkpoints');
      }
      if (!db.objectStoreNames.contains(STORE_MESSAGES)) {
        const msgs = db.createObjectStore(STORE_MESSAGES, { keyPath: ['projectId', 'id'] });
        msgs.createIndex('byProject', 'projectId', { unique: false });
        msgs.createIndex('byProjectTimestamp', ['projectId', 'timestamp'], { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_ACTIVITIES)) {
        const activities = db.createObjectStore(STORE_ACTIVITIES, { keyPath: ['projectId', 'id'] });
        activities.createIndex('byProject', 'projectId', { unique: false });
        activities.createIndex('byProjectTimestamp', ['projectId', 'timestamp'], { unique: false });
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

// Removed legacy checkpoint helpers

// Messages store helpers
interface ProjectMessageRecord {
  projectId: string;
  id: string;
  timestamp: number;
  serialized: string;
}

// Activities store helpers
interface ProjectActivityRecord {
  projectId: string;
  id: string;
  timestamp: number;
  serialized: string;
}

function serializeMessage(projectId: string, msg: ChatMessage): ProjectMessageRecord {
  const safe: Omit<ChatMessage, 'timestamp'> & { timestamp: string } = {
    ...msg,
    timestamp: msg.timestamp.toISOString(),
  };
  return {
    projectId,
    id: msg.id,
    timestamp: msg.timestamp.getTime(),
    serialized: JSON.stringify(safe),
  };
}

function deserializeMessage(rec: ProjectMessageRecord): ChatMessage {
  const data = JSON.parse(rec.serialized) as Omit<ChatMessage, 'timestamp'> & { timestamp: string };
  return { ...data, timestamp: new Date(data.timestamp) } as ChatMessage;
}

function serializeActivity(projectId: string, activity: AgentActivity): ProjectActivityRecord {
  const safe: Omit<AgentActivity, 'timestamp'> & { timestamp: string } = {
    ...activity,
    timestamp: activity.timestamp.toISOString(),
  };
  return {
    projectId,
    id: activity.id,
    timestamp: activity.timestamp.getTime(),
    serialized: JSON.stringify(safe),
  };
}

function deserializeActivity(rec: ProjectActivityRecord): AgentActivity {
  const data = JSON.parse(rec.serialized) as Omit<AgentActivity, 'timestamp'> & { timestamp: string };
  return { ...data, timestamp: new Date(data.timestamp) } as AgentActivity;
}

export async function appendMessages(projectId: string, messages: ChatMessage[]): Promise<void> {
  if (messages.length === 0) return;
  const db = await getDB();
  const tx = db.transaction(STORE_MESSAGES, 'readwrite');
  for (const m of messages) {
    await tx.store.put(serializeMessage(projectId, m));
  }
  await tx.done;
}

export async function getMessagesSince(projectId: string, sinceMessageId?: string | null): Promise<ChatMessage[]> {
  const db = await getDB();
  const tx = db.transaction(STORE_MESSAGES);
  const idx = tx.store.index('byProject');
  const out: ProjectMessageRecord[] = [];
  let cursor = await idx.openCursor(IDBKeyRange.only(projectId));
  while (cursor) {
    out.push(cursor.value as ProjectMessageRecord);
    cursor = await cursor.continue();
  }
  out.sort((a, b) => a.timestamp - b.timestamp);
  const msgs = out.map(deserializeMessage);
  if (!sinceMessageId) return msgs;
  const pos = msgs.findIndex(m => m.id === sinceMessageId);
  return pos >= 0 ? msgs.slice(pos + 1) : msgs;
}

export async function truncateMessagesAfter(projectId: string, messageId: string | null | undefined): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(STORE_MESSAGES, 'readwrite');
  const idx = tx.store.index('byProject');
  const records: ProjectMessageRecord[] = [];
  let cursor = await idx.openCursor(IDBKeyRange.only(projectId));
  while (cursor) {
    records.push(cursor.value as ProjectMessageRecord);
    cursor = await cursor.continue();
  }
  records.sort((a, b) => a.timestamp - b.timestamp);
  if (!messageId) {
    // delete all
    for (const r of records) await tx.store.delete([r.projectId, r.id]);
    await tx.done;
    return;
  }
  const pos = records.findIndex(r => r.id === messageId);
  if (pos === -1) {
    await tx.done;
    return;
  }
  for (let i = pos + 1; i < records.length; i++) {
    await tx.store.delete([records[i].projectId, records[i].id]);
  }
  await tx.done;
}

export async function appendActivities(projectId: string, activities: AgentActivity[]): Promise<void> {
  if (activities.length === 0) return;
  const db = await getDB();
  const tx = db.transaction(STORE_ACTIVITIES, 'readwrite');
  for (const activity of activities) {
    await tx.store.put(serializeActivity(projectId, activity));
  }
  await tx.done;
}

export async function getActivitiesSince(projectId: string, sinceActivityId?: string | null): Promise<AgentActivity[]> {
  const db = await getDB();
  const tx = db.transaction(STORE_ACTIVITIES);
  const idx = tx.store.index('byProject');
  const out: ProjectActivityRecord[] = [];
  let cursor = await idx.openCursor(IDBKeyRange.only(projectId));
  while (cursor) {
    out.push(cursor.value as ProjectActivityRecord);
    cursor = await cursor.continue();
  }
  out.sort((a, b) => a.timestamp - b.timestamp);
  const activities = out.map(deserializeActivity);
  if (!sinceActivityId) return activities;
  const pos = activities.findIndex(a => a.id === sinceActivityId);
  return pos >= 0 ? activities.slice(pos + 1) : activities;
}

export async function getAllActivitiesForProject(projectId: string): Promise<AgentActivity[]> {
  const db = await getDB();
  const tx = db.transaction(STORE_ACTIVITIES);
  const idx = tx.store.index('byProject');
  const out: ProjectActivityRecord[] = [];
  let cursor = await idx.openCursor(IDBKeyRange.only(projectId));
  while (cursor) {
    out.push(cursor.value as ProjectActivityRecord);
    cursor = await cursor.continue();
  }
  out.sort((a, b) => a.timestamp - b.timestamp);
  return out.map(deserializeActivity);
}


