import { NextResponse } from "next/server";

import { listEvents } from "@/lib/store";
import type { EventTriageState, EventType } from "@/lib/types";

function parseEventType(raw: string | null): EventType | undefined {
  if (raw === "release" || raw === "pr") {
    return raw;
  }

  return undefined;
}

function parseState(raw: string | null): EventTriageState | undefined {
  if (raw === "inbox" || raw === "archived") {
    return raw;
  }

  return undefined;
}

function parseStarred(raw: string | null): boolean | undefined {
  if (raw === "true") {
    return true;
  }
  if (raw === "false") {
    return false;
  }
  return undefined;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const type = parseEventType(url.searchParams.get("type"));
  const tag = url.searchParams.get("tag")?.trim() || undefined;
  const project = url.searchParams.get("project")?.trim() || undefined;
  const state = parseState(url.searchParams.get("state"));
  const starred = parseStarred(url.searchParams.get("starred"));
  const projectInclude = url.searchParams.get("projectInclude")?.trim() || undefined;
  const projectExclude = url.searchParams.get("projectExclude")?.trim() || undefined;
  const keyword = url.searchParams.get("q")?.trim() || undefined;

  try {
    const events = await listEvents({
      type,
      tag,
      project,
      state,
      starred,
      projectInclude,
      projectExclude,
      keyword,
    });
    const allEvents =
      type || tag || project || state || typeof starred === "boolean" || projectInclude || projectExclude || keyword
        ? await listEvents()
        : events;
    const tags = [...new Set(allEvents.map((event) => event.project.tag).filter(Boolean) as string[])];

    return NextResponse.json({ events, tags });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
