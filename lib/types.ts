export type EventType = "release" | "pr";
export type EventTriageState = "inbox" | "archived";
export type EventBatchAction =
  | "archive"
  | "restoreInbox"
  | "star"
  | "unstar";

export type FetchCycleResult = {
  projectsScanned: number;
  newEventsInserted: number;
};

export type GitHubRelease = {
  id: number;
  htmlUrl: string;
  name: string | null;
  tagName: string;
  body: string | null;
  authorLogin: string | null;
  publishedAt: string | null;
};

export type GitHubPullRequest = {
  id: number;
  htmlUrl: string;
  title: string;
  body: string | null;
  userLogin: string | null;
  mergedAt: string | null;
  changedFiles: number | null;
  additions: number | null;
  deletions: number | null;
  labels: string[];
};

export type GitHubConditionalCursor = {
  etag?: string | null;
  lastModified?: string | null;
};

export type GitHubFetchResult<T> = {
  status: number;
  etag: string | null;
  lastModified: string | null;
  notModified: boolean;
  items: T[];
  headers: Headers;
};
