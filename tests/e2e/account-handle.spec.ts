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

test("an account without @username is asked for one before using the app, with a proposal from its name", async ({ page }, info) => {
  const state: { handle: string | null; handleChangedAt: string | null } = { handle: null, handleChangedAt: null }
  await mockApp(page, state)
  const taken = new Set(["taken_one"])
  await page.route("**/api/account/handle**", async route => {
    const request = route.request()
    if (request.method() === "PUT") {
      const { handle } = request.postDataJSON() as { handle: string }
      state.handle = handle
      return route.fulfill({ json: { handle, handleChangedAt: null } })
    }
    const handle = new URL(request.url()).searchParams.get("handle") ?? ""
    return route.fulfill({ json: taken.has(handle) ? { available: false, reason: "taken" } : { available: true } })
  })
  await page.goto("/league/home")
  await expect(page.getByRole("heading", { name: "Elige tu @usuario" })).toBeVisible()
  const input = page.locator("[data-handle-input]")
  await expect(input).toHaveValue("joseluis_munoz")
  await expect(page.getByRole("status").filter({ hasText: "Disponible" })).toBeVisible()
  await page.screenshot({ path: info.outputPath("handle-gate.png") })
  // A taken name cannot be saved.
  await input.fill("Taken_One")
  await expect(page.getByText("Ya está en uso")).toBeVisible()
  await expect(page.getByRole("button", { name: "Guardar @usuario" })).toBeDisabled()
  await input.fill("a")
  await expect(page.getByText("De 3 a 20 caracteres", { exact: false }).first()).toBeVisible()
  await expect(page.getByRole("button", { name: "Guardar @usuario" })).toBeDisabled()
  await input.fill("@Jose_Luis")
  await expect(page.getByText("Disponible")).toBeVisible()
  await page.getByRole("button", { name: "Guardar @usuario" }).click()
  await expect(page.getByRole("heading", { name: "Elige tu @usuario" })).toHaveCount(0)
  expect(state.handle).toBe("jose_luis")
})

test("an account that already has one is not asked, and sees it in its settings", async ({ page }) => {
  await mockApp(page, { handle: "jose_luis", handleChangedAt: "2026-12-01T00:00:00Z" })
  await page.goto("/settings/profile")
  await expect(page.locator("[data-handle-current]")).toHaveText("@jose_luis")
  await expect(page.getByRole("heading", { name: "Elige tu @usuario" })).toHaveCount(0)
  // Fixed once chosen: no change offered, only copying it.
  await expect(page.getByText("No se puede cambiar.", { exact: false })).toBeVisible()
  await expect(page.getByRole("button", { name: "Cambiar", exact: true })).toHaveCount(0)
})
