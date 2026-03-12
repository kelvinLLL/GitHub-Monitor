import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { POST as BATCH_POST } from "@/app/api/events/batch/route";
import { GET as EVENTS_GET } from "@/app/api/events/route";

describe("events batch integration", () => {
  const originalEnv = process.env;
  let tempDir = "";
  let storageFile = "";

  beforeEach(() => {
    process.env = { ...originalEnv };
    tempDir = mkdtempSync(join(tmpdir(), "monitor-events-batch-"));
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
          ],
          events: [
            {
              id: 1,
              projectId: 1,
              githubId: "release:1",
              eventType: "release",
              title: "v1.0.0",
              body: null,
              author: "alice",
              url: "https://github.com/anthropics/claude-code/releases/tag/v1.0.0",
              changedFiles: null,
              additions: null,
              deletions: null,
              publishedAt: "2026-03-12T08:00:00.000Z",
              fetchedAt: "2026-03-12T08:10:00.000Z",
            },
            {
              id: 2,
              projectId: 1,
              githubId: "pr:2",
              eventType: "pr",
              title: "feat: add keyboard shortcuts",
              body: null,
              author: "bob",
              url: "https://github.com/anthropics/claude-code/pull/2",
              changedFiles: 9,
              additions: 100,
              deletions: 20,
              publishedAt: "2026-03-12T09:00:00.000Z",
              fetchedAt: "2026-03-12T09:10:00.000Z",
            },
          ],
          summaries: [],
          eventStates: [],
          savedViews: [],
          fetchCursors: [],
        },
        null,
        2,
      ),
      "utf-8",
    );
  });

  afterEach(() => {
    process.env = originalEnv;
    if (tempDir) {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it("applies batch actions and returns filtered events by state/starred", async () => {
    const archiveResponse = await BATCH_POST(
      new Request("http://localhost/api/events/batch", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ids: [1, 2],
          action: "archive",
        }),
      }),
    );
    expect(archiveResponse.status).toBe(200);

    const starResponse = await BATCH_POST(
      new Request("http://localhost/api/events/batch", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ids: [2],
          action: "star",
        }),
      }),
    );
    expect(starResponse.status).toBe(200);

    const response = await EVENTS_GET(
      new Request("http://localhost/api/events?state=archived&starred=true"),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.events).toHaveLength(1);
    expect(body.events[0]).toEqual(
      expect.objectContaining({
        id: 2,
        state: "archived",
        starred: true,
      }),
    );
  });
});
