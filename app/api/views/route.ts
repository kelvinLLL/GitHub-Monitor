import { NextResponse } from "next/server";
import { z } from "zod";

import { createSavedView, listSavedViews } from "@/lib/store";

const CreateViewSchema = z.object({
  name: z.string().trim().min(1),
  query: z.record(z.string(), z.unknown()).default({}),
});

export async function GET() {
  try {
    const views = await listSavedViews();
    return NextResponse.json({ views });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = CreateViewSchema.parse(await request.json());
    const view = await createSavedView(body.name, body.query);
    return NextResponse.json({ view }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ ok: false, error: "Invalid request body", details: error.issues }, { status: 400 });
    }

    const message = error instanceof Error ? error.message : "Unknown error";
    if (message === "INVALID_VIEW_NAME") {
      return NextResponse.json({ ok: false, error: "Invalid view name" }, { status: 400 });
    }
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
