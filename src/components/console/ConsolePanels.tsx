import { useCallback, useEffect, useState, type ReactNode } from "react"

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
export const splitClass = (open: boolean) => `grid h-full min-h-0 min-w-0 grid-cols-[minmax(0,1fr)] gap-4 ${open ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)]" : ""}`
export const listBox = "min-h-0 max-h-[40vh] flex-1 divide-y divide-neutral-800 overflow-y-auto rounded-xl border border-neutral-800 lg:max-h-none"
export const detailBox = "console-slide min-h-0 min-w-0 overflow-x-hidden overflow-y-auto break-words rounded-xl border border-neutral-800 p-4"

/** Side panel that only exists while something is selected; it slides in from the right. */
export function DetailPane({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  return (
    <div className={detailBox}>
      <div className="mb-2 flex justify-end"><button className={buttonClass} onClick={onClose} aria-label="Cerrar panel">✕ Cerrar</button></div>
      {children}
    </div>
  )
}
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
    <div className={splitClass(Boolean(selected))}>
      <div className="flex min-h-0 min-w-0 flex-col gap-3">
        <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); setTerm(query) }}>
          <input className={inputClass} placeholder="Buscar por correo, nombre o @" value={query} onChange={(event) => setQuery(event.target.value)} />
          <button className={buttonClass}>Buscar</button>
        </form>
        <Status loading={loading} error={error} />
        <div className={listBox}>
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
      {selected ? <DetailPane onClose={() => setSelected(null)}><UserDetailView key={selected} userId={selected} onChanged={reload} /></DetailPane> : null}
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
    <div className={splitClass(Boolean(selected))}>
      <div className="flex min-h-0 min-w-0 flex-col gap-3">
        <Status loading={loading} error={error} />
        <div className={listBox}>
          {(data?.items ?? []).map((league) => (
            <button key={league.id} onClick={() => setSelected(league.id)} className={`block w-full px-3 py-2.5 text-left hover:bg-neutral-900 ${selected === league.id ? "bg-neutral-900" : ""}`}>
              <span className="block truncate text-sm font-bold">{league.name}</span>
              <span className="block truncate text-xs text-neutral-400">{league.creatorEmail ?? "sin creador"} · {league.members} miembros · {league.seasons.length} temporadas</span>
            </button>
          ))}
        </div>
      </div>
      {selected ? <DetailPane onClose={() => setSelected(null)}><LeagueDetailView key={selected} leagueId={selected} /></DetailPane> : null}
    </div>
  )
}

type ChatKind = "league" | "match" | "personal"
type ChatSummary = { key: string; kind: ChatKind; scopeId: string; title: string; subtitle: string; count: number; lastAt: string; lastBody: string | null; lastSender: string | null }
type ChatMessage = { id: string; sender: string | null; body: string | null; createdAt: string }

function ChatHistory({ chat }: { chat: ChatSummary }) {
  const { data, error, loading, reload } = useConsoleData<{ items: ChatMessage[] }>(`section=chat&kind=${chat.kind}&id=${chat.scopeId}`)
  const remove = async (id: string) => {
    if (!window.confirm("¿Borrar este mensaje para todos?")) return
    try { await consolePost({ action: "delete_message", kind: chat.kind, id }); await reload() } catch { window.alert("No se pudo borrar") }
  }
  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div><h3 className="text-lg font-black">{chat.title}</h3><p className="text-xs text-neutral-400">{chat.subtitle} · {chat.count} mensajes</p></div>
      <Status loading={loading} error={error} />
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
        {(data?.items ?? []).map((message) => (
          <div key={message.id} className="flex items-start justify-between gap-3 rounded-lg bg-neutral-950 px-3 py-2">
            <div className="min-w-0"><p className="text-xs text-neutral-400"><b className="text-neutral-200">{message.sender ?? "—"}</b> · {formatDate(message.createdAt)}</p><p className="break-words text-sm">{message.body || <i className="text-neutral-500">(sin texto, adjunto)</i>}</p></div>
            <button className={dangerClass} onClick={() => void remove(message.id)}>Borrar</button>
          </div>
        ))}
        {!loading && !data?.items.length ? <p className="text-sm text-neutral-500">Sin mensajes.</p> : null}
      </div>
    </div>
  )
}

export function ChatsPanel() {
  const [kind, setKind] = useState<ChatKind | "all">("all")
  const [term, setTerm] = useState("")
  const [selected, setSelected] = useState<ChatSummary | null>(null)
  const { data, error, loading } = useConsoleData<{ items: ChatSummary[] }>(`section=chats&kind=${kind}`)
  const kinds: Array<[ChatKind | "all", string]> = [["all", "Todos"], ["league", "Chats de liga"], ["match", "Chats de jornada"], ["personal", "Chats de amistosos"]]
  const items = (data?.items ?? []).filter((chat) => !term || `${chat.title} ${chat.subtitle} ${chat.lastBody ?? ""}`.toLowerCase().includes(term.toLowerCase()))
  return (
    <div className={splitClass(Boolean(selected))}>
      <div className="flex min-h-0 min-w-0 flex-col gap-3">
        <div className="flex flex-wrap gap-2">{kinds.map(([value, label]) => <button key={value} onClick={() => { setKind(value); setSelected(null) }} className={`${buttonClass} ${kind === value ? "bg-neutral-100 !text-neutral-950" : ""}`}>{label}</button>)}</div>
        <input className={inputClass} placeholder="Buscar un chat o su último mensaje" value={term} onChange={(event) => setTerm(event.target.value)} />
        <Status loading={loading} error={error} />
        <div className={listBox}>
          {items.map((chat) => (
            <button key={chat.key} onClick={() => setSelected(chat)} className={`block w-full px-3 py-2.5 text-left hover:bg-neutral-900 ${selected?.key === chat.key ? "bg-neutral-900" : ""}`}>
              <span className="flex items-center justify-between gap-2"><span className="truncate text-sm font-bold">{chat.title}</span><span className="shrink-0 text-xs text-neutral-500">{formatDate(chat.lastAt)}</span></span>
              <span className="block truncate text-xs text-neutral-400">{chat.subtitle} · {chat.count} mensajes</span>
              <span className="block truncate text-xs text-neutral-500">{chat.lastSender ? `${chat.lastSender}: ` : ""}{chat.lastBody ?? "(adjunto)"}</span>
            </button>
          ))}
          {!loading && items.length === 0 ? <p className="p-4 text-sm text-neutral-500">Sin chats.</p> : null}
        </div>
      </div>
      {selected ? <DetailPane onClose={() => setSelected(null)}><ChatHistory key={selected.key} chat={selected} /></DetailPane> : null}
    </div>
  )
}

type ResultBlock = { total: number; withResult: number; byStatus: Record<string, number>; scorelines: Record<string, number>; threeSetters: number; avgGames: number; last30: Array<{ day: string; count: number }> }
type ResultsData = { league: ResultBlock & { perLeague: Record<string, number>; incidents: Record<string, number> }; friendlies: ResultBlock }

function Bars({ entries, onPick }: { entries: Array<[string, number]>; onPick?: (label: string) => void }) {
  const max = Math.max(1, ...entries.map(([, value]) => value))
  return <div className="space-y-1">{entries.map(([label, value]) => <div key={label} onClick={onPick ? () => onPick(label) : undefined} className={`flex items-center gap-2 text-xs ${onPick ? "cursor-pointer rounded hover:bg-neutral-900" : ""}`}><span className="w-24 shrink-0 truncate text-neutral-400">{label}</span><span className="h-3 rounded bg-amber-400" style={{ width: `${(value / max) * 100}%`, minWidth: value ? 4 : 0 }} /><span className="font-bold">{value}</span></div>)}</div>
}

function ResultBlockView({ title, block, extra, onPickStatus }: { title: string; block: ResultBlock; extra?: ReactNode; onPickStatus?: (status: string) => void }) {
  const last30 = block.last30.reduce((sum, item) => sum + item.count, 0)
  const max = Math.max(1, ...block.last30.map((item) => item.count))
  return (
    <div className={card}>
      <h3 className="mb-3 text-lg font-black">{title}</h3>
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[["Partidos", block.total], ["Con resultado", block.withResult], ["En 3 sets", block.threeSetters], ["Juegos por partido", block.avgGames]].map(([label, value]) => <div key={String(label)} className="rounded-lg bg-neutral-950 p-3"><p className="text-xs text-neutral-400">{label}</p><p className="text-xl font-black">{value}</p></div>)}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div><p className="mb-1 text-xs font-black uppercase tracking-wider text-neutral-500">Por estado</p><Bars entries={Object.entries(block.byStatus)} onPick={onPickStatus} /></div>
        <div><p className="mb-1 text-xs font-black uppercase tracking-wider text-neutral-500">Marcadores en sets (ganador-perdedor)</p><Bars entries={Object.entries(block.scorelines).sort((a, b) => b[1] - a[1])} /></div>
      </div>
      <p className="mb-1 mt-4 text-xs font-black uppercase tracking-wider text-neutral-500">Resultados registrados, últimos 30 días ({last30})</p>
      <div className="flex h-16 items-end gap-0.5">{block.last30.map((item) => <div key={item.day} title={`${item.day}: ${item.count}`} className="flex-1 rounded-t bg-amber-400" style={{ height: `${(item.count / max) * 100}%`, minHeight: item.count ? 3 : 1, opacity: item.count ? 1 : 0.25 }} />)}</div>
      {extra}
    </div>
  )
}

export function ResultsPanel({ onOpenMatches }: { onOpenMatches?: (kind: "league" | "friendly", status: string) => void }) {
  const { data, error, loading } = useConsoleData<ResultsData>("section=results")
  if (!data) return <Status loading={loading} error={error} />
  return (
    <div className="space-y-4">
      <ResultBlockView title="Partidos de liga" block={data.league} onPickStatus={onOpenMatches ? (status) => onOpenMatches("league", status) : undefined} extra={
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div><p className="mb-1 text-xs font-black uppercase tracking-wider text-neutral-500">Resultados por liga</p><Bars entries={Object.entries(data.league.perLeague).sort((a, b) => b[1] - a[1])} /></div>
          <div><p className="mb-1 text-xs font-black uppercase tracking-wider text-neutral-500">Incidencias</p>{Object.keys(data.league.incidents).length ? <Bars entries={Object.entries(data.league.incidents)} /> : <p className="text-sm text-neutral-500">Ninguna.</p>}</div>
        </div>} />
      <ResultBlockView title="Amistosos" block={data.friendlies} onPickStatus={onOpenMatches ? (status) => onOpenMatches("friendly", status) : undefined} />
    </div>
  )
}

type MatchRow = {
  id: string; kind: "league" | "friendly"; status: string; leagueName: string | null; round: number | null; when: string | null; dateLabel: string | null
  location: string | null; teamA: string[]; teamB: string[]; sets: Array<{ a: number; b: number }>; resultRecordedAt: string | null; incident: string | null
}
const MATCH_STATUSES = { league: ["all", "scheduled", "scheduling", "finished", "postponed"], friendly: ["all", "scheduled", "finished"] } as const
const statusLabel: Record<string, string> = { all: "Todos", scheduled: "Programados", scheduling: "Por programar", finished: "Jugados", postponed: "Aplazados" }
const fmtWhen = (value: string | null) => (value ? new Date(value).toLocaleString("es-ES", { dateStyle: "medium", timeStyle: "short" }) : "sin fecha")

function MatchDetailView({ match }: { match: MatchRow }) {
  const rows: Array<[string, ReactNode]> = [
    ["Tipo", match.kind === "league" ? "Partido de liga" : "Amistoso"],
    ["Estado", match.status],
    ["Liga", match.leagueName ?? "—"],
    ["Jornada", match.round ?? "—"],
    ["Programación", fmtWhen(match.when)],
    ["Etiqueta de fecha", match.dateLabel ?? "—"],
    ["Lugar", match.location ?? "sin ubicación"],
    ["Pareja A", match.teamA.join(" y ") || "—"],
    ["Pareja B", match.teamB.join(" y ") || "—"],
    ["Resultado", match.sets.length ? match.sets.map((set) => `${set.a}-${set.b}`).join("  ") : "sin resultado"],
    ["Resultado registrado", match.resultRecordedAt ? fmtWhen(match.resultRecordedAt) : "—"],
    ["Incidencia", match.incident ?? "—"],
    ["Identificador", <span key="id" className="break-all type-caption">{match.id}</span>],
  ]
  return (
    <div className="space-y-3">
      <h3 className="text-lg font-black">{match.teamA.join(" y ") || "?"} <span className="text-neutral-500">vs</span> {match.teamB.join(" y ") || "?"}</h3>
      <dl className="divide-y divide-neutral-800 text-sm">{rows.map(([label, value]) => <div key={label} className="flex justify-between gap-3 py-1.5"><dt className="text-neutral-400">{label}</dt><dd className="text-right font-semibold">{value}</dd></div>)}</dl>
    </div>
  )
}

export function MatchesPanel({ initialKind = "league", initialStatus = "all" }: { initialKind?: "league" | "friendly"; initialStatus?: string }) {
  const [kind, setKind] = useState<"league" | "friendly">(initialKind)
  const [status, setStatus] = useState(initialStatus)
  const [selected, setSelected] = useState<MatchRow | null>(null)
  const { data, error, loading } = useConsoleData<{ items: MatchRow[] }>(`section=matches&kind=${kind}&status=${status}`)
  const chip = (active: boolean) => `rounded-full px-3 py-1 text-xs font-bold ${active ? "bg-neutral-100 text-neutral-950" : "bg-neutral-900 text-neutral-300"}`
  return (
    <div className={splitClass(Boolean(selected))}>
      <div className="flex min-h-0 min-w-0 flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          {(["league", "friendly"] as const).map((value) => <button key={value} className={chip(kind === value)} onClick={() => { setKind(value); setSelected(null) }}>{value === "league" ? "Liga" : "Amistosos"}</button>)}
          <span className="w-px bg-neutral-800" />
          {MATCH_STATUSES[kind].map((value) => <button key={value} className={chip(status === value)} onClick={() => { setStatus(value); setSelected(null) }}>{statusLabel[value]}</button>)}
        </div>
        <Status loading={loading} error={error} />
        <div className={listBox}>
          {(data?.items ?? []).map((match) => (
            <button key={match.id} onClick={() => setSelected(match)} className={`block w-full px-3 py-2.5 text-left hover:bg-neutral-900 ${selected?.id === match.id ? "bg-neutral-900" : ""}`}>
              <span className="block truncate text-sm font-bold">{match.teamA.join(" y ") || "?"} vs {match.teamB.join(" y ") || "?"}</span>
              <span className="block truncate text-xs text-neutral-400">{match.leagueName ? `${match.leagueName} · J${match.round ?? "?"} · ` : ""}{fmtWhen(match.when)} · {match.status}</span>
            </button>
          ))}
          {data && !data.items.length ? <p className="p-4 text-sm text-neutral-500">No hay partidos con este filtro.</p> : null}
        </div>
      </div>
      {selected ? <DetailPane onClose={() => setSelected(null)}><MatchDetailView match={selected} /></DetailPane> : null}
    </div>
  )
}
