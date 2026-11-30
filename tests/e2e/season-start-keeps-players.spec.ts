import { expect, test, type Page } from "@playwright/test"
import { leagues as fixtureLeagues, seasons as fixtureSeasons, playerProfiles as fixtureProfiles, seasonPlayers as fixturePlayers, seasonRoundSettings as fixtureSettings, allMatches as fixtureMatches } from "../../src/data/fakeData"

// Starting a season answers with the season only: the players already on screen must stay there.
const leagueId = "league-smash-lob"
const seasonId = "11111111-1111-4111-8111-111111111111"
const memberships = [{ userId: "qa-v1-1@example.test", leagueId, playerId: "davo", role: "creator", experienceMode: "admin" }]
const season = { id: seasonId, leagueId, name: "Temporada nueva", status: "upcoming", totalRounds: 7, completedRounds: 0 }
const roster = fixturePlayers.filter(row => row.seasonId === "season-2").map(row => ({ ...row, seasonId }))
const rosterNames = roster.map(row => fixtureProfiles.find(player => player.id === row.playerId)!.displayName)
const matches = fixtureMatches.filter(match => match.seasonId === "season-2").map(match => ({ ...match, id: `new-${match.id}`, seasonId, status: "pending_schedule", sets: [] }))

async function mockLeague(page: Page) {
  await page.clock.setFixedTime(new Date("2026-10-16T12:00:00Z"))
  await page.route("**/api/auth/session", route => route.fulfill({ json: { user: { name: "QA v1.1", email: "qa-v1-1@example.test", image: null }, expires: "2099-01-01T00:00:00Z" } }))
  await page.route("**/api/account/profile", route => route.fulfill({ json: { profile: { firstName: "QA", lastName: "v1.1", displayName: "QA v1.1", profileCompletedAt: "2026-08-03T00:00:00Z", availabilityCompletedAt: "2026-08-03T00:00:00Z", standardAvailabilityTimezone: "Europe/Madrid", standardAvailabilityWeeklySlots: {}, preferredSide: "reves", dominantHand: "right", isComplete: true, isSuperuser: false } } }))
  await page.route("**/api/onboarding/progress", route => route.fulfill({ json: { items: [], ok: true } }))
  await page.route("**/api/tournaments", route => route.fulfill({ json: { tournaments: [] } }))
  await page.route("**/api/activity**", route => route.fulfill({ json: { ok: true, events: [] } }))
  await page.route("**/api/access**", route => route.fulfill({ json: { isSuperuser: false, canCreateLeagues: false, leagues: fixtureLeagues.filter(league => league.id === leagueId), memberships, spectatorLeagueIds: [], matches, seasonSnapshot: {
    seasons: [...fixtureSeasons.filter(item => item.leagueId === leagueId).map(item => ({ ...item, status: "finished" })), season],
    playerProfiles: fixtureProfiles.filter(player => player.leagueId === leagueId),
    seasonPlayers: roster,
    seasonSettings: [{ ...fixtureSettings.find(settings => settings.seasonId === "season-2")!, seasonId, scheduledStartAt: null, rosterMode: "fixed", playerCapacity: roster.length }],
    activeSeasonIds: { [leagueId]: seasonId },
  } } }))
  await page.route(`**/api/leagues/${leagueId}/seasons/${seasonId}/start`, route => route.fulfill({ json: {
    snapshot: { seasons: [{ ...season, status: "active" }], playerProfiles: [], seasonPlayers: [], seasonSettings: [], activeSeasonIds: { [leagueId]: seasonId } },
    matches: [],
  } }))
  await page.addInitScript(({ memberships, leagueId, seasonId }) => {
    localStorage.setItem("smash-lob:competition-launch-popup-v2:qa-v1-1@example.test", "dismissed")
    localStorage.setItem("smash-lob-guided-onboarding-v1", JSON.stringify(Object.fromEntries([["app-introduction", 1], ["home", 7], ["competitions", 1], ["matches", 2]].map(([tourKey, tourVersion]) => [tourKey, { tourKey, tourVersion, status: "completed", completedAt: "2026-08-06T00:00:00Z", skippedAt: null }]))))
    localStorage.setItem("smash-lob-user-league-memberships", JSON.stringify(memberships))
    localStorage.setItem("smash-lob-active-league", leagueId)
    localStorage.setItem(`smash-lob-seen-season:${leagueId}`, seasonId)
  }, { memberships, leagueId, seasonId })
}

async function storedRoster(page: Page) {
  return page.evaluate(({ leagueId, seasonId }) => {
    const data = JSON.parse(localStorage.getItem("smash-lob-season-data") ?? "{}") as { playerProfiles?: { leagueId: string }[]; seasonPlayers?: { seasonId: string }[]; seasons?: { leagueId: string }[] }
    return {
      profiles: data.playerProfiles?.filter(player => player.leagueId === leagueId).length ?? 0,
      seasonPlayers: data.seasonPlayers?.filter(row => row.seasonId === seasonId).length ?? 0,
      seasons: data.seasons?.filter(item => item.leagueId === leagueId).length ?? 0,
    }
  }, { leagueId, seasonId })
}

test("starting a season keeps the players, the ranking and the older seasons without reloading", async ({ page }) => {
  await mockLeague(page)
  await page.goto("/league/home")
  const start = page.getByRole("button", { name: "Comenzar temporada" }).first()
  await expect(start).toBeEnabled()
  await expect(page.getByText(rosterNames[0], { exact: false }).first()).toBeVisible()
  const before = await storedRoster(page)

  page.once("dialog", dialog => dialog.accept())
  await start.click()

  await expect(page.getByRole("button", { name: "Comenzar temporada" })).toHaveCount(0)
  await expect(page.getByText(rosterNames[0], { exact: false }).first()).toBeVisible()
  expect(await storedRoster(page)).toEqual(before)
  for (const row of roster) await expect(page.locator("main").getByText(row.playerId, { exact: true })).toHaveCount(0)
})
