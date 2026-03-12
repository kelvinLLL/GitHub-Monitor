import { beforeEach, describe, expect, it, vi } from "vitest";

const { runFetchCycleMock } = vi.hoisted(() => ({
  runFetchCycleMock: vi.fn(),
}));

vi.mock("@/lib/ingest", () => ({
  runFetchCycle: runFetchCycleMock,
}));

import { POST } from "@/app/api/cron/fetch/route";

describe("POST /api/cron/fetch", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
    runFetchCycleMock.mockReset();
  });

  it("returns 401 when cron secret is invalid", async () => {
    process.env.CRON_SECRET = "expected-secret";

    const request = new Request("http://localhost/api/cron/fetch", {
      method: "POST",
      headers: {
        "x-cron-secret": "wrong-secret",
      },
    });

    const response = await POST(request);

    expect(response.status).toBe(401);
    expect(runFetchCycleMock).not.toHaveBeenCalled();
  });

  it("runs fetch cycle and returns counts when authorized", async () => {
    process.env.CRON_SECRET = "expected-secret";
    runFetchCycleMock.mockResolvedValue({
      projectsScanned: 3,
      newEventsInserted: 7,
    });

    const request = new Request("http://localhost/api/cron/fetch", {
      method: "POST",
      headers: {
        "x-cron-secret": "expected-secret",
      },
    });

    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({
      ok: true,
      projectsScanned: 3,
      newEventsInserted: 7,
    });
    expect(runFetchCycleMock).toHaveBeenCalledTimes(1);
  });
});
