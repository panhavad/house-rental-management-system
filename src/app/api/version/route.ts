import { NextResponse } from "next/server";
import { APP_VERSION, APP_RELEASE_DATE } from "@/lib/app-info";
import { getReleaseId } from "@/lib/release";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json(
    { version: APP_VERSION, releaseDate: APP_RELEASE_DATE, release: getReleaseId() },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}
