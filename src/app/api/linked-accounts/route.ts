import { NextResponse } from "next/server"
import { requireAuthenticatedAppUser } from "@/lib/serverAuth"
import { enforceRequestRateLimit } from "@/lib/serverRateLimit"
import { parseJsonBody } from "@/lib/serverRequest"
import {
  MAX_LINKED_ACCOUNTS,
  listLinkedAccounts,
  parkCurrentAccount,
  promoteNextAccount,
  removeLinkedAccount,
  switchToLinkedAccount,
} from "@/lib/serverLinkedAccounts"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const headers = { "Cache-Control": "private, no-store" }

type Body = { action?: unknown; slot?: unknown }

function parseSlot(value: unknown) {
  return value === 0 || value === 1 ? value : null
}

export async function GET() {
  const auth = await requireAuthenticatedAppUser()
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status, headers })
  return NextResponse.json({ max: MAX_LINKED_ACCOUNTS, accounts: await listLinkedAccounts() }, { headers })
}

export async function POST(request: Request) {
  const rateLimited = await enforceRequestRateLimit({ request, scope: "linked_accounts", limit: 30, windowMs: 60_000 })
  if (rateLimited) return rateLimited

  const auth = await requireAuthenticatedAppUser()
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status, headers })

  const body = await parseJsonBody<Body>(request)
  const slot = parseSlot(body?.slot)

  if (body?.action === "park") {
    const result = await parkCurrentAccount()
    if (result === "limit_reached") return NextResponse.json({ error: "account_limit_reached" }, { status: 409, headers })
    if (result === "no_session") return NextResponse.json({ error: "unauthenticated" }, { status: 401, headers })
    return NextResponse.json({ ok: true }, { headers })
  }

  if (body?.action === "switch" && slot !== null) {
    return (await switchToLinkedAccount(slot))
      ? NextResponse.json({ ok: true }, { headers })
      : NextResponse.json({ error: "account_not_found" }, { status: 404, headers })
  }

  if (body?.action === "remove" && slot !== null) {
    return (await removeLinkedAccount(slot))
      ? NextResponse.json({ ok: true }, { headers })
      : NextResponse.json({ error: "account_not_found" }, { status: 404, headers })
  }

  if (body?.action === "leave") {
    return NextResponse.json({ ok: true, switched: await promoteNextAccount() }, { headers })
  }

  return NextResponse.json({ error: "invalid_request" }, { status: 400, headers })
}
