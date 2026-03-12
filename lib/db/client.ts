import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";

import * as schema from "@/lib/db/schema";

export type DbEnv = {
  TURSO_URL: string;
  TURSO_AUTH_TOKEN: string;
};

export function loadDbEnv(env: NodeJS.ProcessEnv = process.env): DbEnv {
  const TURSO_URL = env.TURSO_URL?.trim();
  const TURSO_AUTH_TOKEN = env.TURSO_AUTH_TOKEN?.trim();

  if (!TURSO_URL) {
    throw new Error("TURSO_URL is required");
  }

  if (!TURSO_AUTH_TOKEN) {
    throw new Error("TURSO_AUTH_TOKEN is required");
  }

  return {
    TURSO_URL,
    TURSO_AUTH_TOKEN,
  };
}

export function createDbClient(env: NodeJS.ProcessEnv = process.env) {
  const config = loadDbEnv(env);
  const client = createClient({
    url: config.TURSO_URL,
    authToken: config.TURSO_AUTH_TOKEN,
  });

  return drizzle(client, { schema });
}

let dbSingleton: ReturnType<typeof createDbClient> | null = null;

export function getDb(env: NodeJS.ProcessEnv = process.env) {
  if (!dbSingleton) {
    dbSingleton = createDbClient(env);
  }

  return dbSingleton;
}
