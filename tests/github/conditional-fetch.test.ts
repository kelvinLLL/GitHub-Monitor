import { describe, expect, it, vi } from "vitest";

import {
  fetchRecentClosedPullsWithMeta,
  fetchRecentReleasesWithMeta,
} from "@/lib/github";

describe("conditional GitHub fetch", () => {
  it("sends conditional headers when cursor metadata exists", async () => {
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
        {
          status: 200,
          headers: {
            etag: "\"etag-1\"",
            "last-modified": "Wed, 25 Oct 2023 19:17:59 GMT",
          },
        },
      ),
    );

    const result = await fetchRecentReleasesWithMeta({
      owner: "acme",
      repo: "tool",
      token: "gh-token",
      fetchImpl: fetchMock,
      cursor: {
        etag: "\"etag-old\"",
        lastModified: "Wed, 18 Oct 2023 00:00:00 GMT",
      },
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.github.com/repos/acme/tool/releases?per_page=10",
      expect.objectContaining({
        headers: expect.objectContaining({
          "If-None-Match": "\"etag-old\"",
          "If-Modified-Since": "Wed, 18 Oct 2023 00:00:00 GMT",
        }),
      }),
    );
    expect(result.notModified).toBe(false);
    expect(result.status).toBe(200);
    expect(result.etag).toBe("\"etag-1\"");
  });

  it("returns notModified for 304 responses", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(null, {
        status: 304,
        headers: {
          etag: "\"etag-2\"",
        },
      }),
    );

    const result = await fetchRecentClosedPullsWithMeta({
      owner: "acme",
      repo: "tool",
      token: "gh-token",
      fetchImpl: fetchMock,
      cursor: {
        etag: "\"etag-1\"",
      },
    });

    expect(result.notModified).toBe(true);
    expect(result.items).toEqual([]);
    expect(result.status).toBe(304);
    expect(result.etag).toBe("\"etag-2\"");
  });
});
