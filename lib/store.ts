import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import { and, desc, eq, inArray } from "drizzle-orm";

import { getDb } from "@/lib/db/client";
import {
  eventStates,
  events,
  fetchCursors,
  projects,
  savedViews,
  summaries,
} from "@/lib/db/schema";
import type { EventBatchAction, EventTriageState, EventType } from "@/lib/types";

type StorageBackend = "fs" | "db";
export type FetchCursorEndpoint = "releases" | "pulls";

type FsProjectRecord = {
  id: number;
  owner: string;
  repo: string;
  tag: string | null;
  path?: string | null;
  stars: number;
  lastFetchedAt: string | null;
  createdAt: string;
};

type FsEventRecord = {
  id: number;
  projectId: number;
  githubId: string;
  eventType: EventType;
  title: string;
  body: string | null;
  author: string | null;
  url: string;
  changedFiles: number | null;
  additions: number | null;
  deletions: number | null;
  publishedAt: string | null;
  fetchedAt: string;
};

type FsSummaryRecord = {
  id: number;
  eventId: number;
  content: string;
  model: string;
  createdAt: string;
};

type FsEventStateRecord = {
  id: number;
  eventId: number;
  state: EventTriageState;
  starred: boolean;
  updatedAt: string;
};

type FsSavedViewRecord = {
  id: number;
  name: string;
  queryJson: string;
  createdAt: string;
};

type FsFetchCursorRecord = {
  id: number;
  projectId: number;
  endpoint: FetchCursorEndpoint;
  etag: string | null;
  lastModified: string | null;
  lastStatus: number | null;
  lastCheckedAt: string;
};

type FsStorageFile = {
  projects: FsProjectRecord[];
  events: FsEventRecord[];
  summaries: FsSummaryRecord[];
  eventStates?: FsEventStateRecord[];
  savedViews?: FsSavedViewRecord[];
  fetchCursors?: FsFetchCursorRecord[];
};

export type StoreProject = {
  id: number;
  owner: string;
  repo: string;
  tag: string | null;
  path: string | null;
  stars: number;
  lastFetchedAt: string | null;
  createdAt: string;
};

export type StoreEvent = {
  id: number;
  projectId: number;
  githubId: string;
  eventType: EventType;
  title: string;
  body: string | null;
  author: string | null;
  url: string;
  changedFiles: number | null;
  additions: number | null;
  deletions: number | null;
  publishedAt: string | null;
  fetchedAt: string;
  state: EventTriageState;
  starred: boolean;
  project: {
    id: number;
    owner: string;
    repo: string;
    tag: string | null;
  };
  summary: {
    content: string;
    model: string;
    createdAt: string;
  } | null;
};

export type AddProjectInput = {
  owner: string;
  repo: string;
  path?: string | null;
  tag?: string | null;
};

export type ListEventsInput = {
  type?: EventType;
  tag?: string;
  project?: string;
  projectInclude?: string;
  projectExclude?: string;
  state?: EventTriageState;
  starred?: boolean;
  keyword?: string;
};

export type StoreSavedView = {
  id: number;
  name: string;
  query: Record<string, unknown>;
  createdAt: string;
};

export type StoreFetchCursor = {
  projectId: number;
  endpoint: FetchCursorEndpoint;
  etag: string | null;
  lastModified: string | null;
  lastStatus: number | null;
  lastCheckedAt: string;
};

export type UpsertFetchCursorInput = {
  projectId: number;
  endpoint: FetchCursorEndpoint;
  etag?: string | null;
  lastModified?: string | null;
  lastStatus?: number | null;
  lastCheckedAt?: Date;
};

function resolveBackend(): StorageBackend {
  const raw = process.env.STORAGE_BACKEND?.trim().toLowerCase();
  if (raw === "fs") {
    return "fs";
  }

  return "db";
}

function resolveFsStoragePath() {
  return process.env.STORAGE_FILE_PATH?.trim() || join(process.cwd(), "data", "monitor-storage.json");
}

function parseSeedProjects(rawProjects: string | undefined): FsProjectRecord[] {
  if (!rawProjects) {
    return [];
  }

  const nowIso = new Date().toISOString();
  const dedup = new Map<string, FsProjectRecord>();

  for (const entry of rawProjects.split(",")) {
    const normalized = entry.trim();
    if (!normalized) {
      continue;
    }

    const [owner, repo] = normalized.split("/").map((item) => item.trim());
    if (!owner || !repo) {
      continue;
    }

    const key = `${owner.toLowerCase()}/${repo.toLowerCase()}`;
    if (!dedup.has(key)) {
      dedup.set(key, {
        id: dedup.size + 1,
        owner,
        repo,
        tag: null,
        stars: 0,
        lastFetchedAt: null,
        createdAt: nowIso,
      });
    }
  }

  return [...dedup.values()];
}

function normalizeFsStorage(raw: FsStorageFile): Required<FsStorageFile> {
  return {
    projects: raw.projects ?? [],
    events: raw.events ?? [],
    summaries: raw.summaries ?? [],
    eventStates: raw.eventStates ?? [],
    savedViews: raw.savedViews ?? [],
    fetchCursors: raw.fetchCursors ?? [],
  };
}

async function readOrCreateFsStorage(filePath: string): Promise<Required<FsStorageFile>> {
  try {
    const raw = await readFile(filePath, "utf-8");
    return normalizeFsStorage(JSON.parse(raw) as FsStorageFile);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }

    const initialData: Required<FsStorageFile> = {
      projects: parseSeedProjects(process.env.MONITOR_PROJECTS),
      events: [],
      summaries: [],
      eventStates: [],
      savedViews: [],
      fetchCursors: [],
    };
    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, JSON.stringify(initialData, null, 2), "utf-8");
    return initialData;
  }
}

async function writeFsStorage(filePath: string, data: Required<FsStorageFile>): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(filePath, JSON.stringify(data, null, 2), "utf-8");
}

function toIsoString(value: Date | string | null | undefined): string | null {
  if (!value) {
    return null;
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date.toISOString();
}

function sortByLatest(
  a: { publishedAt: string | null; fetchedAt: string },
  b: { publishedAt: string | null; fetchedAt: string },
) {
  const aScore = new Date(a.publishedAt ?? a.fetchedAt).getTime();
  const bScore = new Date(b.publishedAt ?? b.fetchedAt).getTime();
  return bScore - aScore;
}

function isDuplicateProject(list: Array<{ owner: string; repo: string }>, owner: string, repo: string) {
  const target = `${owner.toLowerCase()}/${repo.toLowerCase()}`;
  return list.some((item) => `${item.owner.toLowerCase()}/${item.repo.toLowerCase()}` === target);
}

function normalizeRepoList(raw: string | undefined): Set<string> {
  return new Set(
    (raw ?? "")
      .split(",")
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean),
  );
}

function matchesProjectFilters(event: StoreEvent, input: ListEventsInput): boolean {
  const projectKey = `${event.project.owner.toLowerCase()}/${event.project.repo.toLowerCase()}`;

  if (input.project && projectKey !== input.project.toLowerCase()) {
    return false;
  }

  const includes = normalizeRepoList(input.projectInclude);
  if (includes.size > 0 && !includes.has(projectKey)) {
    return false;
  }

  const excludes = normalizeRepoList(input.projectExclude);
  if (excludes.size > 0 && excludes.has(projectKey)) {
    return false;
  }

  return true;
}

function matchesKeyword(event: StoreEvent, keyword: string | undefined): boolean {
  const target = keyword?.trim().toLowerCase();
  if (!target) {
    return true;
  }

  const haystacks = [
    event.title,
    event.body ?? "",
    event.author ?? "",
    event.project.owner,
    event.project.repo,
    event.project.tag ?? "",
    event.summary?.content ?? "",
  ];

  return haystacks.some((value) => value.toLowerCase().includes(target));
}

function assertEventId(eventId: number): void {
  if (!Number.isInteger(eventId) || eventId <= 0) {
    throw new Error("INVALID_EVENT_ID");
  }
}

function createDefaultStateRecord(eventId: number, nextId: number): FsEventStateRecord {
  return {
    id: nextId,
    eventId,
    state: "inbox",
    starred: false,
    updatedAt: new Date().toISOString(),
  };
}

function findOrCreateEventState(storage: Required<FsStorageFile>, eventId: number): FsEventStateRecord {
  const existing = storage.eventStates.find((record) => record.eventId === eventId);
  if (existing) {
    return existing;
  }

  const nextId = storage.eventStates.reduce((max, item) => Math.max(max, item.id), 0) + 1;
  const created = createDefaultStateRecord(eventId, nextId);
  storage.eventStates.push(created);
  return created;
}

export async function listProjects(): Promise<StoreProject[]> {
  const backend = resolveBackend();

  if (backend === "fs") {
    const storage = await readOrCreateFsStorage(resolveFsStoragePath());
    return [...storage.projects]
      .sort((a, b) => b.id - a.id)
      .map((item) => ({
        id: item.id,
        owner: item.owner,
        repo: item.repo,
        tag: item.path ?? item.tag,
        path: item.path ?? item.tag,
        stars: item.stars ?? 0,
        lastFetchedAt: item.lastFetchedAt,
        createdAt: item.createdAt,
      }));
  }

  const db = getDb();
  const rows = await db
    .select({
      id: projects.id,
      owner: projects.owner,
      repo: projects.repo,
      tag: projects.tag,
      stars: projects.stars,
      lastFetchedAt: projects.lastFetchedAt,
      createdAt: projects.createdAt,
    })
    .from(projects)
    .orderBy(desc(projects.id));

  return rows.map((row) => ({
    id: row.id,
    owner: row.owner,
    repo: row.repo,
    tag: row.tag,
    path: row.tag,
    stars: row.stars ?? 0,
    lastFetchedAt: toIsoString(row.lastFetchedAt),
    createdAt: toIsoString(row.createdAt) ?? new Date(0).toISOString(),
  }));
}

export async function addProject(input: AddProjectInput): Promise<StoreProject> {
  const backend = resolveBackend();
  const owner = input.owner.trim();
  const repo = input.repo.trim();
  const normalizedTag = input.path?.trim() || input.tag?.trim() || null;

  if (backend === "fs") {
    const filePath = resolveFsStoragePath();
    const storage = await readOrCreateFsStorage(filePath);

    if (isDuplicateProject(storage.projects, owner, repo)) {
      throw new Error("PROJECT_ALREADY_EXISTS");
    }

    const nextId = storage.projects.reduce((max, current) => Math.max(max, current.id), 0) + 1;
    const created: FsProjectRecord = {
      id: nextId,
      owner,
      repo,
      tag: normalizedTag,
      path: normalizedTag,
      stars: 0,
      lastFetchedAt: null,
      createdAt: new Date().toISOString(),
    };

    storage.projects.push(created);
    await writeFsStorage(filePath, storage);

    return {
      id: created.id,
      owner: created.owner,
      repo: created.repo,
      tag: created.tag,
      path: created.path ?? created.tag,
      stars: created.stars,
      lastFetchedAt: created.lastFetchedAt,
      createdAt: created.createdAt,
    };
  }

  const db = getDb();
  const existing = await db
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.owner, owner), eq(projects.repo, repo)))
    .limit(1);
  if (existing.length > 0) {
    throw new Error("PROJECT_ALREADY_EXISTS");
  }

  const [inserted] = await db
    .insert(projects)
    .values({
      owner,
      repo,
      tag: normalizedTag,
      stars: 0,
      lastFetchedAt: null,
      createdAt: new Date(),
    })
    .returning({
      id: projects.id,
      owner: projects.owner,
      repo: projects.repo,
      tag: projects.tag,
      stars: projects.stars,
      lastFetchedAt: projects.lastFetchedAt,
      createdAt: projects.createdAt,
    });

  return {
    id: inserted.id,
    owner: inserted.owner,
    repo: inserted.repo,
    tag: inserted.tag,
    path: inserted.tag,
    stars: inserted.stars ?? 0,
    lastFetchedAt: toIsoString(inserted.lastFetchedAt),
    createdAt: toIsoString(inserted.createdAt) ?? new Date().toISOString(),
  };
}

export async function deleteProjectById(projectId: number): Promise<boolean> {
  const backend = resolveBackend();

  if (backend === "fs") {
    const filePath = resolveFsStoragePath();
    const storage = await readOrCreateFsStorage(filePath);
    const before = storage.projects.length;
    storage.projects = storage.projects.filter((project) => project.id !== projectId);
    if (storage.projects.length === before) {
      return false;
    }

    const removedEventIds = new Set(
      storage.events.filter((event) => event.projectId === projectId).map((event) => event.id),
    );
    storage.events = storage.events.filter((event) => event.projectId !== projectId);
    storage.summaries = storage.summaries.filter((summary) => !removedEventIds.has(summary.eventId));
    storage.eventStates = storage.eventStates.filter((state) => !removedEventIds.has(state.eventId));
    storage.fetchCursors = storage.fetchCursors.filter((cursor) => cursor.projectId !== projectId);

    await writeFsStorage(filePath, storage);
    return true;
  }

  const db = getDb();
  const deleted = await db
    .delete(projects)
    .where(eq(projects.id, projectId))
    .returning({ id: projects.id });

  return deleted.length > 0;
}

export async function listEvents(input: ListEventsInput = {}): Promise<StoreEvent[]> {
  const backend = resolveBackend();

  if (backend === "fs") {
    const storage = await readOrCreateFsStorage(resolveFsStoragePath());
    const projectMap = new Map(storage.projects.map((project) => [project.id, project]));
    const summaryMap = new Map(storage.summaries.map((summary) => [summary.eventId, summary]));
    const stateMap = new Map(storage.eventStates.map((state) => [state.eventId, state]));

    return storage.events
      .map((event) => {
        const project = projectMap.get(event.projectId);
        const summary = summaryMap.get(event.id);
        const triage = stateMap.get(event.id);
        if (!project) {
          return null;
        }

        return {
          id: event.id,
          projectId: event.projectId,
          githubId: event.githubId,
          eventType: event.eventType,
          title: event.title,
          body: event.body,
          author: event.author,
          url: event.url,
          changedFiles: event.changedFiles,
          additions: event.additions,
          deletions: event.deletions,
          publishedAt: event.publishedAt,
          fetchedAt: event.fetchedAt,
          state: triage?.state ?? "inbox",
          starred: triage?.starred ?? false,
          project: {
            id: project.id,
            owner: project.owner,
            repo: project.repo,
            tag: project.path ?? project.tag,
          },
          summary: summary
            ? {
                content: summary.content,
                model: summary.model,
                createdAt: summary.createdAt,
              }
            : null,
        } satisfies StoreEvent;
      })
      .filter((item): item is StoreEvent => item !== null)
      .filter((event) => (input.type ? event.eventType === input.type : true))
      .filter((event) => (input.tag ? event.project.tag === input.tag : true))
      .filter((event) => (input.state ? event.state === input.state : true))
      .filter((event) => (typeof input.starred === "boolean" ? event.starred === input.starred : true))
      .filter((event) => matchesKeyword(event, input.keyword))
      .filter((event) => matchesProjectFilters(event, input))
      .sort(sortByLatest);
  }

  const db = getDb();
  const rows = await db
    .select({
      id: events.id,
      projectId: events.projectId,
      githubId: events.githubId,
      eventType: events.eventType,
      title: events.title,
      body: events.body,
      author: events.author,
      url: events.url,
      changedFiles: events.changedFiles,
      additions: events.additions,
      deletions: events.deletions,
      publishedAt: events.publishedAt,
      fetchedAt: events.fetchedAt,
      projectOwner: projects.owner,
      projectRepo: projects.repo,
      projectTag: projects.tag,
      summaryContent: summaries.content,
      summaryModel: summaries.model,
      summaryCreatedAt: summaries.createdAt,
      state: eventStates.state,
      starred: eventStates.starred,
    })
    .from(events)
    .innerJoin(projects, eq(events.projectId, projects.id))
    .leftJoin(summaries, eq(summaries.eventId, events.id))
    .leftJoin(eventStates, eq(eventStates.eventId, events.id))
    .orderBy(desc(events.publishedAt), desc(events.fetchedAt));

  return rows
    .map((row) => ({
      id: row.id,
      projectId: row.projectId,
      githubId: row.githubId,
      eventType: row.eventType,
      title: row.title,
      body: row.body,
      author: row.author,
      url: row.url,
      changedFiles: row.changedFiles,
      additions: row.additions,
      deletions: row.deletions,
      publishedAt: toIsoString(row.publishedAt),
      fetchedAt: toIsoString(row.fetchedAt) ?? new Date(0).toISOString(),
      state: row.state ?? "inbox",
      starred: row.starred ?? false,
      project: {
        id: row.projectId,
        owner: row.projectOwner,
        repo: row.projectRepo,
        tag: row.projectTag,
      },
      summary: row.summaryContent
        ? {
            content: row.summaryContent,
            model: row.summaryModel ?? "unknown",
            createdAt: toIsoString(row.summaryCreatedAt) ?? new Date(0).toISOString(),
          }
        : null,
    }))
    .filter((event) => (input.type ? event.eventType === input.type : true))
    .filter((event) => (input.tag ? event.project.tag === input.tag : true))
    .filter((event) => (input.state ? event.state === input.state : true))
    .filter((event) => (typeof input.starred === "boolean" ? event.starred === input.starred : true))
    .filter((event) => matchesKeyword(event, input.keyword))
    .filter((event) => matchesProjectFilters(event, input))
    .sort(sortByLatest);
}

export async function updateProjectPathById(
  projectId: number,
  path: string | null,
): Promise<StoreProject | null> {
  if (!Number.isInteger(projectId) || projectId <= 0) {
    return null;
  }

  const backend = resolveBackend();

  if (backend === "fs") {
    const filePath = resolveFsStoragePath();
    const storage = await readOrCreateFsStorage(filePath);
    const project = storage.projects.find((item) => item.id === projectId);
    if (!project) {
      return null;
    }

    project.path = path;
    project.tag = path;
    await writeFsStorage(filePath, storage);

    return {
      id: project.id,
      owner: project.owner,
      repo: project.repo,
      tag: project.path ?? project.tag,
      path: project.path ?? project.tag,
      stars: project.stars ?? 0,
      lastFetchedAt: project.lastFetchedAt,
      createdAt: project.createdAt,
    };
  }

  const db = getDb();
  const updated = await db
    .update(projects)
    .set({
      tag: path,
    })
    .where(eq(projects.id, projectId))
    .returning({
      id: projects.id,
      owner: projects.owner,
      repo: projects.repo,
      tag: projects.tag,
      stars: projects.stars,
      lastFetchedAt: projects.lastFetchedAt,
      createdAt: projects.createdAt,
    });

  if (updated.length === 0) {
    return null;
  }

  const project = updated[0];
  return {
    id: project.id,
    owner: project.owner,
    repo: project.repo,
    tag: project.tag,
    path: project.tag,
    stars: project.stars ?? 0,
    lastFetchedAt: toIsoString(project.lastFetchedAt),
    createdAt: toIsoString(project.createdAt) ?? new Date(0).toISOString(),
  };
}

export async function setEventState(eventId: number, state: EventTriageState): Promise<StoreEvent | null> {
  assertEventId(eventId);
  const backend = resolveBackend();

  if (backend === "fs") {
    const filePath = resolveFsStoragePath();
    const storage = await readOrCreateFsStorage(filePath);
    const exists = storage.events.some((event) => event.id === eventId);
    if (!exists) {
      throw new Error("EVENT_NOT_FOUND");
    }

    const record = findOrCreateEventState(storage, eventId);
    record.state = state;
    record.updatedAt = new Date().toISOString();
    await writeFsStorage(filePath, storage);

    return (await listEvents()).find((event) => event.id === eventId) ?? null;
  }

  const db = getDb();
  const exists = await db.select({ id: events.id }).from(events).where(eq(events.id, eventId)).limit(1);
  if (exists.length === 0) {
    throw new Error("EVENT_NOT_FOUND");
  }

  await db
    .insert(eventStates)
    .values({ eventId, state, starred: false, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: eventStates.eventId,
      set: {
        state,
        updatedAt: new Date(),
      },
    });

  return (await listEvents()).find((event) => event.id === eventId) ?? null;
}

export async function setEventStarred(eventId: number, starred: boolean): Promise<StoreEvent | null> {
  assertEventId(eventId);
  const backend = resolveBackend();

  if (backend === "fs") {
    const filePath = resolveFsStoragePath();
    const storage = await readOrCreateFsStorage(filePath);
    const exists = storage.events.some((event) => event.id === eventId);
    if (!exists) {
      throw new Error("EVENT_NOT_FOUND");
    }

    const record = findOrCreateEventState(storage, eventId);
    record.starred = starred;
    record.updatedAt = new Date().toISOString();
    await writeFsStorage(filePath, storage);

    return (await listEvents()).find((event) => event.id === eventId) ?? null;
  }

  const db = getDb();
  const exists = await db.select({ id: events.id }).from(events).where(eq(events.id, eventId)).limit(1);
  if (exists.length === 0) {
    throw new Error("EVENT_NOT_FOUND");
  }

  await db
    .insert(eventStates)
    .values({ eventId, state: "inbox", starred, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: eventStates.eventId,
      set: {
        starred,
        updatedAt: new Date(),
      },
    });

  return (await listEvents()).find((event) => event.id === eventId) ?? null;
}

export async function batchUpdateEvents(ids: number[], action: EventBatchAction): Promise<number> {
  const targetIds = [...new Set(ids)].filter((id) => Number.isInteger(id) && id > 0);
  if (targetIds.length === 0) {
    return 0;
  }

  let updated = 0;
  for (const id of targetIds) {
    if (action === "archive") {
      await setEventState(id, "archived");
      updated += 1;
      continue;
    }
    if (action === "restoreInbox") {
      await setEventState(id, "inbox");
      updated += 1;
      continue;
    }
    if (action === "star") {
      await setEventStarred(id, true);
      updated += 1;
      continue;
    }

    await setEventStarred(id, false);
    updated += 1;
  }

  return updated;
}

export async function listSavedViews(): Promise<StoreSavedView[]> {
  const backend = resolveBackend();

  if (backend === "fs") {
    const storage = await readOrCreateFsStorage(resolveFsStoragePath());
    return [...storage.savedViews]
      .sort((a, b) => b.id - a.id)
      .map((view) => ({
        id: view.id,
        name: view.name,
        query: JSON.parse(view.queryJson) as Record<string, unknown>,
        createdAt: view.createdAt,
      }));
  }

  const db = getDb();
  const rows = await db
    .select({
      id: savedViews.id,
      name: savedViews.name,
      queryJson: savedViews.queryJson,
      createdAt: savedViews.createdAt,
    })
    .from(savedViews)
    .orderBy(desc(savedViews.id));

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    query: JSON.parse(row.queryJson) as Record<string, unknown>,
    createdAt: toIsoString(row.createdAt) ?? new Date(0).toISOString(),
  }));
}

export async function createSavedView(name: string, query: Record<string, unknown>): Promise<StoreSavedView> {
  const normalizedName = name.trim();
  if (!normalizedName) {
    throw new Error("INVALID_VIEW_NAME");
  }

  const queryJson = JSON.stringify(query);
  const backend = resolveBackend();

  if (backend === "fs") {
    const filePath = resolveFsStoragePath();
    const storage = await readOrCreateFsStorage(filePath);
    const nextId = storage.savedViews.reduce((max, item) => Math.max(max, item.id), 0) + 1;
    const created: FsSavedViewRecord = {
      id: nextId,
      name: normalizedName,
      queryJson,
      createdAt: new Date().toISOString(),
    };
    storage.savedViews.push(created);
    await writeFsStorage(filePath, storage);

    return {
      id: created.id,
      name: created.name,
      query,
      createdAt: created.createdAt,
    };
  }

  const db = getDb();
  const [created] = await db
    .insert(savedViews)
    .values({
      name: normalizedName,
      queryJson,
      createdAt: new Date(),
    })
    .returning({
      id: savedViews.id,
      name: savedViews.name,
      queryJson: savedViews.queryJson,
      createdAt: savedViews.createdAt,
    });

  return {
    id: created.id,
    name: created.name,
    query,
    createdAt: toIsoString(created.createdAt) ?? new Date(0).toISOString(),
  };
}

export async function deleteSavedViewById(viewId: number): Promise<boolean> {
  if (!Number.isInteger(viewId) || viewId <= 0) {
    return false;
  }

  const backend = resolveBackend();

  if (backend === "fs") {
    const filePath = resolveFsStoragePath();
    const storage = await readOrCreateFsStorage(filePath);
    const before = storage.savedViews.length;
    storage.savedViews = storage.savedViews.filter((view) => view.id !== viewId);
    if (storage.savedViews.length === before) {
      return false;
    }

    await writeFsStorage(filePath, storage);
    return true;
  }

  const db = getDb();
  const deleted = await db
    .delete(savedViews)
    .where(eq(savedViews.id, viewId))
    .returning({ id: savedViews.id });

  return deleted.length > 0;
}

export async function getFetchCursor(
  projectId: number,
  endpoint: FetchCursorEndpoint,
): Promise<StoreFetchCursor | null> {
  const backend = resolveBackend();

  if (backend === "fs") {
    const storage = await readOrCreateFsStorage(resolveFsStoragePath());
    const cursor = storage.fetchCursors.find(
      (item) => item.projectId === projectId && item.endpoint === endpoint,
    );
    if (!cursor) {
      return null;
    }

    return {
      projectId: cursor.projectId,
      endpoint: cursor.endpoint,
      etag: cursor.etag,
      lastModified: cursor.lastModified,
      lastStatus: cursor.lastStatus,
      lastCheckedAt: cursor.lastCheckedAt,
    };
  }

  const db = getDb();
  const rows = await db
    .select({
      projectId: fetchCursors.projectId,
      endpoint: fetchCursors.endpoint,
      etag: fetchCursors.etag,
      lastModified: fetchCursors.lastModified,
      lastStatus: fetchCursors.lastStatus,
      lastCheckedAt: fetchCursors.lastCheckedAt,
    })
    .from(fetchCursors)
    .where(and(eq(fetchCursors.projectId, projectId), eq(fetchCursors.endpoint, endpoint)))
    .limit(1);

  if (rows.length === 0) {
    return null;
  }

  return {
    projectId: rows[0].projectId,
    endpoint: rows[0].endpoint,
    etag: rows[0].etag,
    lastModified: rows[0].lastModified,
    lastStatus: rows[0].lastStatus,
    lastCheckedAt: toIsoString(rows[0].lastCheckedAt) ?? new Date(0).toISOString(),
  };
}

export async function upsertFetchCursor(input: UpsertFetchCursorInput): Promise<void> {
  const backend = resolveBackend();
  const now = (input.lastCheckedAt ?? new Date()).toISOString();

  if (backend === "fs") {
    const filePath = resolveFsStoragePath();
    const storage = await readOrCreateFsStorage(filePath);
    const existing = storage.fetchCursors.find(
      (item) => item.projectId === input.projectId && item.endpoint === input.endpoint,
    );

    if (existing) {
      existing.etag = input.etag ?? null;
      existing.lastModified = input.lastModified ?? null;
      existing.lastStatus = input.lastStatus ?? null;
      existing.lastCheckedAt = now;
    } else {
      const nextId = storage.fetchCursors.reduce((max, item) => Math.max(max, item.id), 0) + 1;
      storage.fetchCursors.push({
        id: nextId,
        projectId: input.projectId,
        endpoint: input.endpoint,
        etag: input.etag ?? null,
        lastModified: input.lastModified ?? null,
        lastStatus: input.lastStatus ?? null,
        lastCheckedAt: now,
      });
    }

    await writeFsStorage(filePath, storage);
    return;
  }

  const db = getDb();
  await db
    .insert(fetchCursors)
    .values({
      projectId: input.projectId,
      endpoint: input.endpoint,
      etag: input.etag ?? null,
      lastModified: input.lastModified ?? null,
      lastStatus: input.lastStatus ?? null,
      lastCheckedAt: input.lastCheckedAt ?? new Date(),
    })
    .onConflictDoUpdate({
      target: [fetchCursors.projectId, fetchCursors.endpoint],
      set: {
        etag: input.etag ?? null,
        lastModified: input.lastModified ?? null,
        lastStatus: input.lastStatus ?? null,
        lastCheckedAt: input.lastCheckedAt ?? new Date(),
      },
    });
}

export async function listEventStatesByIds(ids: number[]): Promise<Map<number, { state: EventTriageState; starred: boolean }>> {
  const result = new Map<number, { state: EventTriageState; starred: boolean }>();
  const targetIds = [...new Set(ids)].filter((id) => Number.isInteger(id) && id > 0);
  if (targetIds.length === 0) {
    return result;
  }

  const backend = resolveBackend();
  if (backend === "fs") {
    const storage = await readOrCreateFsStorage(resolveFsStoragePath());
    for (const record of storage.eventStates) {
      if (!targetIds.includes(record.eventId)) {
        continue;
      }
      result.set(record.eventId, {
        state: record.state,
        starred: record.starred,
      });
    }
    return result;
  }

  const db = getDb();
  const rows = await db
    .select({ eventId: eventStates.eventId, state: eventStates.state, starred: eventStates.starred })
    .from(eventStates)
    .where(inArray(eventStates.eventId, targetIds));

  for (const row of rows) {
    result.set(row.eventId, {
      state: row.state,
      starred: row.starred,
    });
  }

  return result;
}
