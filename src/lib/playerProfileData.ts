import type { DominantHand, PreferredPlayerSide } from "@/lib/accountProfile"
import type { PersonalMatchItem } from "@/lib/personalMatches"
import type { PlayerRating, RatingSummary } from "@/lib/rating"
import type { Relation } from "@/lib/accountPrivacy"
import type { PlayerCardRecord } from "@/lib/serverPlayerCard"

// What the two player profiles read from the server, shared by the screens, the preload and the API.

export const leaguePlayerRatingPath = (leagueId: string, playerId: string) =>
  `/api/leagues/${encodeURIComponent(leagueId)}/players/${encodeURIComponent(playerId)}/rating`

export const playerCardPath = (userId: string) => `/api/players/${encodeURIComponent(userId)}/card`

/** Who the person is: enough to draw the header of their card. */
export type PlayerCardIdentity = {
  displayName: string
  avatarUrl: string | null
  preferredSide: PreferredPlayerSide | null
  dominantHand: DominantHand | null
  handle?: string | null
}

export type PlayerCardPayload = {
  player: PlayerCardIdentity
  relation: Relation
  canRequest: boolean
  elo: RatingSummary | null
  differenceToViewer: number | null
  detail: { rating: PlayerRating; labels: Record<string, string> } | null
  /** null on the viewer's own card. */
  records: { together: PlayerCardRecord; against: PlayerCardRecord } | null
  /** null when the matches could not be loaded. */
  items: PersonalMatchItem[] | null
}

// The match screen already knows who each person is, so their card has a header before the server answers.
const hints = new Map<string, PlayerCardIdentity & { isSelf: boolean }>()
export const rememberPlayerCardHint = (userId: string, hint: PlayerCardIdentity & { isSelf: boolean }) => { hints.set(userId, hint) }
export const getPlayerCardHint = (userId: string) => hints.get(userId)

// A photo stored inside the database travels as text and a history repeats it in every match: it is sent once.
const IMAGE_REFERENCE = "\u0000image:"
export type PackedImages<T> = { images: string[]; body: T }

export function packImages<T>(value: T): PackedImages<T> {
  const positions = new Map<string, number>()
  const body = JSON.parse(JSON.stringify(value, (_key, item: unknown) => {
    if (typeof item !== "string" || !item.startsWith("data:image/")) return item
    if (!positions.has(item)) positions.set(item, positions.size)
    return `${IMAGE_REFERENCE}${positions.get(item)}`
  })) as T
  return { images: [...positions.keys()], body }
}

export function unpackImages<T>({ images, body }: PackedImages<T>): T {
  return JSON.parse(JSON.stringify(body), (_key, item: unknown) =>
    typeof item === "string" && item.startsWith(IMAGE_REFERENCE) ? images[Number(item.slice(IMAGE_REFERENCE.length))] ?? null : item) as T
}
