import { describe, expect, it, vi } from "vitest";

import { fetchRecentClosedPulls, fetchRecentReleases } from "@/lib/github";

describe("github client", () => {
  it("fetches releases with expected endpoint and maps fields", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify([
          {
            id: 101,
            html_url: "https://github.com/acme/tool/releases/tag/v1.0.0",
            name: "v1.0.0",
            tag_name: "v1.0.0",
            body: "release notes",
            author: { login: "alice" },
            published_at: "2026-03-11T00:00:00Z",
          },
        ]),
        { status: 200 },
      ),
    );

    const releases = await fetchRecentReleases({
      owner: "acme",
      repo: "tool",
      token: "gh-token",
      fetchImpl: fetchMock,
      perPage: 5,
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.github.com/repos/acme/tool/releases?per_page=5",
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: "Bearer gh-token",
        }),
      }),
    );
    expect(releases).toEqual([
      {
        id: 101,
        htmlUrl: "https://github.com/acme/tool/releases/tag/v1.0.0",
        name: "v1.0.0",
        tagName: "v1.0.0",
        body: "release notes",
        authorLogin: "alice",
        publishedAt: "2026-03-11T00:00:00Z",
      },
    ]);
  });

  it("fetches closed pulls and maps labels and merge stats", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify([
          {
            id: 202,
            html_url: "https://github.com/acme/tool/pull/202",
            title: "feat: add cron endpoint",
            body: "body",
            user: { login: "bob" },
            merged_at: "2026-03-11T02:00:00Z",
            changed_files: 12,
            additions: 300,
            deletions: 80,
            labels: [{ name: "feature" }, { name: "major" }],
          },
        ]),
        { status: 200 },
      ),
    );

    const pulls = await fetchRecentClosedPulls({
      owner: "acme",
      repo: "tool",
      token: "gh-token",
      fetchImpl: fetchMock,
      perPage: 7,
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.github.com/repos/acme/tool/pulls?state=closed&sort=updated&per_page=7",
      expect.any(Object),
    );
    expect(pulls).toEqual([
      {
        id: 202,
        htmlUrl: "https://github.com/acme/tool/pull/202",
        title: "feat: add cron endpoint",
        body: "body",
        userLogin: "bob",
        mergedAt: "2026-03-11T02:00:00Z",
        changedFiles: 12,
        additions: 300,
        deletions: 80,
        labels: ["feature", "major"],
      },
    ]);
  });

  it("throws a repo-scoped error when GitHub responds with non-2xx", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ message: "Not Found" }), { status: 404 }),
    );

    await expect(
      fetchRecentReleases({
        owner: "acme",
        repo: "missing",
        token: "gh-token",
        fetchImpl: fetchMock,
      }),
    ).rejects.toThrow("GitHub API failed for acme/missing: 404");
  });
});
