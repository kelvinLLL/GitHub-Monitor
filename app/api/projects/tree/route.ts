import { NextResponse } from "next/server";

import { listEvents, listProjects } from "@/lib/store";

type ProjectStatus = {
  hasUpdateToday: boolean;
  todayCount: number;
  latestEventAt: string | null;
};

function getDayStart(now: Date) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function toEventTime(input: { publishedAt: string | null; fetchedAt: string }) {
  return new Date(input.publishedAt ?? input.fetchedAt).getTime();
}

export async function GET() {
  try {
    const [projects, events] = await Promise.all([listProjects(), listEvents()]);
    const dayStart = getDayStart(new Date()).getTime();

    const eventBuckets = new Map<number, Array<{ publishedAt: string | null; fetchedAt: string }>>();
    for (const event of events) {
      const bucket = eventBuckets.get(event.projectId) ?? [];
      bucket.push({ publishedAt: event.publishedAt, fetchedAt: event.fetchedAt });
      eventBuckets.set(event.projectId, bucket);
    }

    const items = projects.map((project) => {
      const bucket = eventBuckets.get(project.id) ?? [];
      let todayCount = 0;
      let latestEventAt: string | null = null;

      for (const event of bucket) {
        const eventTime = toEventTime(event);
        if (eventTime >= dayStart) {
          todayCount += 1;
        }
        if (!latestEventAt || eventTime > new Date(latestEventAt).getTime()) {
          latestEventAt = event.publishedAt ?? event.fetchedAt;
        }
      }

      const status: ProjectStatus = {
        hasUpdateToday: todayCount > 0,
        todayCount,
        latestEventAt,
      };

      return {
        id: project.id,
        owner: project.owner,
        repo: project.repo,
        path: project.path ?? project.tag,
        stars: project.stars,
        status,
      };
    });

    const updatedTodayCount = items.filter((item) => item.status.hasUpdateToday).length;
    return NextResponse.json({ items, updatedTodayCount });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
