import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET() {
  let database = "unknown";
  try {
    await db.$queryRaw`SELECT 1`;
    database = "ok";
  } catch {
    database = "unavailable";
  }

  const session = await auth();

  return NextResponse.json({
    status: "ok",
    app: "PlayZone",
    database,
    authenticated: Boolean(session?.user),
    timestamp: new Date().toISOString(),
  });
}
