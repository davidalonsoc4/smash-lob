import { expect, test, type Page } from "@playwright/test"
import { leagues as fixtureLeagues, seasons as fixtureSeasons, playerProfiles as fixtureProfiles, seasonPlayers as fixturePlayers, seasonRoundSettings as fixtureSettings, allMatches as fixtureMatches } from "../../src/data/fakeData"

const leagueId = "league-smash-lob"
const memberships = [{ userId: "qa-v1-1@example.test", leagueId, playerId: "davo", role: "player" }]
const summary = (rating: number, streak: number) => ({ rating, matches: 12, wins: 8, provisional: false, gamesFor: 130, gamesAgainst: 110, friendlyMatches: 2, avgExpected: 0.52, streak })
const other = fixtureProfiles.find(player => player.leagueId === leagueId && player.id !== "davo")!

async function mockLeague(page: Page) {
  await page.clock.setFixedTime(new Date("2026-10-16T12:00:00Z"))
  await page.route("**/api/auth/session", route => route.fulfill({ json: { user: { name: "QA v1.1", email: "qa-v1-1@example.test", image: null }, expires: "2099-01-01T00:00:00Z" } }))
  await page.route("**/api/account/profile", route => route.fulfill({ json: { profile: { firstName: "QA", lastName: "v1.1", displayName: "QA v1.1", profileCompletedAt: "2026-08-03T00:00:00Z", availabilityCompletedAt: "2026-08-03T00:00:00Z", standardAvailabilityTimezone: "Europe/Madrid", standardAvailabilityWeeklySlots: {}, preferredSide: "reves", dominantHand: "right", isComplete: true, isSuperuser: false } } }))
  await page.route("**/api/onboarding/progress", route => route.fulfill({ json: { items: [], ok: true } }))
  await page.route("**/api/tournaments", route => route.fulfill({ json: { tournaments: [] } }))
  await page.route("**/api/rating/me", route => route.fulfill({ json: { userId: "qa", rating: summary(1012, -4) } }))
  await page.route("**/api/leagues/*/players/*/rating", route => route.fulfill({ json: { rating: summary(1068, 3), differenceToViewer: 56, detail: null } }))
  await page.route("**/api/access**", route => route.fulfill({ json: { isSuperuser: false, canCreateLeagues: false, leagues: fixtureLeagues.filter(league => league.id === leagueId), memberships, spectatorLeagueIds: [], matches: fixtureMatches, seasonSnapshot: {
    seasons: fixtureSeasons, playerProfiles: fixtureProfiles, seasonPlayers: fixturePlayers, seasonSettings: fixtureSettings, activeSeasonIds: { [leagueId]: "season-2" },
  } } }))
  await page.addInitScript(({ memberships, leagueId }) => {
    localStorage.setItem("smash-lob:competition-launch-popup-v2:qa-v1-1@example.test", "dismissed")
    localStorage.setItem("smash-lob-guided-onboarding-v1", JSON.stringify(Object.fromEntries([["app-introduction", 1], ["home", 7], ["competitions", 1], ["matches", 2], ["profile", 1]].map(([tourKey, tourVersion]) => [tourKey, { tourKey, tourVersion, status: "completed", completedAt: "2026-08-06T00:00:00Z", skippedAt: null }]))))
    localStorage.setItem("smash-lob-user-league-memberships", JSON.stringify(memberships))
    localStorage.setItem("smash-lob-active-league", leagueId)
  }, { memberships, leagueId })
}

test("another player's league profile shows the level, the winning streak and its detail", async ({ page }, info) => {
  await mockLeague(page)
  await page.goto(`/player/${other.slug}`)
  const chip = page.getByRole("button", { name: "Ver el nivel" })
  await expect(chip).toContainText("1068")
  await expect(chip.locator('[data-streak="win"]')).toBeVisible()
  await page.screenshot({ path: info.outputPath("league-other.png") })
  await chip.click()
  const dialog = page.getByRole("dialog", { name: "Nivel" })
  await expect(dialog).toContainText("3 victorias seguidas en todos los partidos")
  await page.screenshot({ path: info.outputPath("league-other-dialog.png") })
})

test("the own league profile shows the level and the losing streak", async ({ page }, info) => {
  await mockLeague(page)
  await page.goto("/profile")
  const chip = page.getByRole("button", { name: "Ver el nivel" })
  await expect(chip).toContainText("1012")
  await expect(chip.locator('[data-streak="loss"]')).toBeVisible()
  await page.screenshot({ path: info.outputPath("league-own.png") })
})
