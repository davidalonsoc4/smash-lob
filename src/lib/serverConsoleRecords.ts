import "server-only"

import type { createSupabaseServiceClient } from "@/lib/supabaseServer"

type Db = NonNullable<ReturnType<typeof createSupabaseServiceClient>>
type Row = Record<string, unknown>

/** What the console may edit: entity name -> table. Everything else stays out of reach. */
export const RECORD_TABLES = {
  user: "app_users", league: "leagues", season: "seasons", match: "matches", friendly: "personal_matches",
  participant: "personal_match_participants", membership: "league_memberships", player: "players",
} as const
export type RecordEntity = keyof typeof RECORD_TABLES
export const isRecordEntity = (value: unknown): value is RecordEntity => typeof value === "string" && Object.hasOwn(RECORD_TABLES, value)

const DELETABLE: RecordEntity[] = ["league", "season", "match", "friendly", "participant", "player", "membership"]
/** Columns that identify a row or the account itself: never editable here. */
const LOCKED = new Set(["id", "created_at", "updated_at"])
const LOCKED_BY_ENTITY: Partial<Record<RecordEntity, string[]>> = { user: ["email"] }

export type ColumnInfo = { name: string; type: string; pk: boolean; required: boolean; references: string | null; locked: boolean }
type Definition = { required?: string[]; properties?: Record<string, { format?: string; type?: string; description?: string; items?: { format?: string; type?: string } }> }

let cache: { at: number; definitions: Record<string, Definition> } | null = null

async function definitions() {
  if (cache && Date.now() - cache.at < 300_000) return cache.definitions
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error("missing_service_role")
  const response = await fetch(`${url}/rest/v1/`, { headers: { apikey: key, Authorization: `Bearer ${key}` }, cache: "no-store" })
  if (!response.ok) throw new Error("schema_unavailable")
  const spec = (await response.json()) as { definitions?: Record<string, Definition> }
  cache = { at: Date.now(), definitions: spec.definitions ?? {} }
  return cache.definitions
}

export async function getColumns(entity: RecordEntity): Promise<ColumnInfo[]> {
  const table = RECORD_TABLES[entity]
  const definition = (await definitions())[table]
  if (!definition?.properties) throw new Error("table_not_found")
  return Object.entries(definition.properties).map(([name, property]) => {
    const base = property.format ?? property.type ?? ""
    return {
      name,
      type: property.type === "array" ? `${property.items?.format ?? property.items?.type ?? ""}[]` : base,
      pk: /Primary Key/.test(property.description ?? ""),
      required: (definition.required ?? []).includes(name),
      references: /Foreign Key to `([^`]+)`/.exec(property.description ?? "")?.[1] ?? null,
      locked: LOCKED.has(name) || (LOCKED_BY_ENTITY[entity] ?? []).includes(name),
    }
  })
}

export async function getRecord(db: Db, entity: RecordEntity, id: string) {
  const [columns, result] = await Promise.all([getColumns(entity), db.from(RECORD_TABLES[entity]).select("*").eq("id", id).maybeSingle()])
  if (result.error || !result.data) throw new Error("record_not_found")
  return { row: result.data as Row, columns }
}

function coerce(column: ColumnInfo, value: unknown): unknown {
  const type = column.type
  if (value === null || value === "") {
    if (column.required && value === "") throw new Error(`${column.name}_required`)
    return null
  }
  if (type === "boolean") { if (typeof value !== "boolean") throw new Error(`${column.name}_invalid`); return value }
  if (/^(integer|smallint|bigint|numeric|double precision|real)$/.test(type)) {
    const number = Number(value)
    if (!Number.isFinite(number)) throw new Error(`${column.name}_invalid`)
    return number
  }
  if (type === "uuid") { if (typeof value !== "string" || !/^[0-9a-f-]{36}$/i.test(value)) throw new Error(`${column.name}_invalid`); return value }
  if (/^timestamp|^date$|^time/.test(type)) {
    if (typeof value !== "string" || Number.isNaN(Date.parse(value))) throw new Error(`${column.name}_invalid`)
    return type.startsWith("date") && !type.startsWith("timestamp") ? value.slice(0, 10) : value
  }
  if (type === "jsonb" || type === "json" || type.endsWith("[]")) {
    if (typeof value === "string") { try { return JSON.parse(value) } catch { throw new Error(`${column.name}_invalid_json`) } }
    return value
  }
  if (typeof value !== "string") throw new Error(`${column.name}_invalid`)
  return value.slice(0, 5000)
}

export async function updateRecord(db: Db, entity: RecordEntity, id: string, patch: Row) {
  const columns = await getColumns(entity)
  const clean: Row = {}
  for (const [name, value] of Object.entries(patch)) {
    const column = columns.find((item) => item.name === name)
    if (!column || column.locked || column.pk) throw new Error(`${name}_not_editable`)
    clean[name] = coerce(column, value)
  }
  if (!Object.keys(clean).length) throw new Error("nothing_to_change")
  const { data, error } = await db.from(RECORD_TABLES[entity]).update(clean).eq("id", id).select("*").maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) throw new Error("record_not_found")
  return { clean, row: data as Row }
}

export async function deleteRecord(db: Db, entity: RecordEntity, id: string) {
  if (!DELETABLE.includes(entity)) throw new Error("not_deletable")
  const { error } = await db.from(RECORD_TABLES[entity]).delete().eq("id", id)
  if (error) throw new Error(error.message)
}

export async function leaguePlayers(db: Db, leagueId: string) {
  const { data, error } = await db.from("players").select("id,display_name").eq("league_id", leagueId).order("display_name")
  if (error) throw new Error(error.message)
  return (data ?? []) as Array<{ id: string; display_name: string | null }>
}

/** Replaces the players of a league match; every player must belong to the match's league. */
export async function setMatchPlayers(db: Db, matchId: string, teamA: string[], teamB: string[]) {
  const { data: match } = await db.from("matches").select("league_id").eq("id", matchId).maybeSingle()
  if (!match) throw new Error("record_not_found")
  const players = await leaguePlayers(db, String(match.league_id))
  const valid = new Set(players.map((player) => player.id))
  const all = [...teamA, ...teamB]
  if (all.some((id) => !valid.has(id))) throw new Error("player_not_in_league")
  if (new Set(all).size !== all.length) throw new Error("duplicated_player")
  const { error } = await db.from("matches").update({ team_a: teamA, team_b: teamB }).eq("id", matchId)
  if (error) throw new Error(error.message)
}

/** Links a friendly participant to an account by e-mail, or unlinks it with null. */
export async function linkParticipant(db: Db, participantId: string, email: string | null) {
  let userId: string | null = null
  if (email) {
    const { data } = await db.from("app_users").select("id").eq("email", email.trim().toLowerCase()).maybeSingle()
    if (!data) throw new Error("user_not_found")
    userId = String(data.id)
  }
  const { error } = await db.from("personal_match_participants").update({ user_id: userId }).eq("id", participantId)
  if (error) throw new Error(error.message)
  return userId
}

export async function getFriendlyParticipants(db: Db, matchId: string) {
  const { data, error } = await db.from("personal_match_participants").select("id,team,slot,display_name,user_id,app_users(email)").eq("match_id", matchId).order("team").order("slot")
  if (error) throw new Error(error.message)
  return (data ?? []) as unknown as Array<{ id: string; team: number; slot: number; display_name: string; user_id: string | null; app_users: { email: string } | null }>
}
