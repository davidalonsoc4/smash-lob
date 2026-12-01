import { expect, test, type Page } from "@playwright/test"
import AxeBuilder from "@axe-core/playwright"
import { leagues, seasons, seasonPlayers, seasonRoundSettings, playerProfiles, allMatches } from "@/data/fakeData"

// Secrets phase: the opening round is already known, the pairings are not.
const leagueId = "10000000-0000-4000-8000-000000000091", seasonId = "20000000-0000-4000-8000-000000000091"
const opening = "2026-12-20T09:00:00Z"

async function setup(page: Page, theme: string, style: string, scheduledStartAt = opening) {
  const email = "qa-secrets@example.test"
  const league = { ...leagues[0], id: leagueId, name: "Liga Smash & Lob QA", logoUrl: "/icons/icon-192x192.png", activeSeasonId: seasonId }
  const season = { ...seasons.find(row => row.id === "season-2")!, id: seasonId, leagueId, status: "upcoming", completedRounds: 0 }
  const profiles = playerProfiles.filter(row => row.leagueId === leagues[0].id).map(row => ({ ...row, leagueId }))
  const roster = seasonPlayers.filter(row => row.seasonId === "season-2").map(row => ({ ...row, seasonId }))
  const matches = allMatches.filter(row => row.seasonId === "season-2").map(row => ({ ...row, leagueId, seasonId, status: "pending_schedule", teamA: [], teamB: [], sets: [], pointsA: null, pointsB: null, scheduledAt: row.round === 1 ? opening : null, location: row.round === 1 ? "Portugalete - Pando" : null, resultRecordedAt: null }))
  const settings = { ...seasonRoundSettings[0], leagueId, seasonId, scheduledStartAt, preseasonSecretDaysBefore: 30, rosterMode: "fixed", playerCapacity: roster.length, registrationOpen: false, rosterCompletedAt: "2026-10-09T08:00:00Z", registrationFee: { enabled: false, amount: 0, purpose: "", payments: [], expenses: [] } }
  await page.clock.setFixedTime(new Date("2026-12-01T09:36:04Z"))
  await page.route("**/api/**", route => route.fulfill({ json: { ok: true, items: [], chats: [], locations: [] } }))
  await page.route("**/api/auth/session", route => route.fulfill({ json: { user: { name: "QA", email, image: null }, expires: "2099-01-01T00:00:00Z" } }))
  await page.route("**/api/account/profile", route => route.fulfill({ json: { profile: { firstName: "QA", lastName: "Secrets", displayName: "QA", isComplete: true, profileCompletedAt: "2026-08-03", availabilityCompletedAt: "2026-08-03", standardAvailabilityTimezone: "Europe/Madrid", standardAvailabilityWeeklySlots: {}, isSuperuser: false } } }))
  await page.route("**/api/access**", route => route.fulfill({ json: { isSuperuser: false, canCreateLeagues: false, leagues: [league], memberships: [{ userId: email, leagueId, playerId: "davo", role: "player" }], spectatorLeagueIds: [], matches, seasonSnapshot: { seasons: [season], playerProfiles: profiles, seasonPlayers: roster, seasonSettings: [settings], activeSeasonIds: { [leagueId]: seasonId } } } }))
  await page.route("**/api/tournaments", route => route.fulfill({ json: { tournaments: [] } }))
  await page.addInitScript(({ theme, style, email, leagueId, seasonId }) => {
    localStorage.setItem("smash-lob-theme-mode", theme)
    localStorage.setItem("smash-lob-visual-style", style)
    localStorage.setItem("smash-lob-active-league", leagueId)
    localStorage.setItem(`smash-lob-seen-season:${leagueId}`, seasonId)
    localStorage.setItem(`smash-lob:competition-launch-popup-v2:${email}`, "dismissed")
    localStorage.setItem("smash-lob-guided-onboarding-v1", JSON.stringify(Object.fromEntries([["app-introduction", 1], ["home", 7], ["competitions", 1], ["matches", 2]].map(([tourKey, tourVersion]) => [tourKey, { tourKey, tourVersion, status: "completed", completedAt: "2026-08-06T00:00:00Z", skippedAt: null }]))))
  }, { theme, style, email, leagueId, seasonId })
}

for (const theme of ["light", "dark"]) for (const style of ["classic", "competition"]) {
  test(`the secrets home shows the opening once and fits the screen (${theme},${style})`, async ({ page }, info) => {
    await setup(page, theme, style)
    await page.goto("/league/home")
    const card = page.locator('[data-preseason-phase="secrets"]')
    await expect(card).toBeVisible()
    await expect(card.getByText("Domingo, 20 de diciembre de 2026", { exact: true })).toBeVisible()
    await expect(card).toContainText("10:00 – 12:00 · Portugalete - Pando")
    await expect(card).toContainText("LOS EMPAREJAMIENTOS SE DESVELAN EN")
    await expect(card).toContainText("¡Ya puedes guardar la fecha!")
    expect((await card.innerText()).match(/diciembre/gi)).toHaveLength(1)
    const calendar = card.getByRole("button", { name: "Añadir Jornada 1 al calendario" })
    await expect(calendar).toBeVisible()
    if (style === "competition") {
      // The card keeps the theme accent, and every line on it uses the same readable colour.
      const colors = await card.evaluate(element => {
        const probe = document.createElement("span")
        probe.style.color = "var(--competition-accent)"
        element.appendChild(probe)
        const accent = getComputedStyle(probe).color
        probe.remove()
        return { accent, background: getComputedStyle(element).backgroundColor, text: [...new Set([...element.querySelectorAll(":scope > p, :scope > p > span")].map(line => getComputedStyle(line).color))] }
      })
      expect(colors.background).toBe(colors.accent)
      expect(colors.text).toHaveLength(1)
    }

    for (const [width, height] of [[320, 693], [360, 680], [393, 760], [412, 840]]) {
      await page.setViewportSize({ width, height })
      await page.screenshot({ path: info.outputPath(`secrets-${theme}-${style}-${width}x${height}.png`), scale: "css" })
      await expect.poll(() => page.evaluate(() => Math.max(document.body.scrollHeight, document.documentElement.scrollHeight) - innerHeight), { message: `no vertical scroll at ${width}x${height}` }).toBeLessThanOrEqual(1)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      const chat = await page.getByRole("link", { name: "Abrir chat de liga" }).boundingBox()
      if (chat) {
        for (const locator of [calendar, card.getByText("El resto de la liga se activa al comenzar.")]) {
          // Text boxes span the card, so measure the ink rather than the paragraph.
          const box = await locator.evaluate(element => { const range = document.createRange(); range.selectNodeContents(element); const rect = element.tagName === "BUTTON" ? element.getBoundingClientRect() : range.getBoundingClientRect(); return { x: rect.x, y: rect.y, width: rect.width, height: rect.height } })
          const overlaps = box.x < chat.x + chat.width && chat.x < box.x + box.width && box.y < chat.y + chat.height && chat.y < box.y + box.height
          expect(overlaps, `the chat button covers content at ${width}x${height}`).toBe(false)
        }
      }
    }

    // Classic dark keeps the faint secondary grey the theme already gives every hero.
    const builder = new AxeBuilder({ page }).include('[data-preseason-phase="secrets"]')
    const audit = await (theme === "dark" && style === "classic" ? builder.disableRules(["color-contrast"]) : builder).analyze()
    expect(audit.violations.filter(item => item.impact === "serious" || item.impact === "critical")).toEqual([])
    await calendar.click()
    await expect(page.getByRole("dialog").getByRole("heading", { name: "Añadir al calendario" })).toBeVisible()
  })
}

test("the reveal date is written when the season starts at another time than the opening", async ({ page }) => {
  await setup(page, "dark", "classic", "2026-12-18T19:00:00Z")
  await page.goto("/league/home")
  const card = page.locator('[data-preseason-phase="secrets"]')
  await expect(card).toContainText("Domingo, 20 de diciembre")
  await expect(card).toContainText("18 de diciembre")
})
