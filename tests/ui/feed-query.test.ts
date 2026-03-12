import { describe, expect, it } from "vitest";

import {
  buildEventsSearchParams,
  normalizeRepoFilterInput,
  savedViewQueryToFilters,
  type FeedFilterState,
} from "@/lib/feed-query";

describe("feed query helpers", () => {
  const defaults: FeedFilterState = {
    type: "all",
    tag: "all",
    state: "all",
    starred: "all",
    keyword: "",
    projectInclude: "",
    projectExclude: "",
  };

  it("builds minimal events query from filters", () => {
    const params = buildEventsSearchParams(
      {
        ...defaults,
        type: "pr",
        tag: "ai/agentic/coding",
        state: "archived",
        starred: "starred",
        keyword: "claude",
        projectInclude: "Anthropic/claude-code；openai/codex ; Google/gemini-cli",
        projectExclude: "foo/bar\nbaz/qux",
      },
      "NAT-Shanghai/insights",
    );

    expect(params.toString()).toBe(
      "type=pr&tag=ai%2Fagentic%2Fcoding&state=archived&starred=true&q=claude&projectInclude=anthropic%2Fclaude-code%2Copenai%2Fcodex%2Cgoogle%2Fgemini-cli&projectExclude=foo%2Fbar%2Cbaz%2Fqux&project=NAT-Shanghai%2Finsights",
    );
  });

  it("maps unstarred filter to starred=false", () => {
    const params = buildEventsSearchParams(
      {
        ...defaults,
        starred: "unstarred",
      },
      "all",
    );

    expect(params.get("starred")).toBe("false");
  });

  it("normalizes repo filter input with multiple delimiters", () => {
    expect(normalizeRepoFilterInput("a/b; c/d；e/f, g/h\ni/j | k/l")).toBe(
      "a/b,c/d,e/f,g/h,i/j,k/l",
    );
  });

  it("restores safe filter values from saved view query", () => {
    const parsed = savedViewQueryToFilters({
      type: "release",
      tag: "all",
      state: "inbox",
      starred: "starred",
      keyword: "codex",
      projectInclude: "anthropic/claude-code",
      projectExclude: "foo/bar",
      ignored: 123,
    });

    expect(parsed).toEqual({
      type: "release",
      tag: "all",
      state: "inbox",
      starred: "starred",
      keyword: "codex",
      projectInclude: "anthropic/claude-code",
      projectExclude: "foo/bar",
    });
  });
});
