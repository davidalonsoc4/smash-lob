import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react"

// No "use client" here: these panels are only imported by ConsoleApp, which is the client boundary.

export async function consoleGet<T>(query: string): Promise<T> {
  const response = await fetch(`/api/console?${query}`, { cache: "no-store" })
  if (!response.ok) throw new Error(((await response.json().catch(() => null)) as { error?: string } | null)?.error ?? "error")
  return response.json() as Promise<T>
}

export async function consolePost(body: Record<string, unknown>) {
  const response = await fetch("/api/console", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
  if (!response.ok) throw new Error(((await response.json().catch(() => null)) as { error?: string } | null)?.error ?? "error")
}

/** Loads a section and offers a reload; shows the failure instead of an empty screen. */
export function useConsoleData<T>(query: string | null) {
  const [tick, setTick] = useState(0)
  const [result, setResult] = useState<{ key: string; data: T | null; error: string | null } | null>(null)
  const key = `${query}#${tick}`
  useEffect(() => {
    if (!query) return
    let cancelled = false
    consoleGet<T>(query)
      .then((data) => { if (!cancelled) setResult({ key, data, error: null }) })
      .catch((error: unknown) => { if (!cancelled) setResult({ key, data: null, error: error instanceof Error ? error.message : "error" }) })
    return () => { cancelled = true }
  }, [query, key])
  const reload = useCallback(async () => { setTick((current) => current + 1) }, [])
  return { data: result?.data ?? null, error: result?.key === key ? result.error : null, loading: Boolean(query) && result?.key !== key, reload }
}

export const card = "rounded-xl border border-neutral-800 bg-neutral-900 p-4"
export const inputClass = "w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-neutral-100 outline-none focus:border-neutral-400"
export const buttonClass = "rounded-lg border border-neutral-700 px-3 py-1.5 text-xs font-bold text-neutral-100 hover:bg-neutral-800 disabled:opacity-40"
export const dangerClass = "rounded-lg border border-red-900 px-3 py-1.5 text-xs font-bold text-red-300 hover:bg-red-950 disabled:opacity-40"

export function Status({ loading, error }: { loading: boolean; error: string | null }) {
  if (loading) return <p className="py-6 text-sm text-neutral-400">Cargando…</p>
  if (error) return <p className="py-6 text-sm text-red-400">Error: {error}</p>
  return null
}

export function Pill({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "good" | "warn" | "bad" }) {
  const tones = { neutral: "bg-neutral-800 text-neutral-200", good: "bg-emerald-950 text-emerald-300", warn: "bg-amber-950 text-amber-300", bad: "bg-red-950 text-red-300" }
  return <span className={`inline-block rounded-full px-2 py-0.5 type-caption font-bold ${tones[tone]}`}>{children}</span>
}

const formatDate = (value: unknown) => (typeof value === "string" ? new Date(value).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" }) : "—")

type UserRow = { id: string; email: string; display_name: string | null; handle: string | null; is_superuser: boolean; is_app_admin: boolean; can_create_leagues: boolean; light_creator: boolean; suspended_at: string | null; created_at: string }
type UserDetail = {
  user: UserRow & { suspension_reason: string | null }
  memberships: Array<{ league_id: string; role: string; leagues: { name: string } | null }>
  spectators: Array<{ league_id: string; leagues: { name: string } | null }>
  owned: Array<{ id: string; name: string }>
}

const FLAGS = [
  ["isSuperuser", "is_superuser", "Superusuario"],
  ["isAppAdmin", "is_app_admin", "Admin de la app"],
  ["canCreateLeagues", "can_create_leagues", "Creador completo"],
  ["lightCreator", "light_creator", "Creador Ligero"],
] as const

function UserDetailView({ userId, onChanged }: { userId: string; onChanged: () => void }) {
  const { data, error, loading, reload } = useConsoleData<UserDetail>(`section=user&id=${userId}`)
  const [busy, setBusy] = useState(false)
  const run = async (body: Record<string, unknown>) => {
    setBusy(true)
    try { await consolePost(body); await reload(); onChanged() } catch (failure) { window.alert(`No se pudo: ${failure instanceof Error ? failure.message : "error"}`) } finally { setBusy(false) }
  }
  if (!data) return <Status loading={loading} error={error} />
  const { user } = data
  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-lg font-black">{user.display_name ?? user.email}</h3>
        <p className="text-sm text-neutral-400">{user.email}{user.handle ? ` · @${user.handle}` : ""}</p>
        <p className="text-xs text-neutral-500">Alta: {formatDate(user.created_at)}</p>
      </div>
      <div className="space-y-2">
        <p className="text-xs font-black uppercase tracking-wider text-neutral-500">Roles de la app</p>
        {FLAGS.map(([key, column, label]) => (
          <label key={key} className="flex items-center justify-between rounded-lg bg-neutral-950 px-3 py-2 text-sm">
            <span>{label}</span>
            <input type="checkbox" disabled={busy} checked={Boolean((user as unknown as Record<string, unknown>)[column])} onChange={(event) => void run({ action: "set_flags", userId, [key]: event.target.checked })} className="h-5 w-5" />
          </label>
        ))}
      </div>
      <div className="space-y-2">
        <p className="text-xs font-black uppercase tracking-wider text-neutral-500">Cuenta</p>
        {user.suspended_at ? (
          <div className="flex items-center justify-between gap-3 rounded-lg bg-red-950/50 px-3 py-2 text-sm"><span>Suspendida {formatDate(user.suspended_at)}{user.suspension_reason ? ` · ${user.suspension_reason}` : ""}</span><button className={buttonClass} disabled={busy} onClick={() => void run({ action: "suspend", userId, suspended: false })}>Reactivar</button></div>
        ) : (
          <button className={dangerClass} disabled={busy} onClick={() => { const reason = window.prompt("Motivo de la suspensión (opcional)"); if (reason !== null) void run({ action: "suspend", userId, suspended: true, reason }) }}>Suspender cuenta</button>
        )}
      </div>
      <div className="space-y-2">
        <p className="text-xs font-black uppercase tracking-wider text-neutral-500">Ligas ({data.memberships.length} miembro · {data.spectators.length} espectador · {data.owned.length} creadas)</p>
        {data.memberships.map((m) => (
          <div key={m.league_id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-neutral-950 px-3 py-2 text-sm">
            <span>{m.leagues?.name ?? m.league_id} <Pill tone={m.role === "creator" ? "warn" : "neutral"}>{m.role}</Pill></span>
            {m.role !== "creator" ? (
              <span className="flex gap-2">
                <button className={buttonClass} disabled={busy} onClick={() => void run({ action: "set_member_role", userId, leagueId: m.league_id, role: m.role === "admin" ? "player" : "admin" })}>{m.role === "admin" ? "Quitar admin" : "Hacer admin"}</button>
                <button className={dangerClass} disabled={busy} onClick={() => { if (window.confirm("¿Sacar a esta persona de la liga?")) void run({ action: "remove_member", userId, leagueId: m.league_id }) }}>Sacar</button>
              </span>
            ) : null}
          </div>
        ))}
        {data.spectators.map((s) => (
          <div key={s.league_id} className="flex items-center justify-between rounded-lg bg-neutral-950 px-3 py-2 text-sm"><span>{s.leagues?.name ?? s.league_id} <Pill>espectador</Pill></span><button className={dangerClass} disabled={busy} onClick={() => void run({ action: "remove_spectator", userId, leagueId: s.league_id })}>Quitar</button></div>
        ))}
      </div>
    </div>
  )
}

export function UsersPanel() {
  const [query, setQuery] = useState("")
  const [term, setTerm] = useState("")
  const [selected, setSelected] = useState<string | null>(null)
  const { data, error, loading, reload } = useConsoleData<{ items: UserRow[] }>(`section=users&q=${encodeURIComponent(term)}`)
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
      <div className="space-y-3">
        <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); setTerm(query) }}>
          <input className={inputClass} placeholder="Buscar por correo, nombre o @" value={query} onChange={(event) => setQuery(event.target.value)} />
          <button className={buttonClass}>Buscar</button>
        </form>
        <Status loading={loading} error={error} />
        <div className="divide-y divide-neutral-800 rounded-xl border border-neutral-800">
          {(data?.items ?? []).map((user) => (
            <button key={user.id} onClick={() => setSelected(user.id)} className={`block w-full px-3 py-2.5 text-left hover:bg-neutral-900 ${selected === user.id ? "bg-neutral-900" : ""}`}>
              <span className="block truncate text-sm font-bold">{user.display_name ?? user.email}</span>
              <span className="block truncate text-xs text-neutral-400">{user.email}</span>
              <span className="mt-1 flex flex-wrap gap-1">
                {user.is_superuser ? <Pill tone="bad">super</Pill> : null}{user.is_app_admin ? <Pill tone="warn">admin app</Pill> : null}
                {user.can_create_leagues ? <Pill tone="good">creador</Pill> : null}{user.light_creator ? <Pill tone="good">ligero</Pill> : null}
                {user.suspended_at ? <Pill tone="bad">suspendido</Pill> : null}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div className={card}>{selected ? <UserDetailView key={selected} userId={selected} onChanged={reload} /> : <p className="text-sm text-neutral-500">Elige una persona para ver y cambiar sus roles.</p>}</div>
    </div>
  )
}

type LeagueRow = { id: string; name: string; slug: string; modality: string; join_mode: string; creatorEmail: string | null; created_at: string; members: number; seasons: Array<{ id: string; status: string }> }
type LeagueDetail = {
  league: LeagueRow
  members: Array<{ user_id: string; role: string; app_users: { email: string; display_name: string | null } | null; players: { display_name: string } | null }>
  spectators: Array<{ user_id: string; app_users: { email: string } | null }>
  seasons: Array<{ id: string; name: string; status: string; total_rounds: number; completed_rounds: number }>
}

function LeagueDetailView({ leagueId }: { leagueId: string }) {
  const { data, error, loading, reload } = useConsoleData<LeagueDetail>(`section=league&id=${leagueId}`)
  const [busy, setBusy] = useState(false)
  const run = async (body: Record<string, unknown>) => {
    setBusy(true)
    try { await consolePost(body); await reload() } catch (failure) { window.alert(`No se pudo: ${failure instanceof Error ? failure.message : "error"}`) } finally { setBusy(false) }
  }
  if (!data) return <Status loading={loading} error={error} />
  return (
    <div className="space-y-4">
      <div><h3 className="text-lg font-black">{data.league.name}</h3><p className="text-xs text-neutral-500">{data.league.modality} · acceso {data.league.join_mode} · creada {formatDate(data.league.created_at)}</p></div>
      <div className="space-y-1">
        <p className="text-xs font-black uppercase tracking-wider text-neutral-500">Temporadas</p>
        {data.seasons.map((season) => <p key={season.id} className="text-sm">{season.name} <Pill tone={season.status === "active" ? "good" : "neutral"}>{season.status}</Pill> <span className="text-xs text-neutral-500">{season.completed_rounds}/{season.total_rounds} jornadas</span></p>)}
      </div>
      <div className="space-y-2">
        <p className="text-xs font-black uppercase tracking-wider text-neutral-500">Miembros ({data.members.length})</p>
        {data.members.map((member) => (
          <div key={member.user_id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-neutral-950 px-3 py-2 text-sm">
            <span className="min-w-0"><span className="block truncate font-bold">{member.players?.display_name ?? member.app_users?.display_name ?? "—"}</span><span className="block truncate text-xs text-neutral-400">{member.app_users?.email} <Pill tone={member.role === "creator" ? "warn" : "neutral"}>{member.role}</Pill></span></span>
            {member.role !== "creator" ? <span className="flex gap-2"><button className={buttonClass} disabled={busy} onClick={() => void run({ action: "set_member_role", userId: member.user_id, leagueId, role: member.role === "admin" ? "player" : "admin" })}>{member.role === "admin" ? "Quitar admin" : "Hacer admin"}</button><button className={dangerClass} disabled={busy} onClick={() => { if (window.confirm("¿Sacar a esta persona de la liga?")) void run({ action: "remove_member", userId: member.user_id, leagueId }) }}>Sacar</button></span> : null}
          </div>
        ))}
        {data.spectators.length ? <p className="pt-2 text-xs font-black uppercase tracking-wider text-neutral-500">Espectadores ({data.spectators.length})</p> : null}
        {data.spectators.map((spectator) => <div key={spectator.user_id} className="flex items-center justify-between rounded-lg bg-neutral-950 px-3 py-2 text-sm"><span className="truncate">{spectator.app_users?.email}</span><button className={dangerClass} disabled={busy} onClick={() => void run({ action: "remove_spectator", userId: spectator.user_id, leagueId })}>Quitar</button></div>)}
      </div>
    </div>
  )
}

export function LeaguesPanel() {
  const { data, error, loading } = useConsoleData<{ items: LeagueRow[] }>("section=leagues")
  const [selected, setSelected] = useState<string | null>(null)
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)]">
      <div className="space-y-3">
        <Status loading={loading} error={error} />
        <div className="divide-y divide-neutral-800 rounded-xl border border-neutral-800">
          {(data?.items ?? []).map((league) => (
            <button key={league.id} onClick={() => setSelected(league.id)} className={`block w-full px-3 py-2.5 text-left hover:bg-neutral-900 ${selected === league.id ? "bg-neutral-900" : ""}`}>
              <span className="block truncate text-sm font-bold">{league.name}</span>
              <span className="block truncate text-xs text-neutral-400">{league.creatorEmail ?? "sin creador"} · {league.members} miembros · {league.seasons.length} temporadas</span>
            </button>
          ))}
        </div>
      </div>
      <div className={card}>{selected ? <LeagueDetailView key={selected} leagueId={selected} /> : <p className="text-sm text-neutral-500">Elige una liga para ver sus miembros y roles.</p>}</div>
    </div>
  )
}

type ChatKind = "league" | "match" | "personal"
type ChatRow = { id: string; sender: string | null; body: string | null; createdAt: string; scope: string | null }

export function ChatsPanel() {
  const [kind, setKind] = useState<ChatKind>("league")
  const [query, setQuery] = useState("")
  const [term, setTerm] = useState("")
  const { data, error, loading, reload } = useConsoleData<{ items: ChatRow[] }>(`section=chats&kind=${kind}&q=${encodeURIComponent(term)}`)
  const remove = async (id: string) => {
    if (!window.confirm("¿Borrar este mensaje para todos?")) return
    try { await consolePost({ action: "delete_message", kind, id }); await reload() } catch { window.alert("No se pudo borrar") }
  }
  const kinds: Array<[ChatKind, string]> = [["league", "Chats de liga"], ["match", "Chats de jornada"], ["personal", "Chats de amistosos"]]
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">{kinds.map(([value, label]) => <button key={value} onClick={() => setKind(value)} className={`${buttonClass} ${kind === value ? "bg-neutral-100 !text-neutral-950" : ""}`}>{label}</button>)}</div>
      <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); setTerm(query) }}><input className={inputClass} placeholder="Buscar en el texto de los mensajes" value={query} onChange={(event) => setQuery(event.target.value)} /><button className={buttonClass}>Buscar</button></form>
      <Status loading={loading} error={error} />
      <div className="divide-y divide-neutral-800 rounded-xl border border-neutral-800">
        {(data?.items ?? []).map((message) => (
          <div key={message.id} className="flex items-start justify-between gap-3 px-3 py-2.5">
            <div className="min-w-0"><p className="text-xs text-neutral-400"><b className="text-neutral-200">{message.sender ?? "—"}</b> · {formatDate(message.createdAt)}</p><p className="break-words text-sm">{message.body || <i className="text-neutral-500">(sin texto, adjunto)</i>}</p></div>
            <button className={dangerClass} onClick={() => void remove(message.id)}>Borrar</button>
          </div>
        ))}
        {!loading && !data?.items.length ? <p className="p-4 text-sm text-neutral-500">Sin mensajes.</p> : null}
      </div>
    </div>
  )
}

type SchemaTable = { name: string; columns: Array<{ name: string; type: string; references: string | null }> }

export function SchemaPanel() {
  const { data, error, loading } = useConsoleData<{ tables: SchemaTable[] }>("section=schema")
  const [filter, setFilter] = useState("")
  const [focus, setFocus] = useState<string | null>(null)
  const tables = useMemo(() => data?.tables ?? [], [data])
  const related = useMemo(() => {
    const result = new Set<string>()
    if (!focus) return result
    for (const table of tables) for (const column of table.columns) {
      const target = column.references?.split(".")[0]
      if (table.name === focus && target) result.add(target)
      if (target === focus) result.add(table.name)
    }
    return result
  }, [focus, tables])
  const visible = tables.filter((table) => table.name.includes(filter.toLowerCase()))
  return (
    <div className="space-y-3">
      <input className={inputClass} placeholder="Filtrar tablas" value={filter} onChange={(event) => setFilter(event.target.value)} />
      <p className="text-xs text-neutral-500">{tables.length} tablas. Toca una tabla para resaltar con cuáles se relaciona (flechas → son claves foráneas).</p>
      <Status loading={loading} error={error} />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {visible.map((table) => (
          <button key={table.name} onClick={() => setFocus(focus === table.name ? null : table.name)} className={`rounded-xl border p-3 text-left ${focus === table.name ? "border-white" : related.has(table.name) ? "border-amber-400" : "border-neutral-800"} bg-neutral-900`}>
            <p className="mb-2 text-sm font-black">{table.name}</p>
            <ul className="space-y-0.5 text-xs">
              {table.columns.map((column) => <li key={column.name} className="flex justify-between gap-2"><span className={column.references ? "font-bold text-amber-300" : "text-neutral-300"}>{column.name}{column.references ? ` → ${column.references}` : ""}</span><span className="text-neutral-600">{column.type}</span></li>)}
            </ul>
          </button>
        ))}
      </div>
    </div>
  )
}
