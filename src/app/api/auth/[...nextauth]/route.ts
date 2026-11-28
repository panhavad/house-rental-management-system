import { NextRequest } from "next/server";
import { handlers } from "@/auth";
import { publicUrl } from "@/lib/public-url";

/**
 * Auth.js builds its callback/redirect URLs (including Google's redirect_uri) from
 * the request URL, which Next.js reports as the server's internal address
 * (http://0.0.0.0:80 in Docker). Re-address the request to the domain the browser
 * actually used (X-Forwarded-Host / Host) before handing it over.
 */
function onPublicDomain(req: NextRequest): NextRequest {
  const url = publicUrl(req.headers, `${req.nextUrl.pathname}${req.nextUrl.search}`, req.nextUrl);
  return url.href === req.nextUrl.href ? req : new NextRequest(url, req);
}

export function GET(req: NextRequest) {
  return handlers.GET(onPublicDomain(req));
}

export function POST(req: NextRequest) {
  return handlers.POST(onPublicDomain(req));
}
