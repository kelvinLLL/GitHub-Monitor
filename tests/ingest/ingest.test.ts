import { describe, expect, it, vi } from "vitest";

import { runFetchCycle } from "@/lib/ingest";
import type { GitHubPullRequest, GitHubRelease } from "@/lib/types";

describe("runFetchCycle", () => {
  it("inserts only unseen release/merged-pr events", async () => {
    const releases: GitHubRelease[] = [
      {
        id: 1001,
        htmlUrl: "https://github.com/acme/tool/releases/tag/v1.0.0",
        name: "v1.0.0",
        tagName: "v1.0.0",
        body: "release",
        authorLogin: "alice",
        publishedAt: "2026-03-11T00:00:00Z",
      },
    ];
    const pulls: GitHubPullRequest[] = [
      {
        id: 2001,
        htmlUrl: "https://github.com/acme/tool/pull/2001",
        title: "feat: merged one",
        body: "body",
        userLogin: "bob",
        mergedAt: "2026-03-11T01:00:00Z",
        changedFiles: 20,
        additions: 500,
        deletions: 100,
        labels: ["feature"],
      },
      {
        id: 2002,
        htmlUrl: "https://github.com/acme/tool/pull/2002",
        title: "closed but not merged",
        body: "body",
        userLogin: "carol",
        mergedAt: null,
        changedFiles: 2,
        additions: 20,
        deletions: 10,
        labels: [],
      },
    ];

    const inserted: Array<Record<string, unknown>> = [];
    const eventExists = vi
      .fn()
      .mockImplementation(async (githubId: string) => githubId === "release:1001");

    const result = await runFetchCycle({
      token: "gh-token",
      now: () => 1700000000000,
      deps: {
        listProjects: vi.fn().mockResolvedValue([{ id: 1, owner: "acme", repo: "tool" }]),
        fetchReleases: vi.fn().mockResolvedValue(releases),
        fetchClosedPulls: vi.fn().mockResolvedValue(pulls),
        eventExists,
        insertEvent: vi.fn().mockImplementation(async (event) => {
          inserted.push(event as unknown as Record<string, unknown>);
        }),
        markProjectFetched: vi.fn().mockResolvedValue(undefined),
      },
    });

    expect(result).toEqual({
      projectsScanned: 1,
      newEventsInserted: 1,
    });
    expect(eventExists).toHaveBeenCalledTimes(2);
    expect(inserted).toHaveLength(1);
    expect(inserted[0]).toEqual(
      expect.objectContaining({
        githubId: "pr:2001",
        eventType: "pr",
        projectId: 1,
      }),
    );
  });
});
