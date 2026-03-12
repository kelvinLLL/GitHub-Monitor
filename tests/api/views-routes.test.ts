import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { DELETE } from "@/app/api/views/[id]/route";
import { GET, POST } from "@/app/api/views/route";

describe("saved views routes", () => {
  const originalEnv = process.env;
  let tempDir = "";
  let storageFile = "";

  beforeEach(() => {
    process.env = { ...originalEnv };
    tempDir = mkdtempSync(join(tmpdir(), "monitor-views-"));
    storageFile = join(tempDir, "monitor-data.json");
    process.env.STORAGE_BACKEND = "fs";
    process.env.STORAGE_FILE_PATH = storageFile;

    writeFileSync(
      storageFile,
      JSON.stringify(
        {
          projects: [],
          events: [],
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

  it("creates, lists and deletes saved views", async () => {
    const createResponse = await POST(
      new Request("http://localhost/api/views", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "My Inbox",
          query: {
            state: "inbox",
            type: "pr",
            projectInclude: "anthropics/claude-code",
          },
        }),
      }),
    );
    expect(createResponse.status).toBe(201);
    const createBody = await createResponse.json();
    expect(createBody.view).toEqual(
      expect.objectContaining({
        id: 1,
        name: "My Inbox",
      }),
    );

    const listResponse = await GET();
    expect(listResponse.status).toBe(200);
    const listBody = await listResponse.json();
    expect(listBody.views).toHaveLength(1);

    const deleteResponse = await DELETE(new Request("http://localhost/api/views/1"), {
      params: Promise.resolve({ id: "1" }),
    });
    expect(deleteResponse.status).toBe(200);
  });
});
