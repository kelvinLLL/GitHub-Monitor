import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { POST as BATCH_POST } from "@/app/api/events/batch/route";
import { PATCH as STATE_PATCH } from "@/app/api/events/[id]/state/route";
import { PATCH as STAR_PATCH } from "@/app/api/events/[id]/star/route";

describe("event triage routes", () => {
  const originalEnv = process.env;
  let tempDir = "";
  let storageFile = "";

  beforeEach(() => {
    process.env = { ...originalEnv };
    tempDir = mkdtempSync(join(tmpdir(), "monitor-triage-"));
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
              body: "body",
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

  it("updates state and star flags and supports batch actions", async () => {
    const stateResponse = await STATE_PATCH(
      new Request("http://localhost/api/events/1/state", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ state: "archived" }),
      }),
      { params: Promise.resolve({ id: "1" }) },
    );
    expect(stateResponse.status).toBe(200);

    const starResponse = await STAR_PATCH(
      new Request("http://localhost/api/events/2/star", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ starred: true }),
      }),
      { params: Promise.resolve({ id: "2" }) },
    );
    expect(starResponse.status).toBe(200);

    const batchResponse = await BATCH_POST(
      new Request("http://localhost/api/events/batch", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ids: [1, 2],
          action: "restoreInbox",
        }),
      }),
    );
    expect(batchResponse.status).toBe(200);
    const batchBody = await batchResponse.json();
    expect(batchBody.updated).toBe(2);

    const storage = JSON.parse(readFileSync(storageFile, "utf-8")) as {
      eventStates: Array<{
        eventId: number;
        state: string;
        starred: boolean;
      }>;
    };
    expect(storage.eventStates).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          eventId: 1,
          state: "inbox",
        }),
        expect.objectContaining({
          eventId: 2,
          state: "inbox",
          starred: true,
        }),
      ]),
    );
  });
});
