import { expect, test, type Page } from "@playwright/test"
import { mockTournamentAccess } from "./fixtures/tournament-access"

const id = "47b0b645-4790-491f-8f15-b1fe8bf8be13"
const tournament = { id, name: "Torneo de permisos", startsAt: "2027-01-01T09:00:00Z", status: "draft" }

async function signIn(page: Page, { canCreate, tournaments, theme = "light", inLeague = false }: { canCreate: boolean; tournaments: unknown[]; theme?: string; inLeague?: boolean }) {
  await page.addInitScript(mode => {
    localStorage.setItem("smash-lob-theme-mode", mode)
    localStorage.setItem("smash-lob-visual-style", mode === "dark" ? "competition" : "classic")
    localStorage.setItem("smash-lob:competition-launch-popup-v2:permissions@example.test", "dismissed")
    localStorage.setItem("smash-lob-guided-onboarding-v1", JSON.stringify(Object.fromEntries([["app-introduction", 1], ["competitions", 1], ["settings", 99]].map(([tourKey, tourVersion]) => [tourKey, { tourKey, tourVersion, status: "completed", completedAt: "2026-08-06T00:00:00Z", skippedAt: null }]))))
  }, theme)
  await page.route("**/api/auth/session", route => route.fulfill({ json: { user: { name: "QA Permisos", email: "permissions@example.test", image: null }, expires: "2099-01-01T00:00:00Z" } }))
  await page.route("**/api/account/profile", route => route.fulfill({ json: { profile: { firstName: "QA", lastName: "Permisos", displayName: "QA Permisos", profileCompletedAt: "2026-08-03T00:00:00Z", availabilityCompletedAt: "2026-08-03T00:00:00Z", standardAvailabilityTimezone: "Europe/Madrid", standardAvailabilityWeeklySlots: {}, isComplete: true } } }))
  await page.route("**/api/onboarding/progress", route => route.fulfill({ json: { items: [], ok: true } }))
  await page.route("**/api/personal-matches?**", route => route.fulfill({ json: { items: [], upcoming: [], hasMore: false, nextOffset: null } }))
  await page.route("**/api/tournaments", route => route.fulfill({ json: { tournaments } }))
  await mockTournamentAccess(page, canCreate, inLeague ? { leagueId: "league-qa", email: "permissions@example.test" } : null)
}

test("accounts without a tournament permission never see tournaments", async ({ page }) => {
  await signIn(page, { canCreate: false, tournaments: [], inLeague: true })
  await page.goto("/leagues")
  await expect(page.getByRole("heading", { name: "Mis Competiciones" })).toBeVisible()
  await expect(page.locator('[data-tour="competitions-tournaments"]')).toHaveCount(0)
  for (const path of ["/tournaments", "/tournaments/new"]) {
    await page.goto(path)
    await expect(page).toHaveURL(/\/leagues$/)
  }
  await page.goto("/settings?returnTo=%2Fleagues")
  await expect(page.locator("#join-league")).toBeVisible()
  await expect(page.locator("#sounds, #create-tournament")).toHaveCount(0)
  await expect(page.getByRole("main")).not.toContainText(/torneo/i)
})

test("a tournament admin without creation permission sees its tournaments but cannot create", async ({ page }) => {
  await signIn(page, { canCreate: false, tournaments: [{ ...tournament, role: "admin" }] })
  await page.goto("/leagues")
  const section = page.locator('[data-tour="competitions-tournaments"]')
  await expect(section.getByText(tournament.name)).toBeVisible()
  await expect(page.locator('a[href="/tournaments/new"]')).toHaveCount(0)
  await page.goto("/tournaments/new")
  await expect(page).toHaveURL(/\/leagues$/)
})

for (const theme of ["light", "dark"]) {
  test(`the creator grants and removes the tournament admin role (${theme})`, async ({ page }, testInfo) => {
    await signIn(page, { canCreate: true, tournaments: [{ ...tournament, role: "creator" }], theme })
    const member = (n: number, extra: Record<string, unknown>) => ({ playerId: `player-${n}`, name: `Jugador ${n}`, accountName: `Cuenta ${n}`, accountEmail: `cuenta${n}@example.test`, avatarUrl: null, role: "player", inherited: false, isSelf: false, ...extra })
    const items = [
      member(1, { role: "creator", isSelf: true }),
      member(2, {}),
      member(3, { role: "admin", inherited: true }),
      member(4, { role: null, accountName: null, accountEmail: null }),
    ]
    await page.route(`**/api/tournaments/${id}`, route => route.fulfill({ json: { access: { role: "creator" }, canDuplicate: true, tournament: { ...tournament, createdByUserId: "creator", startedAt: null, finishedAt: null, courtNames: ["Pista 1"], configuration: {} }, players: [], rounds: [], matches: [] } }))
    await page.route(`**/api/tournaments/${id}/members`, route => route.fulfill({ json: { items } }))
    const changes: unknown[] = []
    await page.route(`**/api/tournaments/${id}/members/*`, route => {
      const body = route.request().postDataJSON() as { role: string }
      changes.push([new URL(route.request().url()).pathname.split("/").pop(), body.role])
      items[1].role = body.role
      return route.fulfill({ json: { ok: true } })
    })
    await page.goto(`/tournaments/${id}/settings`)
    await page.getByRole("link", { name: "Gestionar accesos" }).click()
    await expect(page.getByRole("heading", { name: "Personas y accesos" })).toBeVisible()
    await expect(page.getByText("Cuenta 2 · cuenta2@example.test")).toBeVisible()
    await expect(page.getByText("Es admin de la liga de origen. Se cambia desde la liga.")).toBeVisible()
    await expect(page.getByText("Este jugador todavía no tiene cuenta vinculada.")).toBeVisible()
    await expect(page.getByRole("button", { name: /admin/ })).toHaveCount(1)
    await page.getByRole("button", { name: "Convertir en admin" }).click()
    await expect(page.getByRole("button", { name: "Quitar admin" })).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath(`people-${theme}.png`), fullPage: true })
    await page.getByRole("button", { name: "Quitar admin" }).click()
    await expect(page.getByRole("button", { name: "Convertir en admin" })).toBeVisible()
    expect(changes).toEqual([["player-2", "admin"], ["player-2", "player"]])
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })
}
