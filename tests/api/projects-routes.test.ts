import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { DELETE, PATCH } from "@/app/api/projects/[id]/route";
import { GET, POST } from "@/app/api/projects/route";

describe("projects routes", () => {
  const originalEnv = process.env;
  let tempDir = "";
  let storageFile = "";

  beforeEach(() => {
    process.env = { ...originalEnv };
    tempDir = mkdtempSync(join(tmpdir(), "monitor-projects-"));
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
              lastFetchedAt: null,
              createdAt: "2026-03-12T00:00:00.000Z",
            },
          ],
          events: [],
          summaries: [],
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

  it("adds and deletes a project", async () => {
    const createResponse = await POST(
      new Request("http://localhost/api/projects", {
        method: "POST",
        body: JSON.stringify({
          url: "https://github.com/anthropics/claude-code",
          path: "ai/agentic/coding",
        }),
        headers: {
          "content-type": "application/json",
        },
      }),
    );
    const createBody = await createResponse.json();

    expect(createResponse.status).toBe(201);
    expect(createBody.project).toEqual(
      expect.objectContaining({
        owner: "anthropics",
        repo: "claude-code",
        path: "ai/agentic/coding",
      }),
    );

    const listAfterCreate = await GET(new Request("http://localhost/api/projects"));
    const listAfterCreateBody = await listAfterCreate.json();
    expect(listAfterCreateBody.projects).toHaveLength(2);

    const deleteResponse = await DELETE(new Request("http://localhost/api/projects/2"), {
      params: Promise.resolve({ id: "2" }),
    });
    expect(deleteResponse.status).toBe(200);

    const listAfterDelete = await GET(new Request("http://localhost/api/projects"));
    const listAfterDeleteBody = await listAfterDelete.json();
    expect(listAfterDeleteBody.projects).toHaveLength(1);
  });

  it("updates a project path by id", async () => {
    const updateResponse = await PATCH(
      new Request("http://localhost/api/projects/1", {
        method: "PATCH",
        body: JSON.stringify({
          path: "ai/agentic/coding",
        }),
        headers: {
          "content-type": "application/json",
        },
      }),
      {
        params: Promise.resolve({ id: "1" }),
      },
    );
    const updateBody = await updateResponse.json();

    expect(updateResponse.status).toBe(200);
    expect(updateBody.project).toEqual(
      expect.objectContaining({
        id: 1,
        owner: "vercel",
        repo: "next.js",
        path: "ai/agentic/coding",
      }),
    );

    const listResponse = await GET(new Request("http://localhost/api/projects"));
    const listBody = await listResponse.json();
    expect(listBody.projects).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 1,
          path: "ai/agentic/coding",
        }),
      ]),
    );
  });
});
