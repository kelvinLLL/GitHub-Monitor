import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "@/app/api/projects/tree/route";

describe("GET /api/projects/tree", () => {
  const originalEnv = process.env;
  let tempDir = "";
  let storageFile = "";

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-12T12:00:00.000Z"));

    process.env = { ...originalEnv };
    tempDir = mkdtempSync(join(tmpdir(), "monitor-tree-"));
    storageFile = join(tempDir, "monitor-data.json");
    process.env.STORAGE_BACKEND = "fs";
    process.env.STORAGE_FILE_PATH = storageFile;

    writeFileSync(
      storageFile,
      JSON.stringify(
        {
          projects: [
            {
              id: 1,
              owner: "anthropics",
              repo: "claude-code",
              tag: "ai/agentic/coding",
              stars: 0,
              lastFetchedAt: null,
              createdAt: "2026-03-12T00:00:00.000Z",
            },
            {
              id: 2,
              owner: "vercel",
              repo: "next.js",
              tag: "framework/web",
              stars: 0,
              lastFetchedAt: null,
              createdAt: "2026-03-11T00:00:00.000Z",
            },
          ],
          events: [
            {
              id: 1,
              projectId: 1,
              githubId: "release:1",
              eventType: "release",
              title: "v1",
              body: null,
              author: "a",
              url: "https://github.com/anthropics/claude-code/releases/tag/v1",
              changedFiles: null,
              additions: null,
              deletions: null,
              publishedAt: "2026-03-12T08:00:00.000Z",
              fetchedAt: "2026-03-12T08:10:00.000Z",
            },
            {
              id: 2,
              projectId: 2,
              githubId: "release:2",
              eventType: "release",
              title: "v2",
              body: null,
              author: "b",
              url: "https://github.com/vercel/next.js/releases/tag/v2",
              changedFiles: null,
              additions: null,
              deletions: null,
              publishedAt: "2026-03-10T08:00:00.000Z",
              fetchedAt: "2026-03-10T08:10:00.000Z",
            },
          ],
          summaries: [],
        },
        null,
        2,
      ),
      "utf-8",
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    process.env = originalEnv;
    if (tempDir) {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it("returns tree items with update status for today", async () => {
    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.updatedTodayCount).toBe(1);
    expect(body.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          owner: "anthropics",
          repo: "claude-code",
          path: "ai/agentic/coding",
          status: expect.objectContaining({
            hasUpdateToday: true,
            todayCount: 1,
          }),
        }),
        expect.objectContaining({
          owner: "vercel",
          repo: "next.js",
          status: expect.objectContaining({
            hasUpdateToday: false,
          }),
        }),
      ]),
    );
  });
});
