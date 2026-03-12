export type FeedTypeFilter = "all" | "release" | "pr";
export type FeedStateFilter = "all" | "inbox" | "archived";
export type FeedStarredFilter = "all" | "starred" | "unstarred";

export type FeedFilterState = {
  type: FeedTypeFilter;
  tag: string;
  state: FeedStateFilter;
  starred: FeedStarredFilter;
  keyword: string;
  projectInclude: string;
  projectExclude: string;
};

const REPO_TOKEN_PATTERN = /^[^/\s]+\/[^/\s]+$/;

function isFeedTypeFilter(value: unknown): value is FeedTypeFilter {
  return value === "all" || value === "release" || value === "pr";
}

function isFeedStateFilter(value: unknown): value is FeedStateFilter {
  return value === "all" || value === "inbox" || value === "archived";
}

function isFeedStarredFilter(value: unknown): value is FeedStarredFilter {
  return value === "all" || value === "starred" || value === "unstarred";
}

function parseStringValue(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }

  const normalized = value.trim();
  return normalized ? normalized : undefined;
}

export function normalizeRepoFilterInput(raw: string): string {
  const dedup = new Set<string>();
  for (const token of raw.split(/[,;；|、\n\r\t]+/)) {
    const normalized = token.trim().toLowerCase();
    if (!normalized) {
      continue;
    }
    if (!REPO_TOKEN_PATTERN.test(normalized)) {
      continue;
    }
    dedup.add(normalized);
  }

  return [...dedup].join(",");
}

export function buildEventsSearchParams(filters: FeedFilterState, projectFilter: string): URLSearchParams {
  const params = new URLSearchParams();

  if (filters.type !== "all") {
    params.set("type", filters.type);
  }
  if (filters.tag !== "all") {
    params.set("tag", filters.tag);
  }
  if (filters.state !== "all") {
    params.set("state", filters.state);
  }
  if (filters.starred === "starred") {
    params.set("starred", "true");
  } else if (filters.starred === "unstarred") {
    params.set("starred", "false");
  }

  const keyword = filters.keyword.trim();
  if (keyword) {
    params.set("q", keyword);
  }

  const include = normalizeRepoFilterInput(filters.projectInclude);
  if (include) {
    params.set("projectInclude", include);
  }

  const exclude = normalizeRepoFilterInput(filters.projectExclude);
  if (exclude) {
    params.set("projectExclude", exclude);
  }

  if (projectFilter !== "all") {
    params.set("project", projectFilter);
  }

  return params;
}

export function savedViewQueryToFilters(query: Record<string, unknown>): Partial<FeedFilterState> {
  const next: Partial<FeedFilterState> = {};

  if (isFeedTypeFilter(query.type)) {
    next.type = query.type;
  }
  if (isFeedStateFilter(query.state)) {
    next.state = query.state;
  }
  if (isFeedStarredFilter(query.starred)) {
    next.starred = query.starred;
  }

  const tag = parseStringValue(query.tag);
  if (tag) {
    next.tag = tag;
  }

  const keyword = parseStringValue(query.keyword);
  if (keyword) {
    next.keyword = keyword;
  }

  const projectInclude = parseStringValue(query.projectInclude);
  if (projectInclude) {
    next.projectInclude = normalizeRepoFilterInput(projectInclude);
  }

  const projectExclude = parseStringValue(query.projectExclude);
  if (projectExclude) {
    next.projectExclude = normalizeRepoFilterInput(projectExclude);
  }

  return next;
}
