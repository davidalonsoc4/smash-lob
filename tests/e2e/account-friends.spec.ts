import { expect, test, type Page } from "@playwright/test"
import { leagues as fixtureLeagues, seasons as fixtureSeasons, playerProfiles as fixtureProfiles, seasonPlayers as fixturePlayers, seasonRoundSettings as fixtureSettings, allMatches as fixtureMatches } from "../../src/data/fakeData"

const leagueId = "league-smash-lob"
const memberships = [{ userId: "qa-v1-1@example.test", leagueId, playerId: "davo", role: "player" }]
const baseProfile = { firstName: "José Luis", lastName: "Muñoz", displayName: "José Luis Muñoz", profileCompletedAt: "2026-08-03T00:00:00Z", availabilityCompletedAt: "2026-08-03T00:00:00Z", standardAvailabilityTimezone: "Europe/Madrid", standardAvailabilityWeeklySlots: {}, preferredSide: "reves", dominantHand: "right", isComplete: true, isSuperuser: false }

async function mockApp(page: Page, handleState: { handle: string | null; handleChangedAt: string | null }) {
  await page.clock.setFixedTime(new Date("2026-12-02T12:00:00Z"))
  await page.route("**/api/auth/session", route => route.fulfill({ json: { user: { name: "José Luis Muñoz", email: "qa-v1-1@example.test", image: null }, expires: "2099-01-01T00:00:00Z" } }))
  await page.route("**/api/account/profile", route => route.fulfill({ json: { profile: { ...baseProfile, ...handleState } } }))
  await page.route("**/api/onboarding/progress", route => route.fulfill({ json: { items: [], ok: true } }))
  await page.route("**/api/tournaments", route => route.fulfill({ json: { tournaments: [] } }))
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


test("friends: search by exact @username, send a request, answer one received, and set privacy", async ({ page }, info) => {
  await mockApp(page, { handle: "joseluis", handleChangedAt: null })
  const incoming = [{ userId: "u-in", displayName: "Marta Gil", handle: "marta_gil", avatarUrl: null }]
  let overview = { friends: [{ userId: "u-f", displayName: "Iker Soto", handle: "iker", avatarUrl: null }], incoming, outgoing: [] as unknown[], blocked: [] as unknown[] }
  const sent: string[] = []
  const answered: string[] = []
  await page.route("**/api/friends", async route => {
    if (route.request().method() === "POST") { sent.push((route.request().postDataJSON() as { userId: string }).userId); return route.fulfill({ json: { relation: "pending_out" } }) }
    return route.fulfill({ json: overview })
  })
  await page.route("**/api/friends/*", async route => {
    answered.push((route.request().postDataJSON() as { action: string }).action)
    overview = { ...overview, incoming: [], friends: [...overview.friends, incoming[0]] }
    return route.fulfill({ json: { relation: "friend" } })
  })
  await page.route("**/api/people/search**", route => {
    const handle = new URL(route.request().url()).searchParams.get("handle")
    return route.fulfill({ json: { person: handle === "ana_ruiz" ? { userId: "u-ana", displayName: "Ana Ruiz", handle: "ana_ruiz", avatarUrl: null, relation: "none", canRequest: true } : null } })
  })
  await page.goto("/friends")
  await expect(page.getByRole("heading", { name: "Amigos" })).toBeVisible()
  await expect(page.getByText("Iker Soto")).toBeVisible()
  await expect(page.getByText("Marta Gil")).toBeVisible()

  await page.locator("#friend-search").fill("@Ana_Ruiz")
  await page.getByRole("button", { name: "Buscar", exact: true }).click()
  await expect(page.locator("[data-search-result]").getByText("Ana Ruiz")).toBeVisible()
  await page.getByRole("button", { name: "Añadir amigo" }).click()
  await expect(page.locator("[data-friend-state=pending]")).toBeVisible()
  expect(sent).toEqual(["u-ana"])

  await page.locator("#friend-search").fill("nobody_here")
  await page.getByRole("button", { name: "Buscar", exact: true }).click()
  await expect(page.locator("[data-search-empty]")).toBeVisible()

  await page.getByRole("button", { name: "Aceptar", exact: true }).click()
  await expect.poll(() => answered).toEqual(["accept"])
  await expect(page.getByText("Solicitudes recibidas")).toHaveCount(0)
  await page.screenshot({ path: info.outputPath("friends.png") })

  const saved: unknown[] = []
  await page.route("**/api/account/privacy", route => {
    if (route.request().method() === "PUT") { saved.push(route.request().postDataJSON()); return route.fulfill({ json: { privacy: saved.at(-1) } }) }
    return route.fulfill({ json: { privacy: { find: "everyone", friendRequests: "everyone", stats: "private", friendlies: "private", leagueMatches: "private", leagues: "private" } } })
  })
  await page.goto("/settings/privacy")
  await expect(page.getByRole("heading", { name: "Privacidad" })).toBeVisible()
  await page.getByRole("radiogroup", { name: "Nivel y estadísticas" }).getByRole("radio", { name: "Mis amigos" }).click()
  await expect.poll(() => saved.length).toBe(1)
  expect(saved[0]).toMatchObject({ stats: "friends", find: "everyone", friendlies: "private" })
  await page.getByRole("radiogroup", { name: "Que te encuentren por @usuario" }).getByRole("radio", { name: "Oculto" }).click()
  await expect.poll(() => saved.length).toBe(2)
  expect(saved[1]).toMatchObject({ find: "hidden", stats: "friends" })
})
