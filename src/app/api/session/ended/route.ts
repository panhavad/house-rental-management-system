import { NextResponse } from "next/server";

/**
 * Reached when a still-valid session cookie belongs to an account that has since
 * been removed or deactivated: clears the Auth.js cookies and returns to sign-in.
 */
export function GET(request: Request) {
  // Relative on purpose: behind a tunnel/reverse proxy `request.url` carries the
  // container's internal host, not the public one.
  const response = new NextResponse(null, { status: 303, headers: { Location: "/login?error=AccountUnavailable" } });
  const cookieHeader = request.headers.get("cookie") ?? "";
  for (const part of cookieHeader.split(";")) {
    const name = part.split("=")[0]?.trim();
    if (name && (name.toLowerCase().includes("authjs") || name.toLowerCase().includes("next-auth"))) {
      response.cookies.delete(name);
    }
  }
  response.headers.set("Cache-Control", "no-store");
  return response;
}
