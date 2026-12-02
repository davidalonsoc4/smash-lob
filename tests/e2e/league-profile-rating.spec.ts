import { expect, test, type Page } from "@playwright/test"
import { leagues as fixtureLeagues, seasons as fixtureSeasons, playerProfiles as fixtureProfiles, seasonPlayers as fixturePlayers, seasonRoundSettings as fixtureSettings, allMatches as fixtureMatches } from "../../src/data/fakeData"

const leagueId = "league-smash-lob"
const memberships = [{ userId: "qa-v1-1@example.test", leagueId, playerId: "davo", role: "player" }]
const summary = (rating: number, streak: number) => ({ rating, matches: 12, wins: 8, provisional: false, gamesFor: 130, gamesAgainst: 110, friendlyMatches: 2, avgExpected: 0.52, streak })
const other = fixtureProfiles.find(player => player.leagueId === leagueId && player.id !== "davo")!

async function mockLeague(page: Page, profiles = fixtureProfiles) {
  await page.clock.setFixedTime(new Date("2026-10-16T12:00:00Z"))
  await page.route("**/api/auth/session", route => route.fulfill({ json: { user: { name: "QA v1.1", email: "qa-v1-1@example.test", image: null }, expires: "2099-01-01T00:00:00Z" } }))
  await page.route("**/api/account/profile", route => route.fulfill({ json: { profile: { firstName: "QA", lastName: "v1.1", displayName: "QA v1.1", profileCompletedAt: "2026-08-03T00:00:00Z", availabilityCompletedAt: "2026-08-03T00:00:00Z", standardAvailabilityTimezone: "Europe/Madrid", standardAvailabilityWeeklySlots: {}, preferredSide: "reves", dominantHand: "right", isComplete: true, isSuperuser: false } } }))
  await page.route("**/api/onboarding/progress", route => route.fulfill({ json: { items: [], ok: true } }))
  await page.route("**/api/tournaments", route => route.fulfill({ json: { tournaments: [] } }))
  await page.route("**/api/rating/me", route => route.fulfill({ json: { userId: "qa", rating: summary(1012, -4) } }))
  await page.route("**/api/leagues/*/players/*/rating", route => route.fulfill({ json: { rating: summary(1068, 3), differenceToViewer: 56, detail: null } }))
  await page.route("**/api/access**", route => route.fulfill({ json: { isSuperuser: false, canCreateLeagues: false, leagues: fixtureLeagues.filter(league => league.id === leagueId), memberships, spectatorLeagueIds: [], matches: fixtureMatches, seasonSnapshot: {
    seasons: fixtureSeasons, playerProfiles: profiles, seasonPlayers: fixturePlayers, seasonSettings: fixtureSettings, activeSeasonIds: { [leagueId]: "season-2" },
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

test("the room of the level is kept while it loads, so nothing under the name moves", async ({ page }, info) => {
  await mockLeague(page, fixtureProfiles.map(player => player.id === other.id && player.leagueId === leagueId ? { ...player, displayName: "Julen Gonzalez", preferredSide: "versatile" as const, dominantHand: "right" as const } : player))
  if (info.project.name === "mobile-chromium") await page.setViewportSize({ width: 375, height: 812 })
  let release = () => {}
  const held = new Promise<void>(resolve => { release = resolve })
  await page.route("**/api/leagues/*/players/*/rating", async route => { await held; await route.fulfill({ json: { rating: { ...summary(1241, -4), provisional: true }, differenceToViewer: 56, detail: null } }) })
  await page.goto(`/player/${other.slug}`)
  await expect(page.locator("[data-rating-loading]")).toBeVisible()
  await expect(page.getByText("Posición preferida")).toHaveCount(0)
  const header = page.locator(".app-page-header")
  // The name row, the season line and the position line.
  const measure = () => header.evaluate(node => [node.querySelector("h1")!, ...node.querySelector("h1")!.parentElement!.parentElement!.children].map(item => { const box = item.getBoundingClientRect(); return [Math.round(box.top), Math.round(box.width), Math.round(box.height)] }))
  const before = await measure()
  await page.screenshot({ path: info.outputPath("league-loading.png") })
  release()
  await expect(page.getByRole("button", { name: "Ver el nivel" })).toContainText("1241")
  expect(await measure()).toEqual(before)
  // One line each: the name, and the position without a label in front.
  expect(await header.evaluate(node => [node.querySelector("h1")!, node.querySelector("h1")!.parentElement!.parentElement!.lastElementChild!].map(item => Math.round(item.getBoundingClientRect().height / parseFloat(getComputedStyle(item).lineHeight))))).toEqual([1, 1])
  await page.screenshot({ path: info.outputPath("league-loaded.png") })
})

// From here on the server stops answering: whatever appears after the tap was already in the browser.
const cutServer = (page: Page) => page.route("**/*", route => route.request().headers()["rsc"] || route.request().url().includes("/api/") ? new Promise<void>(() => undefined) : route.fallback())

test("tapping a name in a league match opens the profile at once, with the level already read", async ({ page }) => {
  await mockLeague(page)
  const asked: string[] = []
  page.on("request", request => { if (request.url().endsWith("/rating")) asked.push(new URL(request.url()).pathname) })
  const match = fixtureMatches.find(item => item.leagueId === leagueId && item.seasonId === "season-2" && [...item.teamA, ...item.teamB].includes(other.id))!
  await page.goto(`/match/${match.id}`)
  const link = page.locator(`a[href="/player/${other.slug}"]`).first()
  await expect(link).toBeVisible()
  // The four levels are read while the match is on screen.
  await expect.poll(() => new Set(asked).size).toBe(4)
  await page.waitForLoadState("networkidle")
  await cutServer(page)
  await link.click()
  await expect(page.locator(".app-page-header h1")).toContainText(other.displayName, { timeout: 3000 })
  await expect(page.getByRole("button", { name: "Ver el nivel" })).toContainText("1068", { timeout: 3000 })
})

const friendId = "7b0c3f0e-2f0a-4d5c-9a64-3a1f5f6f2b11"
const friendly = {
  id: "qa-friendly", origin: "friendly", status: "scheduled", scheduledAt: "2026-10-20T16:00:00Z", resultRecordedAt: null,
  locationName: "Portugalete · Pando · Pista 1", sets: [], canManage: false, canDelete: false, leagueId: null, leagueName: null, seasonId: null, seasonName: null, round: null,
  participants: [
    { team: 1, slot: 1, displayName: "David", isCurrentUser: true, personKey: "name:david" }, { team: 1, slot: 2, displayName: "Julen Gonzalez", isCurrentUser: false, personKey: `user:${friendId}`, preferredSide: "versatile", dominantHand: "right" },
    { team: 2, slot: 1, displayName: "Alain", isCurrentUser: false, personKey: "name:alain" }, { team: 2, slot: 2, displayName: "Unai", isCurrentUser: false, personKey: "name:unai" },
  ],
}
const card = {
  images: [],
  body: { player: { displayName: "Julen Gonzalez", avatarUrl: null, preferredSide: "versatile", dominantHand: "right" }, elo: summary(1241, 3), differenceToViewer: 56, detail: null, records: { together: { matches: 3, wins: 2 }, against: { matches: 1, wins: 0 } }, items: [] },
}

async function mockFriendly(page: Page) {
  await mockLeague(page)
  await page.route("**/api/personal-matches/qa-friendly", route => route.fulfill({ json: { item: friendly } }))
}

test("tapping a name in a friendly opens the card at once, already filled", async ({ page }, info) => {
  await mockFriendly(page)
  let reads = 0
  await page.route(`**/api/players/${friendId}/card`, route => { reads += 1; return route.fulfill({ json: card }) })
  await page.goto("/personal-matches/qa-friendly")
  const link = page.locator(`a[href="/personal-matches/player/${friendId}"]`)
  await expect(link).toBeVisible()
  await expect.poll(() => reads).toBeGreaterThan(0)
  await page.waitForLoadState("networkidle")
  await cutServer(page)
  await link.click()
  await expect(page.locator('[data-profile-identity="global"] h1')).toHaveText("Julen Gonzalez", { timeout: 3000 })
  await expect(page.getByRole("button", { name: "Ver el nivel" })).toContainText("1241", { timeout: 3000 })
  await expect(page.getByText("2 - 1")).toBeVisible({ timeout: 3000 })
  await page.screenshot({ path: info.outputPath("friendly-card.png") })
})

test("a friendly card still loading shows who it is and its header does not move when it arrives", async ({ page }, info) => {
  await mockFriendly(page)
  let release = () => {}
  const held = new Promise<void>(resolve => { release = resolve })
  await page.route(`**/api/players/${friendId}/card`, async route => { await held; await route.fulfill({ json: card }) })
  await page.goto("/personal-matches/qa-friendly")
  await page.locator(`a[href="/personal-matches/player/${friendId}"]`).click()
  const header = page.locator('[data-profile-identity="global"]')
  await expect(header.locator("h1")).toHaveText("Julen Gonzalez", { timeout: 3000 })
  await expect(header.locator("[data-rating-loading]")).toBeVisible()
  await expect(page.getByText("Cargando estadísticas...")).toBeVisible()
  const measure = () => page.evaluate(() => ['[data-profile-identity="global"] h1', "[data-personal-global-filters]"].map(selector => { const box = document.querySelector(selector)!.getBoundingClientRect(); return [Math.round(box.top), Math.round(box.height)] }))
  // The screen slides in; measure once it has settled.
  await page.waitForTimeout(600)
  const before = await measure()
  await page.screenshot({ path: info.outputPath("friendly-card-loading.png") })
  release()
  await expect(page.getByRole("button", { name: "Ver el nivel" })).toContainText("1241")
  expect(await measure()).toEqual(before)
})

test("opening a round from a league match changes screen at once, without the server", async ({ page }) => {
  await mockLeague(page)
  const match = fixtureMatches.find(item => item.leagueId === leagueId && item.seasonId === "season-2" && [...item.teamA, ...item.teamB].includes(other.id))!
  await page.goto(`/match/${match.id}`)
  const link = page.locator('a[href^="/round/"]').first()
  await expect(link).toBeVisible()
  await page.waitForLoadState("networkidle")
  await cutServer(page)
  await link.click()
  await expect(page).toHaveURL(/\/round\//, { timeout: 3000 })
  await expect(page.locator("main")).not.toContainText("Application error")
})

test("opening the chat of a friendly changes screen at once, without the server", async ({ page }) => {
  await mockFriendly(page)
  await page.goto("/personal-matches/qa-friendly")
  const link = page.locator('a[href="/personal-matches/qa-friendly/chat"]').first()
  await expect(link).toBeVisible()
  await page.waitForTimeout(1500)
  await cutServer(page)
  await link.click()
  await expect(page).toHaveURL(/qa-friendly\/chat/, { timeout: 3000 })
})

test("a cold start asks for the leagues while the session is still being read", async ({ page }) => {
  await mockLeague(page)
  const events: string[] = []
  const session = { user: { name: "QA v1.1", email: "qa-v1-1@example.test", image: null }, expires: "2099-01-01T00:00:00Z" }
  await page.route("**/api/auth/session", async route => { events.push("session asked"); await new Promise(resolve => setTimeout(resolve, 1500)); events.push("session answered"); await route.fulfill({ json: session }) })
  page.on("request", request => { if (/\/api\/access/.test(request.url())) events.push("access asked"); if (request.url().includes("/api/account/profile")) events.push("profile asked") })
  await page.goto("/league/home")
  await expect(page.locator("main")).toBeVisible()
  await expect.poll(() => events.includes("access asked")).toBe(true)
  expect(events.indexOf("access asked")).toBeLessThan(events.indexOf("session answered"))
  expect(events.indexOf("profile asked")).toBeLessThan(events.indexOf("session answered"))
  // Asked once: the early request is the one used.
  await page.waitForLoadState("networkidle")
  expect(events.filter(event => event === "access asked")).toHaveLength(1)
  expect(events.filter(event => event === "profile asked")).toHaveLength(1)
})
