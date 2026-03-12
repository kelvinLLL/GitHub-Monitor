import type {
  GitHubConditionalCursor,
  GitHubFetchResult,
  GitHubPullRequest,
  GitHubRelease,
} from "@/lib/types";

type GitHubRequestInput = {
  owner: string;
  repo: string;
  token?: string;
  perPage?: number;
  fetchImpl?: typeof fetch;
  baseUrl?: string;
};

type ConditionalInput = GitHubRequestInput & {
  cursor?: GitHubConditionalCursor;
};

export class GitHubApiError extends Error {
  status: number;
  headers: Headers;

  constructor(message: string, status: number, headers: Headers) {
    super(message);
    this.status = status;
    this.headers = headers;
  }
}

function resolveToken(explicitToken?: string) {
  const token = explicitToken ?? process.env.GITHUB_TOKEN;
  if (!token) {
    throw new Error("GITHUB_TOKEN is required");
  }

  return token;
}

function createHeaders(token: string, cursor?: GitHubConditionalCursor): HeadersInit {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "X-GitHub-Api-Version": "2022-11-28",
  };

  if (cursor?.etag) {
    headers["If-None-Match"] = cursor.etag;
  }
  if (cursor?.lastModified) {
    headers["If-Modified-Since"] = cursor.lastModified;
  }

  return headers;
}

async function fetchGitHubCollection<T>(
  owner: string,
  repo: string,
  path: string,
  token: string,
  fetchImpl: typeof fetch,
  cursor?: GitHubConditionalCursor,
): Promise<GitHubFetchResult<T>> {
  const response = await fetchImpl(path, {
    headers: createHeaders(token, cursor),
  });

  if (response.status === 304) {
    return {
      status: 304,
      etag: response.headers.get("etag"),
      lastModified: response.headers.get("last-modified"),
      notModified: true,
      items: [],
      headers: response.headers,
    };
  }

  if (!response.ok) {
    throw new GitHubApiError(`GitHub API failed for ${owner}/${repo}: ${response.status}`, response.status, response.headers);
  }

  const payload = (await response.json()) as T[];
  return {
    status: response.status,
    etag: response.headers.get("etag"),
    lastModified: response.headers.get("last-modified"),
    notModified: false,
    items: payload,
    headers: response.headers,
  };
}

function mapRelease(release: Record<string, unknown>): GitHubRelease {
  return {
    id: Number(release.id),
    htmlUrl: String(release.html_url),
    name: (release.name as string | null) ?? null,
    tagName: String(release.tag_name),
    body: (release.body as string | null) ?? null,
    authorLogin: ((release.author as { login?: string } | null)?.login ?? null) as string | null,
    publishedAt: (release.published_at as string | null) ?? null,
  };
}

function mapPull(pull: Record<string, unknown>): GitHubPullRequest {
  return {
    id: Number(pull.id),
    htmlUrl: String(pull.html_url),
    title: String(pull.title),
    body: (pull.body as string | null) ?? null,
    userLogin: ((pull.user as { login?: string } | null)?.login ?? null) as string | null,
    mergedAt: (pull.merged_at as string | null) ?? null,
    changedFiles: (pull.changed_files as number | null) ?? null,
    additions: (pull.additions as number | null) ?? null,
    deletions: (pull.deletions as number | null) ?? null,
    labels: ((pull.labels as Array<{ name?: string }> | null) ?? [])
      .map((label) => label.name)
      .filter((name): name is string => Boolean(name)),
  };
}

export async function fetchRecentReleasesWithMeta(
  input: ConditionalInput,
): Promise<GitHubFetchResult<GitHubRelease>> {
  const {
    owner,
    repo,
    perPage = 10,
    fetchImpl = fetch,
    baseUrl = "https://api.github.com",
    cursor,
  } = input;
  const token = resolveToken(input.token);
  const endpoint = `${baseUrl}/repos/${owner}/${repo}/releases?per_page=${perPage}`;

  const payload = await fetchGitHubCollection<Record<string, unknown>>(
    owner,
    repo,
    endpoint,
    token,
    fetchImpl,
    cursor,
  );

  return {
    ...payload,
    items: payload.items.map(mapRelease),
  };
}

export async function fetchRecentClosedPullsWithMeta(
  input: ConditionalInput,
): Promise<GitHubFetchResult<GitHubPullRequest>> {
  const {
    owner,
    repo,
    perPage = 20,
    fetchImpl = fetch,
    baseUrl = "https://api.github.com",
    cursor,
  } = input;
  const token = resolveToken(input.token);
  const endpoint = `${baseUrl}/repos/${owner}/${repo}/pulls?state=closed&sort=updated&per_page=${perPage}`;

  const payload = await fetchGitHubCollection<Record<string, unknown>>(
    owner,
    repo,
    endpoint,
    token,
    fetchImpl,
    cursor,
  );

  return {
    ...payload,
    items: payload.items.map(mapPull),
  };
}

export async function fetchRecentReleases(input: GitHubRequestInput): Promise<GitHubRelease[]> {
  const result = await fetchRecentReleasesWithMeta(input);
  return result.items;
}

export async function fetchRecentClosedPulls(
  input: GitHubRequestInput,
): Promise<GitHubPullRequest[]> {
  const result = await fetchRecentClosedPullsWithMeta(input);
  return result.items;
}
