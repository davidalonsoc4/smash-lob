import { expect, test, type Page } from "@playwright/test"
import { leagues as fixtureLeagues, seasons as fixtureSeasons, playerProfiles as fixtureProfiles, seasonPlayers as fixturePlayers, seasonRoundSettings as fixtureSettings, allMatches as fixtureMatches } from "../../src/data/fakeData"

// A player of a league whose newest season is scheduled (still locked) opens a match of an older season.
// That season is only known to the server, as when it was created after the last visit from this device.
const leagueId = "league-smash-lob"
const template = fixtureMatches.find(match => match.seasonId === "season-2" && match.status === "finished")!
const pastMatch = { ...template, id: "past-season-match", seasonId: "season-1", round: 2 }
const lockedMatch = { ...template, id: "scheduled-season-match", seasonId: "season-3", round: 1 }
const memberships = [leagueId, "league-work"].map(id => ({ userId: "qa-v1-1@example.test", leagueId: id, playerId: "davo", role: "player" }))
const card = {
  id: pastMatch.id, origin: "league", leagueId, leagueName: "Smash & Lob", seasonId: "season-1", seasonName: "Temporada 1", round: 2, canManage: false, canDelete: false,
  locationName: "Pista ficticia", sets: [{ a: 6, b: 3 }, { a: 6, b: 4 }], status: "finished", scheduledAt: "2026-05-10T10:00:00Z", resultRecordedAt: "2026-05-10T12:00:00Z",
  participants: [{ team: 1, slot: 1, displayName: "Fixture propia", isCurrentUser: true }, { team: 2, slot: 1, displayName: "Fixture rival", isCurrentUser: false }],
}

async function mockLeague(page: Page) {
  await page.clock.setFixedTime(new Date("2026-10-16T12:00:00Z"))
  await page.route("**/api/auth/session", route => route.fulfill({ json: { user: { name: "QA v1.1", email: "qa-v1-1@example.test", image: null }, expires: "2099-01-01T00:00:00Z" } }))
  await page.route("**/api/account/profile", route => route.fulfill({ json: { profile: { firstName: "QA", lastName: "v1.1", displayName: "QA v1.1", profileCompletedAt: "2026-08-03T00:00:00Z", availabilityCompletedAt: "2026-08-03T00:00:00Z", standardAvailabilityTimezone: "Europe/Madrid", standardAvailabilityWeeklySlots: {}, preferredSide: "reves", dominantHand: "right", isComplete: true, isSuperuser: false } } }))
  await page.route("**/api/onboarding/progress", route => route.fulfill({ json: { items: [], ok: true } }))
  await page.route("**/api/tournaments", route => route.fulfill({ json: { tournaments: [] } }))
  await page.route("**/api/personal-matches?**", route => route.fulfill({ json: { items: [card], upcoming: [], hasMore: false, nextOffset: null } }))
  await page.route(/\/api\/personal-matches\/chats(?:\?|$)/, route => route.fulfill({ json: { chats: [] } }))
  const access = { isSuperuser: false, canCreateLeagues: false, leagues: fixtureLeagues, memberships, spectatorLeagueIds: [] }
  await page.route("**/api/access**", route => route.fulfill({ json: route.request().headers()["x-smash-lob-access-scope"] === "overview"
    ? { ...access, overview: { activeSeasons: {}, startsAt: {}, revealedThrough: {}, activity: [] } }
    : { ...access, matches: [...fixtureMatches, pastMatch, lockedMatch], seasonSnapshot: {
      seasons: [...fixtureSeasons.map(season => season.id === "season-2" ? { ...season, status: "finished", completedRounds: 7 } : season),
        { id: "season-3", leagueId, name: "Temporada 3", status: "upcoming", totalRounds: 7, completedRounds: 0 }],
      playerProfiles: fixtureProfiles,
      seasonPlayers: [...fixturePlayers, ...["season-1", "season-3"].flatMap(seasonId => fixturePlayers.filter(row => row.seasonId === "season-2").map(row => ({ ...row, seasonId })))],
      seasonSettings: [...fixtureSettings, { ...fixtureSettings.find(settings => settings.seasonId === "season-2")!, seasonId: "season-3", scheduledStartAt: "2026-10-20T08:00:00Z", seasonStartsAt: "2026-10-20", rosterCompletedAt: "2026-10-15T08:00:00Z" }],
      activeSeasonIds: { [leagueId]: "season-3", "league-work": "season-work-1" },
    } } }))
  await page.addInitScript(({ memberships, leagueId }) => {
    localStorage.setItem("smash-lob:competition-launch-popup-v2:qa-v1-1@example.test", "dismissed")
    localStorage.setItem("smash-lob-guided-onboarding-v1", JSON.stringify(Object.fromEntries([["app-introduction", 1], ["home", 7], ["competitions", 1], ["matches", 2]].map(([tourKey, tourVersion]) => [tourKey, { tourKey, tourVersion, status: "completed", completedAt: "2026-08-06T00:00:00Z", skippedAt: null }]))))
    localStorage.setItem("smash-lob-user-league-memberships", JSON.stringify(memberships))
    localStorage.setItem("smash-lob-active-league", leagueId)
    localStorage.setItem("smash-lob-seen-season:league-work", "season-work-1")
  }, { memberships, leagueId })
}

async function openFromMyMatches(page: Page) {
  await page.getByRole("link", { name: "Competiciones", exact: true }).click()
  await expect(page).toHaveURL("/leagues")
  await page.getByRole("navigation", { name: "Navegación global", exact: true }).getByRole("link", { name: /partidos/i }).click()
  await expect(page).toHaveURL("/personal-matches")
  await page.getByRole("button", { name: "Abrir partido de Smash & Lob" }).first().click()
}

async function expectPastMatch(page: Page) {
  await expect(page).toHaveURL(`/match/${pastMatch.id}`)
  await expect.poll(() => page.evaluate(id => localStorage.getItem(`smash-lob-selected-season:${id}`), leagueId)).toBe("season-1")
  await expect(page.getByText("Temporada 1", { exact: false }).first()).toBeVisible()
  // The redirect of a locked season happens after the first paint: wait before trusting the screen.
  await page.waitForTimeout(1_500)
  await expect(page).toHaveURL(`/match/${pastMatch.id}`)
  await expect(page.locator("[data-scheduled-season-home-lock]")).toHaveCount(0)
}

test("a past season match opens from My matches on the first visit", async ({ page }) => {
  await mockLeague(page)
  await page.goto("/personal-matches")
  await page.getByRole("button", { name: "Abrir partido de Smash & Lob" }).first().click()
  await expectPastMatch(page)
})

test("a past season match opens from My matches after visiting the league", async ({ page }) => {
  await mockLeague(page)
  await page.goto("/league/home")
  await expect(page.locator('[data-preseason-phase="locked"]')).toBeVisible()
  await openFromMyMatches(page)
  await expectPastMatch(page)
})

test("the league stays in the season of the match after coming from another league", async ({ page }) => {
  await mockLeague(page)
  await page.goto("/league/home")
  await expect(page.locator('[data-preseason-phase="locked"]')).toBeVisible()
  await page.getByRole("link", { name: "Competiciones", exact: true }).click()
  await page.getByRole("link", { name: "Ver todas", exact: true }).click()
  await page.getByRole("button", { name: "Entrar en " + fixtureLeagues.find(league => league.id === "league-work")!.name, exact: true }).click()
  await expect(page).toHaveURL("/league/home")
  await openFromMyMatches(page)
  await expectPastMatch(page)
  await page.locator(".app-bottom-nav").getByRole("link", { name: "Calendario", exact: true }).click()
  await page.waitForTimeout(1_500)
  await expect(page).toHaveURL("/matches")
  await expect(page.locator("[data-scheduled-season-home-lock]")).toHaveCount(0)
})

test("a direct link to a past season match is not blocked by the scheduled season", async ({ page }) => {
  await mockLeague(page)
  await page.addInitScript(id => localStorage.setItem(`smash-lob-selected-season:${id}`, "season-3"), leagueId)
  await page.goto(`/match/${pastMatch.id}`)
  await expectPastMatch(page)
})

test("a match of the scheduled season stays locked for players", async ({ page }) => {
  await mockLeague(page)
  await page.goto(`/match/${lockedMatch.id}`)
  await expect(page).toHaveURL("/league/home")
  await expect(page.locator('[data-preseason-phase="locked"]')).toBeVisible()
})
