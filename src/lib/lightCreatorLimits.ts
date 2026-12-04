import "server-only"

import type { createSupabaseServiceClient } from "@/lib/supabaseServer"

type ServiceClient = NonNullable<ReturnType<typeof createSupabaseServiceClient>>

/**
 * Placeholder until the credits system exists (credits are postponed): a light creator may
 * own this many leagues. Raise it by hand for a tester or replace it with the credits balance.
 */
export const LIGHT_CREATOR_MAX_LEAGUES = 1

/** MVP systems a light creator may pick; the voting and advanced ones stay with full creators. */
export const LIGHT_CREATOR_MVP_SYSTEMS = ["none", "automatic"] as const

/** True only for a light creator: superusers and full creators are never limited. */
export async function isLightCreatorUser(supabase: ServiceClient, userId: string) {
  const { data, error } = await supabase
    .from("app_users")
    .select("light_creator,can_create_leagues,is_superuser")
    .eq("id", userId)
    .maybeSingle()

  if (error || !data) return false
  return Boolean(data.light_creator && !data.can_create_leagues && !data.is_superuser)
}

export async function countLeaguesCreatedBy(supabase: ServiceClient, userId: string) {
  const { count } = await supabase
    .from("leagues")
    .select("id", { count: "exact", head: true })
    .eq("created_by_user_id", userId)

  return count ?? 0
}

type SeasonLimitInput = {
  roundWindowMode: string
  registrationFeeEnabled: boolean
  organizationBallsAssigned: boolean
  mvpSystem: string
  /** Omitted when the request cannot change the season length. */
  scheduleMode?: string
}

/** Returns the reason a season request leaves the light creator profile, or null if it fits. */
export function getLightCreatorSeasonViolation(input: SeasonLimitInput) {
  // One round robin only: seasons are never doubled or extended.
  if (input.scheduleMode !== undefined && input.scheduleMode !== "single") return "season_length_not_allowed"
  if (input.roundWindowMode !== "none") return "date_margins_not_allowed"
  if (input.registrationFeeEnabled) return "registration_fee_not_allowed"
  if (input.organizationBallsAssigned) return "balls_not_allowed"
  if (!(LIGHT_CREATOR_MVP_SYSTEMS as readonly string[]).includes(input.mvpSystem)) return "mvp_system_not_allowed"
  return null
}
