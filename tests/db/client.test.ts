import { beforeEach, describe, expect, it, vi } from "vitest";

const { createClientMock, drizzleMock } = vi.hoisted(() => ({
  createClientMock: vi.fn(() => ({ mock: "client" })),
  drizzleMock: vi.fn(() => ({ mock: "db" })),
}));

vi.mock("@libsql/client", () => ({
  createClient: createClientMock,
}));

vi.mock("drizzle-orm/libsql", () => ({
  drizzle: drizzleMock,
}));

import { createDbClient, loadDbEnv } from "@/lib/db/client";

describe("db client", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
    createClientMock.mockClear();
    drizzleMock.mockClear();
  });

  it("throws when TURSO_URL is missing", () => {
    delete process.env.TURSO_URL;
    process.env.TURSO_AUTH_TOKEN = "token";

    expect(() => loadDbEnv()).toThrow("TURSO_URL is required");
  });

  it("throws when TURSO_AUTH_TOKEN is missing", () => {
    process.env.TURSO_URL = "libsql://example.turso.io";
    delete process.env.TURSO_AUTH_TOKEN;

    expect(() => loadDbEnv()).toThrow("TURSO_AUTH_TOKEN is required");
  });

  it("creates drizzle db with validated env", () => {
    process.env.TURSO_URL = "libsql://example.turso.io";
    process.env.TURSO_AUTH_TOKEN = "token";

    const db = createDbClient();

    expect(createClientMock).toHaveBeenCalledWith({
      url: "libsql://example.turso.io",
      authToken: "token",
    });
    expect(drizzleMock).toHaveBeenCalledTimes(1);
    expect(db).toEqual({ mock: "db" });
  });
});
