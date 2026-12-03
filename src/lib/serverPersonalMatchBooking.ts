import "server-only"

import type { CourtBooking, CourtBookingReservation } from "@/context/MatchDataProvider"
import { buildCourtBooking, departedPayersOf, handOverPayments, getEmptyCourtBooking, normalizeCourtBooking, refundsForDeparted, repaymentsFromDeparted } from "@/lib/courtBooking"
import { loadPeople } from "@/lib/serverFriends"
import { getParticipantPersonKey } from "@/lib/serverPersonalMatches"
import type { AuthenticatedAppUser } from "@/lib/serverAuth"

type PersonalMatchBookingAccess = {
  participantIds: string[]
  currentParticipantId: string
  isCreator: boolean
  booking: CourtBooking
}

export async function getPersonalMatchBookingAccess(
  actor: AuthenticatedAppUser,
  matchId: string,
): Promise<PersonalMatchBookingAccess | null> {
  const [matchResult, participantsResult, bookingResult] = await Promise.all([
    actor.supabase
      .from("personal_matches")
      .select("id,created_by_user_id")
      .eq("id", matchId)
      .maybeSingle(),
    actor.supabase
      .from("personal_match_participants")
      .select("id,user_id")
      .eq("match_id", matchId),
    actor.supabase
      .from("personal_match_bookings")
      .select("is_reserved,booking_reservations,booking_transfers,booking_updated_at")
      .eq("match_id", matchId)
      .maybeSingle(),
  ])

  if (matchResult.error || participantsResult.error || bookingResult.error) {
    throw new Error("personal_match_booking_lookup_failed")
  }
  if (!matchResult.data) return null

  const participants = (participantsResult.data ?? []).filter(
    (participant): participant is { id: string; user_id: string | null } =>
      typeof participant.id === "string" &&
      (typeof participant.user_id === "string" || participant.user_id === null),
  )
  const currentParticipant = participants.find(
    (participant) => participant.user_id === actor.user.id,
  )
  if (!currentParticipant) return null

  const rawReservations = bookingResult.data?.booking_reservations
  const reservationPayload =
    rawReservations && typeof rawReservations === "object"
      ? (rawReservations as { reservations?: unknown; ballPurchases?: unknown })
      : {}

  return {
    participantIds: participants.map((participant) => participant.id),
    currentParticipantId: currentParticipant.id,
    isCreator: matchResult.data.created_by_user_id === actor.user.id,
    booking: bookingResult.data
      ? normalizeCourtBooking({
          isReserved: bookingResult.data.is_reserved,
          reservations: Array.isArray(reservationPayload.reservations)
            ? reservationPayload.reservations
            : [],
          ballPurchases: Array.isArray(reservationPayload.ballPurchases)
            ? reservationPayload.ballPurchases
            : [],
          transfers: Array.isArray(bookingResult.data.booking_transfers)
            ? bookingResult.data.booking_transfers
            : [],
          updatedAt: bookingResult.data.booking_updated_at,
        })
      : getEmptyCourtBooking(),
  }
}

export function parsePersonalBookingReservations(
  value: unknown,
  participantIds: string[],
  options: { allowMany?: boolean } = {},
): CourtBookingReservation[] | null {
  if (!Array.isArray(value)) return null

  const allowedIds = new Set(participantIds)
  const seen = new Set<string>()
  const parsed = value.map((item) => {
    if (!item || typeof item !== "object") return null
    const record = item as Record<string, unknown>
    const playerId = typeof record.playerId === "string" ? record.playerId.trim() : ""
    const amount = Number(record.amount)
    if (
      !allowedIds.has(playerId) ||
      seen.has(playerId) ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount > 10_000
    ) {
      return null
    }
    seen.add(playerId)
    return {
      playerId,
      amount: Math.round((amount + Number.EPSILON) * 100) / 100,
    }
  })

  if (parsed.some((item) => item === null)) return null
  if (options.allowMany === false && parsed.length > 1) return null
  return parsed as CourtBookingReservation[]
}

export async function savePersonalMatchBooking(
  actor: AuthenticatedAppUser,
  matchId: string,
  booking: CourtBooking,
) {
  const { error } = await actor.supabase.from("personal_match_bookings").upsert({
    match_id: matchId,
    is_reserved: booking.isReserved,
    booking_reservations: {
      reservations: booking.reservations,
      ballPurchases: booking.ballPurchases,
    },
    booking_transfers: booking.transfers,
    booking_updated_at: booking.updatedAt,
  })

  if (error) throw new Error("personal_match_booking_update_failed")
}

// After the people of a friendly change, the money follows the people: the ones who stay keep what they paid and
// owe their share, and whoever replaces a person who had paid takes over that payment (the share is split again
// between the current players, so the debts move from one person to another). Returns what the editor should know.
// What to do with what a person who leaves had paid: hand it over to one of the players (by person key), or keep the
// debt with them (they stay as the one who paid and the current players owe them their share).
export type PayerChoice = { mode: "keep" } | { mode: "transfer"; toPersonKey: string }

export async function rebalancePersonalMatchBooking(
  actor: AuthenticatedAppUser,
  matchId: string,
  change: { removed: Array<{ id: string; displayName: string; userId?: string | null }>; added: Array<{ id: string; displayName: string }> },
  payerChoice?: PayerChoice,
): Promise<string[]> {
  if (!change.removed.length && !change.added.length) return []
  const [bookingResult, participantsResult] = await Promise.all([
    actor.supabase
      .from("personal_match_bookings")
      .select("is_reserved,booking_reservations,booking_transfers,booking_updated_at")
      .eq("match_id", matchId)
      .maybeSingle(),
    actor.supabase.from("personal_match_participants").select("id,user_id,source_player_id,display_name").eq("match_id", matchId),
  ])
  if (bookingResult.error || participantsResult.error) throw new Error("personal_match_booking_lookup_failed")
  if (!bookingResult.data) return []

  const raw = bookingResult.data.booking_reservations
  const payload = raw && typeof raw === "object" ? (raw as { reservations?: unknown; ballPurchases?: unknown }) : {}
  const current = normalizeCourtBooking({
    isReserved: bookingResult.data.is_reserved,
    reservations: Array.isArray(payload.reservations) ? payload.reservations : [],
    ballPurchases: Array.isArray(payload.ballPurchases) ? payload.ballPurchases : [],
    transfers: Array.isArray(bookingResult.data.booking_transfers) ? bookingResult.data.booking_transfers : [],
    updatedAt: bookingResult.data.booking_updated_at,
  })
  if (current.reservations.length + current.ballPurchases.length === 0) return []

  const participantRows = participantsResult.data ?? []
  const participantIds = participantRows.map((participant) => String(participant.id))
  const payerIds = new Set([...current.reservations, ...current.ballPurchases].map((payment) => payment.playerId))
  const removedPayers = change.removed.filter((person) => payerIds.has(person.id))
  const kept = new Set(payerChoice?.mode === "keep" ? removedPayers.map((person) => person.id) : [])
  const chosen = new Map<string, { id: string; displayName: string }>()
  if (payerChoice?.mode === "transfer") {
    const target = participantRows.find((row) => getParticipantPersonKey({ userId: row.user_id, sourcePlayerId: row.source_player_id, displayName: row.display_name }) === payerChoice.toPersonKey)
    if (target) removedPayers.forEach((person) => chosen.set(person.id, { id: String(target.id), displayName: target.display_name }))
  }

  const handedOver = change.removed.filter((person) => !kept.has(person.id))
  const reservations = handOverPayments(current.reservations, handedOver, change.added, chosen)
  const ballPurchases = handOverPayments(current.ballPurchases, handedOver, change.added, chosen)
  const notes = [...reservations.notes, ...ballPurchases.notes]

  // Whoever paid and leaves can keep being the creditor: their payment stays, with their name and @username so the
  // newcomer knows who to pay.
  const keptPeople = removedPayers.filter((person) => kept.has(person.id))
  const people = keptPeople.some((person) => person.userId) ? await loadPeople(actor.supabase, keptPeople.flatMap((person) => (person.userId ? [person.userId] : []))) : new Map()
  const departedPayers = [
    ...departedPayersOf(current, participantIds),
    ...keptPeople.map((person) => ({ id: person.id, name: person.displayName, userId: person.userId ?? null, ...(person.userId && people.get(person.userId)?.handle ? { handle: people.get(person.userId)!.handle! } : {}) })),
  ]
  keptPeople.forEach((person) => {
    const handle = person.userId ? people.get(person.userId)?.handle : null
    notes.push(`${person.displayName}${handle ? ` (@${handle})` : ""} sigue figurando como quien pagó: los jugadores actuales le deben su parte.`)
  })

  const built = buildCourtBooking({
    participantIds,
    reservations: reservations.payments,
    ballPurchases: ballPurchases.payments,
    previousTransfers: current.transfers,
    departedPayers,
  })
  // Whoever leaves after paying gets their money back from whoever collected it; the newcomer owes it again.
  const { refunds, notes: refundNotes } = refundsForDeparted(current.transfers, change.removed, new Set(participantIds))
  // Whoever leaves after collecting money gives it back (what the others paid them is not valid with the new payer).
  const repayments = repaymentsFromDeparted(current.transfers, handedOver, new Set(participantIds))
  const known = new Set(built.transfers.map((transfer) => transfer.id))
  const booking = { ...built, transfers: [...built.transfers, ...[...refunds, ...repayments.refunds].filter((refund) => !known.has(refund.id))] }
  await savePersonalMatchBooking(actor, matchId, booking)
  return [...notes, ...refundNotes, ...repayments.notes]
}
