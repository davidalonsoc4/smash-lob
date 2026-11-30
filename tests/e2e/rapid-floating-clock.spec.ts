import { expect, test, type Page } from "@playwright/test"
import AxeBuilder from "@axe-core/playwright"
import { mockTournamentAccess } from "./fixtures/tournament-access"
import { buildRapidFixtures, buildRapidRounds } from "@/lib/rapidTournament"
import { getEffectiveRapidRounds } from "@/lib/rapidTournamentTiming"

const id = "47b0b645-4790-491f-8f15-b1fe8bf8be13"
const startedAt = "2026-10-16T12:00:00Z"

function makeTournament() {
  const players = Array.from({ length: 12 }, (_, index) => ({ id: `player-${index + 1}`, slot: String.fromCharCode(65 + index), name: `Jugador ${index + 1}` }))
  const player = (slot: string) => players[slot.charCodeAt(0) - 65]
  const matches = buildRapidFixtures().map((fixture, index) => ({
    id: `match-${index + 1}`, round: fixture.round, court: fixture.court, courtName: `Pista ${fixture.court}`,
    teamA: fixture.teamA.map((slot) => player(slot).name), teamB: fixture.teamB.map((slot) => player(slot).name),
    teamAIds: fixture.teamA.map((slot) => player(slot).id), teamBIds: fixture.teamB.map((slot) => player(slot).id), scoreA: null, scoreB: null,
  }))
  return {
    access: { role: "creator" },
    tournament: { id, name: "Americana de prueba", description: "", startsAt: startedAt, startedAt, courtNames: ["Pista 1", "Pista 2"], status: "in_progress", createdByUserId: "creator", finishedAt: null, configuration: { players: 12, courts: 2, reservationMinutes: 120, rounds: 6, roundMinutes: 16, transitionMinutes: 3, preparationMinutes: 2 } },
    players, matches, rounds: getEffectiveRapidRounds(buildRapidRounds(startedAt).map((round) => ({ ...round, id: `round-${round.round}` })), startedAt),
  }
}

async function prepare(page: Page, theme: string) {
  await mockTournamentAccess(page, true, { leagueId: "league-qa", email: "qa-tournament@example.test" })
  await page.route("**/api/auth/session", (route) => route.fulfill({ json: { user: { name: "QA Torneos", email: "qa-tournament@example.test", image: null }, expires: "2099-01-01T00:00:00Z" } }))
  await page.route("**/api/account/profile", (route) => route.fulfill({ json: { profile: { firstName: "QA", lastName: "Torneos", displayName: "QA Torneos", profileCompletedAt: "2026-08-03T00:00:00Z", availabilityCompletedAt: "2026-08-03T00:00:00Z", standardAvailabilityTimezone: "Europe/Madrid", standardAvailabilityWeeklySlots: {}, preferredSide: "reves", dominantHand: "right", isComplete: true, isSuperuser: false } } }))
  await page.route("**/api/onboarding/progress", (route) => route.fulfill({ json: { items: [], ok: true } }))
  await page.route("**/api/personal-matches?**", (route) => route.fulfill({ json: { items: [], upcoming: [], hasMore: false, nextOffset: null } }))
  await page.addInitScript((mode) => {
    localStorage.setItem("smash-lob-theme-mode", mode); localStorage.setItem("smash-lob-visual-style", "competition")
    localStorage.setItem("smash-lob:competition-launch-popup-v2:qa-tournament@example.test", "dismissed")
    localStorage.setItem("smash-lob-user-league-memberships", JSON.stringify([{ userId: "qa-tournament@example.test", leagueId: "league-smash-lob", playerId: "davo", role: "admin" }]))
  }, theme)
}

async function stubSound(page: Page) {
  await page.addInitScript(() => {
    const probe = { speech: [] as string[], starts: [] as number[], stops: 0 }
    Object.assign(window, { rapidTest: probe })
    class AudioStub {
      state = "suspended"; currentTime = 0; destination = {}
      async resume() { this.state = "running" }
      async suspend() { this.state = "suspended" }
      createOscillator() { return { frequency: { value: 0 }, connect() {}, disconnect() {}, start() {}, stop() {}, onended: null } }
      createGain() { return { gain: { setValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {}, disconnect() {} } }
      async decodeAudioData() { return {} }
      createBufferSource() { return { connect() {}, disconnect() {}, start(at: number) { probe.starts.push(at) }, stop() { probe.stops++ }, buffer: null, onended: null } }
    }
    Object.defineProperty(window, "AudioContext", { value: AudioStub, configurable: true })
    Object.defineProperty(window, "SpeechSynthesisUtterance", { value: class { text: string; constructor(text: string) { this.text = text } }, configurable: true })
    Object.defineProperty(window, "speechSynthesis", { value: { cancel() {}, getVoices: () => [], addEventListener() {}, removeEventListener() {}, speak(utterance: SpeechSynthesisUtterance) { probe.speech.push(utterance.text); setTimeout(() => utterance.onend?.call(utterance, new Event("end") as SpeechSynthesisEvent), 100) } }, configurable: true })
  })
}

for (const theme of ["light", "dark"] as const) {
  test(`the tournament clock and its alerts follow the organiser (${theme})`, async ({ page }, testInfo) => {
    if (testInfo.project.name === "mobile-chromium") await page.setViewportSize({ width: 393, height: 852 })
    await page.clock.setFixedTime(new Date("2026-10-16T12:01:00Z"))
    await prepare(page, theme)
    await page.route("**/audio/tournament/voices/**", (route) => route.abort())
    await stubSound(page)
    await page.route("**/api/tournaments", (route) => route.fulfill({ json: { tournaments: [{ id, name: "Americana de prueba", startsAt: startedAt, status: "in_progress" }] } }))
    await page.route(`**/api/tournaments/${id}`, (route) => route.fulfill({ json: makeTournament() }))
    const speech = () => page.evaluate(() => (window as unknown as { rapidTest: { speech: string[] } }).rapidTest.speech)
    const floating = page.getByRole("region", { name: "Reloj del torneo" })

    await page.goto(`/tournaments/${id}`)
    await expect(page.getByRole("timer")).toHaveText("01:00")
    await expect(floating).toHaveCount(0)
    await page.getByRole("button", { name: /^Avisos y pantalla/ }).click()
    await page.getByRole("button", { name: "Activar avisos", exact: true }).click()
    await page.getByRole("dialog", { name: "Avisos y pantalla", exact: true }).getByRole("button", { name: "Cerrar", exact: true }).click()

    // Leaving the app books what is still to come, so it does not depend on page timers.
    const outOfSight = (hidden: boolean) => page.evaluate((value) => { Object.defineProperty(document, "hidden", { value, configurable: true }); document.dispatchEvent(new Event("visibilitychange")) }, hidden)
    const starts = () => page.evaluate(() => (window as unknown as { rapidTest: { starts: number[] } }).rapidTest.starts)
    await outOfSight(true)
    // The first round starts a minute from now.
    await expect.poll(async () => (await starts()).some((at) => at >= 59 && at < 62)).toBe(true)
    await outOfSight(false)

    await page.getByRole("link", { name: "Competiciones" }).first().click()
    await expect(page).toHaveURL(/\/leagues$/)
    await expect(floating).toContainText("Preparación")
    await expect(floating).toContainText("01:00")
    // The welcome tour of a new account covers the whole screen.
    await page.getByRole("button", { name: "Omitir", exact: true }).click()
    await page.clock.setFixedTime(new Date("2026-10-16T12:02:00Z"))
    await expect(floating).toContainText("Ronda 1")
    await expect(floating).toContainText("16:00")
    await expect.poll(speech).toContain("Comienza la ronda 1")
    await page.screenshot({ path: testInfo.outputPath(`floating-clock-${theme}.png`), scale: "css" })
    const accessibility = await new AxeBuilder({ page }).include("[data-floating-clock]").analyze()
    expect(accessibility.violations.filter((item) => item.impact === "serious" || item.impact === "critical")).toEqual([])

    // Dragging moves it without opening the tournament.
    const handle = floating.getByRole("button", { name: /^Volver al torneo/ })
    const before = (await floating.boundingBox())!, grip = (await handle.boundingBox())!
    await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2)
    await page.mouse.down()
    await page.mouse.move(330, 200, { steps: 8 })
    await page.mouse.up()
    const after = (await floating.boundingBox())!
    expect(after.y).toBeLessThan(before.y - 150)
    expect(after.x + after.width).toBeLessThanOrEqual(page.viewportSize()!.width)
    await expect(page).toHaveURL(/\/leagues$/)

    await floating.getByRole("button", { name: "Silenciar avisos", exact: true }).click()
    await expect(floating.getByRole("button", { name: "Activar avisos", exact: true })).toBeVisible()
    await floating.getByRole("button", { name: "Activar avisos", exact: true }).click()
    await expect.poll(speech).toContain("Avisos sonoros activados")

    // A reopened app picks the running tournament up again.
    await page.reload()
    await expect(floating).toContainText("16:00")
    await floating.getByRole("button", { name: /^Volver al torneo/ }).click()
    await expect(page).toHaveURL(new RegExp(`/tournaments/${id}$`))
    await expect(page.getByRole("timer")).toHaveText("16:00")
    await expect(floating).toHaveCount(0)
    await page.getByRole("link", { name: "Rondas", exact: true }).click()
    await expect(floating).toContainText("16:00")

    await floating.getByRole("button", { name: "Cerrar reloj", exact: true }).click()
    await expect(floating).toHaveCount(0)
    await page.goto("/leagues")
    await expect(page.getByRole("heading").first()).toBeVisible()
    await page.waitForLoadState("networkidle")
    await expect(floating).toHaveCount(0)
  })
}

test("deleting a running tournament calls off its clock and alerts", async ({ page }, testInfo) => {
  if (testInfo.project.name === "mobile-chromium") await page.setViewportSize({ width: 393, height: 852 })
  await page.clock.setFixedTime(new Date("2026-10-16T12:05:00Z"))
  await prepare(page, "dark")
  let deleted = false
  await page.route("**/api/tournaments", (route) => route.fulfill({ json: { tournaments: [] } }))
  await page.route(`**/api/tournaments/${id}`, (route) => {
    if (route.request().method() === "DELETE") { deleted = true; return route.fulfill({ json: { ok: true } }) }
    return deleted ? route.fulfill({ status: 404, json: { error: "tournament_not_found" } }) : route.fulfill({ json: makeTournament() })
  })
  const floating = page.getByRole("region", { name: "Reloj del torneo" })
  await page.goto(`/tournaments/${id}`)
  await expect(page.getByRole("timer")).toBeVisible()
  await page.getByRole("link", { name: "Ajustes", exact: true }).click()
  await page.locator("#manage-tournament").click()
  await expect(page.getByText("El torneo está en curso.", { exact: false })).toBeVisible()
  await expect(floating).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath("delete-running.png"), scale: "css", fullPage: true })
  const remove = page.getByRole("button", { name: "Eliminar torneo", exact: true })
  page.once("dialog", (dialog) => dialog.dismiss())
  await remove.click()
  expect(deleted).toBe(false)
  page.once("dialog", (dialog) => { expect(dialog.message()).toContain("El torneo está en curso"); return dialog.accept() })
  await remove.click()
  await expect(page).toHaveURL(/\/leagues$/)
  await expect(floating).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem("smash-lob:rapid-follow:v1"))).toBeNull()
})

test("a phone left outside the app calls off its alerts once the tournament is deleted", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-10-16T12:01:00Z"))
  await prepare(page, "dark")
  await stubSound(page)
  await page.route("**/audio/tournament/voices/**", (route) => route.abort())
  let deleted = false
  await page.route("**/api/tournaments", (route) => route.fulfill({ json: { tournaments: [] } }))
  await page.route(`**/api/tournaments/${id}`, (route) => deleted ? route.fulfill({ status: 404, json: { error: "tournament_not_found" } }) : route.fulfill({ json: makeTournament() }))
  await page.goto(`/tournaments/${id}`)
  await page.getByRole("button", { name: /^Avisos y pantalla/ }).click()
  await page.getByRole("button", { name: "Activar avisos", exact: true }).click()
  await page.getByRole("dialog", { name: "Avisos y pantalla", exact: true }).getByRole("button", { name: "Cerrar", exact: true }).click()
  const probe = () => page.evaluate(() => (window as unknown as { rapidTest: { starts: number[]; stops: number } }).rapidTest)
  const leave = () => page.evaluate(() => { Object.defineProperty(document, "hidden", { value: true, configurable: true }); document.dispatchEvent(new Event("visibilitychange")) })
  await leave()
  await expect.poll(async () => (await probe()).starts.length).toBeGreaterThan(0)
  const before = (await probe()).stops
  // Deleted from another phone: the next read, still out of sight, finds it gone.
  deleted = true
  await leave()
  await expect.poll(() => page.evaluate(() => localStorage.getItem("smash-lob:rapid-follow:v1"))).toBeNull()
  expect((await probe()).stops).toBeGreaterThan(before)
})

test("the clock of a running tournament can fill the screen", async ({ page }, testInfo) => {
  if (testInfo.project.name === "mobile-chromium") await page.setViewportSize({ width: 393, height: 852 })
  await page.clock.setFixedTime(new Date("2026-10-16T12:05:00Z"))
  await prepare(page, "dark")
  await page.route("**/api/tournaments", (route) => route.fulfill({ json: { tournaments: [] } }))
  await page.route(`**/api/tournaments/${id}`, (route) => route.fulfill({ json: makeTournament() }))
  await page.goto(`/tournaments/${id}`)
  const full = page.getByRole("button", { name: "Pantalla completa", exact: true })
  await expect(full).toBeVisible()
  const video = page.locator("video[data-floating-video]")
  const read = () => video.evaluate((element: HTMLVideoElement) => ({ muted: element.muted, sound: (element.srcObject as MediaStream).getAudioTracks().length, full: document.fullscreenElement === element }))
  await expect(video).toHaveCount(1)
  expect(await read()).toEqual({ muted: true, sound: 0, full: false })
  await page.screenshot({ path: testInfo.outputPath("clock-buttons.png"), scale: "css", fullPage: true })
  const accessibility = await new AxeBuilder({ page }).analyze()
  expect(accessibility.violations.filter((item) => item.impact === "serious" || item.impact === "critical")).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
  await full.click()
  await expect.poll(read).toEqual({ muted: false, sound: 1, full: true })
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.videoWidth)).toBe(640)
  await video.screenshot({ path: testInfo.outputPath("clock-fullscreen.png") })
  // A system pause does not freeze it.
  await video.evaluate((element: HTMLVideoElement) => element.pause())
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.paused)).toBe(false)
  // Once closed it goes back to being silent.
  await page.evaluate(() => document.exitFullscreen())
  await expect.poll(read).toEqual({ muted: true, sound: 0, full: false })
})

test("the background test screen prepares its audio and keeps a report", async ({ page }, testInfo) => {
  if (testInfo.project.name === "mobile-chromium") await page.setViewportSize({ width: 393, height: 852 })
  await prepare(page, "dark")
  await page.route("**/api/tournaments", (route) => route.fulfill({ json: { tournaments: [] } }))
  await page.goto("/experimental/timer-lab")
  const start = page.getByRole("button", { name: "Empezar prueba B" })
  await expect(start).toBeEnabled({ timeout: 20_000 })
  await start.click()
  await expect(page.getByRole("status").filter({ hasText: "Prueba B en marcha." })).toBeVisible()
  const report = page.getByRole("textbox", { name: "Informe de la prueba" })
  await expect(report).toHaveValue(/Navegador: /)
  await expect(report).toHaveValue(/Empieza la prueba B/)
  await expect(page.getByRole("timer")).not.toHaveText("03:00")
  await page.getByRole("button", { name: "Parar" }).click()
  await page.getByRole("button", { name: "Empezar prueba A" }).click()
  await expect(report).toHaveValue(/Empieza la prueba A/)
  await page.getByRole("button", { name: "Empezar prueba C" }).click()
  await expect(report).toHaveValue(/Empieza la prueba C/)
  expect(await page.locator("video").evaluate((element: HTMLVideoElement) => ({ muted: element.muted, sound: (element.srcObject as MediaStream).getAudioTracks().length }))).toEqual({ muted: false, sound: 1 })
  await page.getByRole("button", { name: "Prueba A larga (12 min)" }).click()
  await expect(report).toHaveValue(/Empieza la prueba A larga/)
  await expect(page.getByRole("timer")).toHaveText(/^1[12]:/)
  expect(await page.locator("video").evaluate((element: HTMLVideoElement) => element.muted)).toBe(true)
  await page.screenshot({ path: testInfo.outputPath("timer-lab.png"), scale: "css", fullPage: true })
  const accessibility = await new AxeBuilder({ page }).analyze()
  expect(accessibility.violations.filter((item) => item.impact === "serious" || item.impact === "critical")).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
})
