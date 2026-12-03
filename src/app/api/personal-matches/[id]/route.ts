import { NextResponse } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"
import { requireAuthenticatedAppUser } from "@/lib/serverAuth"
import {
  getScheduleLocationDisplayText,
  normalizeScheduleLocationValue,
} from "@/lib/leagueLocations"
import { saveGlobalLocation } from "@/lib/serverGlobalLocations"
import { enforceRequestRateLimit } from "@/lib/serverRateLimit"
import {
  normalizeBoundedText,
  parseJsonBody,
  validateIsoDateTime,
  validateMatchSets,
  validateUuid,
} from "@/lib/serverRequest"
import {
  loadManageablePersonalMatch,
  loadPersonalMatch,
  replacePersonalMatchParticipants,
} from "@/lib/serverPersonalMatches"
import { normalizePersonalMatchParticipantDrafts } from "@/lib/serverPersonalMatchRequest"
import { broadcastPersonalMatchChatRefresh } from "@/lib/serverChatRealtime"
import { isMissingPersonalLocationColumnsError } from "@/lib/serverPersonalLocationSchema"
import { dispatchPersonalMatchPush } from "@/lib/serverPersonalMatchPush"
import { rebalancePersonalMatchBooking, type PayerChoice } from "@/lib/serverPersonalMatchBooking"
import { loadCoinToss } from "@/lib/serverMatchCoinToss"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type UpdatePersonalMatchBody = {
  action?: unknown
  scheduledAt?: unknown
  locationName?: unknown
  sets?: unknown
  participants?: unknown
  payerChoice?: unknown
}

// What to do with what a leaving payer had paid: hand it to a player (by person key) or keep the debt with them.
function parsePayerChoice(value: unknown): PayerChoice | undefined {
  if (!value || typeof value !== "object") return undefined
  const { mode, toPersonKey } = value as { mode?: unknown; toPersonKey?: unknown }
  if (mode === "keep") return { mode: "keep" }
  if (mode === "transfer" && typeof toPersonKey === "string" && toPersonKey.length > 0 && toPersonKey.length <= 200) return { mode: "transfer", toPersonKey }
  return undefined
}

// Who is in team 1 (ignoring the order inside it): if the pairs stay the same but swap sides, the toss has to follow the pair.
async function readTeamOneSignature(supabase: SupabaseClient, matchId: string) {
  const { data } = await supabase.from("personal_match_participants").select("team,user_id,source_player_id,display_name").eq("match_id", matchId)
  return (data ?? [])
    .filter((row) => row.team === 1)
    .map((row) => row.user_id ?? row.source_player_id ?? String(row.display_name).trim().toLowerCase())
    .sort()
    .join("+")
}

// Who plays with whom, ignoring the order of the pairs and of the players inside them.
async function readPairSignature(supabase: SupabaseClient, matchId: string) {
  const { data } = await supabase.from("personal_match_participants").select("team,user_id,source_player_id,display_name").eq("match_id", matchId)
  const teams = new Map<number, string[]>()
  for (const row of data ?? []) {
    const who = row.user_id ?? row.source_player_id ?? String(row.display_name).trim().toLowerCase()
    teams.set(row.team, [...(teams.get(row.team) ?? []), who])
  }
  return [...teams.values()].map((members) => members.sort().join("+")).sort().join("|")
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const matchId = validateUuid(id)
  if (!matchId) {
    return NextResponse.json({ error: "invalid_personal_match_id" }, { status: 400 })
  }

  const authResult = await requireAuthenticatedAppUser()
  if (!authResult.ok) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status })
  }

  try {
    // The toss is asked at the same time as the match and goes in the same answer, so the card of the toss does not need a request of its own.
    const [item, coinToss] = await Promise.all([
      loadPersonalMatch(authResult.actor, matchId),
      loadCoinToss(authResult.actor.supabase, { kind: "friendly", matchId }),
    ])
    if (!item) {
      return NextResponse.json({ error: "personal_match_not_found" }, { status: 404 })
    }
    return NextResponse.json(coinToss.ok ? { item, coinToss: coinToss.toss } : { item })
  } catch {
    return NextResponse.json({ error: "personal_match_lookup_failed" }, { status: 500 })
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const rateLimited = await enforceRequestRateLimit({
    request,
    scope: "personal_match_update",
    limit: 40,
    windowMs: 60_000,
  })
  if (rateLimited) return rateLimited

  const { id } = await params
  const matchId = validateUuid(id)
  if (!matchId) {
    return NextResponse.json({ error: "invalid_personal_match_id" }, { status: 400 })
  }

  const authResult = await requireAuthenticatedAppUser()
  if (!authResult.ok) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status })
  }

  const body = await parseJsonBody<UpdatePersonalMatchBody>(request)
  const action = body?.action
  if (action !== "schedule" && action !== "result" && action !== "participants") {
    return NextResponse.json({ error: "invalid_personal_match_update" }, { status: 400 })
  }

  try {
    const match = await loadManageablePersonalMatch(authResult.actor, matchId)
    if (!match) {
      return NextResponse.json({ error: "personal_match_not_found" }, { status: 404 })
    }
    if (match === "forbidden") {
      return NextResponse.json({ error: "personal_match_update_forbidden" }, { status: 403 })
    }

    const nowIso = new Date().toISOString()
    let coinTossReset = false
    let coinTossFlipped = false
    let bookingNotes: string[] = []
    if (action === "schedule") {
      const scheduledAt = validateIsoDateTime(body?.scheduledAt)
      const timestamp = scheduledAt ? Date.parse(scheduledAt) : Number.NaN
      const earliest = Date.UTC(2000, 0, 1)
      const tooOldForScheduled = match.status === "scheduled" && timestamp < Date.now() - 15 * 60 * 1000
      const tooFarForFinished = match.status === "finished" && timestamp > Date.now() + 24 * 60 * 60 * 1000
      if (!scheduledAt || !Number.isFinite(timestamp) || timestamp < earliest || tooOldForScheduled || tooFarForFinished) {
        return NextResponse.json({ error: "invalid_personal_match_date" }, { status: 400 })
      }
      const rawLocation = normalizeBoundedText(body?.locationName, 4000) || null
      const structuredLocation = rawLocation
        ? normalizeScheduleLocationValue(rawLocation)
        : null
      let locationId: string | null = null
      let locationCourt: string | null = null
      let locationSnapshot: unknown = null
      let locationName = normalizeBoundedText(rawLocation, 120) || null

      if (structuredLocation) {
        const savedLocation = await saveGlobalLocation(authResult.actor.supabase, {
          ...structuredLocation,
          selectedCourt: null,
        })
        locationId = savedLocation.id
        locationCourt = structuredLocation.selectedCourt ?? null
        locationSnapshot = {
          ...savedLocation,
          selectedCourt: locationCourt,
          ...(savedLocation.requiresAccessPin && structuredLocation.accessPin ? { accessPin: structuredLocation.accessPin } : {}),
        }
        locationName = getScheduleLocationDisplayText(locationSnapshot)
      }

      let updateResult = await authResult.actor.supabase
        .from("personal_matches")
        .update({
          played_at: scheduledAt,
          location_name: locationName,
          location_id: locationId,
          location_court: locationCourt,
          location_snapshot: locationSnapshot,
          updated_at: nowIso,
        })
        .eq("id", matchId)

      if (isMissingPersonalLocationColumnsError(updateResult.error)) {
        updateResult = await authResult.actor.supabase
          .from("personal_matches")
          .update({
            played_at: scheduledAt,
            location_name: locationName,
            updated_at: nowIso,
          })
          .eq("id", matchId)
      }

      if (updateResult.error) {
        return NextResponse.json({ error: "personal_match_update_failed" }, { status: 500 })
      }
    } else if (action === "result") {
      const sets = validateMatchSets(body?.sets)
      if (!sets) {
        return NextResponse.json({ error: "invalid_personal_match_result" }, { status: 400 })
      }
      const teamAWins = sets.filter((set) => set.a > set.b).length
      const teamBWins = sets.filter((set) => set.b > set.a).length
      if (teamAWins === teamBWins) {
        return NextResponse.json({ error: "personal_match_requires_winner" }, { status: 400 })
      }

      const { error } = await authResult.actor.supabase
        .from("personal_matches")
        .update({
          status: "finished",
          sets,
          result_recorded_at:
            match.status === "finished" && match.result_recorded_at
              ? match.result_recorded_at
              : nowIso,
          updated_at: nowIso,
        })
        .eq("id", matchId)

      if (error) {
        return NextResponse.json({ error: "personal_match_result_failed" }, { status: 500 })
      }
      await broadcastPersonalMatchChatRefresh(matchId)
    } else {
      if (match.status !== "scheduled") {
        return NextResponse.json(
          { error: "personal_match_participants_locked" },
          { status: 409 },
        )
      }
      const drafts = normalizePersonalMatchParticipantDrafts(body?.participants)
      if (!drafts) {
        return NextResponse.json(
          { error: "invalid_personal_match_participants" },
          { status: 400 },
        )
      }
      const pairsBefore = await readPairSignature(authResult.actor.supabase, matchId)
      const teamOneBefore = await readTeamOneSignature(authResult.actor.supabase, matchId)
      const replaced = await replacePersonalMatchParticipants(authResult.actor, matchId, drafts)
      // The money follows the people: debts move from whoever leaves to whoever arrives.
      bookingNotes = await rebalancePersonalMatchBooking(authResult.actor, matchId, replaced, parsePayerChoice(body?.payerChoice)).catch(() => [])
      // New pairs mean the toss no longer says anything: it is removed so the coin can be tossed again.
      if (pairsBefore !== (await readPairSignature(authResult.actor.supabase, matchId))) {
        const removed = await authResult.actor.supabase.from("match_coin_tosses").delete().eq("personal_match_id", matchId)
        coinTossReset = !removed.error
      } else if (teamOneBefore !== (await readTeamOneSignature(authResult.actor.supabase, matchId))) {
        // Same pairs but they swapped sides (A <-> B): the toss follows each pair, so its teams are flipped too.
        const toss = await authResult.actor.supabase.from("match_coin_tosses").select("called_heads_team,winner_team,serving_team").eq("personal_match_id", matchId).maybeSingle()
        if (toss.data) {
          const flip = (team: number | null) => (team === 1 ? 2 : team === 2 ? 1 : team)
          await authResult.actor.supabase.from("match_coin_tosses").update({
            called_heads_team: flip(toss.data.called_heads_team),
            winner_team: flip(toss.data.winner_team),
            serving_team: flip(toss.data.serving_team),
          }).eq("personal_match_id", matchId)
          coinTossFlipped = true
        }
      }
      const { error } = await authResult.actor.supabase
        .from("personal_matches")
        .update({ updated_at: nowIso })
        .eq("id", matchId)
      if (error) {
        return NextResponse.json(
          { error: "personal_match_participants_update_failed" },
          { status: 500 },
        )
      }
    }

    const pushCopy =
      action === "schedule"
        ? { title: "Amistoso actualizado", body: "Han cambiado la fecha, hora o ubicación del amistoso." }
        : action === "result"
          ? { title: "Resultado del amistoso", body: "Ya se ha registrado el resultado del amistoso." }
          : { title: "Jugadores del amistoso", body: "Se ha actualizado la composición del amistoso." }
    await dispatchPersonalMatchPush({
      matchId,
      actorUserId: authResult.actor.user.id,
      preferenceKey: action === "result" ? "match_results" : "match_schedule",
      ...pushCopy,
    }).catch(() => null)

    const item = await loadPersonalMatch(authResult.actor, matchId)
    // When the toss was flipped the client has to ask for it again.
    const coinToss = coinTossFlipped ? await loadCoinToss(authResult.actor.supabase, { kind: "friendly", matchId }) : null
    return NextResponse.json({ item, coinTossReset, bookingNotes, ...(coinToss?.ok ? { coinToss: coinToss.toss } : {}) })
  } catch (error) {
    const message = error instanceof Error ? error.message : "personal_match_update_failed"
    if (
      message === "duplicate_personal_match_person" ||
      message === "invalid_personal_match_person" ||
      message === "personal_match_requires_current_user"
    ) {
      return NextResponse.json({ error: message }, { status: 400 })
    }
    return NextResponse.json({ error: "personal_match_update_failed" }, { status: 500 })
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const rateLimited = await enforceRequestRateLimit({
    request,
    scope: "personal_match_delete",
    limit: 20,
    windowMs: 60_000,
  })
  if (rateLimited) return rateLimited

  const { id } = await params
  const matchId = validateUuid(id)
  if (!matchId) {
    return NextResponse.json({ error: "invalid_personal_match_id" }, { status: 400 })
  }

  const authResult = await requireAuthenticatedAppUser()
  if (!authResult.ok) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status })
  }

  const { data: match, error: matchError } = await authResult.actor.supabase
    .from("personal_matches")
    .select("id,created_by_user_id")
    .eq("id", matchId)
    .maybeSingle()

  if (matchError) {
    return NextResponse.json({ error: "personal_match_lookup_failed" }, { status: 500 })
  }
  if (!match) {
    return NextResponse.json({ error: "personal_match_not_found" }, { status: 404 })
  }
  if (match.created_by_user_id !== authResult.actor.user.id) {
    return NextResponse.json({ error: "personal_match_delete_forbidden" }, { status: 403 })
  }

  const { error } = await authResult.actor.supabase
    .from("personal_matches")
    .delete()
    .eq("id", matchId)

  if (error) {
    return NextResponse.json({ error: "personal_match_delete_failed" }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}
