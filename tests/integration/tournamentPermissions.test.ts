import { readFileSync } from "node:fs"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ auth: vi.fn() }))
vi.mock("@/lib/serverAuth", () => ({ requireAuthenticatedAppUser: mocks.auth }))
vi.mock("@/lib/serverRateLimit", () => ({ enforceRequestRateLimit: vi.fn(async () => null) }))

import { GET as listMembers } from "@/app/api/tournaments/[id]/members/route"
import { PATCH as changeMember } from "@/app/api/tournaments/[id]/members/[playerId]/route"
import { GET as listTournaments, POST as createTournament } from "@/app/api/tournaments/route"
import { GET as listPeople } from "@/app/api/tournaments/people/route"
import { PATCH as changeVisibility } from "@/app/api/tournaments/[id]/visibility/route"
import { requireRapidTournamentManager, requireRapidTournamentViewer } from "@/lib/serverRapidTournaments"
import { canCreateTournaments } from "@/lib/tournamentPermissions"

const tournamentId = "47b0b645-4790-491f-8f15-b1fe8bf8be13"
const otherId = "58c1c756-58a1-4a2f-9f26-c2a0fa9cbf24"
const playerId = (n: number) => `a2bd4f89-621c-4be5-9e4f-00000000000${n}`
type Row = Record<string, unknown>
let tables: Record<string, Row[]>
let missingTables: string[]
let missingColumns: string[]

/** Just enough of the query builder, over in-memory rows, to exercise the real permission queries. */
function query(table: string) {
  const filters: Array<(row: Row) => boolean> = []
  let removing = false
  let changes: Row | null = null
  let missingColumn = ""
  const result = () => {
    if (missingTables.includes(table)) return { data: null, error: { code: "PGRST205", message: `Could not find the table 'public.${table}'` } }
    if (missingColumn) return { data: null, error: { code: "42703", message: `column ${table}.${missingColumn} does not exist` } }
    const matched = (tables[table] ?? []).filter((row) => filters.every((filter) => filter(row)))
    if (removing) tables[table] = tables[table].filter((row) => !matched.includes(row))
    if (changes) for (const row of matched) Object.assign(row, changes)
    return { data: matched, error: null }
  }
  const builder = {
    select: () => builder, order: () => builder, limit: () => builder,
    eq: (column: string, value: unknown) => { if (missingColumns.includes(column)) missingColumn = column; filters.push((row) => row[column] === value); return builder },
    update: (values: Row) => { const absent = Object.keys(values).find((column) => missingColumns.includes(column)); if (absent) missingColumn = absent; else changes = values; return builder },
    in: (column: string, values: unknown[]) => { filters.push((row) => values.includes(row[column])); return builder },
    or: (expression: string) => {
      const owner = /created_by_user_id\.eq\.([^,]+)/.exec(expression)?.[1]
      const ids = /id\.in\.\(([^)]*)\)/.exec(expression)?.[1].split(",") ?? []
      filters.push((row) => row.created_by_user_id === owner || ids.includes(row.id as string)); return builder
    },
    delete: () => { removing = true; return builder },
    upsert: async (row: Row) => {
      if (missingTables.includes(table)) return result()
      if (!tables[table].some((item) => item.tournament_id === row.tournament_id && item.user_id === row.user_id)) tables[table].push(row)
      return { data: null, error: null }
    },
    maybeSingle: async () => { const { data, error } = result(); return { data: data?.[0] ?? null, error } },
    then: (resolve: (value: unknown) => void) => Promise.resolve(result()).then(resolve),
  }
  return builder
}

function signIn(id: string, flags: { canCreateLeagues?: boolean; isSuperuser?: boolean } = {}) {
  mocks.auth.mockResolvedValue({ ok: true, actor: { supabase: { from: query, rpc: vi.fn() }, user: { id, email: `${id}@example.test`, ...flags } } })
}
const params = { params: Promise.resolve({ id: tournamentId }) }
const members = async () => (await listMembers(new Request("http://localhost"), params)).json()
const change = (player: number, role: string) => changeMember(new Request("http://localhost", { method: "PATCH", body: JSON.stringify({ role }), headers: { "Content-Type": "application/json" } }), { params: Promise.resolve({ id: tournamentId, playerId: playerId(player) }) })
const visibleTo = async (id: string) => { signIn(id); return ((await (await listTournaments(new Request("http://localhost/api/tournaments"))).json()).tournaments as Array<{ id: string; role: string }>).map((item) => [item.id, item.role]) }

beforeEach(() => {
  vi.clearAllMocks()
  missingTables = []
  missingColumns = []
  tables = {
    rapid_tournaments: [
      { id: tournamentId, created_by_user_id: "owner", source_league_id: "league", name: "Torneo", starts_at: "2027-01-01T09:00:00Z" },
      { id: otherId, created_by_user_id: "someone", source_league_id: null, name: "Ajeno", starts_at: "2027-01-02T09:00:00Z" },
    ],
    rapid_tournament_players: [
      ...["player", "league-admin", null, "manual"].map((user_id, index) => ({ id: playerId(index + 1), tournament_id: tournamentId, slot: "ABCD"[index], full_name: `Jugador ${index + 1}`, user_id })),
      { id: playerId(5), tournament_id: otherId, slot: "A", full_name: "Jugador", user_id: "league-admin" },
    ],
    rapid_tournament_admins: [{ tournament_id: tournamentId, user_id: "manual" }],
    league_memberships: [
      { league_id: "league", user_id: "league-admin", role: "admin" },
      { league_id: "league", user_id: "player", role: "player" },
      { league_id: "league", user_id: "outside-admin", role: "creator" },
    ],
    app_users: ["owner", "player", "league-admin", "manual"].map((id) => ({ id, email: `${id}@example.test`, display_name: id, avatar_url: null })),
  }
})

describe("tournament permissions", () => {
  it("lets only accounts with the creator permission, or superusers, create tournaments", async () => {
    expect(canCreateTournaments({})).toBe(false)
    expect(canCreateTournaments({ canCreateLeagues: true })).toBe(true)
    expect(canCreateTournaments({ isSuperuser: true })).toBe(true)
    signIn("player")
    for (const response of [
      await createTournament(new Request("http://localhost/api/tournaments", { method: "POST", body: "{}" })),
      await listPeople(new Request("http://localhost/api/tournaments/people")),
    ]) {
      expect(response.status).toBe(403)
      expect((await response.json()).error).toBe("tournament_creation_forbidden")
    }
  })

  it.each([["owner", "creator"], ["manual", "admin"], ["league-admin", "admin"]])("gives %s the %s role", async (id, role) => {
    signIn(id)
    await expect(requireRapidTournamentManager(tournamentId)).resolves.toMatchObject({ ok: true, role, ownerUserId: "owner" })
  })

  it.each(["player", "outside-admin", "stranger"])("hides the tournament from %s", async (id) => {
    signIn(id)
    await expect(requireRapidTournamentManager(tournamentId)).resolves.toMatchObject({ ok: false, status: 404 })
    expect((await listMembers(new Request("http://localhost"), params)).status).toBe(404)
    expect((await change(1, "admin")).status).toBe(404)
  })

  it("does not give superusers access to tournaments of others", async () => {
    signIn("root", { isSuperuser: true })
    await expect(requireRapidTournamentManager(tournamentId)).resolves.toMatchObject({ ok: false, status: 404 })
  })

  it("lists only owned and administered tournaments", async () => {
    expect(await visibleTo("owner")).toEqual([[tournamentId, "creator"]])
    expect(await visibleTo("manual")).toEqual([[tournamentId, "admin"]])
    expect(await visibleTo("league-admin")).toEqual([[tournamentId, "admin"]])
    expect(await visibleTo("player")).toEqual([])
    expect(await visibleTo("outside-admin")).toEqual([])
  })

  it("shows every participant with its linked account and role", async () => {
    signIn("owner")
    expect((await members()).items).toMatchObject([
      { playerId: null, accountEmail: "owner@example.test", role: "creator", isSelf: true },
      { playerId: playerId(1), accountEmail: "player@example.test", role: "player", inherited: false },
      { playerId: playerId(2), role: "admin", inherited: true },
      { playerId: playerId(3), accountEmail: null, role: null },
      { playerId: playerId(4), role: "admin", inherited: false },
    ])
  })

  it("grants and removes the admin role", async () => {
    signIn("owner")
    expect((await change(1, "admin")).status).toBe(200)
    expect(await visibleTo("player")).toEqual([[tournamentId, "admin"]])
    signIn("manual")
    expect((await change(1, "player")).status).toBe(200)
    expect(await visibleTo("player")).toEqual([])
  })

  it.each([
    ["manual", 4, "tournament_own_role_fixed"],
    ["owner", 2, "tournament_admin_inherited"],
    ["owner", 3, "tournament_member_unlinked"],
  ])("rejects a role change by %s on player %i: %s", async (id, player, error) => {
    signIn(id)
    const response = await change(player, "player")
    expect(response.status).toBe(409)
    expect((await response.json()).error).toBe(error)
  })

  it("protects the creator's role and rejects unknown roles", async () => {
    tables.rapid_tournament_players[0].user_id = "owner"
    signIn("manual")
    expect((await (await change(1, "player")).json()).error).toBe("tournament_owner_role_fixed")
    expect((await change(4, "creator")).status).toBe(400)
    expect((await change(9, "admin")).status).toBe(404)
  })

  it("keeps creator and inherited access while the admins table is not installed", async () => {
    missingTables = ["rapid_tournament_admins"]
    expect(await visibleTo("league-admin")).toEqual([[tournamentId, "admin"]])
    expect(await visibleTo("manual")).toEqual([])
    signIn("owner")
    expect((await change(1, "admin")).status).toBe(503)
  })

  const setVisibility = (playersCanView: unknown) => changeVisibility(new Request("http://localhost", { method: "PATCH", body: JSON.stringify({ playersCanView }), headers: { "Content-Type": "application/json" } }), params)

  it("opens a tournament to its linked participants, read only, until it is closed again", async () => {
    signIn("owner")
    expect((await setVisibility(true)).status).toBe(200)
    expect(await visibleTo("player")).toEqual([[tournamentId, "player"]])
    await expect(requireRapidTournamentViewer(tournamentId)).resolves.toMatchObject({ ok: true, role: "player", playerId: playerId(1) })
    await expect(requireRapidTournamentManager(tournamentId)).resolves.toMatchObject({ ok: false, status: 404 })
    expect((await listMembers(new Request("http://localhost"), params)).status).toBe(404)
    expect((await change(1, "admin")).status).toBe(404)
    expect((await setVisibility(false)).status).toBe(404)
    for (const outsider of ["stranger", "outside-admin"]) {
      expect(await visibleTo(outsider)).toEqual([])
      await expect(requireRapidTournamentViewer(tournamentId)).resolves.toMatchObject({ ok: false, status: 404 })
    }
    expect(await visibleTo("manual")).toEqual([[tournamentId, "admin"]])
    expect((await setVisibility(false)).status).toBe(200)
    expect(await visibleTo("player")).toEqual([])
    await expect(requireRapidTournamentViewer(tournamentId)).resolves.toMatchObject({ ok: false, status: 404 })
  })

  it("keeps players out while a tournament has not been opened", async () => {
    signIn("player")
    await expect(requireRapidTournamentViewer(tournamentId)).resolves.toMatchObject({ ok: false, status: 404 })
  })

  it("rejects anything but a yes or a no for player visibility", async () => {
    signIn("owner")
    expect((await setVisibility("yes")).status).toBe(400)
    expect((await setVisibility(undefined)).status).toBe(400)
  })

  it("keeps managers working while the visibility column is not installed", async () => {
    missingColumns = ["players_can_view"]
    expect(await visibleTo("player")).toEqual([])
    expect(await visibleTo("manual")).toEqual([[tournamentId, "admin"]])
    signIn("owner")
    expect((await setVisibility(true)).status).toBe(503)
  })

  it("adds player visibility closed by default, without opening the table", () => {
    const sql = readFileSync("supabase/migrations/20261129190000_tournament_player_view.sql", "utf8").toLowerCase().replace(/^--.*$/gm, "")
    expect(sql).toContain("add column if not exists players_can_view boolean not null default false")
    expect(sql).not.toMatch(/grant|create policy|disable row level security/)
  })

  it("keeps the admins table closed to everything but the backend", () => {
    const sql = readFileSync("supabase/migrations/20261129100000_tournament_admins.sql", "utf8").toLowerCase()
    expect(sql).toContain("enable row level security")
    expect(sql).toMatch(/revoke all on (table )?public\.rapid_tournament_admins from public, anon, authenticated/)
    expect(sql).toMatch(/grant all on (table )?public\.rapid_tournament_admins to service_role/)
    expect(sql).not.toContain("create policy")
  })
})
