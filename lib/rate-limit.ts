type RateLimitManagerInput = {
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  baseDelayMs?: number;
  maxDelayMs?: number;
};

function parsePositiveInt(value: string | null): number | null {
  if (!value) {
    return null;
  }
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return null;
  }
  return parsed;
}

export class RateLimitManager {
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly baseDelayMs: number;
  private readonly maxDelayMs: number;
  private nextAllowedAt = 0;
  private secondaryStrikeCount = 0;

  constructor(input: RateLimitManagerInput = {}) {
    this.now = input.now ?? (() => Date.now());
    this.sleep = input.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.baseDelayMs = input.baseDelayMs ?? 60_000;
    this.maxDelayMs = input.maxDelayMs ?? 15 * 60_000;
  }

  onResponse(status: number, headers: Headers): void {
    const now = this.now();

    const retryAfterSeconds = parsePositiveInt(headers.get("retry-after"));
    if (retryAfterSeconds !== null) {
      this.nextAllowedAt = Math.max(this.nextAllowedAt, now + retryAfterSeconds * 1000);
      return;
    }

    const remaining = headers.get("x-ratelimit-remaining");
    const resetEpochSeconds = parsePositiveInt(headers.get("x-ratelimit-reset"));
    if (remaining === "0" && resetEpochSeconds !== null) {
      this.nextAllowedAt = Math.max(this.nextAllowedAt, resetEpochSeconds * 1000);
      return;
    }

    if (status >= 200 && status < 300) {
      this.secondaryStrikeCount = 0;
    }

    if (status === 403 || status === 429) {
      this.onSecondaryLimit();
    }
  }

  onSecondaryLimit(): void {
    const delay = Math.min(this.baseDelayMs * 2 ** this.secondaryStrikeCount, this.maxDelayMs);
    this.secondaryStrikeCount += 1;
    this.nextAllowedAt = Math.max(this.nextAllowedAt, this.now() + delay);
  }

  async waitIfNeeded(): Promise<void> {
    const waitMs = this.nextAllowedAt - this.now();
    if (waitMs > 0) {
      await this.sleep(waitMs);
    }
  }
}
