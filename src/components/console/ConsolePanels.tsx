import { useState, type ReactNode } from "react"
import {
  DetailPane, FilterMenu, Pill, Status, buttonClass, card, consolePost, inputClass, dangerClass, listBox, splitClass, useConsoleData, useDetailSelection,
} from "@/components/console/ConsoleBase"
import { DeleteButton, RecordEditor } from "@/components/console/ConsoleRecords"

// No "use client" here: these panels are only imported by ConsoleApp, which is the client boundary.
export { DetailPane, Pill, Status, buttonClass, card, inputClass, useConsoleData }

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
        {FLAGS.filter(([, column]) => Object.hasOwn(user, column)).map(([key, column, label]) => (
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
      <RecordEditor entity="user" id={userId} title="Perfil y configuración de la cuenta" onSaved={() => { void reload(); onChanged() }} />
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

export type UserFilterState = { q: string; role: string; since: string; league: string }
export const emptyUserFilters: UserFilterState = { q: "", role: "", since: "", league: "" }
const ROLE_FILTERS: Array<[string, string]> = [["", "Todos los roles"], ["super", "Superusuarios"], ["admin", "Admins de la app"], ["creator", "Creadores completos"], ["light", "Creadores Ligeros"], ["suspended", "Suspendidos"], ["incomplete", "Perfil incompleto"]]

export function UsersPanel({ initial = emptyUserFilters, initialSelected = null }: { initial?: UserFilterState; initialSelected?: string | null }) {
  const [filters, setFilters] = useState<UserFilterState>(initial)
  const [query, setQuery] = useState(initial.q)
  const { selected, open, close } = useDetailSelection<string>(initialSelected)
  const leagues = useConsoleData<{ items: LeagueRow[] }>("section=leagues")
  const { data, error, loading, reload } = useConsoleData<{ items: UserRow[] }>(`section=users&q=${encodeURIComponent(filters.q)}&role=${filters.role}&since=${filters.since}&league=${filters.league}`)
  const setFilter = (patch: Partial<UserFilterState>) => setFilters((current) => ({ ...current, ...patch }))
  return (
    <div className={splitClass(Boolean(selected))}>
      <div className="flex min-h-0 min-w-0 flex-col gap-3">
        <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); setFilter({ q: query }) }}>
          <input className={inputClass} placeholder="Buscar por correo, nombre o @" value={query} onChange={(event) => setQuery(event.target.value)} />
          <button className={buttonClass}>Buscar</button>
        </form>
        <div className="flex items-center gap-3">
          <FilterMenu active={[filters.role, filters.since, filters.league].filter(Boolean).length} onClear={() => { setQuery(""); setFilters(emptyUserFilters) }}>
            <label className="col-span-2 block text-xs font-bold text-neutral-400">Rol<select className={inputClass} value={filters.role} onChange={(event) => setFilter({ role: event.target.value })}>{ROLE_FILTERS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <label className="col-span-2 block text-xs font-bold text-neutral-400">Fecha de alta<select className={inputClass} value={filters.since} onChange={(event) => setFilter({ since: event.target.value })}><option value="">Cualquiera</option><option value="7">Últimos 7 días</option><option value="30">Últimos 30 días</option><option value="90">Últimos 90 días</option></select></label>
            <label className="col-span-2 block text-xs font-bold text-neutral-400">Liga<select className={inputClass} value={filters.league} onChange={(event) => setFilter({ league: event.target.value })}><option value="">Todas</option>{(leagues.data?.items ?? []).map((league) => <option key={league.id} value={league.id}>{league.name}</option>)}</select></label>
          </FilterMenu>
          <span className="text-xs text-neutral-400">{data ? `${data.items.length} usuarios` : ""}</span>
        </div>
        <Status loading={loading} error={error} />
        <div className={listBox}>
          {(data?.items ?? []).map((user) => (
            <button key={user.id} onClick={() => open(user.id)} className={`block w-full px-3 py-2.5 text-left hover:bg-neutral-900 ${selected === user.id ? "bg-neutral-900" : ""}`}>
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
      {selected ? <DetailPane onClose={close}><UserDetailView key={selected} userId={selected} onChanged={reload} /></DetailPane> : null}
    </div>
  )
}

export type LeagueRow = { id: string; name: string; slug: string; modality: string; join_mode: string; creatorEmail: string | null; created_at: string; members: number; seasons: Array<{ id: string; status: string }> }
type LeagueDetail = {
  league: LeagueRow
  members: Array<{ id: string; player_id: string | null; user_id: string; role: string; app_users: { email: string; display_name: string | null } | null; players: { display_name: string } | null }>
  spectators: Array<{ user_id: string; app_users: { email: string } | null }>
  seasons: Array<{ id: string; name: string; status: string; total_rounds: number; completed_rounds: number }>
}

function LeagueDetailView({ leagueId, onDeleted }: { leagueId: string; onDeleted: () => void }) {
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
        {data.seasons.map((season) => (
          <div key={season.id} className="space-y-1">
            <p className="text-sm">{season.name} <Pill tone={season.status === "active" ? "good" : "neutral"}>{season.status}</Pill> <span className="text-xs text-neutral-500">{season.completed_rounds}/{season.total_rounds} jornadas</span></p>
            <RecordEditor entity="season" id={season.id} title={`Configurar «${season.name}»`} onSaved={() => void reload()} />
            <div className="flex justify-end"><DeleteButton entity="season" id={season.id} label={`Se eliminará la temporada «${season.name}» con sus jornadas y partidos.`} onDeleted={() => void reload()} /></div>
          </div>
        ))}
      </div>
      <RecordEditor entity="league" id={leagueId} title="Configuración de la liga" onSaved={() => void reload()} />
      <div className="space-y-2">
        <p className="text-xs font-black uppercase tracking-wider text-neutral-500">Miembros ({data.members.length})</p>
        {data.members.map((member) => (
          <div key={member.user_id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-neutral-950 px-3 py-2 text-sm">
            <span className="min-w-0"><span className="block truncate font-bold">{member.players?.display_name ?? member.app_users?.display_name ?? "—"}</span><span className="block truncate text-xs text-neutral-400">{member.app_users?.email} <Pill tone={member.role === "creator" ? "warn" : "neutral"}>{member.role}</Pill></span></span>
            {member.role !== "creator" ? <span className="flex gap-2"><button className={buttonClass} disabled={busy} onClick={() => void run({ action: "set_member_role", userId: member.user_id, leagueId, role: member.role === "admin" ? "player" : "admin" })}>{member.role === "admin" ? "Quitar admin" : "Hacer admin"}</button><button className={dangerClass} disabled={busy} onClick={() => { if (window.confirm("¿Sacar a esta persona de la liga?")) void run({ action: "remove_member", userId: member.user_id, leagueId }) }}>Sacar</button></span> : null}
            <div className="w-full space-y-1">
              <RecordEditor entity="membership" id={member.id} title="Acceso a la liga" onSaved={() => void reload()} />
              {member.player_id ? <RecordEditor entity="player" id={member.player_id} title="Jugador de la liga" onSaved={() => void reload()} /> : null}
            </div>
          </div>
        ))}
        {data.spectators.length ? <p className="pt-2 text-xs font-black uppercase tracking-wider text-neutral-500">Espectadores ({data.spectators.length})</p> : null}
        {data.spectators.map((spectator) => <div key={spectator.user_id} className="flex items-center justify-between rounded-lg bg-neutral-950 px-3 py-2 text-sm"><span className="truncate">{spectator.app_users?.email}</span><button className={dangerClass} disabled={busy} onClick={() => void run({ action: "remove_spectator", userId: spectator.user_id, leagueId })}>Quitar</button></div>)}
      </div>
      <div className="flex justify-end border-t border-neutral-800 pt-3"><DeleteButton entity="league" id={leagueId} label={`Se eliminará la liga «${data.league.name}» con todo su contenido.`} onDeleted={onDeleted} /></div>
    </div>
  )
}

export function LeaguesPanel() {
  const { data, error, loading, reload } = useConsoleData<{ items: LeagueRow[] }>("section=leagues")
  const { selected, open, close } = useDetailSelection<string>()
  const [term, setTerm] = useState("")
  const [modality, setModality] = useState("")
  const [activeOnly, setActiveOnly] = useState(false)
  const all = data?.items ?? []
  const modalities = [...new Set(all.map((league) => league.modality).filter(Boolean))]
  const items = all.filter((league) => (!term || `${league.name} ${league.creatorEmail ?? ""}`.toLowerCase().includes(term.toLowerCase())) && (!modality || league.modality === modality) && (!activeOnly || league.seasons.some((season) => season.status === "active")))
  return (
    <div className={splitClass(Boolean(selected))}>
      <div className="flex min-h-0 min-w-0 flex-col gap-3">
        <div className="flex items-center gap-2">
          <input className={inputClass} placeholder="Buscar liga o creador" value={term} onChange={(event) => setTerm(event.target.value)} />
          <FilterMenu active={[modality, activeOnly].filter(Boolean).length} onClear={() => { setTerm(""); setModality(""); setActiveOnly(false) }}>
            <label className="col-span-2 block text-xs font-bold text-neutral-400">Modalidad<select className={inputClass} value={modality} onChange={(event) => setModality(event.target.value)}><option value="">Todas</option>{modalities.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
            <label className="col-span-2 flex items-center gap-2 text-xs font-bold text-neutral-300"><input type="checkbox" checked={activeOnly} onChange={(event) => setActiveOnly(event.target.checked)} className="h-4 w-4" />Solo con temporada activa</label>
          </FilterMenu>
          <span className="shrink-0 text-xs text-neutral-400">{items.length} ligas</span>
        </div>
        <Status loading={loading} error={error} />
        <div className={listBox}>
          {items.map((league) => (
            <button key={league.id} onClick={() => open(league.id)} className={`block w-full px-3 py-2.5 text-left hover:bg-neutral-900 ${selected === league.id ? "bg-neutral-900" : ""}`}>
              <span className="block truncate text-sm font-bold">{league.name}</span>
              <span className="block truncate text-xs text-neutral-400">{league.creatorEmail ?? "sin creador"} · {league.members} miembros · {league.seasons.length} temporadas</span>
            </button>
          ))}
        </div>
      </div>
      {selected ? <DetailPane onClose={close}><LeagueDetailView key={selected} leagueId={selected} onDeleted={() => { close(); void reload() }} /></DetailPane> : null}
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

export function ChatsPanel({ initialKind = "all" }: { initialKind?: ChatKind | "all" }) {
  const [kind, setKind] = useState<ChatKind | "all">(initialKind)
  const [term, setTerm] = useState("")
  const { selected, open, close } = useDetailSelection<ChatSummary>()
  const { data, error, loading } = useConsoleData<{ items: ChatSummary[] }>(`section=chats&kind=${kind}`)
  const kinds: Array<[ChatKind | "all", string]> = [["all", "Todos"], ["league", "Chats de liga"], ["match", "Chats de jornada"], ["personal", "Chats de amistosos"]]
  const items = (data?.items ?? []).filter((chat) => !term || `${chat.title} ${chat.subtitle} ${chat.lastBody ?? ""}`.toLowerCase().includes(term.toLowerCase()))
  return (
    <div className={splitClass(Boolean(selected))}>
      <div className="flex min-h-0 min-w-0 flex-col gap-3">
        <div className="flex flex-wrap gap-2">{kinds.map(([value, label]) => <button key={value} onClick={() => { setKind(value); if (selected) close() }} className={`${buttonClass} ${kind === value ? "bg-neutral-100 !text-neutral-950" : ""}`}>{label}</button>)}</div>
        <input className={inputClass} placeholder="Buscar un chat o su último mensaje" value={term} onChange={(event) => setTerm(event.target.value)} />
        <Status loading={loading} error={error} />
        <div className={listBox}>
          {items.map((chat) => (
            <button key={chat.key} onClick={() => open(chat)} className={`block w-full px-3 py-2.5 text-left hover:bg-neutral-900 ${selected?.key === chat.key ? "bg-neutral-900" : ""}`}>
              <span className="flex items-center justify-between gap-2"><span className="truncate text-sm font-bold">{chat.title}</span><span className="shrink-0 text-xs text-neutral-500">{formatDate(chat.lastAt)}</span></span>
              <span className="block truncate text-xs text-neutral-400">{chat.subtitle} · {chat.count} mensajes</span>
              <span className="block truncate text-xs text-neutral-500">{chat.lastSender ? `${chat.lastSender}: ` : ""}{chat.lastBody ?? "(adjunto)"}</span>
            </button>
          ))}
          {!loading && items.length === 0 ? <p className="p-4 text-sm text-neutral-500">Sin chats.</p> : null}
        </div>
      </div>
      {selected ? <DetailPane onClose={close}><ChatHistory key={selected.key} chat={selected} /></DetailPane> : null}
    </div>
  )
}

type ResultBlock = { total: number; withResult: number; byStatus: Record<string, number>; scorelines: Record<string, number>; threeSetters: number; avgGames: number; last30: Array<{ day: string; count: number }> }
type ResultsData = { league: ResultBlock & { perLeague: Record<string, number>; incidents: Record<string, number> }; friendlies: ResultBlock }

export function Bars({ entries, onPick }: { entries: Array<[string, number]>; onPick?: (label: string) => void }) {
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

