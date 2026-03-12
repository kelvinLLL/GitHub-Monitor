import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { GET } from "@/app/api/events/route";

describe("GET /api/events", () => {
  const originalEnv = process.env;
  let tempDir = "";
  let storageFile = "";

  beforeEach(() => {
    process.env = { ...originalEnv };
    tempDir = mkdtempSync(join(tmpdir(), "monitor-events-"));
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
              owner: "vercel",
              repo: "next.js",
              tag: "framework",
              stars: 0,
              lastFetchedAt: "2026-03-12T00:00:00.000Z",
              createdAt: "2026-03-12T00:00:00.000Z",
            },
            {
              id: 2,
              owner: "anthropics",
              repo: "claude-code",
              tag: "ai/agentic/coding",
              stars: 0,
              lastFetchedAt: "2026-03-12T00:00:00.000Z",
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
              body: "release body",
              author: "alice",
              url: "https://github.com/vercel/next.js/releases/tag/v1.0.0",
              changedFiles: null,
              additions: null,
              deletions: null,
              publishedAt: "2026-03-12T01:00:00.000Z",
              fetchedAt: "2026-03-12T01:10:00.000Z",
            },
            {
              id: 2,
              projectId: 1,
              githubId: "pr:2",
              eventType: "pr",
              title: "feat: add monitor page",
              body: "pr body",
              author: "bob",
              url: "https://github.com/vercel/next.js/pull/2",
              changedFiles: 10,
              additions: 120,
              deletions: 30,
              publishedAt: "2026-03-12T02:00:00.000Z",
              fetchedAt: "2026-03-12T02:10:00.000Z",
            },
            {
              id: 3,
              projectId: 2,
              githubId: "release:3",
              eventType: "release",
              title: "v2.0.0",
              body: "claude-code release",
              author: "charlie",
              url: "https://github.com/anthropics/claude-code/releases/tag/v2.0.0",
              changedFiles: null,
              additions: null,
              deletions: null,
              publishedAt: "2026-03-12T03:00:00.000Z",
              fetchedAt: "2026-03-12T03:10:00.000Z",
            },
          ],
          summaries: [
            {
              id: 1,
              eventId: 2,
              content: "这次 PR 主要完善了监控页能力，并改进了交互流程。",
              model: "manual-test",
              createdAt: "2026-03-12T02:20:00.000Z",
            },
          ],
          eventStates: [
            {
              id: 1,
              eventId: 1,
              state: "inbox",
              starred: false,
              updatedAt: "2026-03-12T02:30:00.000Z",
            },
            {
              id: 2,
              eventId: 2,
              state: "archived",
              starred: true,
              updatedAt: "2026-03-12T02:31:00.000Z",
            },
          ],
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

  it("returns filtered events with project info", async () => {
    const request = new Request("http://localhost/api/events?type=pr");
    const response = await GET(request);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.events).toHaveLength(1);
    expect(body.events[0]).toEqual(
      expect.objectContaining({
        eventType: "pr",
        title: "feat: add monitor page",
        project: expect.objectContaining({
          owner: "vercel",
          repo: "next.js",
          tag: "framework",
        }),
        summary: expect.objectContaining({
          content: "这次 PR 主要完善了监控页能力，并改进了交互流程。",
          model: "manual-test",
        }),
      }),
    );
  });

  it("supports triage-related filters", async () => {
    const request = new Request(
      "http://localhost/api/events?state=archived&starred=true&projectInclude=vercel/next.js",
    );
    const response = await GET(request);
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

  it("supports keyword filter that matches path tag and content", async () => {
    const byTagRequest = new Request("http://localhost/api/events?q=agentic");
    const byTagResponse = await GET(byTagRequest);
    const byTagBody = await byTagResponse.json();

    expect(byTagResponse.status).toBe(200);
    expect(byTagBody.events).toHaveLength(1);
    expect(byTagBody.events[0]).toEqual(
      expect.objectContaining({
        id: 3,
        project: expect.objectContaining({
          tag: "ai/agentic/coding",
        }),
      }),
    );

    const byTitleRequest = new Request("http://localhost/api/events?q=monitor");
    const byTitleResponse = await GET(byTitleRequest);
    const byTitleBody = await byTitleResponse.json();
    expect(byTitleResponse.status).toBe(200);
    expect(byTitleBody.events).toHaveLength(1);
    expect(byTitleBody.events[0]).toEqual(
      expect.objectContaining({
        id: 2,
      }),
    );
  });
});
