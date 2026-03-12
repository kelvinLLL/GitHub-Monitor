import { NextResponse } from "next/server";
import { z } from "zod";

import { normalizeProjectPath, parseRepoInput } from "@/lib/repo-input";
import { addProject, listProjects } from "@/lib/store";

const CreateProjectBody = z
  .object({
    owner: z.string().trim().optional(),
    repo: z.string().trim().optional(),
    url: z.string().trim().optional(),
    path: z.string().trim().optional().nullable(),
    tag: z.string().trim().optional().nullable(),
  })
  .refine((payload) => Boolean((payload.owner && payload.repo) || payload.url), {
    message: "owner/repo or url is required",
  });

function toProjectResponse(project: Awaited<ReturnType<typeof addProject>>) {
  return {
    ...project,
    path: project.path ?? project.tag,
  };
}

function resolveRepo(payload: z.infer<typeof CreateProjectBody>) {
  if (payload.owner && payload.repo) {
    return {
      owner: payload.owner,
      repo: payload.repo,
    };
  }

  if (!payload.url) {
    throw new Error("INVALID_REPO_INPUT");
  }

  return parseRepoInput(payload.url);
}

function resolvePath(payload: z.infer<typeof CreateProjectBody>) {
  return normalizeProjectPath(payload.path ?? payload.tag);
}

function parseCreateProjectPayload(raw: unknown) {
  const payload = CreateProjectBody.parse(raw);
  const path = resolvePath(payload);
  return {
    ...resolveRepo(payload),
    path,
    tag: path,
  };
}

export async function GET() {
  try {
    const projects = await listProjects();
    return NextResponse.json({ projects: projects.map(toProjectResponse) });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const payload = parseCreateProjectPayload(await request.json());
    const project = await addProject(payload);
    return NextResponse.json({ project: toProjectResponse(project) }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { ok: false, error: "Invalid request body", details: error.issues },
        { status: 400 },
      );
    }

    const message = error instanceof Error ? error.message : "Unknown error";
    if (message === "INVALID_REPO_INPUT") {
      return NextResponse.json(
        {
          ok: false,
          error: "Invalid repository input. Use owner/repo or a GitHub URL like https://github.com/owner/repo",
        },
        { status: 400 },
      );
    }
    if (message === "PROJECT_ALREADY_EXISTS") {
      return NextResponse.json({ ok: false, error: "Project already exists" }, { status: 409 });
    }

    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
