import { NextResponse } from "next/server";
import { z } from "zod";

import { setEventStarred } from "@/lib/store";

const BodySchema = z.object({
  starred: z.boolean(),
});

type RouteContext = {
  params: Promise<{ id: string }> | { id: string };
};

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const params = await Promise.resolve(context.params);
    const eventId = Number.parseInt(params.id, 10);
    const body = BodySchema.parse(await request.json());
    const event = await setEventStarred(eventId, body.starred);

    return NextResponse.json({ ok: true, event });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ ok: false, error: "Invalid request body", details: error.issues }, { status: 400 });
    }

    const message = error instanceof Error ? error.message : "Unknown error";
    if (message === "INVALID_EVENT_ID") {
      return NextResponse.json({ ok: false, error: "Invalid event id" }, { status: 400 });
    }
    if (message === "EVENT_NOT_FOUND") {
      return NextResponse.json({ ok: false, error: "Event not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
