import { describe, expect, it } from "vitest";
import { getTableColumns } from "drizzle-orm";
import { getTableConfig } from "drizzle-orm/sqlite-core/utils";

import { eventStates, fetchCursors, savedViews } from "@/lib/db/schema";

describe("database schema phase4", () => {
  it("defines phase4 table names", () => {
    expect(getTableConfig(eventStates).name).toBe("event_states");
    expect(getTableConfig(savedViews).name).toBe("saved_views");
    expect(getTableConfig(fetchCursors).name).toBe("fetch_cursors");
  });

  it("includes required columns for triage, views, and cursors", () => {
    expect(Object.keys(getTableColumns(eventStates))).toEqual(
      expect.arrayContaining(["id", "eventId", "state", "starred", "updatedAt"]),
    );
    expect(Object.keys(getTableColumns(savedViews))).toEqual(
      expect.arrayContaining(["id", "name", "queryJson", "createdAt"]),
    );
    expect(Object.keys(getTableColumns(fetchCursors))).toEqual(
      expect.arrayContaining([
        "id",
        "projectId",
        "endpoint",
        "etag",
        "lastModified",
        "lastStatus",
        "lastCheckedAt",
      ]),
    );
  });

  it("enforces expected fk/unique constraints", () => {
    const stateConfig = getTableConfig(eventStates);
    const cursorConfig = getTableConfig(fetchCursors);

    expect(stateConfig.foreignKeys.length).toBe(1);
    expect(stateConfig.uniqueConstraints.length).toBeGreaterThanOrEqual(1);
    expect(cursorConfig.foreignKeys.length).toBe(1);
    expect(cursorConfig.uniqueConstraints.length).toBeGreaterThanOrEqual(1);
  });
});
