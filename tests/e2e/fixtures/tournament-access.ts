import type { Page } from "@playwright/test"

/** The account-level access answer for a user without leagues, with or without permission to create. */
export async function mockTournamentAccess(page: Page, canCreate = true, memberOf: { leagueId: string; email: string } | null = null) {
  const leagues = memberOf ? [{ id: memberOf.leagueId, name: "Liga QA", slug: "liga-qa", description: "", inviteCode: "SL-QAQA-QAQA-QAQA", activeSeasonId: "season-qa", locations: [] }] : []
  await page.route("**/api/access**", route => route.fulfill({ json: {
    isSuperuser: false, canCreateLeagues: canCreate, leagues, spectatorLeagueIds: [], matches: [],
    memberships: memberOf ? [{ userId: memberOf.email, leagueId: memberOf.leagueId, role: "player", playerId: "" }] : [],
    seasonSnapshot: {
      seasons: memberOf ? [{ id: "season-qa", leagueId: memberOf.leagueId, name: "Temporada QA", status: "active", totalRounds: 1, completedRounds: 0 }] : [],
      playerProfiles: [], seasonPlayers: [], seasonSettings: [], activeSeasonIds: memberOf ? { [memberOf.leagueId]: "season-qa" } : {},
    },
  } }))
}
