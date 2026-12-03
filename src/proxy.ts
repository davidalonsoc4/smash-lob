import { areTournamentsEnabled } from "@/lib/tournamentAvailability"
import type { NextRequest } from "next/server"
import { NextResponse } from "next/server"
import { isAvatarLabRequest } from "@/lib/avatarLabAccess"
import {
  decodePendingAccessDestination,
  encodePendingAccessDestination,
  PENDING_ACCESS_INTENT_COOKIE,
  PENDING_ACCESS_INTENT_MAX_AGE_SECONDS,
} from "@/lib/pendingAccessIntent"

function isAccessInviteRequest(request: NextRequest) {
  return (
    /^\/invite\/[^/]+$/.test(request.nextUrl.pathname) ||
    /^\/spectate\/[^/]+$/.test(request.nextUrl.pathname) ||
    /^\/friendly-invite\/[^/]+$/.test(request.nextUrl.pathname)
  )
}

function isPublicPersonalMatchRequest(request: NextRequest) {
  return /^\/spectate\/match\/[^/]+$/.test(request.nextUrl.pathname)
}

function isPublicSpectatorViewRequest(request: NextRequest) {
  return /^\/spectate\/[^/]+\/view$/.test(request.nextUrl.pathname)
}

export function proxy(request: NextRequest) {
  if (/^\/(?:tournaments|tournament-invite|api\/tournaments|api\/tournament-invites|settings\/sounds)(?:\/|$)/.test(request.nextUrl.pathname)) {
    return areTournamentsEnabled() ? NextResponse.next() : new NextResponse(null, { status: 404, headers: { "Cache-Control": "no-store" } })
  }
  if (request.nextUrl.pathname === "/launch") {
    const pendingDestination = request.nextUrl.searchParams.get("source") === "pending-invitation"
      ? decodePendingAccessDestination(request.cookies.get(PENDING_ACCESS_INTENT_COOKIE)?.value)
      : null

    return NextResponse.redirect(
      new URL(pendingDestination ?? "/leagues", request.url),
      { headers: { "Cache-Control": "private, no-store" } },
    )
  }

  // Read-only share link of a friendly match: no pending-access cookie, since
  // nothing here requires signing in.
  if (isPublicPersonalMatchRequest(request)) {
    return NextResponse.next()
  }

  if (isAccessInviteRequest(request)) {
    const response = NextResponse.next()
    const destination = encodePendingAccessDestination(
      `${request.nextUrl.pathname}${request.nextUrl.search}`,
    )

    if (destination) {
      response.cookies.set({
        name: PENDING_ACCESS_INTENT_COOKIE,
        value: destination,
        httpOnly: true,
        sameSite: "lax",
        secure: request.nextUrl.protocol === "https:",
        path: "/",
        maxAge: PENDING_ACCESS_INTENT_MAX_AGE_SECONDS,
      })
    }

    return response
  }

  if (!isAvatarLabRequest(request) && !isPublicSpectatorViewRequest(request)) {
    return new NextResponse(null, {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    })
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    "/tournaments/:path*", "/tournament-invite/:path*", "/api/tournaments/:path*", "/api/tournament-invites/:path*", "/settings/sounds",
    "/experimental/avatar-lab/:path*",
    "/experimental/timer-lab",
    "/invite/:path*",
    "/launch",
    "/spectate/:path*",
    "/friendly-invite/:path*",
  ],
}
