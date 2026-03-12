import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { fetchRecentClosedPullsWithMetaMock, fetchRecentReleasesWithMetaMock } = vi.hoisted(() => ({
  fetchRecentReleasesWithMetaMock: vi.fn(),
  fetchRecentClosedPullsWithMetaMock: vi.fn(),
}));

vi.mock("@/lib/github", () => ({
  fetchRecentReleasesWithMeta: fetchRecentReleasesWithMetaMock,
  fetchRecentClosedPullsWithMeta: fetchRecentClosedPullsWithMetaMock,
}));

import { runFetchCycle } from "@/lib/ingest";

describe("runFetchCycle with filesystem backend", () => {
  const originalEnv = process.env;
  let tempDir = "";
  let storageFile = "";

  beforeEach(() => {
    process.env = { ...originalEnv };
    tempDir = mkdtempSync(join(tmpdir(), "monitor-fs-"));
    storageFile = join(tempDir, "monitor-data.json");

    process.env.STORAGE_BACKEND = "fs";
    process.env.STORAGE_FILE_PATH = storageFile;
    process.env.MONITOR_PROJECTS = "acme/tool";

    fetchRecentReleasesWithMetaMock.mockReset();
    fetchRecentClosedPullsWithMetaMock.mockReset();
    fetchRecentReleasesWithMetaMock.mockResolvedValue({
      status: 200,
      etag: "\"etag-release\"",
      lastModified: "Wed, 25 Oct 2023 19:17:59 GMT",
      notModified: false,
      headers: new Headers(),
      items: [
        {
          id: 1001,
          htmlUrl: "https://github.com/acme/tool/releases/tag/v1.0.0",
          name: "v1.0.0",
          tagName: "v1.0.0",
          body: "release",
          authorLogin: "alice",
          publishedAt: "2026-03-11T00:00:00Z",
        },
      ],
    });
    fetchRecentClosedPullsWithMetaMock.mockResolvedValue({
      status: 200,
      etag: "\"etag-pull\"",
      lastModified: "Wed, 25 Oct 2023 19:17:59 GMT",
      notModified: false,
      headers: new Headers(),
      items: [
        {
          id: 2001,
          htmlUrl: "https://github.com/acme/tool/pull/2001",
          title: "feat: merged pr",
          body: "body",
          userLogin: "bob",
          mergedAt: "2026-03-11T01:00:00Z",
          changedFiles: 12,
          additions: 300,
          deletions: 80,
          labels: ["feature"],
        },
      ],
    });
  });

  afterEach(() => {
    process.env = originalEnv;
    if (tempDir) {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it("persists and deduplicates events with local json storage", async () => {
    const first = await runFetchCycle({ token: "test-token", now: () => 1700000000000 });
    const second = await runFetchCycle({ token: "test-token", now: () => 1700000000000 });

    expect(first).toEqual({
      projectsScanned: 1,
      newEventsInserted: 2,
    });
    expect(second).toEqual({
      projectsScanned: 1,
      newEventsInserted: 0,
    });

    const storage = JSON.parse(readFileSync(storageFile, "utf-8")) as {
      projects: unknown[];
      events: unknown[];
      eventStates?: unknown[];
      savedViews?: unknown[];
      fetchCursors?: unknown[];
    };
    expect(storage.projects).toHaveLength(1);
    expect(storage.events).toHaveLength(2);
    expect(storage.eventStates ?? []).toEqual([]);
    expect(storage.savedViews ?? []).toEqual([]);
    expect(storage.fetchCursors ?? []).toHaveLength(2);
    expect(storage.fetchCursors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          projectId: 1,
          endpoint: "releases",
          etag: "\"etag-release\"",
          lastModified: "Wed, 25 Oct 2023 19:17:59 GMT",
          lastStatus: 200,
        }),
        expect.objectContaining({
          projectId: 1,
          endpoint: "pulls",
          etag: "\"etag-pull\"",
          lastModified: "Wed, 25 Oct 2023 19:17:59 GMT",
          lastStatus: 200,
        }),
      ]),
    );
  });
});
