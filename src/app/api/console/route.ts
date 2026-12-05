import { NextResponse } from "next/server"
import { requireConsoleAdmin } from "@/lib/serverConsoleAccess"
import { enforceRequestRateLimit } from "@/lib/serverRateLimit"
import { parseJsonBody, validateUuid } from "@/lib/serverRequest"
import {
  deleteRecord, getFriendlyParticipants, getRecord, isRecordEntity, leaguePlayers, linkParticipant, setMatchPlayers, updateRecord,
} from "@/lib/serverConsoleRecords"
import {
  deleteChatMessage, getChat, getLeague, getOverview, getResults, getSchema, getSystem, getUser, isChatKind, isMatchKind, listChats, listMatches, listLeagues, listUsers,
} from "@/lib/serverConsoleData"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const headers = { "Cache-Control": "private, no-store" }
const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers })

export async function GET(request: Request) {
  const access = await requireConsoleAdmin()
  if (!access.ok) return fail(access.error, access.status)
  const params = new URL(request.url).searchParams
  const section = params.get("section")
  const id = params.get("id")
  try {
    switch (section) {
      case "me": return NextResponse.json({ email: access.email }, { headers })
      case "overview": return NextResponse.json(await getOverview(access.supabase), { headers })
      case "users": return NextResponse.json({ items: await listUsers(access.supabase, {
        q: (params.get("q") ?? "").slice(0, 80), role: (params.get("role") ?? "").slice(0, 20), sinceDays: Math.min(3650, Math.max(0, Number(params.get("since")) || 0)),
        leagueId: validateUuid(params.get("league")) ? params.get("league") : null,
      }) }, { headers })
      case "user": return validateUuid(id) ? NextResponse.json(await getUser(access.supabase, id as string), { headers }) : fail("invalid_id", 400)
      case "leagues": return NextResponse.json({ items: await listLeagues(access.supabase) }, { headers })
      case "league": return validateUuid(id) ? NextResponse.json(await getLeague(access.supabase, id as string), { headers }) : fail("invalid_id", 400)
      case "chats": {
        const kind = params.get("kind") ?? "all"
        return kind === "all" || isChatKind(kind) ? NextResponse.json({ items: await listChats(access.supabase, kind) }, { headers }) : fail("invalid_kind", 400)
      }
      case "chat": {
        const kind = params.get("kind")
        return isChatKind(kind) && validateUuid(id) ? NextResponse.json({ items: await getChat(access.supabase, kind, id as string) }, { headers }) : fail("invalid_request", 400)
      }
      case "matches": {
        const kind = params.get("kind") ?? "league"
        if (!isMatchKind(kind)) return fail("invalid_kind", 400)
        const date = (name: string) => { const value = params.get(name); return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null }
        const hour = (name: string) => { const value = params.get(name); const n = value === null || value === "" ? NaN : Number(value); return Number.isInteger(n) && n >= 0 && n <= 23 ? n : null }
        const day = params.get("weekday"); const weekday = day !== null && day !== "" && Number.isInteger(Number(day)) && Number(day) >= 0 && Number(day) <= 6 ? Number(day) : null
        return NextResponse.json(await listMatches(access.supabase, {
          kind, status: (params.get("status") ?? "all").slice(0, 40), from: date("from"), to: date("to"), leagueId: validateUuid(params.get("league")) ? params.get("league") : null,
          player: (params.get("player") ?? "").slice(0, 60), hourFrom: hour("hourFrom"), hourTo: hour("hourTo"), weekday,
        }), { headers })
      }
      case "record": {
        const entity = params.get("entity")
        return isRecordEntity(entity) && validateUuid(id) ? NextResponse.json(await getRecord(access.supabase, entity, id as string), { headers }) : fail("invalid_request", 400)
      }
      case "leagueplayers": return validateUuid(id) ? NextResponse.json({ items: await leaguePlayers(access.supabase, id as string) }, { headers }) : fail("invalid_id", 400)
      case "participants": return validateUuid(id) ? NextResponse.json({ items: await getFriendlyParticipants(access.supabase, id as string) }, { headers }) : fail("invalid_id", 400)
      case "results": return NextResponse.json(await getResults(access.supabase), { headers })
      case "schema": return NextResponse.json({ tables: await getSchema() }, { headers })
      case "system": return NextResponse.json(await getSystem(), { headers })
      default: return fail("invalid_section", 400)
    }
  } catch (error) {
    return fail(error instanceof Error ? error.message : "console_error", 500)
  }
}

type Body = Record<string, unknown>
const flagColumns = { isSuperuser: "is_superuser", isAppAdmin: "is_app_admin", canCreateLeagues: "can_create_leagues", lightCreator: "light_creator" } as const

export async function POST(request: Request) {
  const rateLimited = await enforceRequestRateLimit({ request, scope: "console_admin", limit: 120, windowMs: 60_000 })
  if (rateLimited) return rateLimited
  const access = await requireConsoleAdmin()
  if (!access.ok) return fail(access.error, access.status)
  const { supabase, email } = access
  const body = await parseJsonBody<Body>(request)
  if (!body || typeof body.action !== "string") return fail("invalid_request", 400)

  const audit = async (action: string, metadata: Record<string, unknown>, targetUserId: string | null = null, leagueId: string | null = null) => {
    await supabase.from("application_admin_audit_log").insert({ actor_email: email, action: `console:${action}`, target_user_id: targetUserId, league_id: leagueId, metadata })
  }

  if (body.action === "set_flags" && validateUuid(body.userId)) {
    const patch: Record<string, boolean> = {}
    for (const [key, column] of Object.entries(flagColumns)) if (typeof body[key] === "boolean") patch[column] = body[key] as boolean
    if (Object.keys(patch).length === 0) return fail("invalid_request", 400)
    const { error } = await supabase.from("app_users").update(patch).eq("id", body.userId as string)
    if (error) return fail("update_failed", 500)
    await audit("set_flags", patch, body.userId as string)
    return NextResponse.json({ ok: true }, { headers })
  }

  if (body.action === "suspend" && validateUuid(body.userId) && typeof body.suspended === "boolean") {
    const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 300) : ""
    const { error } = await supabase.from("app_users")
      .update(body.suspended ? { suspended_at: new Date().toISOString(), suspension_reason: reason || null } : { suspended_at: null, suspension_reason: null })
      .eq("id", body.userId as string)
    if (error) return fail("update_failed", 500)
    await audit(body.suspended ? "suspend" : "unsuspend", { reason }, body.userId as string)
    return NextResponse.json({ ok: true }, { headers })
  }

  if ((body.action === "set_member_role" || body.action === "remove_member") && validateUuid(body.userId) && validateUuid(body.leagueId)) {
    const { data: current } = await supabase.from("league_memberships").select("role").eq("league_id", body.leagueId as string).eq("user_id", body.userId as string).maybeSingle()
    if (!current) return fail("not_found", 404)
    if (current.role === "creator") return fail("creator_is_protected", 409)
    if (body.action === "remove_member") {
      const { error } = await supabase.from("league_memberships").delete().eq("league_id", body.leagueId as string).eq("user_id", body.userId as string)
      if (error) return fail("update_failed", 500)
      await audit("remove_member", {}, body.userId as string, body.leagueId as string)
    } else {
      if (body.role !== "admin" && body.role !== "player") return fail("invalid_role", 400)
      const { error } = await supabase.from("league_memberships").update({ role: body.role }).eq("league_id", body.leagueId as string).eq("user_id", body.userId as string)
      if (error) return fail("update_failed", 500)
      await audit("set_member_role", { role: body.role }, body.userId as string, body.leagueId as string)
    }
    return NextResponse.json({ ok: true }, { headers })
  }

  if (body.action === "remove_spectator" && validateUuid(body.userId) && validateUuid(body.leagueId)) {
    const { error } = await supabase.from("league_spectators").delete().eq("league_id", body.leagueId as string).eq("user_id", body.userId as string)
    if (error) return fail("update_failed", 500)
    await audit("remove_spectator", {}, body.userId as string, body.leagueId as string)
    return NextResponse.json({ ok: true }, { headers })
  }

  if (body.action === "delete_message" && isChatKind(body.kind) && validateUuid(body.id)) {
    if (!(await deleteChatMessage(supabase, body.kind, body.id as string))) return fail("update_failed", 500)
    await audit("delete_message", { kind: body.kind, id: body.id })
    return NextResponse.json({ ok: true }, { headers })
  }
  const ids = (value: unknown) => (Array.isArray(value) && value.every((item) => validateUuid(item)) ? (value as string[]) : null)
  try {
    if (body.action === "update_record" && isRecordEntity(body.entity) && validateUuid(body.id) && body.patch && typeof body.patch === "object" && !Array.isArray(body.patch)) {
      const { clean } = await updateRecord(supabase, body.entity, body.id as string, body.patch as Record<string, unknown>)
      await audit("update_record", { entity: body.entity, id: body.id, changes: clean })
      return NextResponse.json({ ok: true }, { headers })
    }
    if (body.action === "delete_record" && isRecordEntity(body.entity) && validateUuid(body.id) && body.confirm === true) {
      await deleteRecord(supabase, body.entity, body.id as string)
      await audit("delete_record", { entity: body.entity, id: body.id })
      return NextResponse.json({ ok: true }, { headers })
    }
    if (body.action === "set_match_players" && validateUuid(body.id) && ids(body.teamA) && ids(body.teamB)) {
      await setMatchPlayers(supabase, body.id as string, body.teamA as string[], body.teamB as string[])
      await audit("set_match_players", { id: body.id, teamA: body.teamA, teamB: body.teamB })
      return NextResponse.json({ ok: true }, { headers })
    }
    if (body.action === "link_participant" && validateUuid(body.id) && (body.email === null || typeof body.email === "string")) {
      const userId = await linkParticipant(supabase, body.id as string, (body.email as string | null) || null)
      await audit("link_participant", { id: body.id, userId })
      return NextResponse.json({ ok: true }, { headers })
    }
  } catch (error) {
    return fail(error instanceof Error ? error.message : "update_failed", 400)
  }

  return fail("invalid_request", 400)
}