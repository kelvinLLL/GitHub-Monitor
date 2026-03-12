import { describe, expect, it } from "vitest";
import { getTableColumns } from "drizzle-orm";
import { getTableConfig } from "drizzle-orm/sqlite-core/utils";

import { events, projects, summaries } from "@/lib/db/schema";

describe("database schema", () => {
  it("defines the core table names", () => {
    expect(getTableConfig(projects).name).toBe("projects");
    expect(getTableConfig(events).name).toBe("events");
    expect(getTableConfig(summaries).name).toBe("summaries");
  });

  it("includes required project columns", () => {
    const columns = Object.keys(getTableColumns(projects));
    expect(columns).toEqual(
      expect.arrayContaining([
        "id",
        "owner",
        "repo",
        "tag",
        "stars",
        "lastFetchedAt",
        "createdAt",
      ]),
    );
  });

  it("enforces unique constraints and foreign keys for events/summaries", () => {
    const eventConfig = getTableConfig(events);
    const summaryConfig = getTableConfig(summaries);

    expect(eventConfig.uniqueConstraints.length).toBeGreaterThanOrEqual(1);
    expect(eventConfig.foreignKeys.length).toBe(1);
    expect(summaryConfig.uniqueConstraints.length).toBeGreaterThanOrEqual(1);
    expect(summaryConfig.foreignKeys.length).toBe(1);
  });
});
