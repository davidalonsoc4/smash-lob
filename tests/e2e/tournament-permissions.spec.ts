import { expect, test, type Page } from "@playwright/test"
import AxeBuilder from "@axe-core/playwright"
import { mockTournamentAccess } from "./fixtures/tournament-access"
import { installTraditionalFixture, traditionalFixtureId } from "./fixtures/traditional-tournament"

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

/** Nine players on two courts: "Jugador 1" plays rounds 1 and 3 and rests the second one. */
function playedTournament(status: "in_progress" | "finished", role: "creator" | "player") {
  const players = Array.from({ length: 9 }, (_, index) => ({ id: `p${index + 1}`, slot: "ABCDEFGHI"[index], name: `Jugador ${index + 1}`, hasAccount: index === 0 }))
  const lineups = [[[1, 2, 3, 4], [5, 6, 7, 8]], [[9, 2, 3, 5], [4, 6, 7, 8]], [[1, 3, 5, 7], [2, 4, 6, 9]]]
  const name = (n: number) => players[n - 1].name
  const matches = lineups.flatMap((courts, round) => courts.map(([a, b, c, d], court) => ({
    id: `m${round}${court}`, round: round + 1, court: court + 1, courtName: `Pista ${court + 1}`,
    teamA: [name(a), name(b)], teamB: [name(c), name(d)], teamAIds: [`p${a}`, `p${b}`], teamBIds: [`p${c}`, `p${d}`],
    scoreA: status === "finished" ? 21 : null, scoreB: status === "finished" ? 15 : null,
  })))
  const rounds = ["10:02", "10:21", "10:40"].map((start, index) => ({ id: `r${index}`, round: index + 1, startsAt: `2027-01-01T${start}:00Z`, endsAt: `2027-01-01T${["10:18", "10:37", "10:56"][index]}:00Z` }))
  return {
    access: role === "player" ? { role, playerId: "p1" } : { role },
    ...(role === "creator" ? { playersCanView: false } : {}),
    serverNow: "2027-01-01T10:07:00Z",
    tournament: { id, name: tournament.name, description: "", startsAt: "2027-01-01T10:00:00Z", startedAt: "2027-01-01T10:00:00Z", status, finishedAt: status === "finished" ? "2027-01-01T11:00:00Z" : null, courtNames: ["Pista 1", "Pista 2"], configuration: { format: "balanced_americana", pairing: "rotating", players: 9, courts: 2, reservationMinutes: 120, rounds: 3, roundMinutes: 16, transitionMinutes: 3, preparationMinutes: 2, breakMinutes: 0, breakEveryRounds: 0 } },
    players, rounds, matches,
  }
}

for (const theme of ["light", "dark"]) {
  test(`a player follows an open tournament without anything to change (${theme})`, async ({ page }, testInfo) => {
    await page.clock.setFixedTime(new Date("2027-01-01T10:07:00Z"))
    await signIn(page, { canCreate: false, tournaments: [{ ...tournament, status: "in_progress", role: "player" }], theme, inLeague: true })
    await page.route(`**/api/tournaments/${id}`, route => route.fulfill({ json: playedTournament("in_progress", "player") }))
    await page.goto("/leagues")
    await page.locator('[data-tour="competitions-tournaments"]').getByText(tournament.name).click()
    const main = page.getByRole("main")
    await expect(page.getByRole("timer")).toHaveText("11:00")
    const current = page.getByRole("region", { name: "Tu partido · Ronda 1" })
    await expect(current).toContainText("Pista 1")
    await expect(current).toContainText("Tu compañero: Jugador 2")
    await expect(current).toContainText("Rivales: Jugador 3 / Jugador 4")
    await expect(page.getByRole("region", { name: "Descansas · Ronda 2" })).toBeVisible()
    await expect(page.getByRole("region", { name: "Tu siguiente partido · Ronda 3" })).toContainText("Tu compañero: Jugador 3")
    await expect(main.getByRole("button", { name: /resultado|Avisos|Iniciar|Finalizar|Generar|Reiniciar|Eliminar/i })).toHaveCount(0)
    const nav = page.getByRole("navigation", { name: "Navegación del torneo" })
    await expect(nav.getByRole("link")).toHaveCount(2)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    expect((await new AxeBuilder({ page }).include("main").analyze()).violations.filter(v => ["serious", "critical"].includes(v.impact ?? ""))).toEqual([])
    await page.screenshot({ path: testInfo.outputPath(`player-home-${theme}.png`), fullPage: true })
    await nav.getByRole("link", { name: "Clasificación" }).click()
    await expect(main.locator('tr[aria-current="true"]')).toContainText("Jugador 1")
    await expect(main.locator('tr[aria-current="true"]')).toHaveCount(1)
    expect((await new AxeBuilder({ page }).include("main").analyze()).violations.filter(v => ["serious", "critical"].includes(v.impact ?? ""))).toEqual([])
    await page.screenshot({ path: testInfo.outputPath(`player-ranking-${theme}.png`), fullPage: true })
    for (const hiddenPath of ["calendar", "players", "settings"]) {
      await page.goto(`/tournaments/${id}/${hiddenPath}`)
      await expect(page).toHaveURL(new RegExp(`/tournaments/${id}$`))
    }
    await page.goto(`/settings?returnTo=%2Ftournaments%2F${id}`)
    await expect(page.locator("#language")).toBeVisible()
    await expect(page.locator("#sounds, #manage-tournament")).toHaveCount(0)
    await expect(main.getByRole("heading", { name: "Invitaciones" })).toHaveCount(0)
  })
}

test("twelve players fit in the ranking of a phone without scrolling", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 412, height: 805 })
  await signIn(page, { canCreate: true, tournaments: [{ ...tournament, role: "creator" }] })
  const base = playedTournament("in_progress", "creator")
  const players = Array.from({ length: 12 }, (_, index) => ({ id: `p${index + 1}`, slot: "ABCDEFGHIJKL"[index], name: `Jugador ${index + 1}`, hasAccount: false }))
  await page.route(`**/api/tournaments/${id}`, route => route.fulfill({ json: { ...base, players, tournament: { ...base.tournament, configuration: { ...base.tournament.configuration, players: 12 } } } }))
  await page.goto(`/tournaments/${id}/standings`)
  const main = page.getByRole("main")
  await expect(main.locator("tbody tr")).toHaveCount(12)
  const header = main.locator("header.app-page-header")
  await expect(header.getByRole("heading", { level: 1, name: "Clasificación provisional" })).toBeVisible()
  await expect(header).toContainText(tournament.name)
  await expect(header).toContainText("Resultados registrados · 0/6")
  await expect(page.getByRole("link", { name: /Competiciones/ })).toBeVisible()
  const navTop = (await page.getByRole("navigation", { name: "Navegación del torneo" }).boundingBox())!.y
  const legend = (await main.getByText("Ya descansado").boundingBox())!
  expect(legend.y + legend.height).toBeLessThanOrEqual(navTop)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.screenshot({ path: testInfo.outputPath("ranking-twelve.png") })
  for (const [path, title] of [["calendar", "Rondas y partidos"], ["players", "Jugador"]]) {
    await page.goto(`/tournaments/${id}/${path}`)
    await expect(header.getByRole("heading", { level: 1, name: title, exact: true })).toBeVisible()
    await expect(header).toContainText(tournament.name)
  }
  await page.goto(`/tournaments/${id}`)
  await expect(header.getByRole("heading", { level: 1, name: tournament.name })).toBeVisible()
})

test("a player sees its final position once the tournament ends", async ({ page }) => {
  await signIn(page, { canCreate: false, tournaments: [{ ...tournament, status: "finished", role: "player" }], inLeague: true })
  await page.route(`**/api/tournaments/${id}`, route => route.fulfill({ json: playedTournament("finished", "player") }))
  await page.goto(`/tournaments/${id}`)
  await expect(page.getByText("Torneo finalizado")).toBeVisible()
  await expect(page.getByText(/Tu posición: \d+\.º/)).toBeVisible()
  await expect(page.getByRole("button", { name: /Eliminar|Reiniciar/ })).toHaveCount(0)
})

test("the creator opens a tournament to its players from its settings", async ({ page }, testInfo) => {
  await signIn(page, { canCreate: true, tournaments: [{ ...tournament, role: "creator" }] })
  await page.route(`**/api/tournaments/${id}`, route => route.fulfill({ json: playedTournament("in_progress", "creator") }))
  const changes: unknown[] = []
  await page.route(`**/api/tournaments/${id}/visibility`, route => { changes.push(route.request().postDataJSON()); return route.fulfill({ json: { ok: true } }) })
  await page.goto(`/tournaments/${id}/settings`)
  const toggle = page.getByRole("switch", { name: "Los jugadores pueden verlo" })
  await expect(toggle).toHaveAttribute("aria-checked", "false")
  await expect(page.getByText("Apagado: solo lo ven quien lo ha creado y sus admins.")).toBeVisible()
  await toggle.click()
  await expect(toggle).toHaveAttribute("aria-checked", "true")
  await expect(page.getByText("Encendido: sus jugadores ya lo tienen en Mis torneos.")).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath("player-view-switch.png"), fullPage: true })
  await toggle.click()
  await expect(toggle).toHaveAttribute("aria-checked", "false")
  expect(changes).toEqual([{ playersCanView: true }, { playersCanView: false }])
})

test("a player follows a traditional tournament from its own matches", async ({ page }, testInfo) => {
  const fixture = await installTraditionalFixture(page, "groups", "light", "player")
  fixture.prepareSchedule()
  fixture.begin()
  await page.goto(`/tournaments/${traditionalFixtureId}`)
  await expect(page.getByRole("heading", { name: "Mi partido" })).toBeVisible()
  await expect(page.getByRole("heading", { name: "Tu siguiente partido" })).toBeVisible()
  await expect(page.locator("[data-traditional-match]").first()).toContainText("Tradicional 1")
  await expect(page.getByRole("button", { name: /resultado|Iniciar|Finalizar|sortear/i })).toHaveCount(0)
  await expect(page.getByRole("navigation", { name: "Navegación del torneo" }).getByRole("link")).toHaveCount(2)
  await page.screenshot({ path: testInfo.outputPath("player-traditional.png"), fullPage: true })
  await page.getByRole("link", { name: "Ver clasificación" }).click()
  await expect(page.locator('tr[aria-current="true"]')).toContainText("Tradicional 1")
  const header = page.locator("main header.app-page-header")
  await expect(header.getByRole("heading", { level: 1, name: "Clasificación", exact: true })).toBeVisible()
  await expect(header.getByRole("button", { name: "Actualizar", exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.screenshot({ path: testInfo.outputPath("traditional-ranking.png"), fullPage: true })
})
