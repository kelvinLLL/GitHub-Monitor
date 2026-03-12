import { beforeEach, describe, expect, it, vi } from "vitest";

const { runFetchCycleMock } = vi.hoisted(() => ({
  runFetchCycleMock: vi.fn(),
}));

vi.mock("@/lib/ingest", () => ({
  runFetchCycle: runFetchCycleMock,
}));

import { POST } from "@/app/api/refresh/route";

describe("POST /api/refresh", () => {
  beforeEach(() => {
    runFetchCycleMock.mockReset();
  });

  it("triggers fetch cycle and returns summary", async () => {
    runFetchCycleMock.mockResolvedValue({
      projectsScanned: 2,
      newEventsInserted: 4,
    });

    const response = await POST(new Request("http://localhost/api/refresh", { method: "POST" }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({
      ok: true,
      projectsScanned: 2,
      newEventsInserted: 4,
    });
  });
});
