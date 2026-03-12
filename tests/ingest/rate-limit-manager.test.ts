import { describe, expect, it, vi } from "vitest";

import { RateLimitManager } from "@/lib/rate-limit";

describe("RateLimitManager", () => {
  it("honors retry-after headers", async () => {
    const sleep = vi.fn().mockResolvedValue(undefined);
    const manager = new RateLimitManager({
      now: () => 1000,
      sleep,
    });

    manager.onResponse(429, new Headers({ "retry-after": "5" }));
    await manager.waitIfNeeded();

    expect(sleep).toHaveBeenCalledWith(5000);
  });

  it("uses x-ratelimit-reset when remaining reaches zero", async () => {
    const sleep = vi.fn().mockResolvedValue(undefined);
    const manager = new RateLimitManager({
      now: () => 10_000,
      sleep,
    });

    manager.onResponse(
      403,
      new Headers({
        "x-ratelimit-remaining": "0",
        "x-ratelimit-reset": "20",
      }),
    );
    await manager.waitIfNeeded();

    expect(sleep).toHaveBeenCalledWith(10_000);
  });

  it("applies exponential backoff for secondary rate limits", async () => {
    const sleep = vi.fn().mockResolvedValue(undefined);
    const manager = new RateLimitManager({
      now: () => 0,
      sleep,
      baseDelayMs: 1000,
      maxDelayMs: 8000,
    });

    manager.onSecondaryLimit();
    await manager.waitIfNeeded();
    manager.onSecondaryLimit();
    await manager.waitIfNeeded();
    manager.onSecondaryLimit();
    await manager.waitIfNeeded();

    expect(sleep.mock.calls.map((args) => args[0])).toEqual([1000, 2000, 4000]);
  });
});
