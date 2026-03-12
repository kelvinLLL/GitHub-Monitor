import { NextResponse } from "next/server";

import { runFetchCycle } from "@/lib/ingest";

function isAuthorizedCronRequest(request: Request) {
  const expectedSecret = process.env.CRON_SECRET;
  if (!expectedSecret) {
    return {
      authorized: false,
      reason: "CRON_SECRET is not configured",
      status: 500,
    } as const;
  }

  const receivedSecret = request.headers.get("x-cron-secret");
  if (!receivedSecret || receivedSecret !== expectedSecret) {
    return {
      authorized: false,
      reason: "Unauthorized",
      status: 401,
    } as const;
  }

  return {
    authorized: true,
  } as const;
}

export async function POST(request: Request) {
  const authResult = isAuthorizedCronRequest(request);
  if (!authResult.authorized) {
    return NextResponse.json({ ok: false, error: authResult.reason }, { status: authResult.status });
  }

  try {
    const result = await runFetchCycle();
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
