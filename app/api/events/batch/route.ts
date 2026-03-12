import { NextResponse } from "next/server";
import { z } from "zod";

import { batchUpdateEvents } from "@/lib/store";

const BodySchema = z.object({
  ids: z.array(z.number().int().positive()).min(1),
  action: z.enum(["archive", "restoreInbox", "star", "unstar"]),
});

export async function POST(request: Request) {
  try {
    const body = BodySchema.parse(await request.json());
    const updated = await batchUpdateEvents(body.ids, body.action);
    return NextResponse.json({ ok: true, updated });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ ok: false, error: "Invalid request body", details: error.issues }, { status: 400 });
    }

    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
