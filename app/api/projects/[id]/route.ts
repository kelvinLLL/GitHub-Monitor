import { NextResponse } from "next/server";
import { z } from "zod";

import { normalizeProjectPath } from "@/lib/repo-input";
import { deleteProjectById, updateProjectPathById } from "@/lib/store";

type RouteContext = {
  params: Promise<{ id: string }> | { id: string };
};

const UpdateBodySchema = z.object({
  path: z.string().trim().nullable().optional(),
  tag: z.string().trim().nullable().optional(),
});

export async function DELETE(_request: Request, context: RouteContext) {
  const params = await Promise.resolve(context.params);
  const projectId = Number.parseInt(params.id, 10);

  if (!Number.isInteger(projectId) || projectId <= 0) {
    return NextResponse.json({ ok: false, error: "Invalid project id" }, { status: 400 });
  }

  try {
    const deleted = await deleteProjectById(projectId);
    if (!deleted) {
      return NextResponse.json({ ok: false, error: "Project not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const params = await Promise.resolve(context.params);
  const projectId = Number.parseInt(params.id, 10);

  if (!Number.isInteger(projectId) || projectId <= 0) {
    return NextResponse.json({ ok: false, error: "Invalid project id" }, { status: 400 });
  }

  try {
    const body = UpdateBodySchema.parse(await request.json());
    const path = normalizeProjectPath(body.path ?? body.tag);
    const project = await updateProjectPathById(projectId, path);

    if (!project) {
      return NextResponse.json({ ok: false, error: "Project not found" }, { status: 404 });
    }

    return NextResponse.json({
      ok: true,
      project: {
        ...project,
        path: project.path ?? project.tag,
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ ok: false, error: "Invalid request body", details: error.issues }, { status: 400 });
    }

    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
