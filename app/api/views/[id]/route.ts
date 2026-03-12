import { NextResponse } from "next/server";

import { deleteSavedViewById } from "@/lib/store";

type RouteContext = {
  params: Promise<{ id: string }> | { id: string };
};

export async function DELETE(_request: Request, context: RouteContext) {
  const params = await Promise.resolve(context.params);
  const viewId = Number.parseInt(params.id, 10);
  if (!Number.isInteger(viewId) || viewId <= 0) {
    return NextResponse.json({ ok: false, error: "Invalid view id" }, { status: 400 });
  }

  try {
    const deleted = await deleteSavedViewById(viewId);
    if (!deleted) {
      return NextResponse.json({ ok: false, error: "View not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
