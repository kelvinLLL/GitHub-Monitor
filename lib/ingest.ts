import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import { eq } from "drizzle-orm";

import { getDb } from "@/lib/db/client";
import { events, projects } from "@/lib/db/schema";
import {
  fetchRecentClosedPullsWithMeta,
  fetchRecentReleasesWithMeta,
  GitHubApiError,
} from "@/lib/github";
import { RateLimitManager } from "@/lib/rate-limit";
import { getFetchCursor, upsertFetchCursor } from "@/lib/store";
import type {
  FetchCycleResult,
  GitHubConditionalCursor,
  GitHubFetchResult,
  GitHubPullRequest,
  GitHubRelease,
} from "@/lib/types";

export type MonitoredProject = {
  id: number;
  owner: string;
  repo: string;
};

export type NewEventInput = {
  projectId: number;
  githubId: string;
  eventType: "release" | "pr";
  title: string;
  body: string | null;
  author: string | null;
  url: string;
  changedFiles: number | null;
  additions: number | null;
  deletions: number | null;
  publishedAt: Date | null;
  fetchedAt: Date;
};

type FetchCollection<T> = GitHubFetchResult<T> | T[];

export type FetchCycleDeps = {
  listProjects: () => Promise<MonitoredProject[]>;
  fetchReleases: (input: {
    owner: string;
    repo: string;
    token?: string;
    cursor?: GitHubConditionalCursor;
  }) => Promise<FetchCollection<GitHubRelease>>;
  fetchClosedPulls: (input: {
    owner: string;
    repo: string;
    token?: string;
    cursor?: GitHubConditionalCursor;
  }) => Promise<FetchCollection<GitHubPullRequest>>;
  eventExists: (githubId: string) => Promise<boolean>;
  insertEvent: (event: NewEventInput) => Promise<void>;
  markProjectFetched: (projectId: number, fetchedAt: Date) => Promise<void>;
  getFetchCursor?: (
    projectId: number,
    endpoint: "releases" | "pulls",
  ) => Promise<{ etag: string | null; lastModified: string | null } | null>;
  setFetchCursor?: (input: {
    projectId: number;
    endpoint: "releases" | "pulls";
    etag: string | null;
    lastModified: string | null;
    lastStatus: number;
    lastCheckedAt: Date;
  }) => Promise<void>;
};

type RunFetchCycleInput = {
  token?: string;
  now?: () => number;
  deps?: FetchCycleDeps;
  rateLimitManager?: RateLimitManager;
};

type FsProjectRecord = {
  id: number;
  owner: string;
  repo: string;
  tag: string | null;
  stars: number;
  lastFetchedAt: string | null;
  createdAt: string;
};

type FsEventRecord = {
  id: number;
  projectId: number;
  githubId: string;
  eventType: "release" | "pr";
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

type FsStorageFile = {
  projects: FsProjectRecord[];
  events: FsEventRecord[];
  summaries: Array<Record<string, unknown>>;
  eventStates?: Array<Record<string, unknown>>;
  savedViews?: Array<Record<string, unknown>>;
  fetchCursors?: Array<Record<string, unknown>>;
};

function parseIsoDate(value: string | null): Date | null {
  if (!value) {
    return null;
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function resolveToken(inputToken?: string) {
  const token = inputToken ?? process.env.GITHUB_TOKEN;
  if (!token) {
    throw new Error("GITHUB_TOKEN is required");
  }

  return token;
}

function parseSeedProjects(rawProjects: string | undefined): FsProjectRecord[] {
  if (!rawProjects) {
    return [];
  }

  const nowIso = new Date().toISOString();
  const parsed = rawProjects
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry, index): FsProjectRecord | null => {
      const [owner, repo] = entry.split("/").map((value) => value.trim());
      if (!owner || !repo) {
        return null;
      }

      return {
        id: index + 1,
        owner,
        repo,
        tag: null,
        stars: 0,
        lastFetchedAt: null,
        createdAt: nowIso,
      };
    })
    .filter((item): item is FsProjectRecord => item !== null);

  const deduped = new Map<string, FsProjectRecord>();
  for (const project of parsed) {
    deduped.set(`${project.owner}/${project.repo}`, project);
  }

  return [...deduped.values()].map((project, index) => ({
    ...project,
    id: index + 1,
  }));
}

function normalizeFsStorage(storage: FsStorageFile): Required<FsStorageFile> {
  return {
    projects: storage.projects ?? [],
    events: storage.events ?? [],
    summaries: storage.summaries ?? [],
    eventStates: storage.eventStates ?? [],
    savedViews: storage.savedViews ?? [],
    fetchCursors: storage.fetchCursors ?? [],
  };
}

async function readOrCreateFsStorage(filePath: string): Promise<Required<FsStorageFile>> {
  try {
    const file = await readFile(filePath, "utf-8");
    return normalizeFsStorage(JSON.parse(file) as FsStorageFile);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }

    const initial: Required<FsStorageFile> = {
      projects: parseSeedProjects(process.env.MONITOR_PROJECTS),
      events: [],
      summaries: [],
      eventStates: [],
      savedViews: [],
      fetchCursors: [],
    };
    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, JSON.stringify(initial, null, 2), "utf-8");
    return initial;
  }
}

async function writeFsStorage(filePath: string, data: Required<FsStorageFile>): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(filePath, JSON.stringify(data, null, 2), "utf-8");
}

function createFsDeps(filePath: string, token?: string): FetchCycleDeps {
  return {
    async listProjects() {
      const storage = await readOrCreateFsStorage(filePath);
      return storage.projects.map((project) => ({
        id: project.id,
        owner: project.owner,
        repo: project.repo,
      }));
    },

    fetchReleases: ({ owner, repo, cursor }) =>
      fetchRecentReleasesWithMeta({ owner, repo, token, cursor }),

    fetchClosedPulls: ({ owner, repo, cursor }) =>
      fetchRecentClosedPullsWithMeta({ owner, repo, token, cursor }),

    async eventExists(githubId) {
      const storage = await readOrCreateFsStorage(filePath);
      return storage.events.some((event) => event.githubId === githubId);
    },

    async insertEvent(event) {
      const storage = await readOrCreateFsStorage(filePath);
      const nextEventId =
        storage.events.reduce((max, current) => Math.max(max, current.id), 0) + 1;

      storage.events.push({
        id: nextEventId,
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
        publishedAt: event.publishedAt ? event.publishedAt.toISOString() : null,
        fetchedAt: event.fetchedAt.toISOString(),
      });

      await writeFsStorage(filePath, storage);
    },

    async markProjectFetched(projectId, fetchedAt) {
      const storage = await readOrCreateFsStorage(filePath);
      const project = storage.projects.find((item) => item.id === projectId);
      if (project) {
        project.lastFetchedAt = fetchedAt.toISOString();
      }
      await writeFsStorage(filePath, storage);
    },

    async getFetchCursor(projectId, endpoint) {
      const cursor = await getFetchCursor(projectId, endpoint);
      if (!cursor) {
        return null;
      }
      return {
        etag: cursor.etag,
        lastModified: cursor.lastModified,
      };
    },

    async setFetchCursor(input) {
      await upsertFetchCursor(input);
    },
  };
}

function createDbDeps(token?: string): FetchCycleDeps {
  const db = getDb();

  return {
    async listProjects() {
      return db.select({ id: projects.id, owner: projects.owner, repo: projects.repo }).from(projects);
    },

    fetchReleases: ({ owner, repo, cursor }) =>
      fetchRecentReleasesWithMeta({ owner, repo, token, cursor }),

    fetchClosedPulls: ({ owner, repo, cursor }) =>
      fetchRecentClosedPullsWithMeta({ owner, repo, token, cursor }),

    async eventExists(githubId) {
      const existing = await db
        .select({ id: events.id })
        .from(events)
        .where(eq(events.githubId, githubId))
        .limit(1);

      return existing.length > 0;
    },

    async insertEvent(event) {
      await db.insert(events).values(event);
    },

    async markProjectFetched(projectId, fetchedAt) {
      await db
        .update(projects)
        .set({
          lastFetchedAt: fetchedAt,
        })
        .where(eq(projects.id, projectId));
    },

    async getFetchCursor(projectId, endpoint) {
      const cursor = await getFetchCursor(projectId, endpoint);
      if (!cursor) {
        return null;
      }
      return {
        etag: cursor.etag,
        lastModified: cursor.lastModified,
      };
    },

    async setFetchCursor(input) {
      await upsertFetchCursor(input);
    },
  };
}

function createDefaultDeps(token?: string): FetchCycleDeps {
  const backend = process.env.STORAGE_BACKEND?.toLowerCase() ?? "db";
  if (backend === "fs") {
    const filePath =
      process.env.STORAGE_FILE_PATH?.trim() ||
      join(process.cwd(), "data", "monitor-storage.json");

    return createFsDeps(filePath, token);
  }

  return createDbDeps(token);
}

function mapReleaseToEvent(projectId: number, release: GitHubRelease, fetchedAt: Date): NewEventInput {
  return {
    projectId,
    githubId: `release:${release.id}`,
    eventType: "release",
    title: release.name ?? release.tagName,
    body: release.body,
    author: release.authorLogin,
    url: release.htmlUrl,
    changedFiles: null,
    additions: null,
    deletions: null,
    publishedAt: parseIsoDate(release.publishedAt),
    fetchedAt,
  };
}

function mapPullToEvent(projectId: number, pull: GitHubPullRequest, fetchedAt: Date): NewEventInput {
  return {
    projectId,
    githubId: `pr:${pull.id}`,
    eventType: "pr",
    title: pull.title,
    body: pull.body,
    author: pull.userLogin,
    url: pull.htmlUrl,
    changedFiles: pull.changedFiles,
    additions: pull.additions,
    deletions: pull.deletions,
    publishedAt: parseIsoDate(pull.mergedAt),
    fetchedAt,
  };
}

function normalizeFetchResult<T>(result: FetchCollection<T>): GitHubFetchResult<T> {
  if (Array.isArray(result)) {
    return {
      status: 200,
      etag: null,
      lastModified: null,
      notModified: false,
      items: result,
      headers: new Headers(),
    };
  }

  return result;
}

async function fetchWithBackoff<T>(
  execute: () => Promise<FetchCollection<T>>,
  rateLimitManager: RateLimitManager,
  maxRetries = 4,
): Promise<GitHubFetchResult<T>> {
  let retries = 0;

  while (true) {
    await rateLimitManager.waitIfNeeded();

    try {
      const result = normalizeFetchResult(await execute());
      rateLimitManager.onResponse(result.status, result.headers);
      return result;
    } catch (error) {
      if (error instanceof GitHubApiError && (error.status === 403 || error.status === 429)) {
        rateLimitManager.onResponse(error.status, error.headers);
        retries += 1;
        if (retries > maxRetries) {
          throw error;
        }
        continue;
      }

      throw error;
    }
  }
}

export async function runFetchCycle(input: RunFetchCycleInput = {}): Promise<FetchCycleResult> {
  const token = resolveToken(input.token);
  const deps = input.deps ?? createDefaultDeps(token);
  const now = input.now ?? (() => Date.now());
  const rateLimitManager = input.rateLimitManager ?? new RateLimitManager();

  const monitoredProjects = await deps.listProjects();
  let newEventsInserted = 0;

  for (const project of monitoredProjects) {
    const releaseCursor = (await deps.getFetchCursor?.(project.id, "releases")) ?? undefined;
    const pullCursor = (await deps.getFetchCursor?.(project.id, "pulls")) ?? undefined;

    const [releaseResult, pullResult] = await Promise.all([
      fetchWithBackoff(
        () => deps.fetchReleases({ owner: project.owner, repo: project.repo, token, cursor: releaseCursor }),
        rateLimitManager,
      ),
      fetchWithBackoff(
        () => deps.fetchClosedPulls({ owner: project.owner, repo: project.repo, token, cursor: pullCursor }),
        rateLimitManager,
      ),
    ]);

    const fetchedAt = new Date(now());

    await deps.setFetchCursor?.({
      projectId: project.id,
      endpoint: "releases",
      etag: releaseResult.etag,
      lastModified: releaseResult.lastModified,
      lastStatus: releaseResult.status,
      lastCheckedAt: fetchedAt,
    });
    await deps.setFetchCursor?.({
      projectId: project.id,
      endpoint: "pulls",
      etag: pullResult.etag,
      lastModified: pullResult.lastModified,
      lastStatus: pullResult.status,
      lastCheckedAt: fetchedAt,
    });

    if (!releaseResult.notModified) {
      for (const release of releaseResult.items) {
        const event = mapReleaseToEvent(project.id, release, fetchedAt);

        if (await deps.eventExists(event.githubId)) {
          continue;
        }

        await deps.insertEvent(event);
        newEventsInserted += 1;
      }
    }

    if (!pullResult.notModified) {
      for (const pull of pullResult.items) {
        if (!pull.mergedAt) {
          continue;
        }

        const event = mapPullToEvent(project.id, pull, fetchedAt);
        if (await deps.eventExists(event.githubId)) {
          continue;
        }

        await deps.insertEvent(event);
        newEventsInserted += 1;
      }
    }

    await deps.markProjectFetched(project.id, fetchedAt);
  }

  return {
    projectsScanned: monitoredProjects.length,
    newEventsInserted,
  };
}
