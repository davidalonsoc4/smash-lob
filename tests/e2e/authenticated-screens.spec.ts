import { openSeasonAdvanced, confirmSeasonCreation } from "./helpers/seasonCreation"
import AxeBuilder from "@axe-core/playwright"
import { expect, test } from "@playwright/test"
import jsQR from "jsqr"
import sharp from "sharp"
import type { SeasonSnapshot } from "@/context/SeasonSettingsProvider"
import { seasonRoundSettings, playerProfiles, allMatches as fixtureMatches, seasons as fixtureSeasons, leagues as fixtureLeagues } from "@/data/fakeData"

const screens = [
  { name: "home", path: "/league/home" },
  { name: "matches", path: "/matches" },
  { name: "ranking", path: "/ranking" },
  { name: "statistics", path: "/statistics" },
  { name: "settings", path: "/settings" },
  { name: "invitation", path: "/invite" },
  { name: "season-admin", path: "/admin/season" },
  { name: "season-summary", path: "/statistics/season" },
] as const

for (const theme of ["light", "dark"]) {
  test(`match workflow prioritizes scheduling, pending results and corrections (${theme})`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 360, height: 800 })
    await page.route("**/api/locations", route => route.fulfill({ json: { locations: [{ id: "qa-derio", name: "Padel Derio", town: "Derio" }] } }))
    await page.addInitScript(({ theme, matches }) => {
      localStorage.setItem("smash-lob-theme-mode", theme)
      localStorage.setItem("smash-lob-visual-style", "competition")
      localStorage.setItem("smash-lob-matches", JSON.stringify(matches))
      const guides = JSON.parse(localStorage.getItem("smash-lob-guided-onboarding-v1") ?? "{}")
      guides.match = { tourKey: "match", tourVersion: 1, status: "completed", completedAt: "2026-08-06T00:00:00.000Z", skippedAt: null }
      localStorage.setItem("smash-lob-guided-onboarding-v1", JSON.stringify(guides))
    }, { theme, matches: fixtureMatches.map(match => match.id === "season-2-round-5-match-2" ? { ...match, scheduledAt: "2026-08-09T12:00:00Z", location: "Club QA" } : match.id === "season-2-round-5-match-1" ? { ...match, location: JSON.stringify({ id: "qa-derio", name: "Padel Derio", town: "Derio" }), courtBooking: { isReserved: true, reservations: [{ playerId: "davo", amount: 40 }], ballPurchases: [], transfers: [{ id: "fixture-transfer", fromPlayerId: "bea", toPlayerId: "davo", amount: 10, isPaid: false, paidAt: null }], updatedAt: null } } : match) })

    await page.goto("/match/season-2-round-4-match-1")
    await expect(page.getByText("Programación manual", { exact: true })).toHaveCount(0)
    await page.screenshot({ path: testInfo.outputPath(`match-unscheduled-${theme}.png`), fullPage: true, scale: "css" })
    await page.getByRole("button", { name: "Programar partido", exact: true }).click()
    await expect(page.locator("[data-schedule-sheet]").getByRole("button", { name: "Guardar programación", exact: true })).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath(`match-schedule-sheet-${theme}.png`), fullPage: true, scale: "css" })
    await page.getByRole("button", { name: "Cerrar", exact: true }).click()

    await page.goto("/match/season-2-round-5-match-1")
    await expect(page.locator(".app-schedule-card > button")).toHaveCount(0)
    await expect(page.locator(".app-schedule-card").getByRole("button", { name: "Editar", exact: true })).toHaveCount(0)
    await expect(page.locator(".app-schedule-card").getByText("Derio · Padel Derio", { exact: true })).toBeVisible()
    const directionsButton = page.locator(".app-schedule-card").getByRole("button", { name: "Cómo llegar", exact: true })
    const directionsBox = await directionsButton.boundingBox()
    const calendarBox = await page.locator(".app-schedule-card").getByRole("button", { name: "Calendario", exact: true }).boundingBox()
    expect(Math.abs(directionsBox!.width - calendarBox!.width)).toBeLessThanOrEqual(1)
    expect(Math.abs(directionsBox!.height - calendarBox!.height)).toBeLessThanOrEqual(1)
    await expect(directionsButton).toHaveClass(/app-action-primary/)
    await expect(page.locator(".app-schedule-card").getByRole("button", { name: "Calendario", exact: true })).toHaveClass(/app-action-primary/)
    await page.getByRole("button", { name: "Más acciones del partido", exact: true }).click()
    await page.getByRole("button", { name: "Gestionar programación", exact: true }).click()
    const scheduleSheet = page.locator("[data-schedule-sheet]")
    await expect(scheduleSheet.getByText("Derio · Padel Derio", { exact: true })).toBeVisible()
    await expect(scheduleSheet.getByRole("button", { name: "Aplazar fuera de fecha", exact: true })).toBeVisible()
    await expect(scheduleSheet.getByRole("button", { name: "Quitar programación", exact: true })).toBeVisible()
    await scheduleSheet.getByRole("button", { name: "Editar", exact: true }).click()
    const saveSchedule = scheduleSheet.getByRole("button", { name: "Guardar cambios", exact: true })
    const cancelSchedule = scheduleSheet.getByRole("button", { name: "Cancelar", exact: true })
    await expect(saveSchedule).toHaveClass(/app-action-primary/)
    await expect(cancelSchedule).toHaveClass(/app-action-secondary/)
    expect(await saveSchedule.evaluate(el => getComputedStyle(el).backgroundColor)).not.toBe(await cancelSchedule.evaluate(el => getComputedStyle(el).backgroundColor))
    await page.screenshot({ path: testInfo.outputPath(`match-action-hierarchy-${theme}.png`), fullPage: true, scale: "css" })
    await cancelSchedule.click()
    await expect(scheduleSheet.getByRole("button", { name: "Editar", exact: true })).toBeVisible()
    await scheduleSheet.getByRole("button", { name: "Cerrar", exact: true }).click()
    await expect(scheduleSheet).toHaveCount(0)
    await directionsButton.click()
    const directionsDialog = page.getByRole("dialog", { name: "Cómo llegar" })
    await expect(directionsDialog).toBeVisible()
    await expect(directionsDialog.getByRole("link", { name: "Google Maps", exact: true })).toBeVisible()
    await expect(directionsDialog.getByRole("link", { name: "Apple Maps", exact: true })).toBeVisible()
    await expect(directionsDialog.getByRole("link", { name: "Waze", exact: true })).toBeVisible()
    await page.getByRole("button", { name: "Cancelar" }).click()
    await page.screenshot({ path: testInfo.outputPath(`match-schedule-expanded-${theme}.png`), fullPage: true, scale: "css" })
    await page.getByRole("button", { name: "Más acciones del partido", exact: true }).click()
    await page.getByRole("button", { name: /^Pista y pagos/ }).click()
    const courtSheet = page.getByRole("dialog", { name: "Pista y pagos", exact: true })
    await expect(courtSheet).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath(`match-payments-${theme}.png`), fullPage: true, scale: "css" })
    await courtSheet.getByRole("button", { name: /Cerrar/ }).first().click()
    await expect(courtSheet).toHaveCount(0)
    const result = page.locator("[data-result-sheet]")
    await expect(result).toHaveCount(0)
    await page.getByRole("button", { name: "Registrar resultado", exact: true }).click()
    await expect(result.getByText("Davo", { exact: true })).toBeVisible()
    await expect(result.getByRole("textbox")).toHaveCount(6)
    await expect(result.getByText("Resultado", { exact: true })).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath(`match-early-result-${theme}.png`), fullPage: true, scale: "css" })

    await page.goto("/match/season-2-round-5-match-2")
    await expect(result).toHaveCount(0)
    const resultBox = await page.getByRole("button", { name: "Registrar resultado", exact: true }).boundingBox()
    const scheduleBox = await page.getByText("Programación", { exact: true }).boundingBox()
    expect(resultBox!.y).toBeLessThan(scheduleBox!.y)
    await page.screenshot({ path: testInfo.outputPath(`match-result-pending-${theme}.png`), fullPage: true, scale: "css" })
    const accessibility = await new AxeBuilder({ page }).analyze()
    expect(accessibility.violations.filter(item => item.impact === "serious" || item.impact === "critical")).toEqual([])

    await page.goto("/match/season-2-round-3-match-1")
    await expect(page.locator(".app-match-result-standalone")).toBeVisible()
    await expect(page.getByRole("button", { name: "Registrar resultado", exact: true })).toHaveCount(0)
    await page.getByRole("button", { name: "Más acciones del partido", exact: true }).click()
    await page.getByRole("button", { name: "Editar resultado", exact: true }).click()
    await expect(result.getByRole("textbox").first()).toHaveValue("6")
    await result.getByRole("button", { name: "Cancelar", exact: true }).click()
    await expect(result.getByRole("heading", { name: "Resultado registrado", exact: true })).toBeVisible()
    const scoreboard = page.locator(".app-match-result-standalone")
    await expect(scoreboard.locator(".app-match-result-row")).toHaveCount(2)
    await expect(scoreboard.locator("[data-winner]")).toHaveCount(1)
    await expect(scoreboard.locator(".app-match-result-total")).toHaveText(["3", "0"])
    await expect(scoreboard.getByText("S1", { exact: true })).toHaveCount(1)
    await expect(scoreboard.getByText("Sets", { exact: true })).toHaveCount(1)
    const recognition = page.locator("[data-mvp-recognition]").first()
    await expect(recognition).toContainText("MVP de la jornada")
    for (const width of [320, 393]) {
      await page.setViewportSize({ width, height: 852 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      const alignment = await scoreboard.evaluate(element => {
        const headers = Array.from(element.querySelectorAll(".app-match-result-head > span")).slice(1).map(node => { const r = node.getBoundingClientRect(); return r.x + r.width / 2 })
        return Array.from(element.querySelectorAll(".app-match-result-row")).flatMap(row => {
          const divider = row.querySelector(".app-match-result-divider")!.getBoundingClientRect()
          return Array.from(row.querySelectorAll(".app-match-result-set > span, .app-match-result-total")).map((node, index) => {
            const r = node.getBoundingClientRect()
            return { y: Math.abs(r.y + r.height / 2 - divider.y - divider.height / 2), x: Math.abs(r.x + r.width / 2 - headers[index]) }
          })
        })
      })
      expect(alignment.every(position => position.x < 1 && position.y < 1)).toBe(true)
      const title = await result.getByRole("heading", { name: "Resultado registrado", exact: true }).boundingBox()
      const edit = await result.getByRole("button", { name: "Editar resultado", exact: true }).boundingBox()
      expect(Math.abs(title!.y + title!.height / 2 - edit!.y - edit!.height / 2)).toBeLessThan(1)
      const info = result.getByRole("button", { name: "Información del resultado", exact: true })
      const more = result.getByRole("button", { name: "Más acciones", exact: true })
      const infoBox = await info.boundingBox(), moreBox = await more.boundingBox()
      expect(Math.abs(infoBox!.y - moreBox!.y)).toBeLessThan(1)
      await info.press("Enter")
      const region = result.getByRole("region", { name: "Información del resultado", exact: true })
      await expect(region).toBeVisible()
      const regionBox = await region.boundingBox()
      const groupBox = await result.locator(".app-match-result-details").boundingBox()
      expect(Math.abs(regionBox!.width - groupBox!.width)).toBeLessThan(1)
      await info.press("Enter")
      expect(await recognition.locator(".app-match-mvp-name").evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBe(18)
      const resultAudit = await new AxeBuilder({ page }).analyze()
      expect(resultAudit.violations.filter(item => item.impact === "serious" || item.impact === "critical")).toEqual([])
    }
    await expect(result.getByRole("button", { name: "Limpiar resultado", exact: true })).toHaveCount(0)
    await result.getByRole("button", { name: "Editar resultado", exact: true }).click()
    await expect(result.getByRole("textbox").first()).toHaveValue("6")
    await result.getByRole("button", { name: "Cancelar", exact: true }).click()
    await result.getByRole("button", { name: "Más acciones", exact: true }).click()
    await expect(result.getByRole("button", { name: "Limpiar resultado", exact: true })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.screenshot({ path: testInfo.outputPath(`match-result-saved-${theme}.png`), fullPage: true, scale: "css" })
  })
}

for (const theme of ["light", "dark"]) {
  test(`recommended match sides and their help fit on mobile (${theme})`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 360, height: 800 })
    await page.addInitScript(({ theme, players }) => {
      localStorage.setItem("smash-lob-theme-mode", theme)
      localStorage.setItem("smash-lob-visual-style", "competition")
      localStorage.setItem("smash-lob-season-data", JSON.stringify({ playerProfiles: players }))
      const guides = JSON.parse(localStorage.getItem("smash-lob-guided-onboarding-v1") ?? "{}")
      guides.match = { tourKey: "match", tourVersion: 1, status: "completed", completedAt: "2026-08-06T00:00:00.000Z", skippedAt: null }
      localStorage.setItem("smash-lob-guided-onboarding-v1", JSON.stringify(guides))
    }, { theme, players: playerProfiles.map(player => ({ ...player, preferredSide: "reves" })) })
    await page.goto("/match/season-2-round-5-match-1")
    const help = page.getByRole("button", { name: "Información sobre posiciones recomendadas" })
    await expect(help).toBeVisible()
    await expect(page.locator('[data-recommended-side="drive"]')).toHaveCount(2)
    await expect(page.locator(".app-match-player-name")).toHaveText(["Davo", "Bea", "Carlos", "Alvaro"])
    const changed = page.getByRole("button", { name: /Lado recomendado: Drive.*Preferencia: Revés/ }).first()
    await expect(changed).toHaveAttribute("aria-label", /Lado recomendado: Drive.*Preferencia: Revés/)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
    await page.screenshot({ path: testInfo.outputPath(`recommended-sides-closed-${theme}.png`), scale: "css" })
    await help.click()
    const tooltip = page.getByRole("tooltip")
    await expect(tooltip).toContainText("Un lado para cada uno")
    await expect(tooltip).toContainText("vosotros decidís")
    const bounds = await tooltip.boundingBox()
    expect(bounds!.x).toBeGreaterThanOrEqual(0)
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(360)
    expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(800)
    await page.screenshot({ path: testInfo.outputPath(`recommended-sides-${theme}.png`) })
    const accessibility = await new AxeBuilder({ page }).include("[role=tooltip]").analyze()
    expect(accessibility.violations.filter(item => item.impact === "serious" || item.impact === "critical")).toEqual([])
    await page.keyboard.press("Escape")
    await expect(tooltip).toHaveCount(0)
    await changed.click()
    await expect(tooltip).toContainText("Un lado para cada uno")
    await page.keyboard.press("Escape")
    await expect(tooltip).toHaveCount(0)
    await page.goto("/match/season-2-round-3-match-1")
    await expect(page.locator("[data-recommended-side]")).toHaveCount(0)
    await expect(help).toHaveCount(0)
  })
}

test("welcome pack uses the final overgrip design and prints a full A4 sheet", async ({ page, context }) => {
  await context.addInitScript(() => { window.print = () => {} })
  await page.goto("/admin/media-kit/welcome-pack")
  await page.getByRole("button", { name: /Fajín del overgrip/ }).click()
  const design = page.locator('[data-overgrip-band-design="true"]')
  await expect(design).toBeVisible()
  await expect(design).not.toContainText("Welcome Pack")
  const popupPromise = page.waitForEvent("popup")
  await page.getByRole("button", { name: "Generar PDF / imprimir" }).click()
  const popup = await popupPromise
  await expect(popup.locator('.slot [data-overgrip-band-design="true"]')).toHaveCount(18)
  await expect(popup.locator(".sheet")).toBeVisible()
  await popup.close()
})

test("welcome pack selects sticker designs and prints them together on one A4 sheet", async ({ page, context }) => {
  await context.addInitScript(() => { window.print = () => {} })
  await page.goto("/admin/media-kit/welcome-pack")
  const stickersTab = page.locator("button").filter({ has: page.getByRole("heading", { name: "Pegatinas", exact: true }) })
  await stickersTab.click()
  await expect(stickersTab).toHaveAttribute("aria-pressed", "true")
  await expect(page.getByRole("button", { name: "Generar PDF A4 · una hoja" })).toBeVisible()
  const padelLovers = page.getByRole("button", { name: /Padel Lovers/ })
  await expect(padelLovers).toHaveAttribute("aria-pressed", "true")
  await padelLovers.click()
  await expect(padelLovers).toHaveAttribute("aria-pressed", "false")
  await page.getByLabel("Copias de cada diseño").selectOption("2")

  const popupPromise = page.waitForEvent("popup")
  await page.getByRole("button", { name: "Generar PDF A4 · una hoja" }).click()
  const popup = await popupPromise
  await expect(popup.locator(".sticker-artwork")).toHaveCount(10)
  await expect(popup.locator(".sheet")).toBeVisible()
  await expect(popup.locator(".sheet img").first()).toHaveAttribute("src", /\/media-kit\/stickers\//)
  await popup.close()
})

test("cached league access waits until the initial snapshot request finishes", async ({ page }) => {
  let release: () => void = () => {}
  const pending = new Promise<void>(resolve => { release = resolve })
  await page.route("**/api/access*", async route => { await pending; await route.fulfill({ status: 401, json: { error: "unauthorized" } }) })
  await page.goto("/matches")
  await expect(page.getByRole("status", { name: "Cargando Smash & Lob" })).toBeVisible()
  await expect(page.getByRole("heading", { name: "Calendario de liga" })).not.toBeVisible()
  release()
  await expect(page.getByRole("heading", { name: "Calendario de liga" })).toBeVisible()
})

test("proposal votes wait for confirmation, prevent duplicate writes and survive reload", async ({ page }, testInfo) => {
  let release: () => void = () => {}
  let writes = 0, voted = false, failNext = false
  const pending = new Promise<void>(resolve => { release = resolve })
  await page.route("**/api/matches/season-2-round-4-match-1/chat*", async route => {
    if (route.request().method() === "PATCH") {
      writes++; await pending
      if (failNext) { failNext = false; await route.fulfill({ status: 503, json: { error: "No se ha podido guardar el voto QA." } }); return }
      voted = !voted
      await route.fulfill({ json: { ok: true } }); return
    }
    await route.fulfill({ json: { currentUserId: "qa-user", round: 4, readOnly: false, participants: [{ playerId: "davo", userId: "qa-user", displayName: "QA v1.1", handle: "qa", avatarUrl: null }], messages: [{ id: "proposal-qa", sender_user_id: "other", sender_display_name: "QA Rival", body: "", kind: "location_proposal", payload: { key: "location", name: "Pista QA" }, created_at: "2026-08-10T08:00:00Z", responses: voted ? [{ userId: "qa-user", optionKey: "location", response: "available" }] : [] }] } })
  })
  await page.goto("/match/season-2-round-4-match-1/chat")
  const yes = page.getByRole("button", { name: "Me viene bien · 0 votos" })
  await yes.click()
  await expect(page.getByRole("status").filter({ hasText: "Guardando" })).toBeVisible()
  await expect(yes).toBeDisabled()
  await expect(page.getByRole("button", { name: "No puedo · 0 votos" })).toBeDisabled()
  await expect.poll(() => writes).toBe(1)
  await page.screenshot({ path: testInfo.outputPath("vote-saving.png"), fullPage: true })
  release()
  await expect(page.getByRole("button", { name: "Quitar mi voto favorable · 1 votos" })).toHaveAttribute("aria-pressed", "true")
  await page.reload()
  await expect(page.getByRole("button", { name: "Quitar mi voto favorable · 1 votos" })).toHaveAttribute("aria-pressed", "true")
  failNext = true
  await page.getByRole("button", { name: "Quitar mi voto favorable · 1 votos" }).click()
  await expect(page.getByText("No se ha podido guardar el voto QA.", { exact: true })).toBeVisible()
  await expect(page.getByRole("button", { name: "Quitar mi voto favorable · 1 votos" })).toBeEnabled()
  await page.getByRole("button", { name: "Quitar mi voto favorable · 1 votos" }).click()
  await expect(page.getByRole("button", { name: "Me viene bien · 0 votos" })).toHaveAttribute("aria-pressed", "false")
  expect(writes).toBe(3)
})

test("match and friendly chats let the players react to a message", async ({ page }) => {
  for (const [url, api, replies] of [["/match/season-2-round-4-match-1/chat", "**/api/matches/season-2-round-4-match-1/chat*", true], ["/personal-matches/qa-friendly/chat", "**/api/personal-matches/qa-friendly/chat*", false]] as const) {
    const writes: unknown[] = []
    await page.route(api, async route => {
      if (route.request().method() === "PUT") {
        const body = route.request().postDataJSON()
        writes.push(body)
        await route.fulfill({ json: { reactions: body.reaction ? [{ key: body.reaction, count: 1, mine: true }] : [] } }); return
      }
      await route.fulfill({ json: { currentUserId: "qa-user", round: 4, readOnly: false, participants: [{ playerId: "davo", userId: "qa-user", displayName: "QA v1.1", handle: "qa", avatarUrl: null }], messages: [{ id: "message-qa", sender_user_id: "other", sender_display_name: "QA Rival", body: "¿Jugamos?", kind: "text", payload: {}, responses: [], reactions: [], created_at: "2026-08-10T08:00:00Z" }] } })
    })
    await page.goto(url)
    await page.getByText("¿Jugamos?").click({ button: "right" })
    const menu = page.locator("[data-league-chat-menu]")
    await expect(menu).toBeVisible()
    await expect(menu.getByRole("menuitem", { name: "Responder" })).toHaveCount(replies ? 1 : 0)
    await menu.locator('[data-reaction="ball"]').click()
    await expect(menu).toHaveCount(0)
    const chip = page.locator('[data-league-chat-reactions] [data-reaction="ball"]')
    await expect(chip).toHaveAttribute("aria-pressed", "true")
    await chip.click()
    await expect(chip).toHaveCount(0)
    expect(writes).toEqual([{ messageId: "message-qa", reaction: "ball" }, { messageId: "message-qa", reaction: null }])
  }
})

test("calendar view selector fits without horizontal scrolling", async ({ page }) => {
  await page.goto("/matches")
  const selector = page.locator('[data-tour="matches-scope"] > div')
  await expect(selector).toBeVisible()
  expect(await selector.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
})

test("friendly chat reservation opens calendar options in both Competition modes", async ({ page }, testInfo) => {
  await page.clock.setFixedTime(new Date("2026-08-10T12:00:00Z"))
  await page.route("**/api/personal-matches/qa-friendly/chat*", async route => {
    await route.fulfill({ json: { currentUserId: "qa-user", messages: [], participants: [], readOnly: false, match: { id: "qa-friendly", origin: "friendly", status: "scheduled", scheduledAt: "2026-08-12T17:00:00Z", locationName: "Pista QA", participants: [{ team: 1, slot: 1, displayName: "Ana QA" }, { team: 2, slot: 1, displayName: "Rival QA" }], courtBooking: { isReserved: true } } } })
  })
  for (const mode of ["light", "dark"]) {
    await page.addInitScript(mode => { localStorage.setItem("smash-lob-visual-style", "competition"); localStorage.setItem("smash-lob-theme-mode", mode) }, mode)
    await page.goto("/personal-matches/qa-friendly/chat")
    const trigger = page.getByRole("button", { name: /Reserva.*Guardar en calendario/ })
    await expect(trigger).toBeVisible()
    await expect(trigger).toContainText("Pista QA")
    expect(await trigger.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
    await trigger.click()
    const dialog = page.getByRole("dialog", { name: "Añadir al calendario" })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole("button", { name: "Google Calendar" })).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath("friendly-calendar-" + mode + ".png"), fullPage: true })
    const download = page.waitForEvent("download")
    await dialog.getByRole("button", { name: "Apple Calendar / otros (.ics)" }).click()
    expect((await download).suggestedFilename()).toBe("smash-lob.ics")
    await expect(dialog).not.toBeVisible()
  }
})

test("match and friendly chats separate the days with the same date pill as the league chat", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-08-12T12:00:00Z"))
  const at = (iso: string) => ({ created_at: iso, sender_user_id: "friend", sender_display_name: "Ana" })
  await page.route("**/api/matches/season-2-round-4-match-1/chat*", async route => {
    await route.fulfill({ json: { currentUserId: "qa-user", round: 4, readOnly: false, participants: [{ playerId: "davo", userId: "qa-user", displayName: "QA v1.1", handle: "qa", avatarUrl: null }, { playerId: "ana", userId: "friend", displayName: "Ana", handle: "ana", avatarUrl: null }], messages: [
      { id: "m1", body: "Hola", kind: "text", payload: {}, responses: [], ...at("2026-08-10T09:00:00Z") },
      { id: "m2", body: "Ayer jugamos", kind: "text", payload: {}, responses: [], ...at("2026-08-11T09:00:00Z") },
      { id: "m3", body: "Hoy también", kind: "text", payload: {}, responses: [], ...at("2026-08-12T09:00:00Z") },
      { id: "m4", body: "Seguido", kind: "text", payload: {}, responses: [], ...at("2026-08-12T09:01:00Z") },
    ] } })
  })
  await page.route("**/api/personal-matches/qa-friendly/chat*", async route => {
    await route.fulfill({ json: { currentUserId: "qa-user", participants: [], readOnly: false, messages: [
      { id: "p1", body: "Ayer jugamos", ...at("2026-08-11T09:00:00Z") },
      { id: "p2", body: "Hoy también", ...at("2026-08-12T09:00:00Z") },
    ], match: { id: "qa-friendly", origin: "friendly", status: "scheduled", scheduledAt: "2026-08-12T17:00:00Z", locationName: "Pista QA", participants: [{ team: 1, slot: 1, displayName: "Ana QA" }, { team: 2, slot: 1, displayName: "Rival QA" }], courtBooking: { isReserved: true } } } })
  })
  for (const [url, pills, first] of [["/match/season-2-round-4-match-1/chat", 3, "Hola"], ["/personal-matches/qa-friendly/chat", 2, "Ayer jugamos"]] as const) {
    await page.goto(url)
    const separators = page.locator("[data-chat-day-separator]")
    await expect(separators).toHaveCount(pills)
    await expect(separators.last()).toHaveText("Hoy")
    await expect(separators.nth(pills - 2)).toHaveText("Ayer")
    // The first date has room below, like the rest.
    const pill = await separators.first().locator("span").boundingBox()
    const message = await page.getByText(first, { exact: true }).boundingBox()
    expect(message!.y - (pill!.y + pill!.height)).toBeGreaterThanOrEqual(8)
  }
})

test("league spectator share shows a downloadable QR and shares the league link", async ({ page }) => {
  const spectatorUrl = "http://localhost:3000/spectator/invite/league-code"
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async ({ url }: { url: string }) => {
        window.sessionStorage.setItem("qa-shared-spectator-url", url)
      },
    })
  })
  await page.route("**/api/leagues/league-smash-lob/spectator-invite", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ code: "league-code", url: spectatorUrl }),
    })
  })

  await page.goto("/league/home")
  await page.getByRole("button", { name: "Compartir invitación" }).click()
  const dialog = page.getByRole("dialog")
  await expect(dialog).toBeVisible()
  await dialog.getByRole("button", { name: "Invitar a seguir la liga" }).click()
  const qrImage = dialog.getByRole("img", { name: /Sigue nuestra liga/ })
  await expect(qrImage).toBeVisible()
  await expect(dialog.getByRole("button", { name: "Descargar" })).toBeEnabled()
  const qrDataUrl = await qrImage.getAttribute("src")
  expect(qrDataUrl).toMatch(/^data:image\/svg\+xml;charset=utf-8,/)
  const qrSvg = decodeURIComponent(qrDataUrl!.slice(qrDataUrl!.indexOf(",") + 1))
  expect(qrSvg).toContain('fill="#171719"')
  expect(qrSvg).toContain('href="data:image/png;base64,')
  expect(qrSvg).toContain('width="96" height="96" rx="16"')
  expect(qrSvg).toContain('M48,48l12,0 0,12 -12,0 0,-12z')
  expect(qrSvg).toContain('rx="2.5"')
  const { data, info } = await sharp(Buffer.from(qrSvg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const decodedQr = jsQR(new Uint8ClampedArray(data), info.width, info.height)
  expect(decodedQr?.data).toBe(spectatorUrl)
  await expect(dialog).toHaveClass(/app-dialog-content/)
  expect(await dialog.evaluate(element => getComputedStyle(element).borderRadius)).toBe("16px")
  expect(await dialog.evaluate(element => getComputedStyle(element).backgroundColor)).not.toBe("rgba(0, 0, 0, 0)")

  const downloadPromise = page.waitForEvent("download")
  await dialog.getByRole("button", { name: "Descargar" }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(/smash-lob-qr-spectator\.png$/)

  await dialog.getByRole("button", { name: "Compartir" }).click()
  await expect(dialog.getByRole("status")).toContainText("Enlace compartido")
  expect(await page.evaluate(() => window.sessionStorage.getItem("qa-shared-spectator-url"))).toBe(spectatorUrl)
})

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-08-10T10:00:00+02:00"))
  await page.route("**/api/onboarding/progress", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [] }) })
      return
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) })
  })
  await page.addInitScript(() => {
    window.localStorage.setItem("smash-lob:competition-launch-popup-v2:qa-v1-1@example.test", "dismissed")
    window.localStorage.setItem("smash-lob-theme-mode", "light")
    window.localStorage.setItem("smash-lob-visual-style", "plain")
    window.localStorage.setItem(
      "smash-lob-guided-onboarding-v1",
      JSON.stringify({
        "app-introduction": { tourKey: "app-introduction", tourVersion: 1, status: "completed", completedAt: "2026-08-06T00:00:00.000Z", skippedAt: null },
        home: { tourKey: "home", tourVersion: 7, status: "completed", completedAt: "2026-08-06T00:00:00.000Z", skippedAt: null },
        matches: { tourKey: "matches", tourVersion: 2, status: "completed", completedAt: "2026-08-06T00:00:00.000Z", skippedAt: null },
        ranking: { tourKey: "ranking", tourVersion: 2, status: "completed", completedAt: "2026-08-06T00:00:00.000Z", skippedAt: null },
        statistics: { tourKey: "statistics", tourVersion: 2, status: "completed", completedAt: "2026-08-06T00:00:00.000Z", skippedAt: null },
        "season-admin": { tourKey: "season-admin", tourVersion: 3, status: "completed", completedAt: "2026-08-06T00:00:00.000Z", skippedAt: null },
        settings: { tourKey: "settings", tourVersion: 4, status: "completed", completedAt: "2026-08-06T00:00:00.000Z", skippedAt: null },
      }),
    )
    window.localStorage.setItem(
      "smash-lob-user-league-memberships",
      JSON.stringify([
        {
          userId: "qa-v1-1@example.test",
          leagueId: "league-smash-lob",
          playerId: "davo",
          role: "admin",
        },
      ]),
    )
  })

  await page.route("**/api/auth/session", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        user: {
          name: "QA v1.1",
          email: "qa-v1-1@example.test",
          image: null,
        },
        expires: "2099-01-01T00:00:00.000Z",
      }),
    })
  })

  await page.route("**/api/account/profile", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        profile: {
          firstName: "QA",
          lastName: "v1.1",
          displayName: "QA v1.1",
          profileCompletedAt: "2026-08-03T00:00:00.000Z",
          availabilityCompletedAt: "2026-08-03T00:00:00.000Z",
          standardAvailabilityTimezone: "Europe/Madrid",
          standardAvailabilityWeeklySlots: {},
          preferredSide: "reves",
          dominantHand: "right",
          isComplete: true,
          isSuperuser: false,
        },
      }),
    })
  })
})

test("league creation selector reaches 32 players and refuses a thirty-third", async ({page}) => {
  await page.addInitScript(seasons => {
    localStorage.setItem("smash-lob-season-data",JSON.stringify({seasons:seasons.map(season=>({...season,status:"finished"})),activeSeasonIds:{"league-smash-lob":"season-2"}}))
  },fixtureSeasons)
  await page.goto("/admin/season")
  await page.getByRole("button",{name:"Configurar nueva temporada",exact:true}).click()
  const increase=page.getByRole("button",{name:"Aumentar número de jugadores",exact:true})
  await expect(increase).toBeVisible()
  for(let i=0;i<24&&!await increase.isDisabled();i++)await increase.click()
  await expect(increase).toBeDisabled()
  await expect(increase.locator("..").getByText("32",{exact:true})).toBeVisible()
  await page.getByRole("button",{name:"Reducir número de jugadores",exact:true}).click()
  await expect(increase).toBeEnabled()
  await expect(increase.locator("..").getByText("31",{exact:true})).toBeVisible()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
})

for (const screen of screens) {
  test(`@a11y authenticated ${screen.name} has no serious Axe violations`, async ({
    page,
  }) => {
    await page.goto(screen.path)
    await expect(page.locator("main")).toBeVisible()

    const results = await new AxeBuilder({ page }).analyze()
    const serious = results.violations.filter(({ impact }) =>
      ["critical", "serious"].includes(impact ?? ""),
    )
    const diagnostics = serious.flatMap(({ id, nodes }) =>
      nodes.map(({ html, target }) => `${id}: ${target.join(" ")} :: ${html}`),
    )

    expect(diagnostics, `${screen.path}\n${diagnostics.join("\n")}`).toEqual([])
  })
}

for (const screen of screens) {
  test(`@visual authenticated ${screen.name} remains stable`, async ({ page }) => {
    await page.goto(screen.path)
    await expect(page.locator("main")).toBeVisible()
    await page.addStyleTag({
      content: `
        nextjs-portal { display: none !important; }
        input[type="date"]::-webkit-datetime-edit {
          visibility: hidden !important;
        }
        /* Avatar Lab is intentionally enabled on localhost but excluded from
           the stable production UI baseline. Hide its complete section so the
           test does not leave an empty experimental card behind. */
        section:has(#avatar-lab) { display: none !important; }
        [data-tour="floating-help"] { display: none !important; }
        .app-main {
          --app-floating-top-reserved-width: var(--app-floating-top-reserved-width-without-help) !important;
        }
      `,
    })

    // The installed version changes every delivery and is not a visual
    // regression. Keep the existing baseline deterministic.
    await page.locator("[data-visual-stable-version]").evaluateAll((elements) => {
      for (const element of elements) {
        element.textContent = "Smash & Lob · v1.2.1"
      }
    })

    await expect(page).toHaveScreenshot(`authenticated-${screen.name}.png`, {
      fullPage: true,
      animations: "disabled",
    })
  })
}


test("guided help can repeat the current screen tour", async ({ page }) => {
  await page.goto("/matches")
  await page.getByRole("button", { name: "Ayuda de esta pantalla" }).click()
  await expect(page.getByRole("dialog", { name: "Ayuda de esta pantalla" })).toBeVisible()
  await page.getByRole("button", { name: "Repetir guía" }).click()
  await expect(page.getByRole("dialog", { name: "Partidos y jornadas" })).toBeVisible()
  await expect(page.getByText("Todos o solo los tuyos", { exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Siguiente" }).click()
  await expect(page.getByText("Jornadas y estados", { exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Omitir" }).click()
  await expect(page.getByRole("dialog", { name: "Partidos y jornadas" })).toHaveCount(0)
})

test("repeating the home guide skips the one-time welcome", async ({ page }) => {
  await page.goto("/league/home")
  await page.getByRole("button", { name: "Ayuda de esta pantalla" }).click()
  await page.getByRole("button", { name: "Repetir guía" }).click()
  await expect(page.getByRole("dialog", { name: "Pantalla de inicio" })).toBeVisible()
  await expect(page.getByText("Bienvenido a Smash & Lob", { exact: true })).toHaveCount(0)
  await expect(page.getByText("Resumen de la liga", { exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Omitir" }).click()
})

test("personal matches use a separate simplified mode", async ({ page }) => {
  await page.route("**/api/personal-matches**", async (route) => {
    if (route.request().method() !== "GET") {
      await route.fallback()
      return
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        items: [
          {
            id: "11111111-1111-4111-8111-111111111111",
            origin: "friendly",
            status: "finished",
            scheduledAt: "2026-08-08T08:00:00.000Z",
            resultRecordedAt: "2026-08-08T10:00:00.000Z",
            locationName: "Padel Indoor",
            sets: [
              { a: 6, b: 4 },
              { a: 3, b: 6 },
              { a: 6, b: 2 },
            ],
            participants: [
              { team: 1, slot: 1, displayName: "QA v1.1", isCurrentUser: true },
              { team: 1, slot: 2, displayName: "Álvaro", isCurrentUser: false },
              { team: 2, slot: 1, displayName: "Unai", isCurrentUser: false },
              { team: 2, slot: 2, displayName: "Joseba", isCurrentUser: false },
            ],
            canManage: true,
            canDelete: true,
            leagueId: null,
            leagueName: null,
            seasonId: null,
            round: null,
          },
          {
            id: "22222222-2222-4222-8222-222222222222",
            origin: "league",
            status: "finished",
            scheduledAt: "2026-08-07T18:00:00.000Z",
            resultRecordedAt: "2026-08-07T20:00:00.000Z",
            locationName: "Club Liga",
            sets: [
              { a: 6, b: 2 },
              { a: 6, b: 3 },
            ],
            participants: [
              { team: 1, slot: 1, displayName: "QA v1.1", isCurrentUser: true },
              { team: 1, slot: 2, displayName: "Mikel", isCurrentUser: false },
              { team: 2, slot: 1, displayName: "Iker", isCurrentUser: false },
              { team: 2, slot: 2, displayName: "Aitor", isCurrentUser: false },
            ],
            canManage: false,
            canDelete: false,
            leagueId: "league-1",
            leagueName: "Liga QA",
            seasonId: "season-1",
            round: 3,
          },
        ],
        hasMore: true,
        nextOffset: 10,
        upcoming: [
          {
            id: "44444444-4444-4444-8444-444444444444",
            origin: "friendly",
            status: "scheduled",
            scheduledAt: "2026-08-23T19:00:00.000Z",
            resultRecordedAt: null,
            locationName: "Padel Indoor",
            sets: [],
            participants: [
              { team: 1, slot: 1, displayName: "QA v1.1", isCurrentUser: true },
              { team: 1, slot: 2, displayName: "Álvaro", isCurrentUser: false },
              { team: 2, slot: 1, displayName: "Unai", isCurrentUser: false },
              { team: 2, slot: 2, displayName: "Joseba", isCurrentUser: false },
            ],
            canManage: true,
            canDelete: true,
            leagueId: null,
            leagueName: null,
            seasonId: null,
            round: null,
          },
        ],
      }),
    })
  })

  await page.goto("/personal-matches")
  await expect(page.getByRole("heading", { name: "Mis partidos" })).toBeVisible()
  await expect(page.getByText("Próximos partidos", { exact: true })).toBeVisible()
  await expect(page.getByText("1 amistoso", { exact: true })).toBeVisible()
  await expect(page.getByText("QA v1.1", { exact: true }).first()).toBeVisible()
  await expect(page.getByText("Álvaro", { exact: true }).first()).toBeVisible()
  await expect(page.getByText("Victoria", { exact: true }).first()).toBeVisible()
  await expect(page.getByLabel("Juegos por set de la pareja A").first()).toBeVisible()
  await expect(page.getByLabel("Sets ganados por la pareja A").first()).toHaveText("2")
  await expect(page.getByText("Liga QA", { exact: true }).first()).toBeVisible()
  await expect(page.getByRole("button", { name: "Cargar 10 más" })).toBeVisible()
  await expect(page.locator(".app-bottom-nav")).toHaveCount(0)
  await expect(page.getByRole("navigation", { name: "Navegación global" })).toBeVisible()
  await expect(page.getByRole("link", { name: "Mis partidos", exact: true })).toBeVisible()
  await expect(page.getByRole("link", { name: "Competiciones", exact: true })).toBeVisible()
  await expect(page.getByRole("link", { name: "Mi perfil", exact: true })).toBeVisible()
  await expect(page.getByRole("link", { name: "+ Partido", exact: true })).toHaveCount(0)
  await expect(page.locator('[data-tour="floating-settings"]')).toHaveCount(1)
  await expect(page.locator('[data-tour="floating-help"]')).toHaveCount(1)
  await expect(page.locator('[data-tour="floating-notifications"]')).toHaveCount(1)
})

test("personal matches hide the whole upcoming section when there is no future match", async ({ page }) => {
  await page.route("**/api/personal-matches**", async (route) => {
    if (route.request().method() !== "GET") {
      await route.fallback()
      return
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        items: [],
        hasMore: false,
        nextOffset: null,
        upcoming: [],
      }),
    })
  })

  await page.goto("/personal-matches")
  await expect(page.getByRole("heading", { name: "Mis partidos" })).toBeVisible()
  await expect(page.getByText("Próximos partidos", { exact: true })).toHaveCount(0)
  await expect(page.getByText("Sin partidos programados", { exact: true })).toHaveCount(0)
  await expect(page.getByText("Historial", { exact: true })).toBeVisible()
})

for (const theme of ["light", "dark"]) for (const duration of ["single", "double", "custom", "manual"]) {
  test(`fixed league pairs keep partners through creation, scoring and ranking (${duration}, ${theme})`, async ({ page }, testInfo) => {
    await page.addInitScript(({ seasons, leagues, theme }) => {
      localStorage.setItem("smash-lob-theme-mode", theme)
      if (sessionStorage.getItem("qa-fixed-league-initialized")) return
      sessionStorage.setItem("qa-fixed-league-initialized", "1")
      localStorage.setItem("smash-lob-leagues", JSON.stringify(leagues.map(league => league.id === "league-smash-lob" ? { ...league, modality: "fixed_pairs" } : league)))
      localStorage.setItem("smash-lob-season-data", JSON.stringify({ seasons: seasons.map(season => ({ ...season, status: "finished" })), activeSeasonIds: { "league-smash-lob": "season-2" } }))
    }, { seasons: fixtureSeasons, leagues: fixtureLeagues, theme })
    await page.goto("/admin/season")
    await page.getByRole("button", { name: "Configurar nueva temporada", exact: true }).click()
    await expect(page.getByText("Parejas de la temporada", { exact: true })).toBeVisible()
    await page.getByRole("button", { name: "Reducir número de jugadores", exact: true }).click()
    const pairOne = page.getByRole("combobox", { name: "Pareja 1 · Jugador 1", exact: true })
    await expect(pairOne).toBeVisible()
    const values = await pairOne.locator("option").evaluateAll(options => options.map(option => (option as HTMLOptionElement).value))
    await pairOne.selectOption(values[2])
    if (duration !== "single") await openSeasonAdvanced(page)
    if (duration === "manual") await page.getByRole("button", { name: /^Calendario manual/ }).click()
    if (duration === "double") await page.getByRole("combobox", { name: "Vueltas completas", exact: true }).selectOption("double")
    if (duration === "custom") {
      await page.getByRole("combobox", { name: "Tipo de duración", exact: true }).selectOption("custom")
      await page.locator('input[type="number"][max="18"]').fill("4")
    }
    await confirmSeasonCreation(page)
    await expect(page).toHaveURL("/league/home")
    const created = await page.evaluate(() => {
      const data = JSON.parse(localStorage.getItem("smash-lob-season-data")!)
      const seasonId = data.activeSeasonIds["league-smash-lob"]
      return { season: data.seasons.find((season: {id:string}) => season.id === seasonId), roster: data.seasonPlayers.filter((row: {seasonId:string}) => row.seasonId === seasonId), matches: JSON.parse(localStorage.getItem("smash-lob-matches")!).filter((match: {seasonId:string}) => match.seasonId === seasonId) }
    })
    expect(created.season.totalRounds).toBe(duration === "double" ? 6 : duration === "custom" ? 4 : 3)
    expect(created.roster).toHaveLength(6)
    expect(created.matches).toHaveLength(created.season.totalRounds)
    for (const match of created.matches) for (const team of [match.teamA, match.teamB]) {
      expect(new Set(team.map((id: string) => created.roster.find((row: {playerId:string}) => row.playerId === id).pairNumber)).size).toBe(1)
    }
    await page.goto(`/match/${created.matches[0].id}`)
    const result = page.locator("[data-result-sheet]")
    await page.getByRole("button", { name: "Registrar resultado", exact: true }).click()
    for (const [team, scores] of [["A", [6,4,6]], ["B", [4,6,3]]] as const) for (const [index, score] of scores.entries()) await result.getByRole("textbox", { name: `Pareja ${team} Set ${index + 1}`, exact: true }).fill(String(score))
    await result.getByRole("button", { name: "Guardar resultado", exact: true }).click()
    await expect(result).toHaveCount(0)
    await expect(page.getByRole("button", { name: "Registrar resultado", exact: true })).toHaveCount(0)
    await page.goto("/ranking")
    await expect(page.getByRole("heading", { name: "Clasificación por parejas", exact: true })).toBeVisible()
    await expect(page.locator(".app-ranking-row")).toHaveCount(3)
    await expect(page.locator(".app-ranking-row").first().locator("p").last()).toHaveText("2")
    await page.reload()
    await expect(page.locator(".app-ranking-row")).toHaveCount(3)
    if (theme === "dark") await expect(page.locator("html")).toHaveClass(/dark/)
    else await expect(page.locator("html")).not.toHaveClass(/dark/)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    const accessibility = await new AxeBuilder({ page }).analyze()
    expect(accessibility.violations.filter(item => item.impact === "serious" || item.impact === "critical")).toEqual([])
    await page.screenshot({ path: testInfo.outputPath(`pairs-ranking-${theme}.png`), scale: "css" })
  })
}

test("new league asks its format and opens the corresponding fixed-pair season form", async ({ page }) => {
  const id = "40000000-0000-4000-8000-000000000001"
  let created: typeof fixtureLeagues[number] | null = null
  let creationCount = 0
  let seasonCount = 0
  let snapshot: SeasonSnapshot = { seasons: [], playerProfiles: [], seasonPlayers: [], seasonSettings: [], activeSeasonIds: {} }
  await page.route("**/api/access**", route => route.fulfill({ json: { isSuperuser: false, canCreateLeagues: true, leagues: [...fixtureLeagues, ...(created ? [created] : [])], memberships: [{ userId: "qa-v1-1@example.test", leagueId: id, role: "creator", playerId: "" }], spectatorLeagueIds: [], matches: [], seasonSnapshot: snapshot } }))
  await page.route("**/api/leagues", async route => {
    creationCount += 1
    const body = route.request().postDataJSON()
    expect(body.modality).toBe("fixed_pairs")
    created = { id, name: body.leagueName, description: body.leagueDescription, slug: body.leagueSlug, modality: body.modality, inviteCode: body.inviteCode, activeSeasonId: "", joinMode: "closed", locations: [] }
    await route.fulfill({ json: { league: created, membership: { userId: "qa-v1-1@example.test", leagueId: id, playerId: "", role: "creator" }, seasonSnapshot: { seasons: [], playerProfiles: [], seasonPlayers: [], seasonSettings: [], activeSeasonIds: { [id]: "" } } } })
  })
  await page.route(`**/api/leagues/${id}`, async route => {
    const body = route.request().postDataJSON()
    created = { ...created!, ...(body.name ? { name: body.name, description: body.description, recommendations: body.recommendations } : {}), ...(Object.hasOwn(body, "logoUrl") ? { logoUrl: body.logoUrl } : {}) }
    await route.fulfill({ json: { leagueId: id, ...created } })
  })
  await page.route("**/player-directory", route => route.fulfill({ json: { people: [] } }))
  await page.route(`**/api/leagues/${id}/seasons`, async route => {
    seasonCount++
    const body = route.request().postDataJSON()
    const seasonId = "40000000-0000-4000-8000-000000000003"
    const profiles = body.newPlayerNames.map((displayName: string, i: number) => ({ id: `qa-player-${i}`, leagueId: id, slug: `qa-${i}`, displayName, avatarInitials: "QA" }))
    snapshot = { seasons: [{ id: seasonId, leagueId: id, name: body.name, status: "upcoming", totalRounds: body.targetRoundCount, completedRounds: 0 }], playerProfiles: profiles, seasonPlayers: profiles.map((p: { id: string }, i: number) => ({ seasonId, playerId: p.id, pairNumber: Math.floor(i / 2) + 1 })), seasonSettings: [{ ...seasonRoundSettings[0], ...body, leagueId: id, seasonId }], activeSeasonIds: { [id]: seasonId } }
    created = { ...created!, activeSeasonId: seasonId }
    await route.fulfill({ json: { matches: [], seasonSnapshot: snapshot, linkedMembership: { userId: "qa-v1-1@example.test", leagueId: id, playerId: profiles[0].id, role: "creator" } } })
  })
  await page.goto("/league/new")
  const modality = page.getByRole("combobox", { name: "Modalidad de liga", exact: true })
  await expect(modality).toHaveValue("individual")
  await modality.selectOption("fixed_pairs")
  await expect(page.getByText(/Cada pareja mantiene sus jugadores/)).toBeVisible()
  await page.locator('form input').first().fill("League pairs fixture")
  await page.locator("summary").filter({ hasText: "Personalizar liga" }).click()
  await page.locator('input[type="file"]').setInputFiles({ name: "logo-azul.png", mimeType: "image/png", buffer: await sharp({ create: { width: 128, height: 128, channels: 4, background: "#2070B0" } }).png().toBuffer() })
  await page.getByRole("button", { name: "Usar imagen", exact: true }).click()
  await expect(page.locator('input[type="color"]')).toHaveValue("#2070b0")
  await page.locator('input[type="color"]').fill("#ff2200")
  await page.getByRole("button", { name: "Asignar color de liga automáticamente", exact: true }).click()
  await expect(page.locator('input[type="color"]')).toHaveValue("#2070b0")
  await page.locator("summary").filter({ hasText: "Personalizar liga" }).click()
  await page.getByRole("button", { name: "Siguiente paso", exact: true }).click()
  await expect(page).toHaveURL(/league\/new$/)
  await expect(page.getByText("Parejas de la temporada", { exact: true })).toBeVisible()
  await expect(page.getByRole("combobox", { name: "Pareja 1 · Jugador 1", exact: true })).toBeVisible()
  expect(created).toBeNull()
  expect(creationCount).toBe(0)
  const names = page.locator("[data-season-pairs] input")
  await names.nth(1).fill("Nombre conservado")
  const registration = page.getByRole("combobox", { name: "¿Cómo se formará la plantilla?", exact: true })
  await registration.selectOption("self_registration")
  await expect(names).toHaveCount(0)
  await registration.selectOption("fixed")
  await expect(names.nth(1)).toHaveValue("Nombre conservado")
  await expect(names.nth(0)).toHaveValue("QA v1.1")
  await names.nth(0).fill("Alias organizador")
  await page.getByRole("button", { name: "Atrás", exact: true }).last().click()
  await expect(page.getByRole("combobox", { name: "Modalidad de liga", exact: true })).toBeEnabled()
  await page.getByRole("textbox", { name: "Nombre de la liga", exact: true }).fill("Liga revisada")
  await page.getByRole("button", { name: "Siguiente paso", exact: true }).click()
  await expect(names.nth(1)).toHaveValue("Nombre conservado")
  expect(created).toBeNull()
  expect(creationCount).toBe(0)
  const manualNames = page.locator("[data-season-pairs] input")
  await expect(manualNames.nth(0)).toHaveValue("Alias organizador")
  for (let i = 2; i < await manualNames.count(); i++) await manualNames.nth(i).fill(`Jugador QA ${i + 1}`)
  await page.getByRole("button", { name: "Siguiente paso", exact: true }).click()
  await page.getByRole("button", { name: "Editar Liga", exact: true }).click()
  await expect(page.locator("[data-league-creation] details")).toHaveAttribute("open", "")
  await page.getByRole("button", { name: "Siguiente paso", exact: true }).click()
  for (const [index, title] of ["Calendario y duración", "Inicio y visibilidad", "Reglas de juego", "Organización y pagos"].entries()) {
    await page.getByRole("button", { name: `Editar ${title}`, exact: true }).click()
    await expect(page.locator("[data-season-creation-advanced] > details").nth(index)).toHaveAttribute("open", "")
    await page.getByRole("button", { name: "Siguiente paso", exact: true }).click()
  }
  await expect(page.getByRole("button", { name: "Crear liga y primera temporada", exact: true })).toBeEnabled()
  expect(creationCount).toBe(0)
  for (const width of [320, 393]) {
    await page.setViewportSize({ width, height: 852 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
    const header = page.locator("[data-season-creation-step] .app-page-header")
    expect(await header.locator("h1").evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  }
  const axe = await new AxeBuilder({ page }).analyze()
  expect(axe.violations.filter(v => v.impact === "serious" || v.impact === "critical")).toEqual([])
  await page.getByRole("button", { name: "Crear liga y primera temporada", exact: true }).click()
  await expect(page).toHaveURL("/league/home")
  expect(creationCount).toBe(1)
  expect(seasonCount).toBe(1)
  expect(created!.name).toBe("Liga revisada")
  expect(created!.logoUrl).toMatch(/^data:image\//)
  await page.reload()
  await expect(page).toHaveURL("/league/home")
  expect(creationCount).toBe(1)
  expect(seasonCount).toBe(1)
})

for (const theme of ["light", "dark"]) for (const modality of ["individual", "fixed_pairs"] as const) {
  test(`guided season creation preserves basic and advanced settings (${modality}, ${theme})`, async ({ page }, info) => {
    await page.addInitScript(({ seasons, leagues, theme, modality }) => {
      localStorage.setItem("smash-lob-theme-mode", theme)
      localStorage.setItem("smash-lob-visual-style", "competition")
      if (sessionStorage.getItem("qa-guided-season")) return
      sessionStorage.setItem("qa-guided-season", "1")
      localStorage.setItem("smash-lob-leagues", JSON.stringify(leagues.map(league => ({ ...league, modality }))))
      localStorage.setItem("smash-lob-season-data", JSON.stringify({ seasons: seasons.map(season => ({ ...season, status: "finished" })), activeSeasonIds: { "league-smash-lob": "season-2" } }))
    }, { seasons: fixtureSeasons, leagues: fixtureLeagues, theme, modality })
    await page.setViewportSize({ width: 393, height: 852 })
    await page.goto("/admin/season")
    await page.getByRole("button", { name: "Configurar nueva temporada", exact: true }).click()
    const wizard = page.locator("[data-season-creation-step]")
    await expect(wizard).toHaveAttribute("data-season-creation-step", "basic")
    const seasonName = wizard.locator("[data-season-creation-basic] input").first()
    await seasonName.fill("Temporada guiada")
    const heading = wizard.locator(".league-season-header")
    expect((await heading.boundingBox())!.height).toBeLessThanOrEqual(80)
    await expect.poll(async () => {
      const headerBox = await heading.boundingBox()
      const toolbarBox = await page.locator("[data-floating-top-toolbar]").boundingBox()
      return Boolean(headerBox && toolbarBox && headerBox.y >= toolbarBox.y + toolbarBox.height + 4)
    }).toBe(true)
    await expect(wizard.getByRole("heading", { name: "Configuración básica", exact: true })).toBeVisible()
    await expect(wizard.locator("p").filter({ hasText: /^Tres sets completos · MVP automático avanzado/ })).toBeVisible()
    await page.getByRole("button", { name: "Atrás", exact: true }).click()
    await expect(wizard).not.toBeVisible()
    await page.getByRole("button", { name: "Configurar nueva temporada", exact: true }).click()
    await expect(seasonName).toHaveValue("Temporada guiada")
    await page.screenshot({ path: info.outputPath(`guided-basic-${modality}-${theme}.png`), scale: "css" })
    await expect(page.getByRole("button", { name: "Personalizar ajustes avanzados", exact: true })).toBeVisible()
    await page.getByRole("button", { name: "Siguiente paso", exact: true }).click()
    await expect(wizard).toHaveAttribute("data-season-creation-step", "summary")
    const summary = page.locator("[data-season-creation-summary]")
    await expect(summary.getByText("Sin cuota", { exact: true })).toBeVisible()
    await expect(summary.getByText("Tres sets completos", { exact: true })).toBeVisible()
    for (const label of ["Equilibrado", "Jornadas totales", "Manual", "Cuota de inscripción por jugador"]) await expect(summary.getByText(label, { exact: true })).toBeVisible()
    const participantFields = summary.locator(".season-review-card").filter({ has: page.getByRole("heading", { name: "Participantes", exact: true }) }).locator("dt")
    await expect(participantFields).toHaveText(modality === "fixed_pairs" ? ["Temporada", "Jugadores", "Inscripción", "Parejas"] : ["Temporada", "Jugadores", "Inscripción"])
    await expect(summary.getByText("Sin confirmación", { exact: true })).toBeVisible()
    const roster = summary.locator("[data-season-review-roster]")
    await roster.locator("summary").click()
    expect(await roster.locator(":scope > div").evaluate(element => getComputedStyle(element).gridTemplateColumns.split(" ").length)).toBe(2)
    await roster.locator("summary").click()
    await page.getByRole("button", { name: "Editar Calendario y duración", exact: true }).click()
    await expect(wizard).toHaveAttribute("data-season-creation-step", "advanced")
    await expect(page.locator("[data-season-creation-advanced] > details").first()).toHaveAttribute("open", "")
    const advanced = page.locator("[data-season-creation-advanced]")
    expect((await heading.boundingBox())!.height).toBeLessThanOrEqual(80)
    await advanced.locator("details > summary").first().click()
    await expect(advanced.locator("details[open]")).toHaveCount(0)
    await expect(advanced.locator("summary .league-creation-range")).toHaveText(["1–2", "3", "4–7", "8–9"])
    for (const range of await advanced.locator("summary .league-creation-range").all()) await expect(range).toBeVisible()
    await page.screenshot({ path: info.outputPath(`guided-numbered-sections-${modality}-${theme}.png`), fullPage: true })
    await page.getByRole("button", { name: "Atrás", exact: true }).last().click()
    await expect(wizard).toHaveAttribute("data-season-creation-step", "basic")
    await openSeasonAdvanced(page)
    await expect(advanced.locator(".league-creation-number")).toHaveText(["1", "2", "3", "4", "5", "6", "7", "8", "9"])
    for (const badge of await advanced.locator(".league-creation-number").all()) await expect(badge).toBeVisible()
    for (const width of [320,393]) {
      await page.setViewportSize({ width, height:852 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
    }
    const advancedAxe = await new AxeBuilder({ page }).analyze()
    expect(advancedAxe.violations.filter(item => item.impact === "serious" || item.impact === "critical")).toEqual([])
    const availability = advanced.getByRole("checkbox", { name: "Usa los horarios habituales de los jugadores para sugerir fechas al programar partidos.", exact: true })
    await expect(availability).not.toBeChecked()
    await availability.check()
    await expect(availability).toBeChecked()
    await availability.uncheck()
    const date = page.getByLabel("Fecha y hora de activación", { exact: true })
    await date.focus()
    await expect(date).toHaveValue("")
    await page.getByRole("combobox", { name: "Vueltas completas", exact: true }).selectOption("double")
    await page.getByRole("button", { name: "Atrás", exact: true }).last().click()
    await expect(page.getByText("Ajustes personalizados", { exact: true })).toBeVisible()
    await page.getByRole("button", { name: "Siguiente paso", exact: true }).click()
    await expect(summary.getByText("Doble vuelta", { exact: true })).toBeVisible()
    for (const width of [320,393]) {
      await page.setViewportSize({ width, height:852 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
    }
    const axe = await new AxeBuilder({ page }).analyze()
    expect(axe.violations.filter(item => item.impact === "serious" || item.impact === "critical")).toEqual([])
    await page.screenshot({ path: info.outputPath(`guided-review-${modality}-${theme}.png`), fullPage: true })
    await page.getByRole("button", { name: "Confirmar y crear temporada", exact: true }).click()
    await expect(page).toHaveURL("/league/home")
    const stored = await page.evaluate(() => {
      const data = JSON.parse(localStorage.getItem("smash-lob-season-data")!)
      const id = data.activeSeasonIds["league-smash-lob"]
      return { season: data.seasons.find((season: { id: string }) => season.id === id), settings: JSON.parse(localStorage.getItem("smash-lob-season-round-settings")!).find((settings: { seasonId: string }) => settings.seasonId === id) }
    })
    expect(stored.season.status).toBe("upcoming")
    expect(stored.settings.scheduleMode).toBe("double")
    expect(stored.settings.registrationFee.enabled).toBe(false)
    expect(stored.settings.requiresThreeSets).toBe(true)
    expect(stored.settings.mvpSystem).toBe("automatic_advanced")
    expect(stored.settings.calendarVisibilityMode).toBe("full")
  })
}

for (const theme of ["light", "dark"]) {
  test(`season creation separates duration and searches global opening venues (${theme})`, async ({ page }, info) => {
    await page.addInitScript(({ seasons, leagues, theme }) => {
      localStorage.setItem("smash-lob-theme-mode", theme)
      localStorage.setItem("smash-lob-visual-style", "competition")
      if (sessionStorage.getItem("qa-opening-global")) return
      sessionStorage.setItem("qa-opening-global", "1")
      localStorage.setItem("smash-lob-leagues", JSON.stringify(leagues.map(league => ({ ...league, locations: [] }))))
      localStorage.setItem("smash-lob-season-data", JSON.stringify({ seasons: seasons.map(season => ({ ...season, status: "finished" })), activeSeasonIds: { "league-smash-lob": "season-2" } }))
    }, { seasons: fixtureSeasons, leagues: fixtureLeagues, theme })
    await page.route("**/api/locations", route => route.fulfill({ json: { locations: [{ id: "qa-bilbao-global", name: "Club Zorrotza", town: "Bilbao", address: "Dirección oficial" }, { id: "qa-derio-global", name: "Club Derio", town: "Derio" }] } }))
    await page.setViewportSize({ width: 393, height: 852 })
    await page.goto("/admin/season")
    await page.getByRole("button", { name: "Configurar nueva temporada", exact: true }).click()
    await openSeasonAdvanced(page)
    await expect(page.getByText("Ubicaciones de la liga", { exact: true })).toHaveCount(0)
    const duration = page.getByRole("combobox", { name: "Tipo de duración", exact: true })
    const cycles = page.getByRole("combobox", { name: "Vueltas completas", exact: true })
    await expect(duration).toHaveValue("complete")
    await expect(cycles).toHaveValue("single")
    await cycles.selectOption("double")
    await duration.selectOption("custom")
    await expect(cycles).toHaveCount(0)
    await page.locator("[data-season-duration] input[type=number]").fill("5")
    await duration.selectOption("complete")
    await expect(cycles).toHaveValue("double")
    await page.locator("[data-season-duration]").screenshot({ path: info.outputPath(`duration-structure-${theme}.png`) })
    await page.getByRole("checkbox", { name: /^Jornada de Apertura especial/ }).check()
    await page.getByLabel("Fecha y hora de Jornada de Apertura", { exact: true }).fill("2099-10-20T09:00")
    await page.getByRole("button", { name: "Seleccionar ubicación", exact: true }).click()
    const picker = page.getByRole("dialog", { name: "Buscar ubicación", exact: true })
    await expect(picker).toBeVisible()
    await expect(picker.getByRole("button", { name: "+ Añadir nueva ubicación", exact: true })).toHaveCount(0)
    await picker.getByRole("searchbox").fill("Bilbao")
    await expect(picker.getByRole("button", { name: /Derio/ })).toHaveCount(0)
    await picker.getByRole("button", { name: "Bilbao - Club Zorrotza", exact: true }).click()
    await expect(picker).not.toBeVisible()
    await page.getByRole("button", { name: "Siguiente paso", exact: true }).click()
    const review = page.locator("[data-season-creation-summary]")
    await expect(review.getByText(/Bilbao - Club Zorrotza/)).toBeVisible()
    await expect(review.getByText("14", { exact: true })).toBeVisible()
    await expect(review.locator(".season-review-number")).toHaveCount(4)
    await review.locator("[data-season-review-roster] > summary").click()
    await expect(review.getByText("Davo", { exact: true })).toBeVisible()
    const axe = await new AxeBuilder({ page }).analyze()
    expect(axe.violations.filter(v => v.impact === "serious" || v.impact === "critical")).toEqual([])
    for (const width of [320, 393]) {
      await page.setViewportSize({ width, height: 852 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
    }
    await page.screenshot({ path: info.outputPath(`visual-review-${theme}.png`), fullPage: true })
    await review.getByRole("button", { name: "Editar Inicio y visibilidad", exact: true }).click()
    await expect(page.getByRole("button", { name: "Bilbao - Club Zorrotza", exact: true })).toBeVisible()
    await page.getByRole("button", { name: "Siguiente paso", exact: true }).click()
    await page.getByRole("button", { name: "Confirmar y crear temporada", exact: true }).click()
    await expect(page).toHaveURL("/league/home")
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("smash-lob-season-round-settings")!).find((row: { openingRoundEnabled: boolean }) => row.openingRoundEnabled))
    expect(JSON.parse(stored.openingRoundLocation).name).toBe("Club Zorrotza")
    expect(stored.scheduleMode).toBe("double")
  })
}

test("friendly match detail: directions and calendar buttons share weight, size and style, and the calendar one has its icon", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-11-20T12:00:00Z"))
  const item = {
    id: "qa-friendly", origin: "friendly", status: "scheduled", scheduledAt: "2026-11-26T16:00:00Z", resultRecordedAt: null,
    locationName: "Portugalete · Pando · Pista 1", sets: [], canManage: true, canDelete: true, leagueId: null, leagueName: null, seasonId: null, seasonName: null, round: null,
    participants: [
      { team: 1, slot: 1, displayName: "David Alonso", isCurrentUser: true, personKey: "a" },
      { team: 1, slot: 2, displayName: "Álvaro Ruiz", isCurrentUser: false, personKey: "b" },
      { team: 2, slot: 1, displayName: "Alain Alexei", isCurrentUser: false, personKey: "c" },
      { team: 2, slot: 2, displayName: "Unai García", isCurrentUser: false, personKey: "d" },
    ],
  }
  await page.route("**/api/personal-matches/qa-friendly", route => route.fulfill({ json: { item } }))
  await page.goto("/personal-matches/qa-friendly")
  const card = page.locator(".app-schedule-card")
  const directions = card.getByRole("button", { name: "Cómo llegar", exact: true })
  const calendar = card.getByRole("button", { name: "Calendario", exact: true })
  await expect(directions).toBeVisible()
  await expect(calendar).toBeVisible()
  const look = (button: typeof directions) => button.evaluate(element => { const style = getComputedStyle(element); return { size: style.fontSize, weight: style.fontWeight, height: element.getBoundingClientRect().height, width: Math.round(element.getBoundingClientRect().width) } })
  const [a, b] = [await look(directions), await look(calendar)]
  expect(b.size).toBe(a.size)
  expect(b.weight).toBe(a.weight)
  // One line each: a label that wraps makes both buttons taller (this is why the short "Calendario" is used).
  expect(b.height).toBeLessThanOrEqual(40)
  expect(Math.abs(a.height - b.height)).toBeLessThanOrEqual(1)
  expect(Math.abs(a.width - b.width)).toBeLessThanOrEqual(1)
  await expect(calendar).toHaveClass(/app-action-primary/)
  await expect(calendar.locator("svg")).toHaveCount(1)
})

test.describe("coin toss in the detail of a friendly", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      const guides = JSON.parse(localStorage.getItem("smash-lob-guided-onboarding-v1") ?? "{}")
      guides["personal-match"] = { tourKey: "personal-match", tourVersion: 1, status: "completed", completedAt: "2026-08-06T00:00:00.000Z", skippedAt: null }
      localStorage.setItem("smash-lob-guided-onboarding-v1", JSON.stringify(guides))
    })
  })
  const item = {
    id: "qa-friendly", origin: "friendly", status: "scheduled", scheduledAt: "2026-11-26T16:00:00Z", resultRecordedAt: null,
    locationName: "Portugalete · Pando · Pista 1", sets: [], canManage: true, canDelete: true, leagueId: null, leagueName: null, seasonId: null, seasonName: null, round: null,
    participants: [
      { team: 1, slot: 1, displayName: "David", isCurrentUser: true, personKey: "a" }, { team: 1, slot: 2, displayName: "Álvaro", isCurrentUser: false, personKey: "b" },
      { team: 2, slot: 1, displayName: "Alain", isCurrentUser: false, personKey: "c" }, { team: 2, slot: 2, displayName: "Unai", isCurrentUser: false, personKey: "d" },
    ],
  }

  test("is offered at any time while the time rule is switched off (even hours before the booked time)", async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-11-26T10:00:00Z"))
    await page.route("**/api/personal-matches/qa-friendly", route => route.fulfill({ json: { item } }))
    await page.route("**/api/personal-matches/qa-friendly/coin-toss", route => route.fulfill({ json: { coinToss: null, window: { state: "open", opensAt: null } } }))
    await page.goto("/personal-matches/qa-friendly")
    await expect(page.locator("[data-coin-toss-panel] [data-coin-start]")).toBeVisible()
    await expect(page.locator("[data-coin-toss-panel]")).toContainText("Tira la moneda para empezar el partido")
    await expect(page.locator("[data-coin-toss-panel]")).toContainText("toca la moneda para lanzarla")
    // No separate button: the coin is the button, and the title has the accent bar like the other panels.
    await expect(page.locator("[data-coin-toss-panel] button")).toHaveCount(1)
    expect(await page.locator("[data-coin-toss-panel] .app-panel-title").evaluate(element => getComputedStyle(element, "::before").width)).not.toBe("auto")
    await expect(page.locator("[data-coin-mini=\"spinning\"]")).toBeVisible()
  })

  const openState = { state: "open", opensAt: null }
  async function mockToss(page: import("@playwright/test").Page, matchItem: unknown, posts: Array<Record<string, unknown>>) {
    await page.clock.setFixedTime(new Date("2026-11-26T15:45:00Z"))
    await page.route("**/api/personal-matches/qa-friendly", route => route.fulfill({ json: { item: matchItem } }))
    await page.route("**/api/personal-matches/qa-friendly/coin-toss", route => {
      if (route.request().method() === "GET") return route.fulfill({ json: { coinToss: null, window: openState } })
      const body = route.request().postDataJSON()
      posts.push(body)
      return route.fulfill({ json: { coinToss: { calledHeadsTeam: body.headsTeam, result: "heads", winnerTeam: body.headsTeam, winnerChoice: null, servingTeam: null, tossCount: 1, tossedAt: "2026-11-26T15:45:00Z" }, window: openState } })
    })
  }

  /** Picks and, with the 3D coin, tosses it with the small button (the swipe has its own test). */
  async function pickAndToss(dialog: import("@playwright/test").Locator, pick: string) {
    // The 3D coin renders in software here and the small button takes a few seconds to show up.
    test.setTimeout(90_000)
    const stage = dialog.locator("[data-coin-stage]")
    await expect(stage).toHaveAttribute("data-coin-stage", /ready|fallback/, { timeout: 15000 })
    const threeD = (await stage.getAttribute("data-coin-stage")) === "ready"
    await dialog.locator(pick).click()
    if (threeD) {
      await expect(dialog.locator("[data-coin-throw-hint]")).toBeVisible()
      await dialog.locator("[data-coin-throw-button]").click()
    }
  }

  test("the 3D coin is shown (or the flat one without WebGL) and picking the lob gives the smash to the other team", async ({ page }) => {
    const posts: Array<Record<string, unknown>> = []
    await mockToss(page, item, posts)
    await page.goto("/personal-matches/qa-friendly")
    await page.locator("[data-coin-start]").click()
    const dialog = page.locator("[data-coin-toss-dialog]")
    await expect(dialog.locator("[data-coin-stage]")).toHaveAttribute("data-coin-stage", /ready|fallback/, { timeout: 15000 })
    // The person plays in team 1: picking the lob means that team 2 is the one that calls the smash.
    await pickAndToss(dialog, "[data-coin-pick=\"lob\"]")
    await expect(dialog.locator("[data-coin-result]")).toBeVisible({ timeout: 20000 })
    expect(posts).toEqual([{ action: "toss", headsTeam: 2 }])
  })

  test("tosses the coin with a swipe upwards, and the buttons come back when it has stopped", async ({ page }) => {
    // The 3D coin renders in software in the test browser: with the other tests running at the same time this one needs more than 30 seconds.
    test.setTimeout(110_000)
    const posts: Array<Record<string, unknown>> = []
    await mockToss(page, item, posts)
    await page.goto("/personal-matches/qa-friendly")
    await page.locator("[data-coin-start]").click()
    const dialog = page.locator("[data-coin-toss-dialog]")
    const stage = dialog.locator("[data-coin-stage]")
    await expect(stage).toHaveAttribute("data-coin-stage", /ready|fallback/, { timeout: 15000 })
    test.skip((await stage.getAttribute("data-coin-stage")) !== "ready", "this browser has no WebGL: the flat coin has no swipe")
    await expect(dialog).toHaveAttribute("data-coin-armed", "true")
    await dialog.locator("[data-coin-pick=\"smash\"]").click()
    // After the pick the buttons and the texts go away and only the hint (and the small button) stay.
    await expect(dialog.locator("[data-coin-throw-hint]")).toBeVisible()
    await expect(dialog.locator("[data-coin-pick]")).toHaveCount(0)
    // The finger comes first: its demonstration shows at once and the button only after a while.
    await expect(dialog.locator("[data-coin-swipe-demo]")).toBeVisible()
    await expect(dialog.locator("[data-coin-throw-button]")).toBeHidden()
    await expect(dialog.locator("[data-coin-throw-button]")).toBeVisible()
    expect(posts).toEqual([])
    // A short slow movement is not a toss, a quick swipe upwards is. The gestures are sent from inside the page with the time of each
    // event written in it, so their speed is exactly what the test says and does not depend on how busy the machine is.
    const swipe = (distance: number, pauseMs: number) => dialog.locator("[data-coin-canvas]").evaluate((canvas, [travel, pause]) => {
      const rect = canvas.getBoundingClientRect()
      const x = rect.left + rect.width / 2
      const y = rect.top + rect.height * 0.6
      const send = (type: string, offset: number, time: number) => {
        const event = new PointerEvent(type, { pointerId: 7, pointerType: "touch", isPrimary: true, bubbles: true, clientX: x, clientY: y - offset })
        Object.defineProperty(event, "timeStamp", { value: 1000 + time })
        canvas.dispatchEvent(event)
      }
      send("pointerdown", 0, 0)
      for (let step = 1; step <= 3; step++) send("pointermove", (travel * step) / 3, 16 * step)
      send("pointerup", travel, 48 + pause)
    }, [distance, pauseMs] as const)
    await swipe(20, 600)
    await page.waitForTimeout(300)
    expect(posts).toEqual([])
    await swipe(300, 0)
    await expect(dialog.locator("[data-coin-throw-hint]")).toHaveCount(0)
    await expect(dialog.locator("[data-coin-result]")).toBeVisible({ timeout: 20000 })
    expect(posts).toEqual([{ action: "toss", headsTeam: 1 }])
    await expect(dialog.locator('[data-coin-choice="serve"]')).toBeVisible()
  })

  for (const [locale, translations] of [["es", ["(remate)", "(globo)"]], ["eu", ["(errematea)", "(globoa)"]], ["en", null]] as const) {
    test(`the two picks are called Smash and Lob in every language, with their translation below (${locale})`, async ({ page }) => {
      await page.addInitScript(language => localStorage.setItem("smash-lob-locale", language), locale)
      await mockToss(page, item, [])
      await page.goto("/personal-matches/qa-friendly")
      await page.locator("[data-coin-start]").click()
      const dialog = page.locator("[data-coin-toss-dialog]")
      const smash = dialog.locator('[data-coin-pick="smash"]')
      const lob = dialog.locator('[data-coin-pick="lob"]')
      await expect(smash).toBeVisible()
      // The names of the app come first, in English, in all the languages.
      await expect(smash).toContainText("Smash")
      await expect(lob).toContainText("Lob")
      if (translations) {
        await expect(smash).toContainText(translations[0])
        await expect(lob).toContainText(translations[1])
      } else {
        // In English there is nothing to translate.
        await expect(smash).toHaveText("Smash")
        await expect(lob).toHaveText("Lob")
      }
    })
  }

  test("the card is there at once while the server answers, and its lines fill in afterwards", async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-11-26T15:45:00Z"))
    await page.route("**/api/personal-matches/qa-friendly", route => route.fulfill({ json: { item } }))
    let answer: () => void = () => {}
    const answered = new Promise<void>(resolve => { answer = resolve })
    await page.route("**/api/personal-matches/qa-friendly/coin-toss", async route => {
      await answered
      await route.fulfill({ json: { coinToss: null, window: openState } })
    })
    await page.goto("/personal-matches/qa-friendly")
    const panel = page.locator("[data-coin-toss-panel]")
    // The server has not answered: the card is already there, with its title and empty lines, and the coin cannot be pressed yet.
    await expect(panel).toBeVisible()
    await expect(panel.locator("[data-coin-panel-loading]")).toBeVisible()
    await expect(panel).toContainText("Sorteo del saque")
    await expect(panel.locator("[data-coin-open]")).toBeDisabled()
    const before = await panel.boundingBox()
    answer()
    await expect(panel.locator("[data-coin-panel-hint]")).toBeVisible()
    await expect(panel.locator("[data-coin-panel-loading]")).toHaveCount(0)
    await expect(panel.locator("[data-coin-open]")).toBeEnabled()
    // The card does not change its size when the answer arrives: nothing below it jumps.
    const after = await panel.boundingBox()
    expect(Math.abs((after?.height ?? 0) - (before?.height ?? 0))).toBeLessThanOrEqual(2)
  })

  test("a friendly brings its toss with the data of the match: the card has its text without a request of its own", async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-11-26T15:45:00Z"))
    const toss = { calledHeadsTeam: 1, result: "tails", winnerTeam: 2, winnerChoice: "serve", servingTeam: 2, tossCount: 1, tossedAt: "2026-11-26T15:45:00Z" }
    await page.route("**/api/personal-matches/qa-friendly", route => route.fulfill({ json: { item, coinToss: toss } }))
    // The request of the card itself never answers: what it shows must come from the data of the match.
    await page.route("**/api/personal-matches/qa-friendly/coin-toss", () => new Promise(() => undefined))
    await page.goto("/personal-matches/qa-friendly")
    const panel = page.locator("[data-coin-toss-panel]")
    await expect(panel.locator("[data-coin-panel-main]")).toHaveText("Alain y Unai empiezan sacando")
    await expect(panel.locator("[data-coin-panel-loading]")).toHaveCount(0)
  })

  test("the card is not left loading when the server says the person cannot see it", async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-11-26T15:45:00Z"))
    await page.route("**/api/personal-matches/qa-friendly", route => route.fulfill({ json: { item } }))
    await page.route("**/api/personal-matches/qa-friendly/coin-toss", route => route.fulfill({ status: 403, json: { error: "forbidden" } }))
    await page.goto("/personal-matches/qa-friendly")
    await expect(page.locator("[data-coin-toss-panel]")).toHaveCount(0)
    await expect(page.locator("[data-coin-panel-loading]")).toHaveCount(0)
  })

  test("keeps asking who calls the smash when the person does not play the match", async ({ page }) => {
    const posts: Array<Record<string, unknown>> = []
    await mockToss(page, { ...item, participants: item.participants.map(participant => ({ ...participant, isCurrentUser: false })) }, posts)
    await page.goto("/personal-matches/qa-friendly")
    await page.locator("[data-coin-start]").click()
    const dialog = page.locator("[data-coin-toss-dialog]")
    await expect(dialog.getByRole("heading", { name: "¿Quién canta smash?" })).toBeVisible()
    await expect(dialog.locator("[data-coin-pick]")).toHaveCount(0)
    await pickAndToss(dialog, "[data-coin-call=\"2\"]")
    await expect(dialog.locator("[data-coin-result]")).toBeVisible({ timeout: 20000 })
    expect(posts).toEqual([{ action: "toss", headsTeam: 2 }])
  })

  test("tosses and lets the winner pick serve or return, on one screen with the result", async ({ page }) => {
    // The whole flow: toss, choices, two seconds of result, the screen closing into the panel and opening again.
    test.setTimeout(75_000)
    await page.clock.setFixedTime(new Date("2026-11-26T15:45:00Z"))
    await page.route("**/api/personal-matches/qa-friendly", route => route.fulfill({ json: { item } }))
    const open = { state: "open", opensAt: null }
    let toss: Record<string, unknown> | null = null
    const posts: Array<Record<string, unknown>> = []
    await page.route("**/api/personal-matches/qa-friendly/coin-toss", route => {
      if (route.request().method() === "GET") return route.fulfill({ json: { coinToss: toss, window: open } })
      const body = route.request().postDataJSON()
      posts.push(body)
      if (body.action === "toss") toss = { calledHeadsTeam: body.headsTeam, result: "tails", winnerTeam: body.headsTeam === 1 ? 2 : 1, winnerChoice: null, servingTeam: null, tossCount: 1, tossedAt: "2026-11-26T15:45:00Z" }
      else toss = { ...toss, winnerChoice: body.choice, servingTeam: body.choice === "serve" ? 2 : 1 }
      return route.fulfill({ json: { coinToss: toss, window: open } })
    })
    // Competition repaints dark and white utilities and its cards must not trap the screen: the toss covers the whole viewport in dark.
    await page.addInitScript(() => localStorage.setItem("smash-lob-visual-style", "competition"))
    await page.goto("/personal-matches/qa-friendly")
    await page.locator("[data-coin-start]").click()
    const dialog = page.locator("[data-coin-toss-dialog]")
    const box = await dialog.boundingBox()
    const viewport = page.viewportSize()!
    expect(box).toMatchObject({ x: 0, y: 0, width: viewport.width, height: viewport.height })
    expect(await dialog.evaluate(element => getComputedStyle(element).backgroundColor)).toBe("rgb(10, 10, 10)")
    expect(await dialog.getByRole("button", { name: "Cerrar" }).evaluate(element => getComputedStyle(element).color)).toBe("rgb(255, 255, 255)")
    await expect(dialog.getByRole("heading", { name: "¿Qué elige tu equipo?" })).toBeVisible()
    // The app knows who is holding the phone: it asks what their team picks (team 1: David y Álvaro).
    await expect(dialog).toContainText("David y Álvaro")
    // Team 1 picks the smash (heads); it comes out lob (tails), so team 2 wins.
    await pickAndToss(dialog, '[data-coin-pick="smash"]')
    await expect(dialog.locator('[data-coin-result="tails"]')).toBeVisible({ timeout: 20000 })
    // The result and the choice are on the same screen: who won, and what they pick (there is no side to pick).
    await expect(dialog.locator("[data-coin-winner]")).toHaveText("Ganan Alain y Unai")
    await expect(dialog.locator("[data-coin-choice]")).toHaveCount(2)
    await expect(dialog.locator('[data-coin-choice="serve"]')).toContainText(/empiezan sacando/i)
    await expect(dialog.locator('[data-coin-choice="return"]')).toContainText(/empiezan restando/i)
    await dialog.locator('[data-coin-choice="serve"]').click()
    // Right after choosing, the screen closes into the panel: there is no screen of result in between.
    await expect(dialog).toHaveCount(0, { timeout: 15000 })
    expect(posts).toEqual([{ action: "toss", headsTeam: 1 }, { action: "choose", choice: "serve" }])
    // The panel shows the choice of who won the coin in big and what is left for the other team below, with the short names.
    await expect(page.locator("[data-coin-panel-main]")).toHaveText("Alain y Unai empiezan sacando")
    await expect(page.locator("[data-coin-panel-detail]")).toHaveText("David y Álvaro restan")
    await expect(page.locator('[data-coin-mini="tails"]')).toBeVisible()
    // While it is being tested, pressing the coin opens the full screen again, where the toss can be repeated.
    await page.locator("[data-coin-open]").click()
    // Reopened by hand, it shows who serves first (the pair in the plural, the names on one line) and offers to repeat.
    await expect(dialog.locator('[data-coin-serving="2"]')).toHaveText("Alain y Unai")
    await expect(dialog).toContainText(/sacan primero/i)
    await expect(dialog).toContainText("David y Álvaro restan")
    await dialog.locator("[data-coin-repeat]").click()
    await expect(dialog.locator("[data-coin-pick=\"smash\"]")).toBeVisible()
    // Without a new toss it does not close by itself (it was reopened by hand): closing is with its button.
    await dialog.getByRole("button", { name: "Cerrar" }).click()
    await expect(dialog).toHaveCount(0, { timeout: 5000 })
  })
})

test("league match detail shows the coin toss to who can manage the match", async ({ page }) => {
  await page.route("**/api/matches/season-2-round-4-match-1/coin-toss", route => route.fulfill({ json: { coinToss: null, window: { state: "open", opensAt: null } } }))
  await page.goto("/match/season-2-round-4-match-1")
  await expect(page.locator("[data-coin-toss-panel]")).toContainText("Sorteo del saque")
  await expect(page.locator("[data-coin-toss-panel] [data-coin-start]")).toBeVisible()
})

test("notification settings show six grouped switches and a note about the required notices", async ({ page }) => {
  let saved: Record<string, boolean> | null = null
  await page.route("**/api/notifications/preferences**", route => {
    if (route.request().method() === "POST") {
      saved = route.request().postDataJSON().preferences
      return route.fulfill({ json: { preferences: saved, isConfigured: true } })
    }
    return route.fulfill({ json: { preferences: { match_upcoming: false, match_coin_toss: true }, isConfigured: true } })
  })
  await page.goto("/settings/notifications")
  const groups = page.locator("[data-notification-group]")
  await expect(groups).toHaveCount(6)
  await expect(groups.getByRole("switch")).toHaveCount(6)
  for (const toggle of await groups.getByRole("switch").all()) await expect(toggle).toHaveAttribute("aria-checked", "true")
  await page.locator("#before-play").getByRole("switch").click()
  await expect(page.locator("#before-play").getByRole("switch")).toHaveAttribute("aria-checked", "false")
  expect(saved).toMatchObject({ match_upcoming: false, match_coin_toss: false, match_chat: true })
  await expect(page.locator("[data-required-note]")).toContainText("Novedades de la liga")
  await expect(page.locator("[data-required-notification]")).toHaveCount(0)
})

test("the guide of a friendly only walks the parts the person can see", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-11-20T12:00:00Z"))
  const item = {
    id: "qa-friendly", origin: "friendly", status: "scheduled", scheduledAt: "2026-11-26T16:00:00Z", resultRecordedAt: null,
    locationName: "Portugalete · Pando · Pista 1", sets: [], canManage: true, canDelete: true, leagueId: null, leagueName: null, seasonId: null, seasonName: null, round: null,
    participants: [
      { team: 1, slot: 1, displayName: "David Alonso", isCurrentUser: true, personKey: "a" },
      { team: 1, slot: 2, displayName: "Álvaro Ruiz", isCurrentUser: false, personKey: "b" },
      { team: 2, slot: 1, displayName: "Alain Alexei", isCurrentUser: false, personKey: "c" },
      { team: 2, slot: 2, displayName: "Unai García", isCurrentUser: false, personKey: "d" },
    ],
  }
  await page.route("**/api/personal-matches/qa-friendly", route => route.fulfill({ json: { item } }))
  await page.route("**/api/personal-matches/qa-friendly/coin-toss", route => route.fulfill({ json: { coinToss: null, window: { state: "open", opensAt: null } } }))
  await page.goto("/personal-matches/qa-friendly?tour=personal-match")
  const dialog = page.getByRole("dialog")
  const seen: string[] = []
  for (let step = 0; step < 12; step++) {
    await expect(dialog.getByRole("heading").first()).toBeVisible()
    seen.push((await dialog.getByRole("heading").first().innerText()).trim())
    const finish = dialog.getByRole("button", { name: "Terminar" })
    if (await finish.count()) { await finish.click(); break }
    await dialog.getByRole("button", { name: "Siguiente" }).click()
  }
  await expect(dialog).toHaveCount(0)
  expect(seen).toEqual(expect.arrayContaining(["Estado del amistoso", "Parejas y marcador", "Jugadores del amistoso", "Resultado", "Un amistoso es personal", "Eliminar el partido"]))
  expect(seen.length).toBeGreaterThanOrEqual(6)
  console.log("friendly guide steps:", seen.join(" | "))
})
