import { index, integer, sqliteTable, text, unique } from "drizzle-orm/sqlite-core";

export const projects = sqliteTable(
  "projects",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    owner: text("owner").notNull(),
    repo: text("repo").notNull(),
    tag: text("tag"),
    stars: integer("stars").default(0),
    lastFetchedAt: integer("last_fetched_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => ({
    ownerRepoUnique: unique("projects_owner_repo_unique").on(table.owner, table.repo),
  }),
);

export const events = sqliteTable(
  "events",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    projectId: integer("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    githubId: text("github_id").notNull(),
    eventType: text("event_type").notNull().$type<"release" | "pr">(),
    title: text("title").notNull(),
    body: text("body"),
    author: text("author"),
    url: text("url").notNull(),
    changedFiles: integer("changed_files"),
    additions: integer("additions"),
    deletions: integer("deletions"),
    publishedAt: integer("published_at", { mode: "timestamp_ms" }),
    fetchedAt: integer("fetched_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => ({
    githubIdUnique: unique("events_github_id_unique").on(table.githubId),
    eventTypeIdx: index("events_event_type_idx").on(table.eventType),
    publishedAtIdx: index("events_published_at_idx").on(table.publishedAt),
  }),
);

export const summaries = sqliteTable(
  "summaries",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    eventId: integer("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    content: text("content").notNull(),
    model: text("model").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => ({
    eventIdUnique: unique("summaries_event_id_unique").on(table.eventId),
  }),
);

export const eventStates = sqliteTable(
  "event_states",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    eventId: integer("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    state: text("state").notNull().$type<"inbox" | "archived">(),
    starred: integer("starred", { mode: "boolean" })
      .notNull()
      .$defaultFn(() => false),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => ({
    eventIdUnique: unique("event_states_event_id_unique").on(table.eventId),
    stateIdx: index("event_states_state_idx").on(table.state),
  }),
);

export const savedViews = sqliteTable("saved_views", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  queryJson: text("query_json").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const fetchCursors = sqliteTable(
  "fetch_cursors",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    projectId: integer("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull().$type<"releases" | "pulls">(),
    etag: text("etag"),
    lastModified: text("last_modified"),
    lastStatus: integer("last_status"),
    lastCheckedAt: integer("last_checked_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => ({
    projectEndpointUnique: unique("fetch_cursors_project_endpoint_unique").on(table.projectId, table.endpoint),
  }),
);
