import "server-only"

import { TABLE_DESCRIPTIONS } from "@/lib/consoleTableDescriptions"
import { APP_VERSION } from "@/lib/appVersion"
import type { createSupabaseServiceClient } from "@/lib/supabaseServer"

type Db = NonNullable<ReturnType<typeof createSupabaseServiceClient>>
type Row = Record<string, unknown>

const COUNTED_TABLES = [
  "app_users", "leagues", "seasons", "matches", "league_memberships", "league_spectators", "personal_matches",
  "league_season_chat_messages", "match_chat_messages", "personal_match_chat_messages", "push_subscriptions",
  "friendships", "application_admin_audit_log",
]

async function count(db: Db, table: string) {
  const { count: total, error } = await db.from(table).select("*", { count: "exact", head: true })
  return error ? null : total ?? 0
}

export async function getOverview(db: Db) {
  const since = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString()
  const [tables, week, month, flags, recent, audit] = await Promise.all([
    Promise.all(COUNTED_TABLES.map(async (table) => [table, await count(db, table)] as const)),
    db.from("app_users").select("id", { count: "exact", head: true }).gte("created_at", since(7)),
    db.from("app_users").select("id", { count: "exact", head: true }).gte("created_at", since(30)),
    db.from("app_users").select("is_superuser,is_app_admin,can_create_leagues,light_creator,suspended_at,profile_completed_at"),
    db.from("app_users").select("id,email,display_name,created_at").order("created_at", { ascending: false }).limit(8),
    db.from("application_admin_audit_log").select("id,actor_email,target_email,action,created_at").order("created_at", { ascending: false }).limit(10),
  ])
  const users = (flags.data ?? []) as Row[]
  return {
    tables: Object.fromEntries(tables),
    newUsers: { week: week.count ?? 0, month: month.count ?? 0 },
    roles: {
      superusers: users.filter((u) => u.is_superuser).length,
      appAdmins: users.filter((u) => u.is_app_admin).length,
      creators: users.filter((u) => u.can_create_leagues).length,
      lightCreators: users.filter((u) => u.light_creator).length,
      suspended: users.filter((u) => u.suspended_at).length,
      incompleteProfiles: users.filter((u) => !u.profile_completed_at).length,
    },
    recentUsers: recent.data ?? [],
    audit: audit.data ?? [],
  }
}

export async function listUsers(db: Db, query: string) {
  let request = db.from("app_users")
    .select("id,email,display_name,handle,avatar_url,is_superuser,is_app_admin,can_create_leagues,light_creator,suspended_at,suspension_reason,created_at,profile_completed_at")
    .order("created_at", { ascending: false }).limit(60)
  const term = query.replace(/[%,()]/g, " ").trim()
  if (term) request = request.or(`email.ilike.%${term}%,display_name.ilike.%${term}%,handle.ilike.%${term}%`)
  const { data, error } = await request
  if (error) throw new Error("users_lookup_failed")
  return data ?? []
}

export async function getUser(db: Db, userId: string) {
  const [user, memberships, spectators, owned] = await Promise.all([
    db.from("app_users").select("*").eq("id", userId).maybeSingle(),
    db.from("league_memberships").select("league_id,role,player_id,leagues(name)").eq("user_id", userId),
    db.from("league_spectators").select("league_id,leagues(name)").eq("user_id", userId),
    db.from("leagues").select("id,name").eq("created_by_user_id", userId),
  ])
  if (user.error || !user.data) throw new Error("user_not_found")
  return { user: user.data, memberships: memberships.data ?? [], spectators: spectators.data ?? [], owned: owned.data ?? [] }
}

export async function listLeagues(db: Db) {
  const [leagues, memberships, seasons, users] = await Promise.all([
    db.from("leagues").select("id,name,slug,modality,join_mode,created_by_user_id,created_at,active_season_id").order("created_at", { ascending: false }),
    db.from("league_memberships").select("league_id"),
    db.from("seasons").select("id,league_id,status"),
    db.from("app_users").select("id,email"),
  ])
  if (leagues.error) throw new Error("leagues_lookup_failed")
  const emailById = new Map(((users.data ?? []) as Row[]).map((u) => [String(u.id), String(u.email)]))
  return (leagues.data ?? []).map((league) => ({
    ...league,
    creatorEmail: emailById.get(String(league.created_by_user_id)) ?? null,
    members: (memberships.data ?? []).filter((m) => m.league_id === league.id).length,
    seasons: (seasons.data ?? []).filter((s) => s.league_id === league.id).map((s) => ({ id: s.id, status: s.status })),
  }))
}

export async function getLeague(db: Db, leagueId: string) {
  const [league, members, spectators, seasons] = await Promise.all([
    db.from("leagues").select("*").eq("id", leagueId).maybeSingle(),
    db.from("league_memberships").select("user_id,role,player_id,app_users(email,display_name),players(display_name)").eq("league_id", leagueId),
    db.from("league_spectators").select("user_id,app_users(email,display_name)").eq("league_id", leagueId),
    db.from("seasons").select("id,name,status,total_rounds,completed_rounds").eq("league_id", leagueId).order("created_at"),
  ])
  if (league.error || !league.data) throw new Error("league_not_found")
  return { league: league.data, members: members.data ?? [], spectators: spectators.data ?? [], seasons: seasons.data ?? [] }
}

export type ChatKind = "league" | "match" | "personal"
const CHAT_TABLES: Record<ChatKind, string> = {
  league: "league_season_chat_messages",
  match: "match_chat_messages",
  personal: "personal_match_chat_messages",
}
export function isChatKind(value: unknown): value is ChatKind {
  return value === "league" || value === "match" || value === "personal"
}

type Msg = { id: string; sender: string | null; senderUserId: string | null; body: string | null; createdAt: string }
type Group = { scopeId: string; count: number; lastAt: string; lastBody: string | null; lastSender: string | null }

/** Groups the latest messages of one chat table by conversation. */
async function groupMessages(db: Db, table: string, scopeColumn: string, hideDeleted: boolean) {
  let query = db.from(table).select(`id,${scopeColumn},sender_display_name,body,created_at`).order("created_at", { ascending: false }).limit(5000)
  if (hideDeleted) query = query.is("deleted_at", null)
  const { data, error } = await query
  if (error) throw new Error("chat_lookup_failed")
  const groups = new Map<string, Group>()
  for (const row of (data ?? []) as unknown as Row[]) {
    const scopeId = String(row[scopeColumn])
    const current = groups.get(scopeId)
    if (current) current.count += 1
    else groups.set(scopeId, { scopeId, count: 1, lastAt: String(row.created_at), lastBody: (row.body as string | null) ?? null, lastSender: (row.sender_display_name as string | null) ?? null })
  }
  return [...groups.values()]
}

export type ChatSummary = { key: string; kind: ChatKind; scopeId: string; title: string; subtitle: string; count: number; lastAt: string; lastBody: string | null; lastSender: string | null }

export async function listChats(db: Db, kind: ChatKind | "all"): Promise<ChatSummary[]> {
  const out: ChatSummary[] = []
  if (kind === "all" || kind === "league") {
    const groups = await groupMessages(db, CHAT_TABLES.league, "season_id", true)
    const { data } = groups.length ? await db.from("seasons").select("id,name,leagues(name)").in("id", groups.map((g) => g.scopeId)) : { data: [] }
    const names = new Map(((data ?? []) as unknown as Array<{ id: string; name: string; leagues: { name: string } | null }>).map((x) => [x.id, x]))
    for (const g of groups) out.push({ ...g, key: `league:${g.scopeId}`, kind: "league", title: names.get(g.scopeId)?.leagues?.name ?? "Liga", subtitle: `Chat de liga · ${names.get(g.scopeId)?.name ?? "temporada"}`, })
  }
  if (kind === "all" || kind === "match") {
    const groups = await groupMessages(db, CHAT_TABLES.match, "match_id", false)
    const { data } = groups.length ? await db.from("matches").select("id,round,team_a,team_b,leagues(name)").in("id", groups.map((g) => g.scopeId)) : { data: [] }
    const matches = (data ?? []) as unknown as Array<{ id: string; round: number; team_a: string[]; team_b: string[]; leagues: { name: string } | null }>
    const playerIds = [...new Set(matches.flatMap((m) => [...(m.team_a ?? []), ...(m.team_b ?? [])]))]
    const { data: players } = playerIds.length ? await db.from("players").select("id,display_name").in("id", playerIds) : { data: [] }
    const playerName = new Map(((players ?? []) as Array<{ id: string; display_name: string }>).map((x) => [x.id, x.display_name]))
    const team = (ids: string[]) => (ids ?? []).map((id) => playerName.get(id) ?? "?").join(" y ")
    const byId = new Map(matches.map((m) => [m.id, m]))
    for (const g of groups) {
      const m = byId.get(g.scopeId)
      out.push({ ...g, key: `match:${g.scopeId}`, kind: "match", title: m ? `${team(m.team_a)} vs ${team(m.team_b)}` : "Partido", subtitle: `Chat de jornada · ${m?.leagues?.name ?? "liga"}${m ? ` · J${m.round}` : ""}` })
    }
  }
  if (kind === "all" || kind === "personal") {
    const groups = await groupMessages(db, CHAT_TABLES.personal, "match_id", false)
    const { data } = groups.length ? await db.from("personal_matches").select("id,played_at,location_name").in("id", groups.map((g) => g.scopeId)) : { data: [] }
    const matches = new Map(((data ?? []) as Array<{ id: string; played_at: string | null; location_name: string | null }>).map((x) => [x.id, x]))
    for (const g of groups) {
      const m = matches.get(g.scopeId)
      out.push({ ...g, key: `personal:${g.scopeId}`, kind: "personal", title: m?.location_name ? `Amistoso en ${m.location_name}` : "Amistoso", subtitle: `Chat de amistoso${m?.played_at ? ` · ${m.played_at.slice(0, 10)}` : ""}` })
    }
  }
  return out.sort((x, y) => y.lastAt.localeCompare(x.lastAt))
}

/** Full history of one conversation, oldest first. */
export async function getChat(db: Db, kind: ChatKind, scopeId: string): Promise<Msg[]> {
  const scope = kind === "league" ? "season_id" : "match_id"
  let query = db.from(CHAT_TABLES[kind]).select("id,sender_user_id,sender_display_name,body,created_at").eq(scope, scopeId).order("created_at", { ascending: true }).limit(1000)
  if (kind === "league") query = query.is("deleted_at", null)
  const { data, error } = await query
  if (error) throw new Error("chat_lookup_failed")
  return ((data ?? []) as unknown as Row[]).map((row) => ({ id: String(row.id), sender: (row.sender_display_name as string | null) ?? null, senderUserId: (row.sender_user_id as string | null) ?? null, body: (row.body as string | null) ?? null, createdAt: String(row.created_at) }))
}

type SetScore = { a: number; b: number }
function summarizeSets(sets: unknown) {
  const list = Array.isArray(sets) ? (sets as SetScore[]).filter((x) => typeof x?.a === "number" && typeof x?.b === "number") : []
  const won = list.reduce<{ a: number; b: number; games: number }>((acc, x) => ({ a: acc.a + (x.a > x.b ? 1 : 0), b: acc.b + (x.b > x.a ? 1 : 0), games: acc.games + x.a + x.b }), { a: 0, b: 0, games: 0 })
  return { ...won, sets: list.length }
}

export async function getResults(db: Db) {
  const [leagueMatches, friendlies] = await Promise.all([
    db.from("matches").select("id,status,sets,result_recorded_at,incident_type,leagues(name)").limit(20000),
    db.from("personal_matches").select("id,status,sets,result_recorded_at").limit(20000),
  ])
  const build = (rows: Row[]) => {
    const byStatus: Record<string, number> = {}
    const scorelines: Record<string, number> = {}
    const perDay: Record<string, number> = {}
    let withResult = 0, games = 0, threeSetters = 0
    for (const row of rows) {
      byStatus[String(row.status)] = (byStatus[String(row.status)] ?? 0) + 1
      if (!row.result_recorded_at) continue
      withResult += 1
      const summary = summarizeSets(row.sets)
      games += summary.games
      if (summary.sets >= 3) threeSetters += 1
      const label = `${Math.max(summary.a, summary.b)}-${Math.min(summary.a, summary.b)}`
      scorelines[label] = (scorelines[label] ?? 0) + 1
      const day = String(row.result_recorded_at).slice(0, 10)
      perDay[day] = (perDay[day] ?? 0) + 1
    }
    const days = Array.from({ length: 30 }, (_, i) => new Date(Date.now() - (29 - i) * 86_400_000).toISOString().slice(0, 10))
    return {
      total: rows.length, withResult, byStatus, scorelines, threeSetters,
      avgGames: withResult ? Math.round((games / withResult) * 10) / 10 : 0,
      last30: days.map((day) => ({ day, count: perDay[day] ?? 0 })),
    }
  }
  const league = (leagueMatches.data ?? []) as unknown as Array<Row & { leagues: { name: string } | null }>
  const perLeague: Record<string, number> = {}
  const incidents: Record<string, number> = {}
  for (const row of league) {
    if (row.result_recorded_at) { const name = row.leagues?.name ?? "—"; perLeague[name] = (perLeague[name] ?? 0) + 1 }
    if (row.incident_type) incidents[String(row.incident_type)] = (incidents[String(row.incident_type)] ?? 0) + 1
  }
  return { league: { ...build(league), perLeague, incidents }, friendlies: build((friendlies.data ?? []) as unknown as Row[]) }
}

/** League chat is soft-deleted like the app does; the other two chats have no deleted flag. */
export async function deleteChatMessage(db: Db, kind: ChatKind, id: string) {
  if (kind === "league") {
    const { error } = await db.from(CHAT_TABLES.league).update({ deleted_at: new Date().toISOString() }).eq("id", id)
    return !error
  }
  const { error } = await db.from(CHAT_TABLES[kind]).delete().eq("id", id)
  return !error
}

export type SchemaTable = { name: string; description: string; columns: Array<{ name: string; type: string; references: string | null }> }

/** Reads the tables and foreign keys from the API's own OpenAPI description, so no extra database function is needed. */
export async function getSchema(): Promise<SchemaTable[]> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return []
  const response = await fetch(`${url}/rest/v1/`, { headers: { apikey: key, Authorization: `Bearer ${key}` }, cache: "no-store" })
  if (!response.ok) return []
  const spec = (await response.json()) as { definitions?: Record<string, { properties?: Record<string, { format?: string; type?: string; description?: string }> }> }
  return Object.entries(spec.definitions ?? {}).map(([name, definition]) => ({
    name,
    description: TABLE_DESCRIPTIONS[name] ?? "",
    columns: Object.entries(definition.properties ?? {}).map(([column, property]) => ({
      name: column,
      type: property.format ?? property.type ?? "",
      references: /Foreign Key to `([^`]+)`/.exec(property.description ?? "")?.[1] ?? null,
    })),
  })).sort((a, b) => a.name.localeCompare(b.name))
}

async function fetchJson(url: string, token: string) {
  try {
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" }, cache: "no-store" })
    return response.ok ? await response.json() : null
  } catch {
    return null
  }
}

/** Deployments and commits come from Vercel and GitHub when their tokens are configured. */
export async function getSystem() {
  const vercelToken = process.env.CONSOLE_VERCEL_TOKEN
  const vercelProject = process.env.CONSOLE_VERCEL_PROJECT_ID
  const vercelTeam = process.env.CONSOLE_VERCEL_TEAM_ID
  const githubToken = process.env.CONSOLE_GITHUB_TOKEN
  const repo = process.env.CONSOLE_GITHUB_REPO ?? "davidalonsoc4/smash-lob"

  const deployments = vercelToken && vercelProject
    ? await fetchJson(`https://api.vercel.com/v6/deployments?projectId=${encodeURIComponent(vercelProject)}&limit=12${vercelTeam ? `&teamId=${encodeURIComponent(vercelTeam)}` : ""}`, vercelToken)
    : undefined
  const commits = async (branch: string) => {
    const data = githubToken ? await fetchJson(`https://api.github.com/repos/${repo}/commits?sha=${branch}&per_page=8`, githubToken) : undefined
    return Array.isArray(data) ? data.map((item: { sha: string; commit: { message: string; author: { date: string } } }) => ({ sha: item.sha.slice(0, 7), message: item.commit.message.split("\n")[0], date: item.commit.author.date })) : null
  }
  return {
    vercel: vercelToken && vercelProject
      ? { configured: true, deployments: Array.isArray(deployments?.deployments) ? deployments.deployments.map((d: { uid: string; url: string; state: string; target: string | null; created: number; meta?: { githubCommitMessage?: string; githubCommitRef?: string } }) => ({ id: d.uid, url: d.url, state: d.state, target: d.target, created: d.created, message: d.meta?.githubCommitMessage ?? "", branch: d.meta?.githubCommitRef ?? "" })) : null }
      : { configured: false },
    github: githubToken
      ? { configured: true, repo, staging: await commits("staging"), main: await commits("main") }
      : { configured: false },
    version: APP_VERSION,
  }
}

export type MatchKind = "league" | "friendly"
export const isMatchKind = (value: unknown): value is MatchKind => value === "league" || value === "friendly"

export type ConsoleMatch = {
  id: string
  kind: MatchKind
  status: string
  leagueName: string | null
  round: number | null
  when: string | null
  dateLabel: string | null
  location: string | null
  teamA: string[]
  teamB: string[]
  sets: Array<{ a: number; b: number }>
  resultRecordedAt: string | null
  incident: string | null
}

const cleanSets = (sets: unknown) => (Array.isArray(sets) ? (sets as SetScore[]).filter((x) => typeof x?.a === "number" && typeof x?.b === "number").map((x) => ({ a: x.a, b: x.b })) : [])

/** Matches with their players, newest first; `status` "all" lists every state. */
export async function listMatches(db: Db, kind: MatchKind, status: string): Promise<ConsoleMatch[]> {
  if (kind === "league") {
    let query = db.from("matches").select("id,status,round,team_a,team_b,sets,scheduled_at,date_label,location,result_recorded_at,incident_type,leagues(name)").order("scheduled_at", { ascending: false, nullsFirst: false }).limit(300)
    if (status !== "all") query = query.eq("status", status)
    const { data, error } = await query
    if (error) throw new Error(error.message)
    const rows = (data ?? []) as unknown as Array<Row & { team_a: string[] | null; team_b: string[] | null; leagues: { name: string } | null }>
    const ids = [...new Set(rows.flatMap((m) => [...(m.team_a ?? []), ...(m.team_b ?? [])]))]
    const { data: players } = ids.length ? await db.from("players").select("id,display_name").in("id", ids) : { data: [] }
    const names = new Map(((players ?? []) as Array<{ id: string; display_name: string | null }>).map((p) => [p.id, p.display_name ?? "Jugador"]))
    return rows.map((m) => ({
      id: String(m.id), kind: "league", status: String(m.status), leagueName: m.leagues?.name ?? null, round: typeof m.round === "number" ? m.round : null,
      when: (m.scheduled_at as string | null) ?? null, dateLabel: (m.date_label as string | null) ?? null, location: (m.location as string | null) ?? null,
      teamA: (m.team_a ?? []).map((id) => names.get(id) ?? "Jugador"), teamB: (m.team_b ?? []).map((id) => names.get(id) ?? "Jugador"),
      sets: cleanSets(m.sets), resultRecordedAt: (m.result_recorded_at as string | null) ?? null, incident: (m.incident_type as string | null) ?? null,
    }))
  }
  let query = db.from("personal_matches").select("id,status,played_at,location_name,sets,result_recorded_at").order("played_at", { ascending: false }).limit(300)
  if (status !== "all") query = query.eq("status", status)
  const { data, error } = await query
  if (error) throw new Error(error.message)
  const rows = (data ?? []) as Row[]
  const ids = rows.map((m) => String(m.id))
  const { data: participants } = ids.length ? await db.from("personal_match_participants").select("match_id,team,slot,display_name").in("match_id", ids) : { data: [] }
  const byMatch = new Map<string, Array<{ team: number; slot: number; display_name: string }>>()
  for (const p of (participants ?? []) as Array<{ match_id: string; team: number; slot: number; display_name: string }>) byMatch.set(p.match_id, [...(byMatch.get(p.match_id) ?? []), p])
  const side = (id: string, team: number) => (byMatch.get(id) ?? []).filter((p) => p.team === team).sort((x, y) => x.slot - y.slot).map((p) => p.display_name)
  return rows.map((m) => ({
    id: String(m.id), kind: "friendly", status: String(m.status), leagueName: null, round: null,
    when: (m.played_at as string | null) ?? null, dateLabel: null, location: (m.location_name as string | null) ?? null,
    teamA: side(String(m.id), 1), teamB: side(String(m.id), 2), sets: cleanSets(m.sets),
    resultRecordedAt: (m.result_recorded_at as string | null) ?? null, incident: null,
  }))
}
