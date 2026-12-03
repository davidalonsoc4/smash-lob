import { expect, test, type Page } from "@playwright/test"
import AxeBuilder from "@axe-core/playwright"
import { leagues, seasons, seasonPlayers, seasonRoundSettings, playerProfiles, allMatches } from "@/data/fakeData"

const leagueId="10000000-0000-4000-8000-000000000072", seasonId="20000000-0000-4000-8000-000000000072"
const archivedSeasonId="20000000-0000-4000-8000-000000000073"
async function setup(page:Page,theme:string,style:string,canCreate=true,archive=false,appAdmin=false,extraLeague=false) {
  let upcoming=false,windowed=false,advanced=false
  let role: "player" | "admin" = "admin"
  const league={...leagues[0],id:leagueId,name:"Liga Azul QA",accentColor:"#26b6ce",activeSeasonId:seasonId}
  const season={...seasons.find(row=>row.id==="season-2")!,id:seasonId,leagueId,totalRounds:12,completedRounds:1}
  const profiles=playerProfiles.filter(row=>row.leagueId===leagues[0].id).map(row=>({...row,leagueId}))
  const roster=seasonPlayers.filter(row=>row.seasonId==="season-2").map(row=>({...row,seasonId}))
  const matches=allMatches.filter(row=>row.seasonId==="season-2").map(row=>({...row,leagueId,seasonId,status:row.round===1?"finished":"scheduling",sets:row.round===1?[{a:6,b:4}]:[],pointsA:row.round===1?1:null,pointsB:row.round===1?0:null,scheduledAt:null,resultRecordedAt:row.round===1?"2026-10-09T10:00:00Z":null}))
  const settings=()=>({...seasonRoundSettings[0],leagueId,seasonId,mvpSystem:advanced?"automatic_advanced":seasonRoundSettings[0].mvpSystem,roundWindowMode:windowed?"fixed-days":"none",roundWindowDays:windowed?7:null,seasonStartsAt:windowed?"2026-10-09":null,manualActiveRound:windowed?null:2,scheduledStartAt:upcoming?"2026-10-20T08:00:00Z":null,rosterMode:"fixed",playerCapacity:8,registrationOpen:false,rosterCompletedAt:"2026-10-09T08:00:00Z",openingRoundEnabled:false,calendarVisibilityMode:"full",resultConfirmationMode:"none",registrationFee:{enabled:false,amount:0,purpose:"",payments:[],expenses:[]}})
  await page.clock.setFixedTime(new Date("2026-10-16T12:00:00Z"))
  await page.route("**/api/**",route=>route.fulfill({json:{ok:true,items:[],chats:[],locations:[]}}))
  await page.route("**/api/auth/session",route=>route.fulfill({json:{user:{name:"QA",email:"qa-experience@example.test",image:null},expires:"2099-01-01T00:00:00Z"}}))
  await page.route("**/api/account/profile",route=>route.fulfill({json:{profile:{firstName:"QA",lastName:"Experience",displayName:"QA",isComplete:true,profileCompletedAt:"2026-08-03",availabilityCompletedAt:"2026-08-03",standardAvailabilityTimezone:"Europe/Madrid",standardAvailabilityWeeklySlots:{},isSuperuser:false}}}))
  await page.route("**/api/access**",route=>route.fulfill({json:{isSuperuser:false,isAppAdmin:appAdmin,canCreateLeagues:canCreate,leagues:[league,...(extraLeague?[{...league,id:"league-b",name:"Liga B QA",activeSeasonId:null}]:[])],memberships:[{userId:"qa-experience@example.test",leagueId,playerId:"davo",role:upcoming?"player":role},...(extraLeague?[{userId:"qa-experience@example.test",leagueId:"league-b",playerId:"davo-b",role:"player"}]:[])],spectatorLeagueIds:[],matches,seasonSnapshot:{seasons:[{...season,status:upcoming?"upcoming":"active"}, ...(archive ? [{...season,id:archivedSeasonId,status:"finished"}] : [])],playerProfiles:profiles,seasonPlayers:roster,seasonSettings:[settings()],activeSeasonIds:{[leagueId]:seasonId}}}}))
  await page.route("**/api/personal-matches?**",route=>route.fulfill({json:{items:[],upcoming:[],hasMore:false,nextOffset:null}}))
  await page.route("**/api/tournaments",route=>route.fulfill({json:{tournaments:[]}}))
  await page.addInitScript(({theme,style})=>{
    localStorage.setItem("smash-lob-theme-mode",theme);localStorage.setItem("smash-lob-visual-style",style)
    localStorage.setItem("smash-lob:competition-launch-popup-v2:qa-experience@example.test","dismissed")
    localStorage.setItem("smash-lob-guided-onboarding-v1",JSON.stringify(Object.fromEntries([["app-introduction",1],["home",7],["competitions",1],["matches",2],["ranking",2],["match",1],["chats",1],["settings",1]].map(([tourKey,tourVersion])=>[tourKey,{tourKey,tourVersion,status:"completed",completedAt:"2026-08-06T00:00:00Z",skippedAt:null}]))))
  },{theme,style})
  return {setUpcoming:()=>{upcoming=true},setWindowed:()=>{windowed=true},setRole:(next: "player" | "admin")=>{role=next},setAdvanced:()=>{advanced=true},matches,league}
}

for (const scheduled of [false, true]) {
  test(`web and PWA start in Mis Competiciones with one ${scheduled ? "locked" : "active"} league`, async ({ page }) => {
    const { league, setUpcoming } = await setup(page, "dark", "classic")
    if (scheduled) setUpcoming()
    await page.addInitScript(id => localStorage.setItem("smash-lob-active-league", id), league.id)
    for (const entry of ["/", "/launch?source=pwa"]) {
      await page.goto(entry)
      await expect(page).toHaveURL("/leagues")
      await expect(page.getByRole("heading", { name: "Mis Competiciones", exact: true })).toBeVisible()
      await expect(page.locator("[data-countdown-home]")).toHaveCount(0)
    }
    await page.getByRole("button", { name: /Entrar en Liga Azul QA/ }).click()
    await expect(page).toHaveURL("/league/home")
    await expect(page.locator('[data-preseason-phase="locked"]')).toHaveCount(scheduled ? 1 : 0)
    await page.reload()
    await expect(page).toHaveURL("/league/home")
    await expect(page.locator('[data-tour="home-header"]')).toBeVisible()
    if (!scheduled) {
      await page.goto(`/open?${new URLSearchParams({ leagueId: league.id, target: "/" })}`)
      await expect(page).toHaveURL("/league/home")
    }
  })
}

for (const saveData of [false, true]) {
  test(`Mis Competiciones paints first and reuses the deferred league load (saveData=${saveData})`, async ({ page }) => {
    const { league } = await setup(page, "dark", "classic")
    await page.addInitScript(save => Object.defineProperty(navigator, "connection", { value: { saveData: save, effectiveType: "4g" } }), saveData)
    let release!: () => void
    const pending = new Promise<void>(resolve => { release = resolve })
    let overviewReads = 0, fullReads = 0
    await page.route("**/api/access", async route => {
      if (route.request().headers()["x-smash-lob-access-scope"] === "overview") {
        overviewReads++
        const season = { id: seasonId, leagueId, name: "Temporada ligera", status: "active", totalRounds: 12, completedRounds: 1 }
        return route.fulfill({ json: {
          isSuperuser: false, canCreateLeagues: true, leagues: [league], spectatorLeagueIds: [],
          memberships: [{ userId: "qa-experience@example.test", leagueId, playerId: "davo", role: "admin" }],
          overview: { activeSeasons: { [leagueId]: season }, startsAt: {}, revealedThrough: { [seasonId]: 12 }, activity: [] },
        } })
      }
      fullReads++
      await pending
      return route.fallback()
    })
    let releaseNavigation!: () => void
    const navigationPending = new Promise<void>(resolve => { releaseNavigation = resolve })
    if (saveData) {
      await page.route("**/league/home**", async route => {
        await navigationPending
        return route.fallback()
      })
    }
    try {
      await page.goto("/leagues")
      await expect(page.getByText("Temporada ligera", { exact: true })).toBeVisible()
      expect(overviewReads).toBe(1)
      expect(fullReads).toBe(0)
      if (saveData) {
        await page.waitForTimeout(1_800)
        expect(fullReads).toBe(0)
      } else {
        await expect.poll(() => fullReads).toBe(1)
        await expect(page.getByText("Temporada ligera", { exact: true })).toBeVisible()
      }
      await page.getByRole("button", { name: /Entrar en Liga Azul QA/ }).click()
      await expect.poll(() => fullReads).toBe(1)
      releaseNavigation()
      await expect(page).toHaveURL("/league/home")
      await expect(page.locator('[data-tour="home-header"]')).toHaveCount(0)
    } finally {
      releaseNavigation()
      release()
    }
    await expect(page.locator('[data-tour="home-header"]')).toBeVisible()
    expect(fullReads).toBe(1)
  })
}

test("personal matches and profile keep the app visible with compact league access", async ({ page }) => {
  const { league } = await setup(page, "dark", "competition")
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.addInitScript(() => Object.defineProperty(navigator, "connection", { value: { saveData: true, effectiveType: "4g" } }))
  let fullReads = 0
  let releaseFull!: () => void
  const fullPending = new Promise<void>(resolve => { releaseFull = resolve })
  let releaseProfileRoute!: () => void
  let profileRouteRequested!: () => void
  const profileRoutePending = new Promise<void>(resolve => { releaseProfileRoute = resolve })
  const profileRouteStarted = new Promise<void>(resolve => { profileRouteRequested = resolve })
  await page.route("**/personal-matches/profile**", async route => {
    if (route.request().headers().rsc === "1") {
      profileRouteRequested()
      await profileRoutePending
    }
    return route.fallback()
  })
  await page.route("**/api/access", async route => {
    if (route.request().headers()["x-smash-lob-access-scope"] !== "overview") {
      fullReads += 1
      await fullPending
      return route.fallback()
    }
    const season = { id: seasonId, leagueId, name: "Temporada ligera", status: "active", totalRounds: 12, completedRounds: 1 }
    return route.fulfill({ json: {
      isSuperuser: false, canCreateLeagues: true, leagues: [league], spectatorLeagueIds: [],
      memberships: [{ userId: "qa-experience@example.test", leagueId, playerId: "davo", role: "admin" }],
      overview: { activeSeasons: { [leagueId]: season }, startsAt: {}, revealedThrough: { [seasonId]: 12 }, activity: [] },
    } })
  })
  const match = { id: "qa-stable-history", origin: "friendly", status: "finished", scheduledAt: "2026-10-15T10:00:00Z",
    resultRecordedAt: "2026-10-15T11:00:00Z", locationName: "Pista de prueba", sets: [{ a: 6, b: 3 }],
    participants: [{ team: 1, slot: 1, displayName: "QA estable", isCurrentUser: true }],
  }
  await page.route("**/api/personal-matches?**", route => route.fulfill({ json: { items: [match], upcoming: [], hasMore: false, nextOffset: null } }))
  try {
    await page.goto("/leagues")
    const nav = page.getByRole("navigation", { name: "Navegación global" })
    await expect(page.getByText("QA estable", { exact: true })).toBeVisible()
    await page.evaluate(() => {
      const watch = new MutationObserver(() => {
        if (!document.querySelector(".app-shell-frame")?.getClientRects().length || document.querySelector('[aria-label="Cargando Smash & Lob"]')?.getClientRects().length) {
          document.body.dataset.shellDisappeared = "true"
        }
      })
      watch.observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "style"] })
    })
    await nav.getByRole("link", { name: "Mis partidos", exact: true }).click()
    await expect(page.getByRole("heading", { name: "Mis partidos", exact: true })).toBeVisible()
    await expect(page.getByText("QA estable", { exact: true })).toBeVisible()
    await expect(page.locator("[data-card-list-enter]")).toHaveCount(0)
    await nav.getByRole("link", { name: "Mi perfil", exact: true }).click()
    await profileRouteStarted
    await expect(page.getByRole("heading", { name: "Mis partidos", exact: true })).toBeVisible()
    releaseProfileRoute()
    await expect(page.locator("[data-personal-profile-sections]")).toBeVisible()
    await nav.getByRole("link", { name: "Mis partidos", exact: true }).click()
    await expect(page.getByText("QA estable", { exact: true })).toBeVisible()
    await expect(page.locator("body")).not.toHaveAttribute("data-shell-disappeared", "true")
    expect(fullReads).toBe(0)
  } finally {
    releaseProfileRoute()
    releaseFull()
  }
})

test("global friendly detail and reopened chat stay usable while reads are pending", async ({ page }) => {
  await setup(page, "dark", "competition")
  const id = "qa-warm-friendly"
  const match = {
    id, origin: "friendly", status: "scheduled", scheduledAt: "2026-10-19T10:00:00Z",
    locationName: "Pista de prueba", sets: [], canManage: true,
    participants: [{ team: 1, slot: 1, displayName: "QA amistoso", isCurrentUser: true }],
  }
  await page.route("**/api/personal-matches?**", route => route.fulfill({ json: { items: [], upcoming: [match], hasMore: false, nextOffset: null } }))
  let releaseDetail!: () => void
  const detailPending = new Promise<void>(resolve => { releaseDetail = resolve })
  await page.route(`**/api/personal-matches/${id}`, async route => {
    await detailPending
    return route.fulfill({ json: { item: match } })
  })
  let releaseChat!: () => void
  const chatPending = new Promise<void>(resolve => { releaseChat = resolve })
  let chatReads = 0
  await page.route(`**/api/personal-matches/${id}/chat`, async route => {
    if (route.request().method() === "GET" && ++chatReads > 1) await chatPending
    return route.fulfill({ json: { match, currentUserId: "qa-user", participants: [], readOnly: false,
      messages: [{ id: "first", sender_user_id: "other", sender_display_name: "QA", body: "Mensaje guardado", created_at: "2026-10-15T10:00:00Z" }],
    } })
  })
  try {
    await page.goto("/leagues")
    await page.getByRole("link", { name: "Abrir partido de Amistoso" }).click()
    await expect(page.getByRole("heading", { name: "Partido", exact: true })).toBeVisible()
    await expect(page.getByText("QA amistoso", { exact: true }).first()).toBeVisible()
    await expect(page.getByText("Cargando partido...")).toHaveCount(0)
    releaseDetail()
    await page.getByRole("link", { name: "Abrir chat del partido" }).click()
    await expect(page.getByText("Mensaje guardado")).toBeVisible()
    await page.getByRole("link", { name: "Abrir detalle del partido" }).click()
    await page.getByRole("link", { name: "Abrir chat del partido" }).click()
    await expect.poll(() => chatReads).toBe(2)
    await expect(page.getByText("Mensaje guardado")).toBeVisible()
    await page.getByPlaceholder("Escribe un mensaje…").fill("Borrador de prueba")
    await expect(page.getByRole("button", { name: "Enviar mensaje" })).toBeEnabled()
    releaseChat()
    await expect(page.getByPlaceholder("Escribe un mensaje…")).toHaveValue("Borrador de prueba")
  } finally {
    releaseDetail()
    releaseChat()
  }
})

test("shows the league match before personal history and updates when it arrives", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" })
  const { league, matches } = await setup(page, "dark", "classic")
  const season = { id: seasonId, leagueId, name: "Temporada ligera", status: "active", totalRounds: 12, completedRounds: 1 }
  const leagueMatch = {
    id: matches[0].id, origin: "league", status: "scheduled", scheduledAt: "2026-10-16T19:00:00Z",
    resultRecordedAt: null, locationName: null, sets: [], canManage: true, canDelete: false,
    leagueId, leagueName: league.name, seasonId, seasonName: season.name, round: 2,
    participants: [
      { team: 1, slot: 1, displayName: "QA Jugador", isCurrentUser: true },
      { team: 2, slot: 1, displayName: "Rival Liga QA", isCurrentUser: false },
    ],
  }
  await page.route("**/api/access", route => {
    if (route.request().headers()["x-smash-lob-access-scope"] !== "overview") return route.fallback()
    return route.fulfill({ json: {
      isSuperuser: false, canCreateLeagues: true, leagues: [league], spectatorLeagueIds: [],
      memberships: [{ userId: "qa-experience@example.test", leagueId, playerId: "davo", role: "admin" }],
      overview: { activeSeasons: { [leagueId]: season }, startsAt: {}, revealedThrough: { [seasonId]: 12 }, activity: [leagueMatch] },
    } })
  })
  let release!: () => void
  const pending = new Promise<void>(resolve => { release = resolve })
  await page.route("**/api/personal-matches?**", async route => {
    await pending
    const friendly = {
      ...leagueMatch, id: "friendly-qa", origin: "friendly", scheduledAt: "2026-10-16T15:00:00Z",
      leagueId: null, leagueName: null, seasonId: null, seasonName: null, round: null,
      participants: [leagueMatch.participants[0], { ...leagueMatch.participants[1], displayName: "Rival Amistoso QA" }],
    }
    return route.fulfill({ json: { items: [], upcoming: [friendly], hasMore: false, nextOffset: null } })
  })
  await page.addInitScript(() => document.addEventListener("animationstart", event => {
    if (event.animationName === "content-enter" && (event.target as HTMLElement).querySelector("[data-personal-match-origin]")) {
      document.documentElement.dataset.activityEntrances = String(Number(document.documentElement.dataset.activityEntrances ?? 0) + 1)
    }
  }))
  try {
    await page.goto("/leagues")
    await expect(page.getByText("Rival Liga QA", { exact: true })).toBeVisible()
    await expect(page.locator("html")).toHaveAttribute("data-activity-entrances", "1")
    await expect(page.getByRole("button", { name: "Abrir partido de Liga Azul QA" })).toBeEnabled()
  } finally {
    release()
  }
  await expect(page.getByText("Rival Amistoso QA", { exact: true })).toBeVisible()
  await expect(page.getByText("Rival Liga QA", { exact: true })).toHaveCount(0)
  await expect(page.locator("html")).toHaveAttribute("data-activity-entrances", "1")
})
test("competitions stagger and respect reduced motion", async ({ page }) => {
  await setup(page, "dark", "competition")
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.goto("/leagues")
  const card = page.getByRole("button", { name: "Entrar en Liga Azul QA" })
  await expect(card).toHaveCSS("animation-name", "content-enter")
  await expect(card).toHaveCSS("animation-duration", "0.21s")
  await expect(card).toHaveCSS("animation-delay", "0.055s")
  await page.emulateMedia({ reducedMotion: "reduce" })
  await expect(card).toHaveCSS("animation-name", "none")

  await page.emulateMedia({ reducedMotion: "no-preference" })
  const nav = page.getByRole("navigation", { name: "Navegación global" })
  await nav.getByRole("link", { name: "Mis partidos" }).click()
  await expect(page).toHaveURL(/\/personal-matches$/)
  await nav.getByRole("link", { name: "Competiciones" }).click()
  await expect(card).toBeVisible()
  await expect(card).toHaveCSS("animation-name", "none")
  await expect(page.locator("[data-content-enter]")).toHaveCount(0)

  await page.addInitScript(() => document.addEventListener("DOMContentLoaded", () => {
    const style = document.createElement("style")
    style.textContent = "[data-content-enter] { animation-play-state: paused !important; }"
    document.head.append(style)
  }))
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.goto("/leagues")
  const league = page.getByRole("button", { name: "Entrar en Liga Azul QA" })
  await expect(league).toHaveCSS("opacity", "0.48")
  await league.click()
  await expect(page.locator('[data-tour="home-header"]')).toBeVisible()
})
test("notification starts the match chat request while league access is pending", async ({ page }) => {
  const { matches } = await setup(page, "dark", "classic")
  let releaseAccess!: () => void
  const accessPending = new Promise<void>(resolve => { releaseAccess = resolve })
  await page.route("**/api/access**", async route => { await accessPending; await route.fallback() })
  const match = matches[0]
  let chatReads = 0
  await page.route("**/api/matches/*/chat", route => {
    chatReads++
    return route.fulfill({ json: { currentUserId: "qa-user", round: match.round, readOnly: false, participants: [], messages: [] } })
  })
  const target = `/match/${match.id}/chat`
  try {
    const chatResponse = page.waitForResponse(`**/api/matches/${match.id}/chat`)
    await page.goto(`/open?${new URLSearchParams({ leagueId, target })}`)
    expect((await chatResponse).ok()).toBe(true)
  } finally {
    releaseAccess()
  }
  await expect(page).toHaveURL(new RegExp(`${target}$`))
  await expect(page.getByPlaceholder("Escribe un mensaje…")).toBeVisible()
  expect(chatReads).toBe(1)
})

test("league chat keeps cached messages and composer on a round trip to the match", async ({ page }) => {
  const { matches } = await setup(page, "dark", "competition")
  const match = matches.find(item => item.teamA.includes("davo") || item.teamB.includes("davo"))!
  let releaseChat!: () => void
  const chatPending = new Promise<void>(resolve => { releaseChat = resolve })
  let reads = 0
  await page.route(`**/api/matches/${match.id}/chat`, async route => {
    if (++reads > 1) await chatPending
    return route.fulfill({ json: {
      currentUserId: "qa-user", round: match.round, readOnly: false, participants: [],
      messages: [{ id: "cached", kind: "text", sender_user_id: "qa-user", sender_display_name: "QA", body: "Mensaje de liga guardado", created_at: "2026-10-15T10:00:00Z", responses: [] }],
    } })
  })
  try {
    await page.goto(`/match/${match.id}/chat`)
    await expect(page.getByText("Mensaje de liga guardado")).toBeVisible()
    await page.getByRole("link", { name: "Abrir detalle del partido" }).click()
    await page.getByRole("link", { name: "Abrir chat del partido" }).click()
    await expect.poll(() => reads).toBe(2)
    await expect(page.getByText("Mensaje de liga guardado")).toBeVisible()
    await page.getByPlaceholder("Escribe un mensaje…").fill("Borrador de liga")
    await expect(page.getByRole("button", { name: "Enviar mensaje" })).toBeEnabled()
    releaseChat()
    await expect(page.getByPlaceholder("Escribe un mensaje…")).toHaveValue("Borrador de liga")
  } finally {
    releaseChat()
  }
})

test("season chat loads without waiting for the league snapshot", async ({ page }) => {
  await setup(page, "dark", "classic")
  let releaseAccess!: () => void
  const accessPending = new Promise<void>(resolve => { releaseAccess = resolve })
  await page.route("**/api/access**", async route => { await accessPending; await route.fallback() })
  await page.route("**/api/league-season-chats/**", route => route.fulfill({ json: { season: { name: "Temporada 2", league_id: leagueId }, messages: [], participants: [], me: "qa-user", unread: 0, readOnly: false, realtimeTopic: null } }))
  try {
    await page.goto(`/league-chat/${seasonId}`)
    await expect(page.getByPlaceholder("Escribe un mensaje…")).toBeVisible()
  } finally {
    releaseAccess()
  }
})

test("appearance migrates the league accent and keeps six fixed choices", async ({ page }) => {
  await setup(page, "dark", "competition")
  await page.addInitScript(() => {
    if (sessionStorage.getItem("qa-legacy-accent")) return
    sessionStorage.setItem("qa-legacy-accent", "1")
    localStorage.setItem("smash-lob-competition-accent", "league")
  })
  await page.goto("/settings/appearance")
  const accents = page.locator("#competition-accent")
  await expect(accents.getByRole("button")).toHaveCount(6)
  await expect(accents.getByRole("button", { name: /Dorado/ })).toHaveAttribute("aria-pressed", "true")
  await expect(page.locator("html")).toHaveCSS("--app-accent", "#D7A544")
  const blue = accents.getByRole("button", { name: /Azul competición/ })
  await blue.click()
  await page.reload()
  await expect(blue).toHaveAttribute("aria-pressed", "true")
  await expect(page.locator("html")).toHaveCSS("--app-accent", "#477BD1")
})

for (const saveData of [false, true]) {
  test(`league inbox warms only recent active threads without marking reads (saveData=${saveData})`, async ({ page }) => {
    await setup(page, "dark", "classic")
    await page.addInitScript(save => Object.defineProperty(navigator, "connection", { value: { saveData: save, effectiveType: "4g" } }), saveData)
    await page.route("**/api/chats?**", route => route.fulfill({ json: { chats: ["active-a", "active-b"].map(id => ({
      id, round: 2, status: "scheduling", readOnly: false, partner: "Ana", rivals: ["Bea"], unread: 1, lastMessage: null,
    })) } }))
    const previews: string[] = []
    await page.route("**/api/matches/*/chat?**", route => {
      const url = new URL(route.request().url())
      expect(url.searchParams.get("markRead")).toBe("0")
      previews.push(url.pathname)
      return route.fulfill({ json: { messages: [] } })
    })
    let opened = 0
    let release!: () => void
    const pending = new Promise<void>(resolve => { release = resolve })
    await page.route("**/api/league-season-chats/**", async route => {
      const url = new URL(route.request().url())
      const summary = url.searchParams.get("summary") === "1"
      const preview = url.searchParams.get("preview") === "1"
      if (preview) {
        expect(url.searchParams.get("markRead")).toBe("0")
        expect(route.request().headers()["x-smash-lob-chat-list-account"]).toBe("qa-experience%40example.test")
        previews.push(url.pathname)
      } else if (!summary) {
        opened++
        await pending
      }
      return route.fulfill({ json: {
        season: { name: "Temporada 1" }, me: "qa-user", unread: 1, readOnly: false, realtimeTopic: null,
        messages: summary ? [] : [{ id: "message", sender_user_id: "friend", sender_display_name: "Ana", body: preview ? "Historial precargado QA" : "Historial confirmado QA", created_at: "2026-10-16T11:00:00Z" }],
      } })
    })
    await page.goto("/chats")
    const thread = page.locator(`a[href="/league-chat/${seasonId}"]`)
    await expect(thread).toBeVisible()
    try {
      if (saveData) {
        await page.waitForTimeout(500)
        expect(previews).toEqual([])
      } else {
        await expect.poll(() => previews).toEqual([`/api/league-season-chats/${seasonId}`, "/api/matches/active-a/chat"])
      }
      expect(opened).toBe(0)
      await thread.click()
      if (!saveData) await expect(page.getByText("Historial precargado QA", { exact: true })).toBeVisible()
      await expect.poll(() => opened).toBe(1)
    } finally {
      release()
    }
    await expect(page.getByText("Historial confirmado QA", { exact: true })).toBeVisible()
    await expect(page.getByText("Historial precargado QA", { exact: true })).toHaveCount(0)
  })
}

test("league chat fits the visual viewport when the keyboard opens", async ({ page }) => {
  await setup(page, "dark", "competition")
  await page.route("**/api/league-season-chats/**", route => route.fulfill({ json: {
    season: { name: "Temporada 1", league_id: leagueId }, me: "qa-user", readOnly: false, realtimeTopic: null,
    messages: [{ id: "incoming", sender_user_id: "friend", sender_display_name: "Ana", body: "Mensaje visible", created_at: "2026-10-16T11:00:00Z" }],
  } }))
  await page.goto(`/league-chat/${seasonId}`)
  const composer = page.getByPlaceholder("Escribe un mensaje…")
  await composer.focus()
  await page.evaluate(() => {
    const viewport = window.visualViewport!
    Object.defineProperties(viewport, { height: { configurable: true, value: 416 }, offsetTop: { configurable: true, value: 72 } })
    viewport.dispatchEvent(new Event("resize"))
    viewport.dispatchEvent(new Event("scroll"))
  })
  const bounds = () => page.locator("[data-compact-chat-header]").evaluate(header => ({
    top: Math.round(header.getBoundingClientRect().top),
    bottom: Math.round(header.parentElement!.getBoundingClientRect().bottom),
  }))
  await expect.poll(bounds, { timeout: 2000 }).toEqual({ top: 72, bottom: 488 })
  await expect(page.getByText("Mensaje visible", { exact: true })).toBeVisible()
  await expect(composer).toBeFocused()
  await composer.blur()
  await page.evaluate(() => {
    const viewport = window.visualViewport!
    Reflect.deleteProperty(viewport, "height")
    Reflect.deleteProperty(viewport, "offsetTop")
    viewport.dispatchEvent(new Event("resize"))
  })
  await expect.poll(async () => (await bounds()).top).toBe(0)
})

test("league chat shows a pending send immediately and restores a failed draft", async ({ page }) => {
  await setup(page, "dark", "competition")
  let release!: () => void
  const firstResponse = new Promise<void>(resolve => { release = resolve })
  let posts = 0, reads = 0
  await page.route("**/api/league-season-chats/**", async route => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON().body
      if (++posts === 1) {
        await firstResponse
        return route.fulfill({ status: 201, json: { message: { id: "sent", sender_user_id: "qa-user", sender_display_name: "QA", body, created_at: "2026-10-16T12:00:00Z" } } })
      }
      return route.fulfill({ status: 500, json: {} })
    }
    reads++
    return route.fulfill({ json: { season: { name: "Temporada 1" }, messages: [], me: "qa-user", readOnly: false, realtimeTopic: null } })
  })
  await page.goto(`/league-chat/${seasonId}`)
  const composer = page.getByPlaceholder("Escribe un mensaje…")
  await composer.fill("Envío instantáneo QA")
  const sent = page.locator(".league-season-chat-messages").getByText("Envío instantáneo QA", { exact: true })
  try {
    await composer.press("Enter")
    await expect(sent).toBeVisible({ timeout: 2000 })
    await expect(composer).toHaveValue("")
  } finally {
    release()
  }
  await expect(sent).toHaveCount(1)
  await composer.fill("Borrador recuperado QA")
  await expect(page.getByRole("button", { name: "Enviar mensaje" })).toBeEnabled()
  await composer.press("Enter")
  await expect(page.getByText(/No se ha podido cargar o enviar el mensaje/)).toBeVisible()
  await expect(composer).toHaveValue("Borrador recuperado QA")
  await expect(page.locator(".league-season-chat-messages").getByText("Borrador recuperado QA", { exact: true })).toHaveCount(0)
  expect(reads).toBe(1)
})

test("league season chat opens from home and sends a message", async ({ page }, info) => {
  await setup(page, "dark", "classic")
  const messages: Array<{ id: string; sender_user_id: string; sender_display_name: string; body: string; created_at: string }> = []
  await page.route("**/api/league-season-chats/**", async (route) => {
    if (route.request().method() === "POST") {
      messages.push({ id: "msg-1", sender_user_id: "qa-user", sender_display_name: "QA", body: route.request().postDataJSON().body, created_at: "2026-10-16T12:00:00Z" })
      await route.fulfill({ status: 201, json: { message: messages[0] } })
    } else {
      await route.fulfill({ json: { season: { name: "Temporada 1", league_id: leagueId }, messages, participants: [{ userId: "qa-user", displayName: "QA", avatarUrl: null, lastReadAt: null }, { userId: "friend", displayName: "Ana", avatarUrl: null, lastReadAt: "2026-10-16T13:00:00Z" }], me: "qa-user", unread: 1, readOnly: false, realtimeTopic: null } })
    }
  })
  await page.goto("/league/home")
  const chat = page.getByRole("link", { name: "Abrir chat de liga" })
  await expect(chat).toHaveCSS("box-shadow", "rgb(17, 17, 19) 0px 0px 0px 2px inset, rgba(0, 0, 0, 0.4) 0px 5px 14px 0px")
  await expect(chat).toHaveCSS("border-width", "0px")
  await expect(chat.getByLabel("Mensajes sin leer")).toBeVisible()
  await chat.click()
  await expect(page.getByRole("heading", { name: "Liga Azul QA" })).toBeVisible()
  const menu = page.getByLabel("Más opciones", { exact: true })
  await menu.click()
  await expect(page.getByRole("link", { name: "Notificaciones" })).toBeVisible()
  await expect(page.getByRole("link", { name: "Ajustes" })).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(menu).toBeFocused()
  await page.getByPlaceholder("Escribe un mensaje…").fill("¡Hola, liga!")
  await page.getByRole("button", { name: "Enviar mensaje" }).click()
  await expect(page.getByText("¡Hola, liga!")).toBeVisible()
  await expect(page.getByLabel("Leído por todos")).toBeVisible()
  await page.getByText("2 participantes", { exact: false }).click()
  await expect(page.locator("[data-league-chat-participants]")).toContainText("Ana")
  await expect(page.locator("[data-match-chat-route='true']").first()).toBeVisible()
  const results = await new AxeBuilder({ page }).analyze()
  expect(results.violations.filter((item) => item.impact === "serious" || item.impact === "critical")).toEqual([])
  await page.screenshot({ path: info.outputPath("league-season-chat.png") })
})

test("league chat shows announcements prominently and lets the creator send one", async ({ page }) => {
  await setup(page, "dark", "competition")
  const messages: Array<Record<string, unknown>> = [
    { id: "news", sender_user_id: "qa-user", sender_display_name: "QA", body: "La jornada 3 se publica el lunes", created_at: "2026-10-16T09:00:00Z", edited_at: null, deleted_at: null, is_announcement: true },
    { id: "plain", sender_user_id: "friend", sender_display_name: "Ana", body: "Perfecto, gracias", created_at: "2026-10-16T09:05:00Z", edited_at: null, deleted_at: null },
    { id: "from-league", sender_user_id: "league", sender_display_name: "Liga QA", body: "Os esperamos a todos", created_at: "2026-10-16T09:10:00Z", edited_at: null, deleted_at: null, is_announcement: false, is_system: true },
  ]
  let sent: { body?: string; announcement?: boolean; asLeague?: boolean } | null = null
  await page.route("**/api/league-season-chats/**", route => {
    if (route.request().method() === "POST") {
      sent = route.request().postDataJSON()
      const message = { id: `news-${messages.length}`, sender_user_id: "qa-user", sender_display_name: "QA", body: sent?.body, created_at: "2026-10-16T12:00:00Z", edited_at: null, deleted_at: null, is_announcement: true }
      messages.push(message)
      return route.fulfill({ status: 201, json: { message } })
    }
    return route.fulfill({ json: { season: { name: "Temporada 2", league_id: leagueId }, messages, participants: [{ userId: "qa-user", displayName: "QA", avatarUrl: null, lastReadAt: null }, { userId: "friend", displayName: "Ana", avatarUrl: null, lastReadAt: null }], me: "qa-user", readOnly: false, canAnnounce: true } })
  })
  await page.goto("/league-chat/" + seasonId)
  const card = page.locator("[data-league-chat-announcement]")
  await expect(card).toHaveCount(1)
  await expect(card).toContainText("Novedad")
  await expect(card).toContainText("La jornada 3 se publica el lunes")
  // A message from the league looks like one more participant: its logo (or initials) and its accent colour, not "mine".
  const fromLeague = page.locator('[data-message-id="from-league"]')
  await expect(fromLeague.locator("[data-chat-sender]")).toHaveClass(/chat-league-sender/)
  await expect(fromLeague.locator("[data-chat-sender]")).toHaveAttribute("style", /--chat-league-accent/)
  await expect(fromLeague.locator("[data-chat-sender]")).toHaveText("Liga QA")
  // Really coloured with the accent (yellow by default: red and green well above blue), not a muted grey.
  const [red, , blue] = (await fromLeague.locator("[data-chat-sender]").evaluate((element) => getComputedStyle(element).color)).match(/[\d.]+/g)!.slice(-3).map(Number)
  expect(Math.abs(red - blue)).toBeGreaterThan(0.1) // channels are 0-1 for color(srgb ...) and 0-255 for rgb(): both clear a grey
  await expect(fromLeague.locator('[data-chat-time-spacer]')).toHaveCount(1)
  await expect(fromLeague.locator('[class*="!rounded-full"]')).toHaveCount(1)
  await page.getByRole("button", { name: "Añadir", exact: true }).click()
  await page.getByRole("menuitem", { name: "Novedad" }).click()
  await expect(page.locator("[data-league-chat-announce-bar]")).toContainText("aunque la tengan silenciada")
  await page.getByPlaceholder("Escribe un mensaje…").fill("Mañana no hay pistas")
  await page.getByRole("button", { name: "Enviar mensaje" }).click()
  await expect(card).toHaveCount(2)
  await expect(page.locator("[data-league-chat-announce-bar]")).toHaveCount(0)
  expect(sent).toEqual({ body: "Mañana no hay pistas", announcement: true })
  // The same Novedad can go out signed by the league itself.
  await page.getByRole("button", { name: "Añadir", exact: true }).click()
  await page.getByRole("menuitem", { name: "Novedad" }).click()
  await page.locator("[data-league-chat-as-league]").check()
  await page.getByPlaceholder("Escribe un mensaje…").fill("Cambio de horario")
  await page.getByRole("button", { name: "Enviar mensaje" }).click()
  await expect(card).toHaveCount(3)
  expect(sent).toEqual({ body: "Cambio de horario", announcement: true, asLeague: true })
  // And as a normal message from the league, with no Novedad.
  await page.getByRole("button", { name: "Añadir", exact: true }).click()
  await page.getByRole("menuitem", { name: "Mensaje de la liga" }).click()
  await expect(page.locator("[data-league-chat-as-league-bar]")).toContainText("sin avisar a todos")
  await page.getByPlaceholder("Escribe un mensaje…").fill("Buenas, soy la liga")
  await page.getByRole("button", { name: "Enviar mensaje" }).click()
  await expect(page.locator("[data-league-chat-as-league-bar]")).toHaveCount(0)
  expect(sent).toEqual({ body: "Buenas, soy la liga", asLeague: true })
  const results = await new AxeBuilder({ page }).analyze()
  expect(results.violations.filter((item) => item.impact === "serious" || item.impact === "critical")).toEqual([])
})

test("league chat reacts to a message from the menu and toggles it from the chip", async ({ page }) => {
  await setup(page, "dark", "classic")
  const message: Record<string, unknown> = { id: "m1", sender_user_id: "friend", sender_display_name: "Ana", body: "Quién juega el jueves", created_at: "2026-10-16T09:05:00Z", edited_at: null, deleted_at: null, reactions: [{ key: "heart", count: 1, mine: false }] }
  const sent: Array<{ messageId?: string; reaction?: string | null }> = []
  await page.route("**/api/league-season-chats/**", route => {
    if (route.request().method() === "POST" && route.request().url().endsWith("/reaction")) {
      const body = route.request().postDataJSON()
      sent.push(body)
      message.reactions = body.reaction === "fire" ? [{ key: "fire", count: 1, mine: true }, { key: "heart", count: 1, mine: false }] : [{ key: "heart", count: 1, mine: false }]
      return route.fulfill({ json: { message } })
    }
    return route.fulfill({ json: { season: { name: "Temporada 2", league_id: leagueId }, messages: [message], participants: [{ userId: "qa-user", displayName: "QA", avatarUrl: null, lastReadAt: null }, { userId: "friend", displayName: "Ana", avatarUrl: null, lastReadAt: null }], me: "qa-user", readOnly: false } })
  })
  await page.goto("/league-chat/" + seasonId)
  const chips = page.locator("[data-league-chat-reactions]")
  await expect(chips.getByRole("button", { name: "Me encanta: 1" })).toHaveAttribute("aria-pressed", "false")
  // One person: the emoji alone, like WhatsApp; the count only appears from two people on.
  await expect(chips.locator("[data-reaction-count]")).toHaveCount(0)
  // The reactions already there when the chat opens do not animate.
  await expect(chips.locator("[data-reaction-new]")).toHaveCount(0)
  // Pressing the message offers the six reactions above the usual options.
  const text = page.getByText("Quién juega el jueves")
  await text.dispatchEvent("pointerdown", { pointerType: "touch", isPrimary: true })
  const picker = page.locator("[data-league-chat-reaction-picker]")
  await expect(picker.getByRole("button")).toHaveCount(6)
  await picker.getByRole("button", { name: "Fuego" }).click()
  await expect(picker).toHaveCount(0)
  await expect(chips.getByRole("button", { name: "Fuego: 1" })).toHaveAttribute("aria-pressed", "true")
  // The one that has just appeared pops in.
  await expect(chips.getByRole("button", { name: "Fuego: 1" })).toHaveAttribute("data-reaction-new", "true")
  await expect(chips.getByRole("button", { name: "Me encanta: 1" })).not.toHaveAttribute("data-reaction-new", "true")
  expect(await chips.getByRole("button", { name: "Fuego: 1" }).evaluate(element => getComputedStyle(element).animationName)).toBe("league-chat-reaction-pop")
  expect(sent[0]).toEqual({ messageId: "m1", reaction: "fire" })
  // Tapping your own chip withdraws it; the other person's stays.
  await chips.getByRole("button", { name: "Fuego: 1" }).click()
  await expect(chips.getByRole("button", { name: "Fuego: 1" })).toHaveCount(0)
  expect(sent[1]).toEqual({ messageId: "m1", reaction: null })
  await expect(chips.getByRole("button", { name: "Me encanta: 1" })).toBeVisible()
  const results = await new AxeBuilder({ page }).analyze()
  expect(results.violations.filter((item) => item.impact === "serious" || item.impact === "critical")).toEqual([])
})

test("league chat creates a poll from the plus menu and shows the vote", async ({ page }) => {
  await setup(page, "dark", "classic")
  const poll = { options: [{ id: "o1", label: "Martes", votes: 0, voterIds: [] as string[] }, { id: "o2", label: "Jueves", votes: 0, voterIds: [] as string[] }], total: 0, myVote: null as string | null }
  const messages: Array<Record<string, unknown>> = []
  let created: { body?: string; poll?: { options: string[] } } | null = null
  let voted: { messageId?: string; optionId?: string | null } | null = null
  await page.route("**/api/league-season-chats/**", route => {
    const url = route.request().url()
    if (route.request().method() === "POST" && url.endsWith("/poll")) {
      voted = route.request().postDataJSON()
      poll.myVote = voted?.optionId ?? null
      poll.options[0].votes = 1; poll.options[0].voterIds = ["qa-user"]; poll.total = 1
      return route.fulfill({ json: { message: messages[0] } })
    }
    if (route.request().method() === "POST") {
      created = route.request().postDataJSON()
      messages.push({ id: "poll-1", sender_user_id: "qa-user", sender_display_name: "QA", body: created?.body, created_at: "2026-10-16T12:00:00Z", edited_at: null, deleted_at: null, poll })
      return route.fulfill({ status: 201, json: { message: messages[0] } })
    }
    return route.fulfill({ json: { season: { name: "Temporada 2", league_id: leagueId }, messages, participants: [{ userId: "qa-user", displayName: "QA", avatarUrl: null, lastReadAt: null }], me: "qa-user", readOnly: false, canAnnounce: true } })
  })
  await page.goto("/league-chat/" + seasonId)
  await page.getByRole("button", { name: "Añadir", exact: true }).click()
  await expect(page.getByRole("menuitem", { name: "Foto o vídeo" })).toHaveCount(0)
  await page.getByRole("menuitem", { name: "Encuesta" }).click()
  const publish = page.getByRole("button", { name: "Publicar encuesta" })
  await expect(publish).toBeDisabled()
  await page.getByLabel("Pregunta").fill("¿Qué día jugamos?")
  await page.getByLabel("Opción 1").fill("Martes")
  await page.getByLabel("Opción 2").fill("Jueves")
  await expect(publish).toBeEnabled()
  await publish.click()
  const card = page.locator("[data-league-chat-poll]")
  await expect(card).toContainText("¿Qué día jugamos?")
  expect(created).toEqual({ body: "¿Qué día jugamos?", poll: { options: ["Martes", "Jueves"] } })
  await card.getByRole("radio", { name: /Martes/ }).click()
  await expect(card.getByRole("radio", { name: /Martes/ })).toHaveAttribute("aria-checked", "true")
  expect(voted).toEqual({ messageId: "poll-1", optionId: "o1" })
  await expect(card).toContainText("1 voto")
  const results = await new AxeBuilder({ page }).analyze()
  expect(results.violations.filter((item) => item.impact === "serious" || item.impact === "critical")).toEqual([])
})

test("league chat replies to a message with a quote", async ({ page }) => {
  await setup(page, "dark", "classic")
  const messages: Array<Record<string, unknown>> = [
    { id: "other", sender_user_id: "friend", sender_display_name: "Ana", body: "¿Quién juega el jueves?", created_at: "2026-10-15T18:00:00Z", edited_at: null, deleted_at: null },
  ]
  let sent: { body?: string; replyToId?: string } | null = null
  await page.route("**/api/league-season-chats/**", route => {
    if (route.request().method() === "POST") {
      sent = route.request().postDataJSON()
      const message = { id: "mine", sender_user_id: "qa-user", sender_display_name: "QA", body: sent?.body, created_at: "2026-10-16T12:00:00Z", edited_at: null, deleted_at: null, reply_to_id: "other", reply: { id: "other", sender_user_id: "friend", sender_display_name: "Ana", body: "¿Quién juega el jueves?", deleted: false, media_kind: null } }
      messages.push(message)
      return route.fulfill({ status: 201, json: { message } })
    }
    return route.fulfill({ json: { season: { name: "Temporada 2", league_id: leagueId }, messages, participants: [{ userId: "qa-user", displayName: "QA", avatarUrl: null, lastReadAt: null }, { userId: "friend", displayName: "Ana", avatarUrl: null, lastReadAt: null }], me: "qa-user", readOnly: false } })
  })
  await page.goto("/league-chat/" + seasonId)
  await expect(page.locator("[data-chat-day-separator]")).toHaveCount(1)
  // The first date has the same room below as the others (it used to sit almost on top of the first message).
  const dayPill = await page.locator("[data-chat-day-separator] > span").first().boundingBox()
  const firstMessage = await page.locator("[data-message-id]").first().boundingBox()
  expect(firstMessage!.y - (dayPill!.y + dayPill!.height)).toBeGreaterThanOrEqual(11)
  const anas = page.getByRole("group", { name: "Opciones del mensaje" }).filter({ hasText: "¿Quién juega el jueves?" })
  await anas.focus()
  await anas.press("Enter")
  await expect(page.getByRole("menuitem", { name: "Editar mensaje" })).toHaveCount(0)
  await page.getByRole("menuitem", { name: "Responder" }).click()
  await expect(page.locator("[data-league-chat-reply]")).toContainText("Respondiendo a Ana")
  await page.getByPlaceholder("Escribe un mensaje…").fill("Yo me apunto")
  await page.getByRole("button", { name: "Enviar mensaje" }).click()
  await expect(page.locator("[data-chat-quote]")).toContainText("Ana")
  await expect(page.locator("[data-league-chat-reply]")).toHaveCount(0)
  expect(sent).toEqual({ body: "Yo me apunto", replyToId: "other" })
  const results = await new AxeBuilder({ page }).analyze()
  expect(results.violations.filter((item) => item.impact === "serious" || item.impact === "critical")).toEqual([])
})

test("league general chat edits and removes your own messages", async ({ page }) => {
  await setup(page, "dark", "competition")
  const messages = [
    { id: "own", sender_user_id: "qa-user", sender_display_name: "QA", body: "Mi mensaje original", created_at: "2026-10-16T12:00:00Z", edited_at: null as string | null, deleted_at: null as string | null },
    { id: "other", sender_user_id: "friend", sender_display_name: "Ana", body: "Mensaje de Ana", created_at: "2026-10-16T12:01:00Z", edited_at: null, deleted_at: null },
  ]
  await page.route("**/api/league-season-chats/**", route => {
    if (route.request().method() === "PATCH") {
      const input = route.request().postDataJSON()
      expect(input.messageId).toBe("own")
      messages[0].body = input.body ?? ""
      if (input.body === null) messages[0].deleted_at = "2026-10-16T12:04:00Z"
      else messages[0].edited_at = "2026-10-16T12:03:00Z"
      return route.fulfill({ json: { message: messages[0] } })
    }
    return route.fulfill({ json: { season: { name: "Temporada 2", league_id: leagueId }, messages, participants: [], me: "qa-user", readOnly: false } })
  })
  await page.goto("/league-chat/" + seasonId)
  // Every message can be pressed to reply; only your own show edit and delete.
  const options = page.getByRole("group", { name: "Opciones del mensaje" })
  await expect(options).toHaveCount(2)
  const own = options.first()
  const ownMessage = page.getByText("Mi mensaje original")
  await ownMessage.dispatchEvent("pointerdown", { pointerType: "touch", isPrimary: true })
  await ownMessage.dispatchEvent("pointermove", { pointerType: "touch", isPrimary: true, clientY: 30 })
  await expect(page.getByRole("dialog")).toHaveCount(0)
  await ownMessage.dispatchEvent("pointerdown", { pointerType: "touch", isPrimary: true })
  await expect(page.getByRole("menuitem", { name: "Responder" })).toBeVisible()
  await page.getByRole("menuitem", { name: "Editar mensaje" }).click()
  await page.getByRole("textbox", { name: "Editar mensaje" }).fill("Mi mensaje corregido")
  await page.getByRole("button", { name: "Guardar cambios" }).click()
  await expect(page.getByText("Mi mensaje corregido")).toBeVisible()
  await expect(page.getByText("Editado", { exact: true })).toBeVisible()
  await own.focus()
  await own.press("Enter")
  await page.getByRole("menuitem", { name: "Eliminar mensaje" }).click()
  await page.getByRole("button", { name: "Cancelar" }).click()
  await expect(page.getByText("Mi mensaje corregido")).toBeVisible()
  await own.focus()
  await own.press("Enter")
  await page.getByRole("menuitem", { name: "Eliminar mensaje" }).click()
  await page.getByRole("button", { name: "Eliminar mensaje" }).click()
  await expect(page.getByText("Mensaje eliminado", { exact: true })).toBeVisible()
  await expect(options).toHaveCount(1)
  await expect(page.getByText("Mensaje de Ana")).toBeVisible()
  await page.reload()
  await expect(page.getByText("Mensaje eliminado", { exact: true })).toBeVisible()
  const composer = page.getByPlaceholder("Escribe un mensaje…")
  await composer.fill("Línea de prueba\n".repeat(35))
  const metrics = await composer.evaluate(field => ({ scrollbar: getComputedStyle(field).scrollbarWidth, scrollHeight: field.scrollHeight, clientHeight: field.clientHeight }))
  expect(metrics.scrollbar).toBe("none")
  expect(metrics.scrollHeight).toBeGreaterThan(metrics.clientHeight)
})

test("preseason general chat opens from both entrances without requesting match chats", async ({ page }) => {
  const fixture = await setup(page, "dark", "classic")
  fixture.setUpcoming()
  let matchReads = 0
  await page.route("**/api/chats?**", route => { matchReads++; return route.fulfill({ json: { chats: [] } }) })
  const messages: Array<{ id: string; sender_user_id: string; sender_display_name: string; body: string; created_at: string }> = []
  await page.route("**/api/league-season-chats/**", route => {
    if (route.request().method() === "POST") {
      const message = { id: "qa-preseason", sender_user_id: "qa-user", sender_display_name: "QA", body: route.request().postDataJSON().body, created_at: "2026-10-16T12:00:00Z" }
      messages.push(message)
      return route.fulfill({ status: 201, json: { message } })
    }
    return route.fulfill({ json: { season: { name: "Temporada 1", league_id: leagueId, status: "upcoming" }, messages, participants: [], me: "qa-user", readOnly: false } })
  })
  await page.goto("/personal-matches/chats")
  const general = page.getByRole("region", { name: "Chats de liga" })
  await general.getByRole("link", { name: /Liga Azul QA/ }).click()
  await page.getByPlaceholder("Escribe un mensaje…").fill("Hola desde pretemporada")
  await page.getByRole("button", { name: "Enviar mensaje" }).click()
  await expect(page.getByText("Hola desde pretemporada")).toBeVisible()
  expect(matchReads).toBe(0)
  await page.goto("/league/home")
  await page.getByRole("link", { name: "Abrir chat de liga" }).click()
  await expect(page.getByText("Hola desde pretemporada")).toBeVisible()
})

test("while the season is scheduled, the locked tabs show a lock", async ({ page }) => {
  const fixture = await setup(page, "dark", "competition")
  fixture.setUpcoming()
  await page.goto("/league/home")
  const nav = page.locator("[data-tour='bottom-navigation']")
  await expect(nav.locator("[data-nav-lock]")).toHaveCount(4)
  await expect(nav.getByRole("link", { name: "Inicio" })).toBeVisible()
  await expect(nav.locator("button:disabled")).toHaveCount(4)
  await page.screenshot({ path: "test-results/nav-locked.png" })
})

test("global chats include and filter active league conversations", async ({ page }) => {
  await setup(page, "dark", "competition")
  let permitted = true
  let unread = 2
  await page.route("**/api/league-season-chats/**", route => permitted ? route.fulfill({ json: { season: { name: "Temporada 2", league_id: leagueId }, messages: [{ sender_display_name: "Ana", body: "Hola equipo", created_at: "2026-10-16T12:00:00Z" }], participants: [{ userId: "qa-user" }, { userId: "friend" }], unread, realtimeTopic: null } }) : route.fulfill({ status: 404, json: { error: "league_chat_not_found" } }))
  await page.goto("/personal-matches/chats")
  const section = page.getByRole("region", { name: "Sin leer", exact: true })
  await expect(section.getByRole("link", { name: /Liga Azul QA/ })).toHaveAttribute("href", `/league-chat/${seasonId}`)
  await expect(section.getByText("Temporada 2 · 2 participantes")).toBeVisible()
  await expect(section.getByText("Hola equipo", { exact: false })).toBeVisible()
  await expect(section.getByLabel("Mensajes sin leer")).toHaveText("2")
  await page.getByRole("button", { name: "Buscar y filtrar chats" }).click()
  const dialog = page.getByRole("dialog", { name: "Buscar y filtrar chats" })
  await dialog.getByLabel("Competición").selectOption("friendly")
  await dialog.getByRole("button", { name: "Ver conversaciones" }).click()
  await expect(section).toHaveCount(0)
  await page.getByRole("button", { name: "Buscar y filtrar chats" }).click()
  await dialog.getByLabel("Competición").selectOption("all")
  await dialog.getByLabel("Buscar conversación").fill("Hola equipo")
  await dialog.getByRole("button", { name: "Ver conversaciones" }).click()
  await expect(section).toBeVisible()
  unread = 0
  await page.evaluate(() => window.dispatchEvent(new Event("smash-lob:chat-unread-refresh")))
  await expect(section).toHaveCount(0)
  const general = page.getByRole("region", { name: "Chats de liga" })
  await expect(general.getByRole("link", { name: /Liga Azul QA/ })).toBeVisible()
  permitted = false
  await page.reload()
  await expect(page.getByText("Todavía no tienes chats activos.")).toBeVisible()
  await expect(section).toHaveCount(0)
  await expect(general).toHaveCount(0)
})

test("global chats enter together in a stagger without replay on refresh", async ({ page }) => {
  await setup(page, "light", "classic")
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.addInitScript(() => {
    const observer = new MutationObserver(() => {
      const cards = [...document.querySelectorAll("[data-chat-batch-enter] a[data-chat-list-enter]")]
      if (!cards.length) return
      document.body.dataset.chatAnimations = JSON.stringify(cards.map(card => {
        const { animationName, animationDelay, animationDuration, translate } = getComputedStyle(card)
        return [animationName, animationDelay, animationDuration, translate]
      }))
      observer.disconnect()
    })
    observer.observe(document, { childList: true, subtree: true })
  })
  let releaseGeneral!: () => void
  let releaseMatches!: () => void
  const generalPending = new Promise<void>(resolve => { releaseGeneral = resolve })
  const matchesPending = new Promise<void>(resolve => { releaseMatches = resolve })
  let refreshed = false
  await page.route(/\/api\/personal-matches\/chats\?active=1/, route => route.fulfill({ json: { chats: [{
    id: "friendly-active", status: "scheduling", scheduledAt: null, readOnly: false,
    partner: "Dani", rivals: ["Eva", "Fran"], unread: 0, lastMessage: null,
  }] } }))
  await page.route("**/api/league-season-chats/**", async route => {
    await generalPending
    return route.fulfill({ json: { messages: [], participantCount: 2, unread: 0 } })
  })
  await page.route("**/api/chats?**", async route => {
    await matchesPending
    return route.fulfill({ json: { chats: (refreshed ? [2, 3] : [2]).map(round => ({
      id: `active-chat-${round}`, round, status: "scheduling", scheduledAt: null, readOnly: false,
      partner: "Ana", rivals: ["Bea", "Carlos"], unread: 0, lastMessage: null,
    })) } })
  })
  const cards = page.locator("a[data-chat-list-enter]")
  try {
    const friendlyResponse = page.waitForResponse(/\/api\/personal-matches\/chats\?active=1/)
    await page.goto("/personal-matches/chats")
    await friendlyResponse
    await expect(page.getByText("Cargando conversaciones…", { exact: true })).toBeVisible()
    await expect(cards).toHaveCount(0)
    const generalResponse = page.waitForResponse("**/api/league-season-chats/**")
    releaseGeneral()
    await generalResponse
    await expect(cards).toHaveCount(0)
    releaseMatches()
    await expect(cards).toHaveCount(3)
    await expect(cards.nth(0)).toHaveAttribute("href", "/match/active-chat-2/chat")
    await expect(cards.nth(1)).toHaveAttribute("href", "/personal-matches/friendly-active/chat")
    await expect(page.locator("body")).toHaveAttribute("data-chat-animations", JSON.stringify([
      ["chat-list-enter", "0s", "0.21s", "none"],
      ["chat-list-enter", "0.055s", "0.21s", "none"],
      ["chat-list-enter", "0.11s", "0.21s", "none"],
    ]))
    await expect(page.locator("[data-chat-batch-enter]")).toHaveCount(0)
    refreshed = true
    await page.evaluate(() => window.dispatchEvent(new Event("smash-lob:chat-unread-refresh")))
    await expect(cards).toHaveCount(4)
    await expect(cards.nth(2)).toHaveCSS("animation-name", "none")
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.reload()
    await expect(page.locator("body")).toHaveAttribute("data-chat-animations", /"none"/)
    await expect(cards.first()).toHaveCSS("animation-name", "none")
  } finally {
    releaseGeneral()
    releaseMatches()
  }
})

test("global chats reopen from memory and refresh a read without replacing the list", async ({ page }) => {
  await setup(page, "dark", "competition")
  let reads = 0
  let changed = false
  let release!: () => void
  const pending = new Promise<void>(resolve => { release = resolve })
  await page.route("**/api/chats?**", route => route.fulfill({ json: { chats: [{
    id: "active-chat", round: 2, status: "scheduling", scheduledAt: null, readOnly: false,
    partner: "Ana", rivals: ["Bea", "Carlos"], unread: 0, lastMessage: null,
  }] } }))
  await page.route("**/api/league-season-chats/**", async route => {
    reads += 1
    expect(route.request().headers()["x-smash-lob-chat-list-account"]).toBe("qa-experience%40example.test")
    if (changed) await pending
    return route.fulfill({ json: { messages: [{
      sender_display_name: "QA", body: changed ? "Mensaje actualizado" : "Mensaje en memoria", created_at: "2026-10-16T11:00:00Z",
    }], participantCount: 2, unread: changed ? 0 : 2 } })
  })
  const nav = page.getByRole("navigation", { name: "Navegación global" })
  const old = page.getByText("Mensaje en memoria", { exact: false })
  const cards = page.locator("a[data-chat-list-enter]")
  const open = (name: string) => nav.getByRole("link", { name, exact: true }).click()
  try {
    await page.goto("/personal-matches/chats")
    await expect(old).toBeVisible()
    expect(reads).toBe(1)
    const order = await cards.evaluateAll(rows => rows.map(row => row.getAttribute("href")))
    await open("Mis partidos")
    await expect(page).toHaveURL("/personal-matches")
    await open("Chats")
    await expect(old).toBeVisible()
    await expect(page.locator("[data-chat-batch-enter]")).toHaveCount(0)
    expect(reads).toBe(1)

    await open("Mis partidos")
    await expect(page).toHaveURL("/personal-matches")
    changed = true
    await page.evaluate(() => window.dispatchEvent(new Event("smash-lob:chat-unread-refresh")))
    await open("Chats")
    await expect.poll(() => reads).toBe(2)
    await expect(old).toBeVisible()
    expect(await cards.evaluateAll(rows => rows.map(row => row.getAttribute("href")))).toEqual(order)
    await expect(page.locator("[data-chat-batch-enter]")).toHaveCount(0)
    release()
    await expect(page.getByText("Mensaje actualizado", { exact: false })).toBeVisible()
    await expect(page.getByLabel("Mensajes sin leer")).toHaveCount(0)
    expect(reads).toBe(2)
  } finally {
    release()
  }
})

test("global chats defer past seasons and load the history on demand", async ({ page }) => {
  await setup(page, "light", "classic", true, true)
  const leagueReads: URLSearchParams[] = []
  const friendlyReads: URLSearchParams[] = []
  await page.route("**/api/chats?**", route => {
    const params = new URL(route.request().url()).searchParams
    leagueReads.push(params)
    const archived = params.get("seasonId") === archivedSeasonId
    return route.fulfill({ json: { chats: [{
      id: archived ? "archive-chat" : "active-chat", round: archived ? 1 : 2, status: archived ? "finished" : "scheduling",
      scheduledAt: null, readOnly: archived, partner: "Ana", rivals: ["Bea", "Carlos"], unread: 0, lastMessage: null,
    }] } })
  })
  await page.route(/\/api\/personal-matches\/chats(?:\?|$)/, route => {
    friendlyReads.push(new URL(route.request().url()).searchParams)
    return route.fulfill({ json: { chats: [] } })
  })
  await page.goto("/personal-matches/chats")
  await expect(page.getByRole("region", { name: "Activos" }).getByText("Jornada 2")).toBeVisible()
  await expect(page.getByRole("region", { name: "Chats finalizados" })).toHaveCount(0)
  expect(leagueReads.map(params => [params.get("seasonId"), params.get("activeRound")])).toEqual([[seasonId, "2"]])
  expect(friendlyReads.every(params => params.get("active") === "1")).toBe(true)

  await page.getByRole("button", { name: "Ver todos", exact: true }).click()
  await expect(page.getByRole("region", { name: "Chats finalizados" }).getByText("Jornada 1")).toBeVisible()
  expect(leagueReads.some(params => params.get("seasonId") === archivedSeasonId && !params.has("activeRound"))).toBe(true)
  expect(friendlyReads.some(params => !params.has("active"))).toBe(true)

  await page.getByRole("button", { name: "Ver solo activos", exact: true }).click()
  await expect(page.getByRole("region", { name: "Chats finalizados" })).toHaveCount(0)
})
test("global chats wait for slow friendly responses and protect private list metadata", async ({ page, context }) => {
  const path = "/personal-matches/chats"
  const summary = { messages: [{ sender_display_name: "Ana", body: "Texto privado de prueba", created_at: "2026-10-16T12:00:00Z" }], participantCount: 2, unread: 2 }
  let releaseFriendly!: () => void
  const friendly = new Promise<void>(resolve => { releaseFriendly = resolve })
  await setup(page, "dark", "competition")
  await page.route(/\/api\/personal-matches\/chats(?:\?|$)/, async route => { await friendly; await route.fulfill({ json: { chats: [] } }) })
  await page.route("**/api/league-season-chats/**", route => route.fulfill({ json: summary }))
  const summaryResponse = page.waitForResponse("**/api/league-season-chats/**")
  await page.goto(path)
  await summaryResponse
  const preview = page.getByText("Texto privado de prueba", { exact: false })
  await expect(preview).toHaveCount(0)
  releaseFriendly()
  await expect(preview).toBeVisible()
  const storageKey = "smash-lob:chat-list:v1"
  await expect.poll(() => page.evaluate(key => localStorage.getItem(key), storageKey)).toContain("Liga Azul QA")
  expect(await page.evaluate(key => localStorage.getItem(key), storageKey)).not.toContain("Texto privado de prueba")

  let releaseSummary!: () => void
  const delayedSummary = new Promise<void>(resolve => { releaseSummary = resolve })
  const reopened = await context.newPage()
  await setup(reopened, "dark", "competition")
  await reopened.route("**/api/league-season-chats/**", async route => {
    await delayedSummary
    await route.fulfill({ status: 403, json: { error: "league_chat_forbidden" } })
  })
  const forbiddenResponse = reopened.waitForResponse("**/api/league-season-chats/**")
  await reopened.goto(path)
  await expect(reopened.getByRole("region", { name: "Chats de liga" })).toHaveCount(0)
  await expect(reopened.getByText("Texto privado de prueba", { exact: false })).toHaveCount(0)

  const otherAccount = await context.newPage()
  await setup(otherAccount, "dark", "competition")
  await otherAccount.route("**/api/auth/session", route => route.fulfill({ json: { user: { email: "another-qa@example.test" } } }))
  await otherAccount.route("**/api/league-season-chats/**", async route => {
    await delayedSummary
    await route.fulfill({ status: 403, json: { error: "league_chat_forbidden" } })
  })
  await otherAccount.goto(path)
  await expect(otherAccount.getByRole("heading", { name: "Chats", exact: true })).toBeVisible()
  await expect(otherAccount.getByRole("region", { name: "Chats de liga" })).toHaveCount(0)
  releaseSummary()
  expect((await forbiddenResponse).status()).toBe(403)
  await expect(reopened.getByText("Cargando conversaciones…", { exact: true })).toHaveCount(0)
  await expect(reopened.getByRole("region", { name: "Chats de liga" })).toHaveCount(0)
})

test("league navigation keeps the unread badge current without refetching on unrelated screens", async ({ page }) => {
  await setup(page, "light", "classic")
  let unread = 1
  let reads = 0
  await page.route("**/api/chats?**", route => {
    reads += 1
    return route.fulfill({ json: { chats: [], totalUnread: unread } })
  })
  await page.goto("/leagues")
  await page.getByRole("button", { name: "Entrar en Liga Azul QA" }).click()
  await expect(page).toHaveURL("/league/home")
  const nav = page.locator("nav[data-tour=bottom-navigation]")
  const badge = nav.locator('a[href="/chats"]')
  await expect(badge.getByText("1", { exact: true })).toBeVisible()
  const initialReads = reads
  for (const path of ["/matches", "/ranking", "/matches"]) {
    await nav.locator(`a[href="${path}"]`).click()
    await expect(page).toHaveURL(path)
    await expect(badge.getByText("1", { exact: true })).toBeVisible()
  }
  unread = 4
  await page.evaluate(() => window.dispatchEvent(new Event("smash-lob:chat-unread-refresh")))
  await expect(badge.getByText("4", { exact: true })).toBeVisible()
  expect(reads).toBe(initialReads + 1)
})

test("league tabs reuse content and apply chat and announcement changes in place", async ({ page }) => {
  await setup(page, "light", "classic")
  let chatReads = 0, summaryReads = 0, announcementReads = 0, accessReads = 0
  let message = "Primer mensaje QA", general = "Primer resumen QA", announcement = "Primer comunicado QA", unread = 1
  let blocked = false, denied = false
  let release!: () => void
  const pending = new Promise<void>(resolve => { release = resolve })
  await page.route("**/api/access", route => { accessReads++; return route.fallback() })
  await page.route("**/api/chats?**", async route => {
    chatReads++
    expect(new URL(route.request().url()).searchParams.get("seasonId")).toBe(seasonId)
    if (blocked) await pending
    if (denied) return route.fulfill({ status: 403, json: {} })
    return route.fulfill({ json: { totalUnread: unread, chats: [{ id: "chat-qa", round: 2, status: "scheduling", partner: "Ana", rivals: ["Bea", "Carlos"], unread, lastMessage: { sender: "Ana", body: message, createdAt: "2026-10-16T10:00:00Z" } }] } })
  })
  await page.route("**/api/league-season-chats/*?summary=1", route => {
    summaryReads++
    return route.fulfill({ json: { unread, readOnly: false, messages: [{ sender_display_name: "Ana", body: general, created_at: "2026-10-16T10:00:00Z" }] } })
  })
  await page.route("**/api/leagues/*/announcements?homeOnly=1", route => {
    announcementReads++
    return route.fulfill({ json: { announcements: [{ id: "notice-qa", leagueId, title: announcement, body: "Comunicado sintético", publishedAt: "2026-10-16T10:00:00Z" }] } })
  })
  await page.goto("/league/home")
  const nav = page.locator("nav[data-tour=bottom-navigation]")
  const go = async (path: string) => {
    await nav.locator(`a[href="${path}"]`).click()
    await expect(page).toHaveURL(path)
    await expect(page.locator("main h1").first()).toBeVisible()
  }
  const badge = nav.locator('a[href="/chats"]')
  await expect(badge.getByText("1", { exact: true })).toBeVisible()
  await expect(page.getByText(announcement, { exact: true })).toBeVisible()
  await expect(page.getByRole("link", { name: "Abrir chat de liga" })).toBeVisible()
  const initial = [chatReads, summaryReads, announcementReads, accessReads]
  await go("/matches")
  await go("/ranking")
  await go("/profile")
  await expect(page.locator(".personal-profile-enter")).toHaveCount(1)
  await go("/chats")
  const conversation = page.locator('a[href="/match/chat-qa/chat"]')
  await expect(conversation).toContainText(message)
  await expect(page.getByText(general, { exact: false })).toBeVisible()
  await expect(page.locator("[data-card-list-enter]")).toHaveCount(1)
  await go("/league/home")
  await expect(page.getByText(announcement, { exact: true })).toBeVisible()
  await go("/matches")
  await expect(page.locator("[data-card-list-enter]")).toHaveCount(0)
  await go("/profile")
  await expect(page.locator(".personal-profile-enter")).toHaveCount(0)
  await go("/chats")
  await expect(conversation).toContainText(message)
  await expect(page.locator("[data-card-list-enter]")).toHaveCount(0)
  expect([chatReads, summaryReads, announcementReads, accessReads]).toEqual(initial)

  blocked = true
  unread = 4
  general = "Nuevo resumen QA"
  const newMessage = "Mensaje actualizado QA"
  const revalidation = page.waitForRequest("**/api/chats?**")
  try {
    await page.evaluate(() => window.dispatchEvent(new Event("smash-lob:chat-unread-refresh")))
    await revalidation
    await expect(conversation).toContainText(message)
    await expect(page.getByText("Cargando conversaciones…", { exact: true })).toHaveCount(0)
    message = newMessage
  } finally {
    blocked = false
    release()
  }
  await expect(conversation).toContainText(newMessage)
  await expect(badge.getByText("4", { exact: true })).toBeVisible()
  await expect(page.getByText(general, { exact: false })).toBeVisible()
  await expect(page.locator("[data-card-list-enter]")).toHaveCount(0)

  announcement = "Comunicado actualizado QA"
  await page.evaluate(() => window.dispatchEvent(new Event("smash-lob:announcements-refresh")))
  await go("/league/home")
  await expect(page.getByText(announcement, { exact: true })).toBeVisible()
  await go("/chats")
  denied = true
  await page.evaluate(() => window.dispatchEvent(new Event("smash-lob:chat-unread-refresh")))
  await expect(conversation).toHaveCount(0)
  await expect(badge.getByText("4", { exact: true })).toHaveCount(0)
})

test("saving a league result updates warmed ranking, matches and profile on return", async ({ page }) => {
  const { matches } = await setup(page, "light", "classic")
  const match = matches.find(item => item.round === 2 && [...item.teamA, ...item.teamB].includes("davo"))!
  match.id = "30000000-0000-4000-8000-000000000072"
  Object.assign(match, { status: "scheduled", scheduledAt: "2026-10-16T11:30:00Z" })
  const winningTeam = match.teamA.includes("davo") ? "A" : "B"
  const topic = "realtime:qa-league-overview"
  let notify: ((leagueDataChanged: boolean) => void) | undefined
  await page.route("**/api/chats?**", route => route.fulfill({ json: { chats: [], realtimeTopic: "qa-league-overview" } }))
  await page.routeWebSocket("**/realtime/v1/websocket**", socket => {
    socket.onMessage(message => {
      if (typeof message !== "string") return
      const [joinRef, ref, channel, event] = JSON.parse(message)
      if (event === "phx_join" || event === "heartbeat" || event === "phx_leave") {
        socket.send(JSON.stringify([joinRef, ref, channel, "phx_reply", { status: "ok", response: {} }]))
      }
      if (event === "phx_join" && channel === topic) {
        notify = leagueDataChanged => socket.send(JSON.stringify([joinRef, null, channel, "broadcast", {
          type: "broadcast", event: "refresh", payload: { leagueDataChanged },
        }]))
      }
    })
  })
  let saved = 0
  await page.route(`**/api/matches/${match.id}/result`, route => {
    expect(route.request().method()).toBe("PUT")
    const { sets } = route.request().postDataJSON()
    expect(sets).toHaveLength(3)
    Object.assign(match, { sets, status: "finished", resultRecordedAt: "2026-10-16T12:00:00Z", pointsA: winningTeam === "A" ? 2 : 1, pointsB: winningTeam === "B" ? 2 : 1 })
    saved++
    return route.fulfill({ json: { match } })
  })
  await page.goto("/league/home")
  const nav = page.locator("nav[data-tour=bottom-navigation]")
  const go = async (path: string) => {
    await nav.locator(`a[href="${path}"]`).click()
    await expect(page).toHaveURL(path)
  }
  await go("/ranking")
  const rankingRow = page.locator('.app-ranking-row[href$="/davo"]')
  const played = rankingRow.locator(":scope > div").nth(1)
  await expect(played).toBeVisible()
  const beforePlayed = Number(await played.innerText())
  await go("/profile")
  const profilePoints = page.getByText("Puntos", { exact: true }).first().locator("..").locator("p").last()
  await expect(profilePoints).toBeVisible()
  const beforePoints = Number(await profilePoints.innerText())
  await go("/matches")
  await page.locator(`a[href="/match/${match.id}"]`).first().click()
  const result = page.locator("[data-result-sheet]")
  await page.getByRole("button", { name: "Registrar resultado", exact: true }).click()
  for (const team of ["A", "B"]) for (const set of [1, 2, 3]) {
    await result.getByRole("textbox", { name: `Pareja ${team} Set ${set}`, exact: true }).fill((team === winningTeam) === (set !== 2) ? "6" : "1")
  }
  await result.getByRole("button", { name: "Guardar resultado", exact: true }).click()
  await expect(result).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Registrar resultado", exact: true })).toHaveCount(0)
  expect(saved).toBe(1)

  await go("/ranking")
  await expect(played).toHaveText(String(beforePlayed + 1))
  await go("/profile")
  await expect(profilePoints).toHaveText(String(beforePoints + 2))
  await go("/matches")
  await expect(page.locator("section.app-card").filter({ has: page.locator(`a[href="/match/${match.id}"]`) }).first()).toContainText(/6.*1|1.*6/)
  await go("/league/home")
  await expect(page.locator("[data-home-match-carousel]").last()).toContainText("Jornada 2")
  await expect(page.locator(".app-skeleton")).toHaveCount(0)
  await go("/ranking")
  const points = rankingRow.locator(":scope > div").last()
  const savedPoints = Number(await points.innerText())
  await expect.poll(() => Boolean(notify)).toBe(true)
  const chatRead = page.waitForResponse("**/api/chats?**")
  let unexpectedAccess = 0
  const countAccess = (request: { url: () => string }) => {
    if (new URL(request.url()).pathname === "/api/access") unexpectedAccess++
  }
  page.on("request", countAccess)
  notify!(false)
  await chatRead
  expect(unexpectedAccess).toBe(0)
  page.off("request", countAccess)

  Object.assign(match, {
    sets: [{ a: 1, b: 6 }, { a: 6, b: 1 }, { a: winningTeam === "A" ? 1 : 6, b: winningTeam === "B" ? 1 : 6 }],
    pointsA: winningTeam === "A" ? 1 : 2,
    pointsB: winningTeam === "B" ? 1 : 2,
  })
  const updated = page.waitForResponse(response => new URL(response.url()).pathname === "/api/access")
  notify!(true)
  expect((await updated).ok()).toBe(true)
  await expect(points).toHaveText(String(savedPoints - 1))
  await expect(played).toHaveText(String(beforePlayed + 1))
  await expect(page.locator(".app-skeleton")).toHaveCount(0)
})

test("tournaments reuses the hub list until tournament data changes", async ({ page }) => {
  await setup(page, "light", "classic")
  let reads = 0
  await page.route("**/api/tournaments", route => {
    const name = ++reads === 1 ? "Torneo previo QA" : "Torneo actualizado QA"
    expect(route.request().headers()["x-smash-lob-tournament-account"]).toBe("qa-experience%40example.test")
    return route.fulfill({ json: { tournaments: [{ id: "tournament-qa", name, description: "", status: "in_progress", startsAt: "2026-10-20T10:00:00Z" }] } })
  })
  await page.goto("/leagues")
  await expect(page.getByText("Torneo previo QA", { exact: true })).toBeVisible()
  await page.getByRole("link", { name: /Ver todos/ }).click()
  await expect(page).toHaveURL("/tournaments")
  await expect(page.getByText("Torneo previo QA", { exact: true })).toBeVisible()
  expect(reads).toBe(1)
  await page.evaluate(() => window.dispatchEvent(new Event("smash-lob:refresh-tournament-list")))
  await expect(page.getByText("Torneo actualizado QA", { exact: true })).toBeVisible()
  expect(reads).toBe(2)
})

test("league notifications and activity keep their lists during refresh", async ({ page }) => {
  await setup(page, "dark", "competition")
  let release!: () => void
  const pending = new Promise<void>(resolve => { release = resolve })
  const reads = { activity: 0, notifications: 0 }
  let marked = false
  const event = { id: "30000000-0000-4000-8000-000000000072", leagueId, seasonId, matchId: null, actorUserId: "other",
    actorEmail: "other@example.test", actorDisplayName: "QA", actorAvatarUrl: null,
    actorAvatarInitials: null, type: "league_announcement_published", title: "Comunicado sintético",
    description: "Detalle sintético", metadata: {}, createdAt: "2026-10-15T10:00:00Z" }
  await page.route("**/api/leagues/*/activity?**", async route => {
    const limit = new URL(route.request().url()).searchParams.get("limit")
    if (limit !== "160" && limit !== "180") return route.fallback()
    const view = limit === "180" ? "notifications" : "activity"
    const refreshing = ++reads[view] > 1
    if (refreshing) await pending
    return route.fulfill({ json: { items: [refreshing ? { ...event, title: "Comunicado actualizado" } : event] } })
  })
  await page.route("**/api/notifications/read-state", route => {
    if (route.request().method() === "POST") marked = true
    return route.fulfill({ json: { items: marked ? [{ event_id: event.id }] : [] } })
  })
  try {
    await page.goto("/notifications")
    await expect(page.getByText(event.title, { exact: true })).toBeVisible()
    await page.getByRole("button", { name: "Marcar todas como leídas" }).click()
    await expect.poll(() => marked).toBe(true)
    await page.getByRole("link", { name: /Ajustes de notificaciones/ }).click()
    await expect(page).toHaveURL(/\/settings\/notifications$/)
    await page.goBack()
    await expect(page.getByText(event.title, { exact: true })).toBeVisible()
    await expect(page.getByRole("button", { name: "Marcar todas como leídas" })).toHaveCount(0)
    await page.getByRole("button", { name: "Actualizar", exact: true }).click()
    await expect.poll(() => reads.notifications).toBeGreaterThan(1)
    await expect(page.getByText("Cargando notificaciones...")).toHaveCount(0)
    await expect(page.getByText(event.title, { exact: true })).toBeVisible()
    await page.goto("/activity?scope=all")
    await expect(page.getByText(event.title, { exact: true })).toBeVisible()
    await page.getByRole("button", { name: "Actualizar", exact: true }).click()
    await expect.poll(() => reads.activity).toBe(2)
    await expect(page.getByText(event.title, { exact: true })).toBeVisible()
    await expect(page.getByText(/Cargando actividad/)).toHaveCount(0)
    release()
    await expect(page.getByText("Comunicado actualizado", { exact: true })).toBeVisible()
  } finally {
    release()
  }
})

test("settings and payments share the ledger and refresh it after a transfer changes", async ({ page }) => {
  await setup(page, "light", "classic")
  let paid = false
  let reads = 0
  let adminReads = 0
  await page.addInitScript(id => localStorage.setItem("smash-lob-active-league", id), leagueId)
  await page.route("**/api/leagues/*/activity?limit=200", route => {
    adminReads += 1
    return route.fulfill({ json: { items: [] } })
  })
  await page.route("**/api/payments/ledger", route => {
    reads += 1
    expect(route.request().headers()["x-smash-lob-ledger-account"]).toBe("qa-experience%40example.test")
    return route.fulfill({ json: { items: [{
      source: "friendly", matchId: "qa-friendly", transferId: "qa-transfer", direction: "owe",
      amount: 12, isPaid: paid, paidAt: null, eventAt: "2026-10-15T11:00:00Z",
      fromName: "QA", toName: "Rival QA", leagueId: null, leagueName: null, seasonId: null,
      seasonName: null, round: null, href: "/personal-matches/qa-friendly",
    }] } })
  })
  await page.route("**/api/personal-matches/qa-friendly/court-booking/transfers/qa-transfer", route => {
    paid = Boolean(route.request().postDataJSON().isPaid)
    return route.fulfill({ json: { ok: true } })
  })
  await page.goto("/settings?returnTo=%2Fpersonal-matches%2Fprofile")
  await expect(page.locator("#payments")).toContainText("Debes")
  expect(reads).toBe(1)
  await page.locator("#payments").click()
  await expect(page).toHaveURL("/payments")
  const markPaid = page.getByRole("button", { name: "Marcar como pagado", exact: true }).first()
  await expect(markPaid).toBeVisible()
  expect(reads).toBe(1)
  await markPaid.click()
  await expect(markPaid).toHaveCount(0)
  expect(reads).toBe(2)
  expect(adminReads).toBe(0)
  const adminResponse = page.waitForResponse("**/api/leagues/*/activity?limit=200")
  await page.getByRole("button", { name: "Admin", exact: true }).click()
  expect((await adminResponse).status()).toBe(200)
  await expect(page.getByText("Todos los movimientos", { exact: true })).toBeVisible()
  expect(adminReads).toBe(1)
  await page.goBack()
  await expect(page.locator("#payments")).not.toContainText("Debes")
  await expect(page.locator("#payments")).toContainText("Mis pagos")
  expect(reads).toBe(2)
})

test("global profile reuses history on return and revalidates without hiding it", async ({ page }) => {
  await setup(page, "light", "classic")
  let email = "qa-experience@example.test"
  let fail = false
  const requests: string[] = []
  const historyApi = /\/api\/personal-matches\?limit=50&/
  let releaseOther!: () => void
  const otherPending = new Promise<void>(resolve => { releaseOther = resolve })
  await page.route("**/api/auth/session", route => route.fulfill({ json: { user: { email }, expires: "2099-01-01T00:00:00Z" } }))
  await page.route(historyApi, async route => {
    const account = route.request().headers()["x-smash-lob-profile-account"]
    requests.push(account)
    if (account === "other-qa%40example.test") await otherPending
    return route.fulfill({ status: fail ? 500 : 200, json: { items: [], hasMore: false, nextOffset: null } })
  })
  const profile = "/personal-matches/profile"
  const stats = page.locator("[data-personal-profile-sections]")
  const loading = page.getByText("Calculando tu histórico completo...", { exact: true })
  const notify = (type: string) => page.evaluate(event => {
    (event === "visibilitychange" ? document : window).dispatchEvent(new Event(event))
  }, type)
  try {
    await page.goto(profile)
    await expect(stats).toBeVisible()
    await expect(page.locator(".personal-profile-enter")).toHaveCount(1)
    expect(requests).toEqual(["qa-experience%40example.test"])
    await page.locator('a[data-tour="floating-settings"]').click()
    await expect(page.getByRole("heading", { name: "Ajustes", exact: true })).toBeVisible()
    await page.getByRole("link", { name: /Volver|Atrás/ }).first().click()
    await expect(page).toHaveURL(profile)
    await expect(stats).toBeVisible()
    await expect(loading).toHaveCount(0)
    await expect(page.locator(".personal-profile-enter")).toHaveCount(0)
    await notify("visibilitychange")
    expect(requests).toHaveLength(1)

    fail = true
    await page.clock.setFixedTime(new Date("2026-10-16T12:01:01Z"))
    const failedRefresh = page.waitForResponse(historyApi)
    await notify("visibilitychange")
    expect((await failedRefresh).status()).toBe(500)
    await expect(stats).toBeVisible()
    await expect(loading).toHaveCount(0)

    fail = false
    const savedResultRefresh = page.waitForResponse(historyApi)
    await notify("smash-lob:refresh-personal-profile-history")
    expect((await savedResultRefresh).status()).toBe(200)
    await expect(stats).toBeVisible()

    await page.emulateMedia({ reducedMotion: "reduce" })
    email = "other-qa@example.test"
    await notify("visibilitychange")
    await expect.poll(() => requests.at(-1)).toBe("other-qa%40example.test")
    await expect(loading).toBeVisible()
    await expect(stats).toHaveCount(0)
    releaseOther()
    await expect(stats).toBeVisible()
    await expect(page.locator(".personal-profile-enter")).toHaveCSS("animation-name", "none")
    expect(requests).toEqual(Array(3).fill("qa-experience%40example.test").concat("other-qa%40example.test"))
  } finally {
    releaseOther()
  }
})

test("competition create button opens options for creators", async ({ page }) => {
  await setup(page, "dark", "classic", true)
  await page.goto("/leagues")
  const trigger = page.getByRole("button", { name: "Crear", exact: true })
  await trigger.click()
  const dialog = page.getByRole("dialog", { name: "¿Qué quieres crear?" })
  await expect(dialog.getByRole("link", { name: "Nuevo partido amistoso" })).toHaveAttribute("href", "/personal-matches/new")
  await expect(dialog.getByRole("link", { name: "Crear nueva liga" })).toHaveAttribute("href", "/league/new")
  await expect(dialog.getByRole("link", { name: "Crear torneo" })).toHaveAttribute("href", "/tournaments/new")
  await page.keyboard.press("Escape")
  await expect(dialog).not.toBeVisible()
  await expect(trigger).toBeFocused()
})

test("floating plus is white and aligned above the global navigation", async ({ page }) => {
  await setup(page, "dark", "competition")
  await page.addInitScript(() => localStorage.setItem("smash-lob-competition-accent", "ice"))
  const positions = []
  for (const [path, label] of [["/leagues", "Crear"], ["/personal-matches", "Crear nuevo encuentro"]]) {
    await page.goto(path)
    const button = page.getByLabel(label, { exact: true })
    const nav = page.getByRole("navigation", { name: "Navegación global" })
    await expect(button.locator("svg")).toHaveCSS("stroke", "rgb(255, 255, 255)")
    const buttonBox = await button.boundingBox()
    const navBox = await nav.boundingBox()
    expect(navBox!.y - buttonBox!.y - buttonBox!.height).toBeGreaterThanOrEqual(20)
    positions.push(buttonBox!.y)
  }
  expect(positions[0]).toBe(positions[1])
})

test("competition create button opens friendly directly for players", async ({ page }) => {
  await setup(page, "light", "classic", false)
  await page.goto("/leagues")
  const trigger = page.getByRole("link", { name: "Nuevo partido amistoso" })
  await expect(trigger).toHaveAttribute("href", "/personal-matches/new")
  await trigger.click()
  await expect(page).toHaveURL(/\/personal-matches\/new/)
})

test("finished league chat is read-only and absent for nonparticipants", async ({ page }) => {
  await setup(page, "light", "classic")
  let permitted = true
  await page.route("**/api/league-season-chats/**", async (route) => {
    if (!permitted) { await route.fulfill({ status: 404, json: { error: "league_chat_not_found" } }); return }
    await route.fulfill({ json: { season: { name: "Temporada 1" }, messages: [], me: "qa-user", unread: 0, readOnly: true, realtimeTopic: null } })
  })
  await page.goto("/chats")
  await expect(page.getByRole("heading", { name: "Chat general" })).toBeVisible()
  await page.getByRole("link", { name: /Liga Azul QA/ }).click()
  await expect(page.getByText("Temporada finalizada · Solo lectura")).toBeVisible()
  await expect(page.getByPlaceholder("Escribe un mensaje…")).toHaveCount(0)
  permitted = false
  await page.goto("/chats")
  await expect(page.getByRole("link", { name: /Liga Azul QA/ })).toHaveCount(0)
  await expect(page.getByRole("heading", { name: "Chat general" })).toHaveCount(0)
})

test("match chat title fits without truncation on a narrow mobile", async ({ page }) => {
  const { matches } = await setup(page, "dark", "classic")
  await page.setViewportSize({ width: 320, height: 740 })
  await page.route("**/api/matches/*/chat*", route => route.fulfill({ json: { currentUserId: "qa-user", round: 1, readOnly: false, participants: [], messages: [] } }))
  await page.goto(`/match/${matches[0].id}/chat`)
  const heading = page.locator(".app-match-chat-header h1")
  await expect(heading).toContainText("Jornada")
  expect(await heading.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
  expect((await page.locator("[data-compact-chat-header]").boundingBox())!.height).toBeLessThan(80)
  const back = await page.getByRole("link", { name: "Volver" }).boundingBox()
  const title = await heading.boundingBox()
  const actions = await page.getByLabel("Más opciones", { exact: true }).boundingBox()
  expect(back!.x + back!.width).toBeLessThanOrEqual(title!.x)
  expect(title!.x + title!.width).toBeLessThanOrEqual(actions!.x)
})

for (const theme of ["light", "dark"]) {
  test(`pinned match reservation is compact and opens calendar (${theme})`, async ({ page }) => {
    const { matches } = await setup(page, theme, "competition")
    await page.setViewportSize({ width: 320, height: 740 })
    const match = matches.find(item => item.teamA.includes("davo") || item.teamB.includes("davo"))!
    const scheduledAt = "2026-10-18T18:00:00Z"
    const location = "Barakaldo · Lasesarre · Pista 1"
    const updatedLocation = "Barakaldo · Lasesarre · Pista 2"
    Object.assign(match, { status: "scheduled", scheduledAt, location, resultRecordedAt: null })
    let releaseHistory!: () => void
    const history = new Promise<void>(resolve => { releaseHistory = resolve })
    await page.route("**/api/matches/*/chat*", async route => {
      await history
      await route.fulfill({ json: {
        currentUserId: "qa-user", round: match.round, readOnly: false, participants: [],
        reservationSummary: { scheduledAt, locationText: updatedLocation },
        messages: [location, updatedLocation].map((locationText, index) => ({
          id: `reservation-${index}`, kind: "text", sender_user_id: "qa-user", sender_display_name: "QA", body: "", created_at: "2026-10-16T11:00:00Z",
          payload: { systemType: "reservation_confirmed", scheduledAt: "2026-10-18T18:00:00.000+00:00", locationText },
        })),
      } })
    })
    await page.goto(`/match/${match.id}/chat`)
    const banner = page.getByRole("button", { name: /Reserva.*Guardar en calendario/ })
    try {
      await expect(banner).toContainText(location, { timeout: 5_000 })
      await expect(banner).toBeVisible()
    } finally {
      releaseHistory()
    }
    await expect(banner).toContainText(updatedLocation)
    await expect(page.getByRole("button", { name: "Añadir al calendario", exact: true })).toHaveCount(1)
    expect((await banner.boundingBox())!.height).toBeLessThanOrEqual(56)
    await banner.click()
    await expect(page.getByRole("button", { name: "Google Calendar" })).toBeVisible()
  })
}

test("an elapsed match reservation stays in history without a calendar action", async ({ page }) => {
  const { matches } = await setup(page, "dark", "competition")
  const match = matches.find(item => item.teamA.includes("davo") || item.teamB.includes("davo"))!
  const scheduledAt = "2026-10-09T18:00:00Z"
  const locationText = "Barakaldo · Lasesarre · Pista 1"
  Object.assign(match, { status: "scheduled", scheduledAt, location: locationText, resultRecordedAt: null })
  let resultRecorded = false
  await page.route("**/api/matches/*/chat*", route => route.fulfill({ json: {
    currentUserId: "qa-user", round: match.round, readOnly: false, participants: [],
    reservationSummary: resultRecorded ? null : { scheduledAt, locationText },
    messages: [{ id: "reservation", kind: "text", sender_user_id: "qa-user", sender_display_name: "QA", body: "", created_at: scheduledAt, payload: { systemType: "reservation_confirmed", scheduledAt, locationText } }],
  } }))
  await page.goto(`/match/${match.id}/chat`)
  await expect(page.getByText("Partido programado", { exact: true })).toBeVisible()
  await expect(page.getByPlaceholder("Escribe un mensaje…")).toBeEditable()
  const reminder = page.getByRole("link", { name: "Resultado pendiente Ver partido" })
  await expect(reminder).toHaveAttribute("href", `/match/${match.id}`)
  await expect(page.getByRole("button", { name: /Reserva.*Guardar en calendario/ })).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Añadir al calendario" })).toHaveCount(0)
  resultRecorded = true
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")))
  await expect(reminder).toHaveCount(0)
  await expect(page.getByText("Partido programado", { exact: true })).toBeVisible()
})

for (const theme of ["light", "dark"]) for (const style of ["classic", "competition"]) {
  test(`league chat header stays compact and aligned (${theme},${style})`, async ({ page }) => {
    await setup(page, theme, style)
    await page.setViewportSize({ width: 320, height: 740 })
    await page.route("**/api/league-season-chats/**", route => route.fulfill({ json: { season: { name: "Temporada 1", league_id: leagueId }, messages: [], participants: [{ userId: "qa-user", displayName: "QA" }, { userId: "friend", displayName: "Ana" }], me: "qa-user", readOnly: false, realtimeTopic: null } }))
    await page.goto(`/league-chat/${seasonId}`)
    const header = page.locator("[data-compact-chat-header]")
    await expect(header.getByRole("heading", { name: "Liga Azul QA" })).toBeVisible()
    const back = (await header.getByRole("link", { name: "Volver" }).boundingBox())!
    const title = (await header.getByRole("heading").boundingBox())!
    const menu = (await page.getByLabel("Más opciones", { exact: true }).boundingBox())!
    expect(back.x + back.width).toBeLessThanOrEqual(title.x)
    expect(title.x + title.width).toBeLessThanOrEqual(menu.x)
    expect((await header.boundingBox())!.height).toBeLessThan(80)
    const season = (await header.getByText("Temporada 1", { exact: true }).boundingBox())!
    const participants = (await header.getByText("2 participantes", { exact: true }).boundingBox())!
    expect(participants.x - (season.x + season.width)).toBeGreaterThanOrEqual(8)
    await header.getByText("2 participantes", { exact: false }).click()
    await expect(page.locator("[data-league-chat-participants]")).toContainText("Ana")
  })
}

test("league chat participants open as a list with roles and profile links", async ({ page }) => {
  await setup(page, "dark", "classic")
  const createdAt = new Date().toISOString()
  await page.route("**/api/league-season-chats/**", route => route.fulfill({ json: {
    season: { name: "Temporada 1", league_id: leagueId }, readOnly: false, realtimeTopic: null, me: "qa-user",
    participants: [
      { userId: "zoe", displayName: "Zoe", playerId: "player-zoe", role: null },
      { userId: "qa-user", displayName: "QA", playerId: "player-qa", role: "creator" },
      { userId: "ana", displayName: "Ana", playerId: "player-ana", role: "admin" },
      { userId: "ext", displayName: "Sin cuenta", playerId: null, role: null },
    ],
    messages: [{ id: "m1", sender_user_id: "zoe", sender_display_name: "Zoe", body: "Hola", created_at: createdAt }],
  } }))
  await page.goto(`/league-chat/${seasonId}`)
  await expect(page.locator("[data-chat-sender]").first()).toHaveAttribute("href", "/player/player-zoe")
  await expect(page.locator("[data-chat-sender-avatar]").first()).toHaveAttribute("href", "/player/player-zoe")
  await page.locator("[data-league-chat-participants-trigger]").click()
  const rows = page.locator("[data-league-chat-participants] li")
  await expect(rows).toHaveCount(4)
  await expect(rows.nth(0)).toContainText("QA")
  await expect(rows.nth(0)).toContainText("Creador")
  await expect(rows.nth(1)).toContainText("Ana")
  await expect(rows.nth(1)).toContainText("Administrador")
  await expect(rows.nth(2)).toContainText("Sin cuenta")
  await expect(rows.nth(3)).toContainText("Zoe")
  await expect(rows.nth(0).getByRole("link")).toHaveAttribute("href", "/player/player-qa")
  await expect(rows.nth(2).getByRole("link")).toHaveCount(0)
})

test("future match result entry is not highlighted", async ({ page }) => {
  const { matches } = await setup(page, "dark", "classic")
  const match = matches.find(item => item.teamA.includes("davo") || item.teamB.includes("davo"))! as { id: string; status: string; sets: { a: number; b: number }[]; pointsA: number | null; pointsB: number | null; resultRecordedAt: string | null; scheduledAt: string | null }
  match.status = "scheduled"; match.sets = []; match.pointsA = null; match.pointsB = null; match.resultRecordedAt = null; match.scheduledAt = "2026-10-17T11:30:00Z"
  await page.goto(`/match/${match.id}`)
  await page.getByRole("button", { name: "Registrar resultado", exact: true }).click()
  await expect(page.locator("[data-result-sheet]")).toBeVisible()
  await expect(page.locator('[data-result-highlight="true"]')).toHaveCount(0)
})

for (const theme of ["light", "dark"]) for (const style of ["classic", "competition"]) {
  test(`result entry is highlighted only while the match is in progress (${theme},${style})`, async ({ page }) => {
    const { matches } = await setup(page, theme, style)
    const match = matches.find(item => item.teamA.includes("davo") || item.teamB.includes("davo"))! as { id: string; status: string; sets: { a: number; b: number }[]; pointsA: number | null; pointsB: number | null; resultRecordedAt: string | null; scheduledAt: string | null }
    match.status = "scheduled"
    match.sets = []
    match.pointsA = null
    match.pointsB = null
    match.resultRecordedAt = null
    match.scheduledAt = "2026-10-16T11:30:00Z"
    await page.goto(`/match/${match.id}`)
    await page.getByRole("button", { name: "Registrar resultado", exact: true }).click()
    await expect(page.locator('[data-result-highlight="true"]')).toHaveCount(1)
    await expect(page.locator('[data-result-highlight="true"]')).toContainText("Registrar resultado")
  })
  test(`home personal result matches competitions activity styling (${theme},${style})`, async ({ page }) => {
    await setup(page, theme, style)
    await page.setViewportSize({ width: 320, height: 740 })
    await page.addInitScript(() => {
      document.addEventListener("DOMContentLoaded", () => {
        const staticStyles = document.createElement("style")
        staticStyles.textContent = "*, *::before, *::after { transition: none !important; }"
        document.head.appendChild(staticStyles)
      }, { once: true })
    })
    await page.goto("/leagues")
    const hubResult = page.locator('[data-activity-accent] .app-card').filter({ has: page.locator('[data-match-preview="result"]') }).first()
    await expect(hubResult).toBeAttached()
    const styles = (element: Element) => { const css = getComputedStyle(element); return { background: css.backgroundColor, borderTop: css.borderTopColor, borderWidth: css.borderTopWidth, shadow: css.boxShadow, padding: css.paddingTop } }
    const expected = await hubResult.evaluate(styles)
    const hubAccent = await hubResult.evaluate(element => getComputedStyle(element).getPropertyValue("--app-accent"))
    await page.goto("/league/home")
    const homeResult = page.locator(".home-personal-result").first()
    await expect(homeResult).toBeVisible()
    const homeAccent = await homeResult.evaluate(element => getComputedStyle(element).getPropertyValue("--app-accent"))
    expect(homeAccent).toBe(hubAccent)
    await expect(homeResult.locator("[data-match-card-header]")).toContainText("Jornada 1")
    const labelStyle = (element: Element) => { const css = getComputedStyle(element); return { color: css.color, fontSize: css.fontSize, fontWeight: css.fontWeight, textTransform: css.textTransform, letterSpacing: css.letterSpacing } }
    const homeLabel = await homeResult.locator("[data-match-card-header] p").evaluate(labelStyle)
    expect(await homeResult.evaluate(styles)).toEqual(expected)
    await expect(homeResult.locator("[data-match-event-meta]")).toHaveCount(0)
    await expect(homeResult.getByRole("button", { name: "Victoria", exact: true })).toBeVisible()
    expect(await homeResult.locator(".match-preview-total").first().evaluate(element => getComputedStyle(element).color)).toBe("rgb(17, 17, 17)")
    await page.goto("/matches")
    const calendarLabel = page.locator("[data-match-card-header] p").first()
    await expect(calendarLabel).toContainText("Jornada 1")
    expect(await calendarLabel.evaluate(labelStyle)).toEqual(homeLabel)
  })
  test(`calendar cards show round and use unboxed results (${theme},${style})`, async ({ page }, info) => {
    const { matches } = await setup(page, theme, style)
    await page.setViewportSize({ width: 320, height: 740 })
    await page.goto("/league/home")
    const homeResult = page.locator('[data-home-match-carousel] [data-match-preview="result"]').first()
    await expect(homeResult).toBeVisible()
    expect(await homeResult.locator('[data-preview-team]').evaluateAll(rows => rows.every(row => getComputedStyle(row).backgroundColor === "rgba(0, 0, 0, 0)"))).toBe(true)
    await page.goto("/matches")
    const finished = page.locator("section.app-card").filter({ has: page.locator(`a[href="/match/${matches[0].id}"]`) })
    await expect(finished).toBeVisible()
    await expect(finished.locator("[data-match-card-header]")).toContainText("Jornada")
    await expect(finished.locator('[data-match-preview="result"] [data-preview-team]')).toHaveCount(2)
    expect(await finished.locator('[data-preview-team]').evaluateAll(rows => rows.every(row => getComputedStyle(row).backgroundColor === "rgba(0, 0, 0, 0)"))).toBe(true)
    expect(await finished.locator('[data-preview-team]').nth(1).evaluate(row => getComputedStyle(row).borderTopWidth)).toBe("1px")
    const pending = page.locator("section.app-card").filter({ has: page.locator(`a[href="/match/${matches.find(match => match.status === "scheduling")!.id}"]`) })
    await expect(pending.locator("[data-match-card-header]")).toContainText("Jornada")
    await finished.screenshot({ path: info.outputPath(`calendar-result-${theme}-${style}.png`) })
    const victory = finished.getByRole("button", { name: "Victoria", exact: true })
    await expect(victory).toBeVisible()
    expect(await victory.evaluate(element => [getComputedStyle(element).backgroundColor, getComputedStyle(element).color])).toEqual(["rgb(22, 101, 52)", "rgb(255, 255, 255)"])
  })
  test(`calendar defeat badge is intense (${theme},${style})`, async ({ page }) => {
    const { matches } = await setup(page, theme, style)
    matches[0].sets = matches[0].teamA.includes("davo") ? [{ a: 2, b: 6 }] : [{ a: 6, b: 2 }]
    matches[0].pointsA = matches[0].teamA.includes("davo") ? 0 : 1
    matches[0].pointsB = matches[0].teamA.includes("davo") ? 1 : 0
    await page.goto("/matches")
    const defeat = page.getByRole("button", { name: "Derrota", exact: true }).first()
    await expect(defeat).toBeVisible()
    expect(await defeat.evaluate(element => [getComputedStyle(element).backgroundColor, getComputedStyle(element).color])).toEqual(["rgb(185, 28, 28)", "rgb(255, 255, 255)"])
  })
}

for (const theme of ["light", "dark"]) for (const style of ["classic", "competition"]) {
  test(`personal match league label is plain and readable (${theme},${style})`, async ({ page }) => {
    await setup(page, theme, style)
    const match = { id: "match-label-test", origin: "league", status: "finished", leagueId, leagueName: "Liga Azul QA", seasonId, seasonName: "Temporada 1", round: 1, scheduledAt: "2026-10-15T18:00:00Z", resultRecordedAt: "2026-10-15T20:00:00Z", sets: [{ a: 6, b: 2 }], participants: [{ team: 1, slot: 1, displayName: "QA", isCurrentUser: true }, { team: 1, slot: 2, displayName: "Ana" }, { team: 2, slot: 1, displayName: "Bea" }, { team: 2, slot: 2, displayName: "Carlos" }] }
    await page.route("**/api/personal-matches?**", route => route.fulfill({ json: { items: [match], upcoming: [], hasMore: false, nextOffset: null } }))
    await page.goto("/personal-matches")
    const label = page.locator('[data-personal-match-origin="league"]').first()
    await expect(label).toContainText("Liga Azul QA")
    const computed = await label.evaluate(element => { const css = getComputedStyle(element); return { background: css.backgroundColor, border: css.borderTopWidth, color: css.color, foreground: getComputedStyle(document.documentElement).getPropertyValue("--foreground").trim() } })
    expect(computed.background).toBe("rgba(0, 0, 0, 0)")
    expect(computed.border).toBe("0px")
    expect(await label.evaluate(element => getComputedStyle(element).color === getComputedStyle(document.body).color)).toBe(true)
    const victory = page.getByRole("button", { name: "Victoria", exact: true })
    await expect(victory).toBeVisible()
    expect(await victory.evaluate(element => [getComputedStyle(element).backgroundColor, getComputedStyle(element).color])).toEqual(["rgb(22, 101, 52)", "rgb(255, 255, 255)"])
    match.sets = [{ a: 2, b: 6 }]
    await page.reload()
    const defeat = page.getByRole("button", { name: "Derrota", exact: true })
    await expect(defeat).toBeVisible()
    expect(await defeat.evaluate(element => [getComputedStyle(element).backgroundColor, getComputedStyle(element).color])).toEqual(["rgb(185, 28, 28)", "rgb(255, 255, 255)"])
  })
}

for (const theme of ["light", "dark"]) for (const style of ["classic", "competition"]) {
  test(`league chat list has a single border and separated rounds (${theme},${style})`, async ({ page }) => {
    await setup(page, theme, style)
    await page.route("**/api/league-season-chats/**", route => route.fulfill({ json: { season: { name: "Temporada 2" }, messages: [], participants: [], me: "qa-user", unread: 0, readOnly: false, realtimeTopic: null } }))
    await page.route("**/api/chats?**", route => route.fulfill({ json: { chats: [1, 2, 10].map(round => ({ id: `chat-${round}`, round, status: "scheduling", coordinationStatus: null, scheduledAt: null, readOnly: false, partner: "Ana", rivals: ["Bea", "Carlos"], unread: 0, lastMessage: null })) } }))
    await page.goto("/chats")
    const general = page.getByRole("link", { name: /Liga Azul QA/ }).locator(".app-card")
    const stack = page.locator(".chat-list-stack").first()
    const cards = stack.locator(".app-card")
    await expect(cards).toHaveCount(2)
    const geometry = await stack.evaluate(element => {
      const rows = [...element.querySelectorAll<HTMLElement>(".app-card")]
      return { outer: getComputedStyle(element).borderTopWidth, borders: rows.map(row => getComputedStyle(row).borderTopWidth), bounds: rows.map(row => ({ top: row.getBoundingClientRect().top, bottom: row.getBoundingClientRect().bottom })) }
    })
    expect(geometry.outer).toBe("0px")
    expect(geometry.borders).toEqual([await general.evaluate(element => getComputedStyle(element).borderTopWidth), "1px"])
    expect(Math.abs(geometry.bounds[0].bottom - geometry.bounds[1].top)).toBeLessThanOrEqual(1)
    await expect(page.getByRole("link", { name: /^Jornada 1\s/ })).toBeVisible()
    await expect(page.getByRole("link", { name: /Jornada 2/ })).toBeVisible()
    const colors = await Promise.all(["Chat general", "Activos", "Próximos"].map(name => page.getByRole("heading", { name, exact: true }).evaluate(element => getComputedStyle(element).color)))
    expect(new Set(colors).size).toBe(1)
  })

  test(`league chat preview presents participants, last message and unread (${theme},${style})`, async ({ page }) => {
    await setup(page, theme, style)
    let unread = 1
    await page.route("**/api/league-season-chats/**", route => route.fulfill({ json: { season: { name: "Temporada 1" }, messages: [{ id: "msg-1", sender_user_id: "friend", sender_display_name: "Ana", body: "Nos vemos pronto", created_at: "2026-10-16T12:00:00Z" }], participants: [{ userId: "qa-user", displayName: "QA", avatarUrl: null, lastReadAt: null }, { userId: "friend", displayName: "Ana", avatarUrl: null, lastReadAt: null }], me: "qa-user", unread, readOnly: false, realtimeTopic: null } }))
    await page.goto("/chats")
    const unreadSection = page.getByRole("region", { name: "Sin leer" })
    const card = unreadSection.getByRole("link", { name: /Liga Azul QA/ })
    await expect(card.getByText("Temporada 2 · 2 participantes")).toBeVisible()
    await expect(card.getByText("Nos vemos pronto", { exact: false })).toBeVisible()
    await expect(card.getByLabel("Mensajes sin leer")).toBeVisible()
    expect(await card.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
    unread = 0
    await page.evaluate(() => window.dispatchEvent(new Event("smash-lob:chat-unread-refresh")))
    await expect(unreadSection).toHaveCount(0)
    await expect(page.getByRole("heading", { name: "Chat general" })).toBeVisible()
    await expect(page.getByRole("link", { name: /Liga Azul QA/ }).getByText("Nos vemos pronto", { exact: false })).toBeVisible()
  })
}
for(const theme of ["light","dark"]){
  test(`MVP help and result visibility respect participant and admin roles (${theme})`,async({page},info)=>{
    const fixture=await setup(page,theme,"competition")
    fixture.setAdvanced();fixture.setRole("player")
    await page.goto("/league/home")
    const homeMvp = page.locator("[data-mvp-recognition]").first()
    await expect(homeMvp).toBeVisible()
    await expect(homeMvp.locator(".app-match-mvp-star")).toBeVisible()
    await expect(homeMvp.locator(".app-match-mvp-name")).toBeVisible()
    const homeHelp = homeMvp.getByRole("button", { name: "Información sobre el índice ajustado" })
    if (await homeHelp.count()) { await homeHelp.click(); await expect(page.getByRole("tooltip")).toContainText("no es un porcentaje"); await page.keyboard.press("Escape") }
    const own=fixture.matches.find(match=>match.round===1&&[...match.teamA,...match.teamB].includes("davo"))!
    const other=fixture.matches.find(match=>match.round===1&&![...match.teamA,...match.teamB].includes("davo"))!
    await page.goto(`/match/${own.id}`)
    await expect(page.locator(".app-match-result-row")).toHaveCount(2)
    const recognition=page.locator("[data-mvp-recognition]").first()
    await expect(recognition.locator("p").first()).toHaveText("MVP de la jornada · Empate técnico")
    await expect(recognition.locator("p").last()).not.toContainText("empate técnico")
    for(const width of [320,393]){
      await page.setViewportSize({width,height:800})
      const trigger=page.getByRole("button",{name:"Información sobre el índice ajustado",exact:true})
      await trigger.click()
      const tooltip=page.getByRole("tooltip")
      await expect(tooltip).toContainText("no es un porcentaje")
      await expect(tooltip).toContainText("3 puntos o menos")
      const bounds=await tooltip.boundingBox()
      expect(bounds!.x).toBeGreaterThanOrEqual(0)
      expect(bounds!.x+bounds!.width).toBeLessThanOrEqual(width)
      expect(bounds!.y+bounds!.height).toBeLessThanOrEqual(800)
      const audit=await new AxeBuilder({page}).analyze();expect(audit.violations.filter(item=>item.impact==="serious"||item.impact==="critical")).toEqual([])
      await page.screenshot({path:info.outputPath(`mvp-help-${theme}-${width}.png`),scale:"css"})
      await page.keyboard.press("Escape")
      await expect(tooltip).toHaveCount(0)
    }
    await page.goto(`/match/${other.id}`)
    await expect(page.locator(".app-match-result-row")).toHaveCount(2)
    await expect(page.locator("[data-mvp-recognition]")).toBeVisible()
    await expect(page.getByRole("heading",{name:"Resultado registrado",exact:true})).toHaveCount(0)
    await expect(page.getByRole("region",{name:"Resultado del partido",exact:true})).toHaveCount(0)
    fixture.setRole("admin");await page.reload()
    await page.getByRole("button",{name:"Más acciones del partido",exact:true}).click()
    await page.getByRole("button",{name:"Editar resultado",exact:true}).click()
    await page.locator("[data-result-sheet]").getByRole("button",{name:"Cancelar",exact:true}).click()
    await expect(page.getByRole("heading",{name:"Resultado registrado",exact:true})).toBeVisible()
  })
}
for(const theme of ["light","dark"])for(const style of ["classic","competition"]){
  test(`calendar and match share compact states, readable actions and equal gaps (${theme},${style})`,async({page},info)=>{
    const fixture=await setup(page,theme,style)
    await page.goto("/matches")
    await expect(page.getByRole("heading",{name:"Jornada 2",exact:true})).toBeVisible()
    await expect(page.getByText("Próxima",{exact:true})).toHaveCount(0)
    await expect(page.getByText("En curso",{exact:true}).first()).toBeVisible()
    fixture.setWindowed();await page.reload()
    await expect(page.getByText("Próxima",{exact:true})).toHaveCount(0)
    await expect(page.getByText(/Hasta 22 oct/)).toBeVisible()
    const pending=fixture.matches.find(match=>match.round===2)!
    await page.goto(`/match/${pending.id}`)
    const panels=page.locator(".app-match-pair-surface")
    await expect(panels).toHaveCount(2)
    for(const width of [320,393]){
      await page.setViewportSize({width,height:852})
      const boxes=await panels.evaluateAll(elements=>elements.map(el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return {x:r.x,y:r.y,w:r.width,h:r.height,border:parseFloat(s.borderTopWidth),background:s.backgroundColor}}))
      expect(Math.abs(boxes[0].w-boxes[1].w)).toBeLessThan(.6)
      expect(Math.abs(boxes[1].x-boxes[0].x-boxes[0].w-12)).toBeLessThan(.6)
      expect(boxes.every(box=>box.border>=1)).toBe(true)
      if(theme==="light")expect(boxes.every(box=>box.background==="rgb(255, 255, 255)")).toBe(true)
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
    }
    const action=page.locator(".app-action-primary").first()
    await expect(action).toBeVisible()
    const color=await action.evaluate(el=>{const s=getComputedStyle(el);return {background:s.backgroundColor,text:s.color}})
    expect(color.background).not.toBe(color.text)
    expect(color.background).not.toBe("rgba(0, 0, 0, 0)")
    expect(await action.evaluate(el => parseFloat(getComputedStyle(el).borderTopWidth))).toBe(1)
    await page.screenshot({path:info.outputPath(`pairing-${theme}-${style}.png`),scale:"css"})
    const audit=await new AxeBuilder({page}).analyze();expect(audit.violations.filter(item=>item.impact==="serious"||item.impact==="critical")).toEqual([])
    const finished=fixture.matches.find(match=>match.round===1)!
    await page.goto(`/match/${finished.id}`)
    await expect(page.locator(".app-match-result-row")).toHaveCount(2)
    await expect(page.locator(".app-match-result-row[data-winner]")).toHaveCount(1)
    for(const width of [320,393]){
      await page.setViewportSize({width,height:852})
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
      const rows=await page.locator(".app-match-result-row").evaluateAll(elements=>elements.map(el=>el.getBoundingClientRect().width))
      expect(Math.abs(rows[0]-rows[1])).toBeLessThan(.6)
    }
    const resultAudit=await new AxeBuilder({page}).analyze();expect(resultAudit.violations.filter(item=>item.impact==="serious"||item.impact==="critical")).toEqual([])
    await page.screenshot({path:info.outputPath(`finished-${theme}-${style}.png`),scale:"css"})
  })
  test(`activity windows, hidden pairings and countdown fit the mobile home (${theme},${style})`,async({page},info)=>{
    const fixture=await setup(page,theme,style)
    await page.goto("/leagues")
    await expect(page.locator("[data-match-round-window] [data-match-schedule-hint]")).toContainText("Añadir fecha, hora y lugar")
    const hintColors=await page.locator("[data-match-round-window] [data-match-schedule-hint]").evaluate((el)=>{const text=el.querySelector(".match-schedule-action") as HTMLElement;return {bg:getComputedStyle(el).backgroundColor,fg:getComputedStyle(text).color}})
    expect(hintColors.bg,"the schedule hint must not be a filled tile").toMatch(/rgba\(0, 0, 0, 0\)|transparent/)
    expect(hintColors.fg).not.toBe(hintColors.bg)
    fixture.setUpcoming();await page.reload()
    await expect(page.getByText("Emparejamientos por revelar",{exact:true})).toBeVisible()
    await page.goto("/league/home")
    await expect(page.locator('[data-season-start-countdown="hero"]')).toBeVisible()
    await expect(page.getByText("Los controles de esta liga se activarán al comenzar. Puedes seguir usando Competiciones y Mis partidos.",{exact:true})).toBeVisible()
    for(const width of [320,393]){
      await page.setViewportSize({width,height:852})
      await expect.poll(()=>page.evaluate(()=>Math.max(document.body.scrollHeight,document.documentElement.scrollHeight)-innerHeight)).toBeLessThanOrEqual(1)
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
    }
    await page.screenshot({path:info.outputPath(`countdown-${theme}-${style}.png`),scale:"css"})
  })
}
for (const theme of ["light", "dark"]) for (const style of ["classic", "competition"]) {
test(`global chats filter by competition and messages while distant rounds remain upcoming (${theme},${style})`,async({page},info)=>{
  await setup(page,theme,style)
  await page.route("**/api/chats?**",route=>route.fulfill({json:{chats:[2,3,10].map(round=>({id:`chat-${round}`,round,status:"scheduling",scheduledAt:null,resultRecordedAt:null,readOnly:false,expired:false,partner:round===10?"Jugador Lejano":"Ana",rivals:["Bea","Carlos"],unread:round===2?1:0,lastMessage:round===3?null:{sender:"Ana",body:"Mensaje de prueba",createdAt:"2026-10-16T10:00:00Z"}}))}}))
  await page.goto("/personal-matches/chats")
  await expect(page.getByRole("region",{name:"Sin leer",exact:true}).getByText("Jornada 2",{exact:true})).toBeVisible()
  await page.getByRole("button", { name: "Ver todos", exact: true }).click()
  await expect(page.getByRole("region",{name:"Próximos"}).getByText("Jornada 10",{exact:true})).toBeVisible()
  const activeHeading = page.getByRole("heading", { name: /^Activos/ })
  const upcomingHeading = page.getByRole("heading", { name: /^Próximos/ })
  expect(await activeHeading.evaluate(el => [getComputedStyle(el).color, getComputedStyle(el).fontSize, getComputedStyle(el, "::before").display])).toEqual(await upcomingHeading.evaluate(el => [getComputedStyle(el).color, getComputedStyle(el).fontSize, getComputedStyle(el, "::before").display]))
  await expect(activeHeading).toHaveClass(/type-section-title/)
  const trigger = page.getByRole("button", { name: "Buscar y filtrar chats", exact: true })
  const panel = page.getByRole("dialog", { name: "Buscar y filtrar chats", exact: true })
  await expect(page.getByRole("searchbox")).toHaveCount(0)
  const show = async () => { await trigger.click(); await expect(panel).toBeVisible() }
  const apply = async () => { await panel.getByRole("button", { name: "Ver conversaciones", exact: true }).click(); await expect(panel).not.toBeVisible(); await expect(trigger).toBeFocused() }
  await show()
  await expect(panel.getByRole("searchbox")).toBeFocused()
  await panel.getByRole("combobox",{name:"Conversaciones",exact:true}).selectOption("empty")
  await apply()
  await expect(trigger.locator(".app-search-active")).toBeVisible()
  await expect(page.getByText("Jornada 3",{exact:true})).toBeVisible();await expect(page.getByText("Jornada 2",{exact:true})).toHaveCount(0)
  await show()
  await expect(panel.getByRole("combobox",{name:"Conversaciones",exact:true})).toHaveValue("empty")
  await panel.getByRole("combobox",{name:"Conversaciones",exact:true}).selectOption("started")
  await panel.getByRole("searchbox",{name:"Buscar conversación",exact:true}).fill("lejano")
  await page.keyboard.press("Escape")
  await expect(panel).not.toBeVisible()
  await expect(page.getByText("Jornada 10",{exact:true})).toBeVisible();await expect(page.getByText("Jornada 2",{exact:true})).toHaveCount(0)
  await show()
  await expect(panel.getByRole("searchbox")).toHaveValue("lejano")
  await panel.getByRole("searchbox").fill("")
  await panel.getByRole("combobox",{name:"Competición",exact:true}).selectOption("friendly")
  await apply()
  await expect(page.getByText("No hay conversaciones con estos filtros.",{exact:true})).toBeVisible()
  await page.getByRole("button", {name:"Limpiar filtros",exact:true}).click()
  await expect(trigger.locator(".app-search-active")).toHaveCount(0)
  await show()
  await panel.getByRole("combobox",{name:"Competición",exact:true}).selectOption(leagueId)
  await panel.getByRole("combobox",{name:"Estado",exact:true}).selectOption("upcoming")
  for (const width of [320,393]) {
    await page.setViewportSize({width,height:852})
    const box = await panel.boundingBox()
    expect(box!.x).toBeGreaterThanOrEqual(0)
    expect(box!.x+box!.width).toBeLessThanOrEqual(width)
    expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
  }
  const axe = await new AxeBuilder({page}).analyze()
  expect(axe.violations.filter(v=>v.impact==="serious"||v.impact==="critical")).toEqual([])
  await page.keyboard.press("Tab")
  expect(await panel.evaluate(el=>el.contains(document.activeElement))).toBe(true)
  await page.screenshot({path:info.outputPath(`global-chat-panel-${theme}-${style}.png`),scale:"css"})
  await apply()
  await expect(page.getByRole("region",{name:"Activos"})).toHaveCount(0)
  await expect(page.getByText("Jornada 10",{exact:true})).toBeVisible()
  const badge=page.locator(".personal-match-league-origin").first();await expect(badge).toBeVisible()
  expect(await badge.evaluate(el=>el.style.getPropertyValue("--personal-league-accent").toLowerCase())).toBe("#26b6ce")
  await page.setViewportSize({width:320,height:852});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
  await page.screenshot({path:info.outputPath("global-chat-filters.png"),scale:"css"})
})
}
for (const theme of ["light", "dark"]) for (const style of ["classic", "competition"]) {
  test(`floating surfaces share search, dismissal and crop protection (${theme},${style})`, async ({ page }, info) => {
    await setup(page,theme,style)
    await page.goto("/settings")
    const search = page.locator('[data-tour="settings-search"]')
    await search.click()
    let modal = page.getByRole("dialog")
    await expect(modal).toBeVisible()
    await expect(modal.getByRole("combobox")).toBeFocused()
    await modal.getByRole("combobox").fill("tema")
    await page.keyboard.press("Tab")
    expect(await modal.evaluate(el=>el.contains(document.activeElement))).toBe(true)
    const close = modal.getByRole("button",{name:"Cerrar",exact:true})
    const closeBox = await close.boundingBox()
    expect(closeBox!.width).toBeGreaterThanOrEqual(44)
    expect(closeBox!.height).toBeGreaterThanOrEqual(44)
    const axe = await new AxeBuilder({page}).analyze()
    expect(axe.violations.filter(v=>v.impact==="serious"||v.impact==="critical")).toEqual([])
    await page.keyboard.press("Escape")
    await expect(modal).not.toBeVisible()
    await expect(search).toBeFocused()
    await search.click()
    await page.mouse.click(2,2)
    await expect(modal).not.toBeVisible()
    await expect(search).toBeFocused()
    await page.getByRole("button",{name:"Ayuda de esta pantalla",exact:true}).click()
    modal = page.getByRole("dialog")
    await expect(modal).toBeVisible()
    await modal.getByRole("button",{name:"Cerrar",exact:true}).click()
    await expect(modal).not.toBeVisible()
    await page.goto("/league/new")
    await page.locator("summary").filter({hasText:"Personalizar liga"}).click()
    await page.locator('input[type="file"]').setInputFiles("public/icon-192.png")
    const crop = page.getByRole("dialog",{name:"Recortar logo de la liga",exact:true})
    await expect(crop).toBeVisible()
    await crop.getByRole("button",{name:"Girar a la derecha",exact:true}).click()
    page.once("dialog",dialog=>dialog.dismiss())
    await page.keyboard.press("Escape")
    await expect(crop).toBeVisible()
    await page.setViewportSize({width:320,height:700})
    expect(await crop.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
    await page.screenshot({path:info.outputPath(`floating-crop-${theme}-${style}.png`),scale:"css"})
    page.once("dialog",dialog=>dialog.accept())
    await crop.getByRole("button",{name:"Cancelar",exact:true}).click()
    await expect(crop).not.toBeVisible()
    expect(await page.evaluate(()=>document.body.style.overflow)).not.toBe("hidden")
  })
}

test("help shows the video tutorials this person may see and plays one", async ({ page }) => {
  await setup(page, "dark", "classic")
  const tutorials = [
    { id: "t1", title: "Cómo apuntarte a una liga", description: "Un recorrido de dos minutos.", position: 1, posterUrl: null, width: 1080, height: 1920, durationMs: 95_000, seen: false },
    { id: "t2", title: "Subir un resultado", description: "", position: 2, posterUrl: null, width: null, height: null, durationMs: null, seen: true },
    { id: "t3", title: "Presentación de la app y cuenta atrás de desbloqueo", description: "¿Cómo se decide la clasificación y el MVP de cada jornada en la liga?", position: 3, posterUrl: null, width: 1080, height: 1920, durationMs: 44_000, seen: false },
  ]
  const viewed: string[] = []
  await page.route("**/api/tutorials**", route => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith("/view")) { viewed.push(url.pathname); return route.fulfill({ json: { ok: true } }) }
    if (url.pathname === "/api/tutorials") return route.fulfill({ json: { tutorials } })
    return route.fulfill({ json: { videoUrl: "http://localhost/none.mp4" } })
  })
  await page.goto("/help")
  const section = page.locator("#videos-tutoriales")
  await expect(section).toContainText("Cómo apuntarte a una liga")
  await expect(section).toContainText("1:35")
  await expect(section).toContainText("Nuevo")
  await expect(section.getByText("Visto")).toHaveCount(1)
  // Long titles with the "Nuevo" badge must not widen the page.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
  await section.getByRole("button", { name: /Cómo apuntarte a una liga/ }).click()
  const player = page.getByRole("dialog", { name: "Cómo apuntarte a una liga" })
  await expect(player.locator("video")).toHaveAttribute("src", "http://localhost/none.mp4")
  await expect(player).toContainText("Un recorrido de dos minutos.")
  const results = await new AxeBuilder({ page }).analyze()
  expect(results.violations.filter((item) => item.impact === "serious" || item.impact === "critical")).toEqual([])
})

test("the help button of a screen offers the video assigned to that screen", async ({ page }) => {
  await setup(page, "dark", "classic")
  const tutorials = [
    { id: "t1", title: "Cómo leer la clasificación", description: "", position: 1, posterUrl: null, width: null, height: null, durationMs: 40_000, seen: false, screen: "ranking" },
    { id: "t2", title: "Un vídeo general", description: "", position: 2, posterUrl: null, width: null, height: null, durationMs: 40_000, seen: false, screen: null },
  ]
  await page.route("**/api/tutorials**", route => {
    const url = new URL(route.request().url())
    if (url.pathname === "/api/tutorials") return route.fulfill({ json: { tutorials } })
    return route.fulfill({ json: { videoUrl: "http://localhost/none.mp4" } })
  })
  await page.goto("/ranking")
  await page.getByRole("button", { name: "Ayuda de esta pantalla", exact: true }).click()
  const dialog = page.getByRole("dialog", { name: "Ayuda de esta pantalla" })
  await expect(dialog.getByRole("link", { name: "Ayuda y tutoriales" })).toBeVisible()
  await dialog.getByRole("button", { name: "Ver el vídeo de esta pantalla" }).click()
  const player = page.getByRole("dialog", { name: "Cómo leer la clasificación" })
  await expect(player.locator("video")).toHaveAttribute("src", "http://localhost/none.mp4")
})

test("the help button lists every video of a screen when it has several and opens the chosen one", async ({ page }) => {
  await setup(page, "dark", "classic")
  const base = { description: "", posterUrl: null, width: null, height: null, durationMs: 40_000 }
  const tutorials = [
    { ...base, id: "t1", title: "Primero de la clasificación", position: 1, seen: true, screen: "ranking" },
    { ...base, id: "t2", title: "Segundo de la clasificación", position: 2, seen: false, screen: "ranking" },
    { ...base, id: "t3", title: "Otra pantalla", position: 3, seen: false, screen: "matches" },
  ]
  await page.route("**/api/tutorials**", route => {
    const url = new URL(route.request().url())
    if (url.pathname === "/api/tutorials") return route.fulfill({ json: { tutorials } })
    return route.fulfill({ json: { videoUrl: "http://localhost/none.mp4" } })
  })
  await page.goto("/ranking")
  await page.getByRole("button", { name: "Ayuda de esta pantalla", exact: true }).click()
  const dialog = page.getByRole("dialog", { name: "Ayuda de esta pantalla" })
  const list = dialog.locator("[data-screen-videos]")
  await expect(list.getByRole("button")).toHaveText([/Primero de la clasificación/, /Segundo de la clasificación\s*Nuevo/])
  await expect(dialog.getByRole("button", { name: "Ver el vídeo de esta pantalla" })).toHaveCount(0)
  await list.getByRole("button", { name: /Segundo de la clasificación/ }).click()
  const player = page.getByRole("dialog", { name: "Segundo de la clasificación" })
  await expect(player.locator("video")).toHaveAttribute("src", "http://localhost/none.mp4")
})

test("tutorial management lets the app admin watch each tutorial, drafts included", async ({ page }) => {
  await setup(page, "dark", "classic", true, false, true)
  const tutorials = [
    { id: "t1", title: "Bienvenida", description: "Primer vídeo.", position: 1, audience: "draft", leagueIds: [], announcedLeagueIds: [], announceFailures: [], viewCount: 0, posterUrl: null, width: 1080, height: 1920, durationMs: 36_567, seen: false },
    { id: "t2", title: "Chat de la liga", description: "", position: 2, audience: "public", leagueIds: [], announcedLeagueIds: [], announceFailures: [], viewCount: 3, posterUrl: null, width: 1080, height: 1920, durationMs: 38_667, seen: false },
  ]
  const requested: string[] = []
  await page.route("**/api/application-admin/tutorials", route => route.fulfill({ json: { tutorials, leagues: [] } }))
  await page.route("**/api/tutorials/*", route => { requested.push(new URL(route.request().url()).pathname); return route.fulfill({ json: { videoUrl: "http://localhost/none.mp4" } }) })
  await page.goto("/admin/tutorials")
  await expect(page.getByText("Chat de la liga").first()).toBeVisible()
  await page.locator("[data-tutorial-view]").nth(1).click()
  const player = page.getByRole("dialog", { name: "Chat de la liga" })
  await expect(player.locator("video")).toHaveAttribute("src", "http://localhost/none.mp4")
  expect(requested).toEqual(["/api/tutorials/t2"])
  // Watching from management is not a view: nothing is reported as seen.
  expect(requested.some((path) => path.endsWith("/view"))).toBe(false)
  await page.keyboard.press("Escape")
  await expect(player).toHaveCount(0)
  // The thumbnail opens the same preview.
  await page.getByRole("button", { name: "Ver: Bienvenida" }).click()
  await expect(page.getByRole("dialog", { name: "Bienvenida" })).toContainText("Primer vídeo.")
  const results = await new AxeBuilder({ page }).analyze()
  expect(results.violations.filter((item) => item.impact === "serious" || item.impact === "critical")).toEqual([])
})

test("bulk upload pairs videos with pictures, keeps the file order and records each tutorial", async ({ page }) => {
  await setup(page, "dark", "classic", true, false, true)
  const created: Record<string, unknown>[] = []
  let counter = 0
  await page.route("**/api/application-admin/tutorials", route => {
    if (route.request().method() === "POST") { created.push(route.request().postDataJSON()); return route.fulfill({ status: 201, json: { id: "new" } }) }
    return route.fulfill({ json: { tutorials: [], leagues: [] } })
  })
  await page.route("**/api/application-admin/tutorials/upload", route => {
    counter += 1
    const path = `00000000-0000-4000-8000-${String(counter).padStart(12, "0")}.mp4`
    return route.fulfill({ json: { path, uploadUrl: `https://qa.supabase.co/upload/${counter}` } })
  })
  await page.route("https://qa.supabase.co/upload/**", route => route.fulfill({ status: 200, body: "", headers: { "access-control-allow-origin": "*", "access-control-allow-methods": "PUT, OPTIONS", "access-control-allow-headers": "*" } }))
  await page.goto("/admin/tutorials")
  await page.locator("[data-bulk-open]").click()
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64")
  await page.locator("[data-bulk-files]").setInputFiles([
    { name: "02_chat-de-la-liga.mp4", mimeType: "video/mp4", buffer: Buffer.alloc(2000) },
    { name: "02_chat-de-la-liga.png", mimeType: "image/png", buffer: png },
    { name: "01_bienvenida.mp4", mimeType: "video/mp4", buffer: Buffer.alloc(2000) },
    { name: "suelta.png", mimeType: "image/png", buffer: png },
  ])
  const rows = page.locator("[data-bulk-row]")
  await expect(rows).toHaveCount(2)
  await expect(rows.nth(0).getByRole("textbox")).toHaveValue("Bienvenida")
  await expect(rows.nth(1).getByRole("textbox")).toHaveValue("Chat de la liga")
  await expect(page.getByRole("status")).toContainText("suelta.png")
  await rows.nth(1).getByRole("combobox").selectOption("match")
  await page.locator("[data-bulk-upload]").click()
  await expect(page.getByRole("button", { name: "Listo" })).toBeVisible({ timeout: 60_000 })
  expect(created.map((item) => item.title)).toEqual(["Bienvenida", "Chat de la liga"])
  expect(created.map((item) => item.screen)).toEqual([null, "match"])
  expect(created.every((item) => item.audience === "draft" && item.announce === false)).toBe(true)
})

test("tutorial management schedules a publication and shows what is scheduled", async ({ page }) => {
  await setup(page, "dark", "classic", true, false, true)
  const base = { description: "", position: 1, leagueIds: [], announcedLeagueIds: [], announceFailures: [], announceOnPublish: false, viewCount: 0, posterUrl: null, width: 1080, height: 1920, durationMs: 36_567, seen: false }
  const tutorials = [
    { ...base, id: "t1", title: "Bienvenida", audience: "public", publishAt: null },
    { ...base, id: "t2", title: "Inscripción", position: 2, audience: "public", publishAt: "2031-03-04T09:30:00.000Z" },
  ]
  let saved: Record<string, unknown> | null = null
  await page.route("**/api/application-admin/tutorials", route => route.fulfill({ json: { tutorials, leagues: [] } }))
  await page.route("**/api/application-admin/tutorials/t1", route => { saved = route.request().postDataJSON(); return route.fulfill({ json: { ok: true } }) })
  await page.goto("/admin/tutorials")
  // A scheduled tutorial says when it goes live; an immediate one says nothing.
  await expect(page.locator("[data-tutorial-scheduled]")).toHaveCount(1)
  await expect(page.locator("[data-tutorial-scheduled]")).toContainText(/2031/)
  await page.getByRole("button", { name: "Editar" }).first().click()
  await page.locator("[data-tutorial-publish-at]").fill("2031-05-06T10:15")
  await page.getByRole("button", { name: "Guardar" }).click()
  await expect.poll(() => saved?.publishAt).toBe(new Date("2031-05-06T10:15").toISOString())
  // A draft cannot be scheduled: the field is not offered.
  await page.getByRole("button", { name: "Editar" }).first().click()
  await page.getByLabel("Borrador").check()
  await expect(page.locator("[data-tutorial-publish-at]")).toHaveCount(0)
})

test("notifications is a global screen without the league navigation", async ({ page }) => {
  await setup(page, "dark", "classic", true, false, true)
  await page.goto("/league/home")
  await expect(page.locator('[data-tour="bottom-navigation"]')).toBeVisible()
  await page.goto("/notifications")
  await expect(page.getByRole("heading", { name: /Notificaciones/ }).first()).toBeVisible()
  await expect(page.locator('[data-tour="bottom-navigation"]')).toHaveCount(0)
})

test("the tutorial form dialog fits the screen and keeps Save in view while scrolling", async ({ page }) => {
  await setup(page, "dark", "competition", true, false, true)
  const leagues = Array.from({ length: 12 }, (_, index) => ({ id: `l${index}`, name: `Liga ${index}` }))
  const tutorial = { id: "t1", title: "Bienvenida", description: "", position: 1, audience: "leagues", leagueIds: ["l1"], announcedLeagueIds: [], announceFailures: [], announceOnPublish: false, publishAt: "2031-05-06T10:15:00.000Z", viewCount: 0, posterUrl: null, width: 1080, height: 1920, durationMs: 36_567, seen: false }
  await page.route("**/api/application-admin/tutorials", route => route.fulfill({ json: { tutorials: [tutorial], leagues } }))
  await page.goto("/admin/tutorials")
  await page.getByRole("tab", { name: /Ligas/ }).click()
  await page.getByRole("button", { name: "Editar" }).first().click()
  const dialog = page.getByRole("dialog", { name: "Editar tutorial" })
  await expect(dialog).toBeVisible()
  const viewport = page.viewportSize()!
  const box = (await dialog.boundingBox())!
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height)
  // Scrolled to the very end, the header with Save is still on screen.
  await dialog.evaluate(node => { node.scrollTop = node.scrollHeight })
  const save = dialog.getByRole("button", { name: "Guardar" })
  await expect(save).toBeInViewport()
})

test("while the season is scheduled, chat profiles are not links and the list explains why", async ({ page }) => {
  const control = await setup(page, "dark", "classic")
  control.setUpcoming()
  const createdAt = new Date().toISOString()
  await page.route("**/api/league-season-chats/**", route => route.fulfill({ json: {
    season: { name: "Temporada 1", league_id: leagueId }, readOnly: false, realtimeTopic: null, me: "qa-user",
    participants: [
      { userId: "zoe", displayName: "Zoe", playerId: "player-zoe", role: null },
      { userId: "qa-user", displayName: "QA", playerId: "player-qa", role: "creator" },
    ],
    messages: [{ id: "m1", sender_user_id: "zoe", sender_display_name: "Zoe", body: "Hola", created_at: createdAt }],
  } }))
  await page.goto(`/league-chat/${seasonId}`)
  // Names and photos in the messages do not lead to the locked league either.
  await expect(page.locator("[data-chat-sender]").first()).not.toHaveAttribute("href", /.+/)
  await page.locator("[data-league-chat-participants-trigger]").click()
  await expect(page.locator("[data-league-chat-profiles-locked]")).toContainText("Los perfiles estarán disponibles cuando empiece la temporada.")
  await expect(page.locator("[data-league-chat-participants] li")).toHaveCount(2)
  await expect(page.locator("[data-league-chat-participants]").getByRole("link")).toHaveCount(0)
})

test("opening a profile from the chat of another league makes that league the active one", async ({ page }) => {
  // The account also belongs to a second league; the chat shown is that league's, while the active one is the first.
  await setup(page, "dark", "classic", true, false, false, true)
  const createdAt = new Date().toISOString()
  await page.route("**/api/league-season-chats/**", route => route.fulfill({ json: {
    season: { name: "Temporada 1", league_id: "league-b" }, readOnly: false, realtimeTopic: null, me: "qa-user",
    participants: [{ userId: "zoe", displayName: "Zoe", playerId: "player-zoe", role: null }],
    messages: [{ id: "m1", sender_user_id: "zoe", sender_display_name: "Zoe", body: "Hola", created_at: createdAt }],
  } }))
  await page.goto("/league-chat/" + seasonId)
  await expect(page.locator("[data-chat-sender]").first()).toBeVisible()
  const active = () => page.evaluate(() => window.localStorage.getItem("smash-lob-active-league"))
  expect(await active()).not.toBe("league-b")
  await page.locator("[data-chat-sender]").first().click()
  await expect.poll(active).toBe("league-b")
})

test("tutorial management shows which leagues still have the notice pending", async ({ page }) => {
  await setup(page, "dark", "classic", true, false, true)
  const base = { description: "", position: 1, announcedLeagueIds: [], announceFailures: [], announceOnPublish: false, publishAt: null, viewCount: 0, posterUrl: null, width: 1080, height: 1920, durationMs: 36_567, seen: false }
  const tutorials = [
    { ...base, id: "t1", title: "Bienvenida", audience: "leagues", leagueIds: ["l1"], announceFailures: [{ leagueId: "l1", reason: "no_season" }] },
    { ...base, id: "t2", title: "Inscripción", position: 2, audience: "leagues", leagueIds: ["l1"], announceFailures: [] },
  ]
  await page.route("**/api/application-admin/tutorials", route => route.fulfill({ json: { tutorials, leagues: [{ id: "l1", name: "Liga Uno" }] } }))
  await page.goto("/admin/tutorials")
  await page.getByRole("tab", { name: /Ligas/ }).click()
  const pending = page.locator("[data-tutorial-announce-pending]")
  await expect(pending).toHaveCount(1)
  await expect(pending).toContainText("Liga Uno")
  await expect(pending).toContainText("Edita y guarda para reintentarlo")
  const results = await new AxeBuilder({ page }).analyze()
  expect(results.violations.filter((item) => item.impact === "serious" || item.impact === "critical")).toEqual([])
})

test("help sorts the video tutorials into light tabs: generic, leagues and social media", async ({ page }) => {
  await setup(page, "light", "classic")
  const base = { description: "", posterUrl: null, width: null, height: null, durationMs: 60_000, seen: false }
  const tutorials = [
    { ...base, id: "g1", title: "Cómo apuntarte a una liga", position: 1, group: "generic", leagues: [] },
    { ...base, id: "g2", title: "Subir un resultado", position: 2, group: "generic", leagues: [], seen: true },
    { ...base, id: "l1", title: "Reglas de la Liga Norte", position: 3, group: "leagues", leagues: [{ id: "a", name: "Liga Norte" }] },
    { ...base, id: "l2", title: "Reglas de la Liga Sur", position: 4, group: "leagues", leagues: [{ id: "b", name: "Liga Sur" }] },
    { ...base, id: "s1", title: "Reel de bienvenida", position: 5, group: "social", leagues: [], draft: true },
  ]
  await page.route("**/api/tutorials**", route => new URL(route.request().url()).pathname === "/api/tutorials" ? route.fulfill({ json: { tutorials } }) : route.fulfill({ json: { videoUrl: "http://localhost/none.mp4" } }))
  await page.goto("/help")
  const section = page.locator("#videos-tutoriales")
  const tabs = section.getByRole("tab")
  await expect(tabs).toHaveText(["Genéricos", "Ligas", "Redes"])
  await expect(section.getByRole("tab", { name: "Genéricos" })).toHaveAttribute("aria-selected", "true")
  await expect(section).toContainText("Cómo apuntarte a una liga")
  await expect(section).not.toContainText("Reglas de la Liga Norte")
  await section.getByRole("tab", { name: "Ligas" }).click()
  const leagueGroups = section.locator("[data-league-videos]")
  await expect(leagueGroups).toHaveCount(2)
  await expect(leagueGroups.first()).toContainText("Liga Norte")
  await expect(section).toContainText("Reglas de la Liga Norte")
  await section.getByRole("tab", { name: "Redes" }).click()
  await expect(section).toContainText("Reel de bienvenida")
  await expect(section).toContainText("Borrador")
  await section.scrollIntoViewIfNeeded()
  await page.screenshot({ path: "test-results/help-video-tabs.png", fullPage: false })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
})

test("help shows no tabs when a person only has generic videos, and one league shows without a dropdown", async ({ page }) => {
  await setup(page, "light", "classic")
  const base = { description: "", posterUrl: null, width: null, height: null, durationMs: 60_000, seen: false, position: 1 }
  await page.route("**/api/tutorials**", route => route.fulfill({ json: { tutorials: [
    { ...base, id: "g1", title: "Cómo apuntarte a una liga", group: "generic", leagues: [] },
    { ...base, id: "l1", title: "Reglas de la Liga Norte", group: "leagues", leagues: [{ id: "a", name: "Liga Norte" }] },
  ] } }))
  await page.goto("/help")
  const section = page.locator("#videos-tutoriales")
  await expect(section.getByRole("tab")).toHaveText(["Genéricos", "Ligas"])
  await section.getByRole("tab", { name: "Ligas" }).click()
  await expect(section.locator("[data-league-videos]")).toHaveCount(0)
  await expect(section).toContainText("Liga Norte")
  await expect(section).toContainText("Reglas de la Liga Norte")
})

test("bulk upload offers separate pickers for media and for a zip, and a zip fills the rows and the destination decides the category", async ({ page }) => {
  await setup(page, "light", "classic", true, false, true)
  const created: Record<string, unknown>[] = []
  let counter = 0
  await page.route("**/api/application-admin/tutorials", route => {
    if (route.request().method() === "POST") { created.push(route.request().postDataJSON()); return route.fulfill({ status: 201, json: { id: "new" } }) }
    return route.fulfill({ json: { tutorials: [], leagues: [{ id: "00000000-0000-4000-8000-0000000000aa", name: "Liga Norte" }] } })
  })
  await page.route("**/api/application-admin/tutorials/upload", route => {
    counter += 1
    return route.fulfill({ json: { path: `00000000-0000-4000-8000-${String(counter).padStart(12, "0")}.mp4`, uploadUrl: `https://qa.supabase.co/upload/${counter}` } })
  })
  await page.route("https://qa.supabase.co/upload/**", route => route.fulfill({ status: 200, body: "", headers: { "access-control-allow-origin": "*", "access-control-allow-methods": "PUT, OPTIONS", "access-control-allow-headers": "*" } }))
  await page.goto("/admin/tutorials")
  await page.locator("[data-bulk-open]").click()
  await expect(page.locator("[data-bulk-files]")).toHaveAttribute("accept", /video\/mp4,image\/jpeg,image\/png,image\/webp/)
  await expect(page.locator("[data-bulk-zip]")).toHaveAttribute("accept", /\.zip/)
  await page.screenshot({ path: "test-results/bulk-pickers.png" })
  const { zipSync } = await import("fflate")
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64")
  const zip = zipSync({ "reels/01_bienvenida.mp4": new Uint8Array(2000), "reels/01_bienvenida.png": new Uint8Array(png), "__MACOSX/._x.mp4": new Uint8Array(10) })
  await page.locator("[data-bulk-zip]").setInputFiles({ name: "reels.zip", mimeType: "application/zip", buffer: Buffer.from(zip) })
  const rows = page.locator("[data-bulk-row]")
  await expect(rows).toHaveCount(1)
  await expect(rows.first().getByRole("textbox")).toHaveValue("Bienvenida")
  await expect(rows.first()).toContainText("01_bienvenida.mp4 + 01_bienvenida.png")
  await page.getByRole("radio", { name: /Redes sociales/ }).check()
  await expect(rows.first().getByRole("combobox")).toHaveCount(0)
  await page.locator("[data-bulk-upload]").click()
  await expect(page.getByRole("button", { name: "Listo" })).toBeVisible({ timeout: 60_000 })
  expect(created).toHaveLength(1)
  expect(created[0]).toMatchObject({ title: "Bienvenida", category: "social", audience: "draft", leagueIds: [], screen: null, announce: false })
})

test("a zip with a manifest fills destination, screen, audience, league and description by itself", async ({ page }) => {
  await setup(page, "light", "classic", true, false, true)
  const created: Record<string, unknown>[] = []
  let counter = 0
  await page.route("**/api/application-admin/tutorials", route => {
    if (route.request().method() === "POST") { created.push(route.request().postDataJSON()); return route.fulfill({ status: 201, json: { id: "new" } }) }
    return route.fulfill({ json: { tutorials: [], leagues: [{ id: "00000000-0000-4000-8000-0000000000aa", name: "Liga Norte" }] } })
  })
  await page.route("**/api/application-admin/tutorials/upload", route => {
    counter += 1
    return route.fulfill({ json: { path: `00000000-0000-4000-8000-${String(counter).padStart(12, "0")}.mp4`, uploadUrl: `https://qa.supabase.co/upload/${counter}` } })
  })
  await page.route("https://qa.supabase.co/upload/**", route => route.fulfill({ status: 200, body: "", headers: { "access-control-allow-origin": "*", "access-control-allow-methods": "PUT, OPTIONS", "access-control-allow-headers": "*" } }))
  await page.goto("/admin/tutorials")
  await page.locator("[data-bulk-open]").click()
  const { zipSync, strToU8 } = await import("fflate")
  const manifest = {
    videos: [
      { archivo: "05_sorteo.mp4", titulo: "Sorteo del saque", descripcion: "La moneda decide.", destino: "generico", pantalla: "match", quien: "publico", rol: "creator" },
      { archivo: "19_liguilla.mp4", destino: "redes" },
      { archivo: "20_reglas.mp4", destino: "ligas", ligas: ["liga norte"] },
      { archivo: "21_mal.mp4", destino: "generico", pantalla: "nada" },
    ],
  }
  const zip = zipSync({ "manifest.json": strToU8(JSON.stringify(manifest)), "05_sorteo.mp4": new Uint8Array(2000), "19_liguilla.mp4": new Uint8Array(2000), "20_reglas.mp4": new Uint8Array(2000), "21_mal.mp4": new Uint8Array(2000) })
  await page.locator("[data-bulk-zip]").setInputFiles({ name: "pack.zip", mimeType: "application/zip", buffer: Buffer.from(zip) })
  const rows = page.locator("[data-bulk-row]")
  await expect(rows).toHaveCount(4)
  await expect(page.getByText("Se han aplicado los datos del manifest")).toBeVisible()
  await expect(rows.nth(0).getByRole("textbox")).toHaveValue("Sorteo del saque")
  await expect(rows.nth(0).getByRole("combobox")).toHaveValue("match")
  await expect(rows.nth(2)).toContainText("Liga Norte")
  await expect(page.getByText("pantalla no válida")).toBeVisible()
  await page.screenshot({ path: "test-results/bulk-manifest.png", fullPage: true })
  await page.locator("[data-bulk-upload]").click()
  await expect(page.getByRole("button", { name: "Listo" })).toBeVisible({ timeout: 60_000 })
  expect(created).toHaveLength(4)
  expect(created[0]).toMatchObject({ title: "Sorteo del saque", description: "La moneda decide.", category: "app", audience: "public", screen: "match", leagueIds: [], role: "creator" })
  expect(created[1]).toMatchObject({ category: "social", audience: "draft", screen: null, role: "player" })
  expect(created[2]).toMatchObject({ category: "app", audience: "leagues", leagueIds: ["00000000-0000-4000-8000-0000000000aa"] })
  expect(created[3]).toMatchObject({ audience: "draft", screen: null })
})

test("tutorial management sorts the videos into tabs and reorders inside each one", async ({ page }) => {
  await setup(page, "light", "classic", true, false, true)
  const base = { description: "", leagueIds: [], announcedLeagueIds: [], announceFailures: [], announceOnPublish: false, viewCount: 0, posterUrl: null, width: null, height: null, durationMs: 30_000, seen: false, publishAt: null }
  const tutorials = [
    { ...base, id: "t1", title: "Genérico uno", position: 1, audience: "public", category: "app" },
    { ...base, id: "t2", title: "Reel uno", position: 2, audience: "draft", category: "social" },
    { ...base, id: "t3", title: "Genérico dos", position: 3, audience: "draft", category: "app" },
    { ...base, id: "t4", title: "Liga uno", position: 4, audience: "leagues", category: "app", leagueIds: ["l1"] },
  ]
  let order: string[] = []
  await page.route("**/api/application-admin/tutorials", route => {
    if (route.request().method() === "PUT") { order = route.request().postDataJSON().order; return route.fulfill({ json: { ok: true } }) }
    return route.fulfill({ json: { tutorials, leagues: [{ id: "l1", name: "Liga Norte" }] } })
  })
  await page.goto("/admin/tutorials")
  const tabs = page.getByRole("tab")
  await expect(tabs).toHaveText(["Genéricos2", "Ligas1", "Redes1"])
  await expect(page.getByText("Genérico uno")).toBeVisible()
  await expect(page.getByText("Reel uno")).toHaveCount(0)
  await page.getByRole("button", { name: "Bajar" }).first().click()
  await expect.poll(() => order).toEqual(["t3", "t2", "t1", "t4"])
  await page.getByRole("tab", { name: /Redes/ }).click()
  await expect(page.getByText("Reel uno")).toBeVisible()
  await expect(page.getByRole("button", { name: "Bajar" })).toBeDisabled()
  await page.getByRole("tab", { name: /Ligas/ }).click()
  await expect(page.getByText("Liga Norte")).toBeVisible()
})
