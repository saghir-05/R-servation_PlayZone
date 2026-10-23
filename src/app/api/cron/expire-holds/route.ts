import { NextResponse } from "next/server";
import { expireHolds } from "@/lib/booking/service";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function extractSecret(request: Request): string | null {
  const authorization = request.headers.get("authorization");
  if (authorization?.toLowerCase().startsWith("bearer ")) {
    return authorization.slice(7).trim();
  }
  return request.headers.get("x-cron-secret");
}

/**
 * Releases expired online holds. Protect with CRON_SECRET in production:
 *   Authorization: Bearer <CRON_SECRET>
 */
export async function POST(request: Request) {
  if (env.cronSecret) {
    if (extractSecret(request) !== env.cronSecret) {
      return NextResponse.json({ error: "Non autorisé." }, { status: 401 });
    }
  } else if (env.isProduction) {
    return NextResponse.json(
      { error: "CRON_SECRET doit être configuré en production." },
      { status: 503 },
    );
  }

  try {
    const expired = await expireHolds(200);
    return NextResponse.json({ expired });
  } catch (error) {
    console.error("[cron] expire-holds failed", error);
    return NextResponse.json({ error: "Le traitement a échoué." }, { status: 500 });
  }
}

export async function GET(request: Request) {
  return POST(request);
}
