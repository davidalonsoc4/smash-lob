import "server-only"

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

export async function listChatMessages(db: Db, kind: ChatKind, query: string) {
  let request = db.from(CHAT_TABLES[kind]).select("*").order("created_at", { ascending: false }).limit(60)
  if (kind === "league") request = request.is("deleted_at", null)
  const term = query.replace(/[%,()]/g, " ").trim()
  if (term) request = request.ilike("body", `%${term}%`)
  const { data, error } = await request
  if (error) throw new Error("chat_lookup_failed")
  return (data ?? []).map((row) => ({
    id: row.id, sender: row.sender_display_name, senderUserId: row.sender_user_id, body: row.body, createdAt: row.created_at,
    scope: row.season_id ?? row.match_id ?? null,
  }))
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

export type SchemaTable = { name: string; columns: Array<{ name: string; type: string; references: string | null }> }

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
