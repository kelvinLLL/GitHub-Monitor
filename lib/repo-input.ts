const REPO_PART_PATTERN = /^[A-Za-z0-9_.-]+$/;

type ParsedRepo = {
  owner: string;
  repo: string;
};

function parseOwnerRepoParts(owner: string, repo: string): ParsedRepo {
  const normalizedOwner = owner.trim();
  const normalizedRepo = repo.trim().replace(/\.git$/i, "");

  if (!normalizedOwner || !normalizedRepo) {
    throw new Error("INVALID_REPO_INPUT");
  }
  if (!REPO_PART_PATTERN.test(normalizedOwner) || !REPO_PART_PATTERN.test(normalizedRepo)) {
    throw new Error("INVALID_REPO_INPUT");
  }

  return { owner: normalizedOwner, repo: normalizedRepo };
}

export function parseRepoInput(rawInput: string): ParsedRepo {
  const input = rawInput.trim();
  if (!input) {
    throw new Error("INVALID_REPO_INPUT");
  }

  const likelyUrl = input.startsWith("http://") || input.startsWith("https://") || input.includes("github.com/");
  if (likelyUrl) {
    const candidate = input.startsWith("http://") || input.startsWith("https://") ? input : `https://${input}`;
    const url = new URL(candidate);
    const hostname = url.hostname.toLowerCase();
    if (hostname !== "github.com" && hostname !== "www.github.com") {
      throw new Error("INVALID_REPO_INPUT");
    }

    const segments = url.pathname.split("/").filter(Boolean);
    if (segments.length < 2) {
      throw new Error("INVALID_REPO_INPUT");
    }

    return parseOwnerRepoParts(segments[0], segments[1]);
  }

  const segments = input.split("/").map((segment) => segment.trim()).filter(Boolean);
  if (segments.length !== 2) {
    throw new Error("INVALID_REPO_INPUT");
  }

  return parseOwnerRepoParts(segments[0], segments[1]);
}

export function normalizeProjectPath(rawPath: string | null | undefined): string | null {
  const normalized = (rawPath ?? "")
    .split("/")
    .map((segment) => segment.trim())
    .filter(Boolean)
    .join("/");

  return normalized || null;
}
