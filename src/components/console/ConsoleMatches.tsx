import { useState, type ReactNode } from "react"
import {
  DetailPane, FilterMenu, Status, card, inputClass, listBox, splitClass, useConsoleData, useDetailSelection,
} from "@/components/console/ConsoleBase"
import { Bars, type LeagueRow } from "@/components/console/ConsolePanels"
import { DeleteButton, MatchPlayersEditor, ParticipantsEditor, RecordEditor } from "@/components/console/ConsoleRecords"

type MatchRow = {
  id: string; kind: "league" | "friendly"; status: string; leagueName: string | null; round: number | null; when: string | null; dateLabel: string | null
  location: string | null; teamA: string[]; teamB: string[]; sets: Array<{ a: number; b: number }>; resultRecordedAt: string | null; incident: string | null
}
const MATCH_STATUSES = { league: ["all", "scheduled", "scheduling", "finished", "postponed"], friendly: ["all", "scheduled", "finished"] } as const
const statusLabel: Record<string, string> = { all: "Todos", scheduled: "Programados", scheduling: "Por programar", finished: "Jugados", postponed: "Aplazados" }
const fmtWhen = (value: string | null) => (value ? new Date(value).toLocaleString("es-ES", { dateStyle: "medium", timeStyle: "short" }) : "sin fecha")

function MatchDetailView({ id, kind, match, onChanged, onDeleted }: { id: string; kind: "league" | "friendly"; match: MatchRow | null; onChanged: () => void; onDeleted: () => void }) {
  const record = useConsoleData<{ row: { league_id?: string; team_a?: string[]; team_b?: string[] } }>(kind === "league" ? `section=record&entity=match&id=${id}` : null)
  const rows: Array<[string, ReactNode]> = match ? [
    ["Estado", statusLabel[match.status] ?? match.status],
    ["Liga", match.leagueName ?? "—"],
    ["Jornada", match.round ?? "—"],
    ["Programación", fmtWhen(match.when)],
    ["Lugar", match.location ?? "sin ubicación"],
    ["Resultado", match.sets.length ? match.sets.map((set) => `${set.a}-${set.b}`).join("  ") : "sin resultado"],
    ["Incidencia", match.incident ?? "—"],
  ] : []
  const row = record.data?.row
  return (
    <div className="space-y-3">
      <h3 className="text-lg font-black">{match ? <>{match.teamA.join(" y ") || "?"} <span className="text-neutral-500">vs</span> {match.teamB.join(" y ") || "?"}</> : "Partido"}</h3>
      {rows.length ? <dl className="divide-y divide-neutral-800 text-sm">{rows.map(([label, value]) => <div key={label} className="flex justify-between gap-3 py-1.5"><dt className="text-neutral-400">{label}</dt><dd className="text-right font-semibold">{value}</dd></div>)}</dl> : null}
      {kind === "league" && row?.league_id ? <MatchPlayersEditor key={`${(row.team_a ?? []).join()}|${(row.team_b ?? []).join()}`} matchId={id} leagueId={row.league_id} teamA={row.team_a ?? []} teamB={row.team_b ?? []} onSaved={() => { void record.reload(); onChanged() }} /> : null}
      {kind === "friendly" ? <ParticipantsEditor matchId={id} onSaved={onChanged} /> : null}
      <RecordEditor entity={kind === "league" ? "match" : "friendly"} id={id} title="Programación, lugar y datos del partido" open onSaved={() => { void record.reload(); onChanged() }} />
      <div className="flex justify-end"><DeleteButton entity={kind === "league" ? "match" : "friendly"} id={id} label="Se eliminará este partido." onDeleted={onDeleted} /></div>
    </div>
  )
}

type MatchStats = {
  total: number; withResult: number; threeSets: number; avgGames: number; hours: number[]; weekdays: number[]
  scorelines: Array<{ label: string; count: number }>; setScores: Array<{ label: string; count: number }>; pairs: Array<{ label: string; count: number }>
  rivalries: Array<{ label: string; count: number }>; players: Array<{ label: string; count: number }>; places: Array<{ label: string; count: number }>; leagues: Array<{ label: string; count: number }>
}
export type MatchFilterState = { kind: "league" | "friendly"; status: string; league: string; from: string; to: string; player: string; hourFrom: string; hourTo: string; weekday: string }
export const emptyMatchFilters: MatchFilterState = { kind: "league", status: "all", league: "", from: "", to: "", player: "", hourFrom: "", hourTo: "", weekday: "" }
const WEEKDAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"]
const asEntries = (list: Array<{ label: string; count: number }>): Array<[string, number]> => list.map((item) => [item.label, item.count])
const labelClass = "block text-xs font-bold text-neutral-400"

function StatBlock({ title, children }: { title: string; children: ReactNode }) {
  return <div className={card}><p className="mb-2 text-xs font-black uppercase tracking-wider text-neutral-500">{title}</p>{children}</div>
}

function MatchStatsView({ stats }: { stats: MatchStats }) {
  const none = <p className="text-sm text-neutral-500">Sin datos.</p>
  const hourEntries = stats.hours.map((count, hour): [string, number] => [`${hour}h`, count]).filter(([, count]) => count > 0)
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[["Partidos", stats.total], ["Con resultado", stats.withResult], ["En 3 sets", stats.threeSets], ["Juegos por partido", stats.avgGames]].map(([label, value]) => <div key={String(label)} className="rounded-lg bg-neutral-950 p-3"><p className="text-xs text-neutral-400">{label}</p><p className="text-xl font-black">{value}</p></div>)}
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <StatBlock title="Horarios más habituales (hora de inicio)">{hourEntries.length ? <Bars entries={hourEntries} /> : none}</StatBlock>
        <StatBlock title="Días de la semana"><Bars entries={stats.weekdays.map((count, day): [string, number] => [WEEKDAYS[day], count])} /></StatBlock>
        <StatBlock title="Resultados más habituales (en sets)">{stats.scorelines.length ? <Bars entries={asEntries(stats.scorelines)} /> : none}</StatBlock>
        <StatBlock title="Marcadores de set más habituales">{stats.setScores.length ? <Bars entries={asEntries(stats.setScores)} /> : none}</StatBlock>
        <StatBlock title="Parejas que más juegan">{stats.pairs.length ? <Bars entries={asEntries(stats.pairs)} /> : none}</StatBlock>
        <StatBlock title="Rivalidades más comunes">{stats.rivalries.length ? <Bars entries={asEntries(stats.rivalries)} /> : none}</StatBlock>
        <StatBlock title="Jugadores con más partidos">{stats.players.length ? <Bars entries={asEntries(stats.players)} /> : none}</StatBlock>
        <StatBlock title="Lugares más habituales">{stats.places.length ? <Bars entries={asEntries(stats.places)} /> : none}</StatBlock>
        {stats.leagues.length ? <StatBlock title="Partidos por liga"><Bars entries={asEntries(stats.leagues)} /></StatBlock> : null}
      </div>
    </div>
  )
}

export function MatchesPanel({ initial = emptyMatchFilters }: { initial?: MatchFilterState }) {
  const [filters, setFilters] = useState<MatchFilterState>(initial)
  const [view, setView] = useState<"list" | "stats">("list")
  const { selected, open, close } = useDetailSelection<string>()
  const leagues = useConsoleData<{ items: LeagueRow[] }>("section=leagues")
  const query = new URLSearchParams({ section: "matches", kind: filters.kind, status: filters.status, league: filters.league, from: filters.from, to: filters.to, player: filters.player, hourFrom: filters.hourFrom, hourTo: filters.hourTo, weekday: filters.weekday })
  const { data, error, loading, reload } = useConsoleData<{ items: MatchRow[]; total: number; stats: MatchStats }>(query.toString())
  const set = (patch: Partial<MatchFilterState>) => { setFilters((current) => ({ ...current, ...patch })) }
  const chip = (active: boolean) => `rounded-full px-3 py-1 text-xs font-bold ${active ? "bg-neutral-100 text-neutral-950" : "bg-neutral-900 text-neutral-300"}`
  const hours = Array.from({ length: 24 }, (_, hour) => hour)
  const activeCount = [filters.status !== "all", filters.league, filters.from, filters.to, filters.player, filters.hourFrom, filters.hourTo, filters.weekday].filter(Boolean).length
  const current = data?.items.find((item) => item.id === selected) ?? null
  return (
    <div className={splitClass(Boolean(selected) && view === "list")}>
      <div className="flex min-h-0 min-w-0 flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(["league", "friendly"] as const).map((value) => <button key={value} className={chip(filters.kind === value)} onClick={() => set({ ...emptyMatchFilters, kind: value })}>{value === "league" ? "Liga" : "Amistosos"}</button>)}
          <FilterMenu active={activeCount} onClear={() => set({ ...emptyMatchFilters, kind: filters.kind })}>
            <label className={`${labelClass} col-span-2`}>Estado<select className={inputClass} value={filters.status} onChange={(event) => set({ status: event.target.value })}>{MATCH_STATUSES[filters.kind].map((value) => <option key={value} value={value}>{statusLabel[value]}</option>)}</select></label>
            {filters.kind === "league" ? <label className={`${labelClass} col-span-2`}>Liga<select className={inputClass} value={filters.league} onChange={(event) => set({ league: event.target.value })}><option value="">Todas</option>{(leagues.data?.items ?? []).map((league) => <option key={league.id} value={league.id}>{league.name}</option>)}</select></label> : null}
            <label className={`${labelClass} col-span-2`}>Jugador<input className={inputClass} placeholder="Nombre" value={filters.player} onChange={(event) => set({ player: event.target.value })} /></label>
            <label className={labelClass}>Desde<input type="date" className={inputClass} value={filters.from} onChange={(event) => set({ from: event.target.value })} /></label>
            <label className={labelClass}>Hasta<input type="date" className={inputClass} value={filters.to} onChange={(event) => set({ to: event.target.value })} /></label>
            <label className={labelClass}>Hora desde<select className={inputClass} value={filters.hourFrom} onChange={(event) => set({ hourFrom: event.target.value })}><option value="">—</option>{hours.map((hour) => <option key={hour} value={hour}>{hour}:00</option>)}</select></label>
            <label className={labelClass}>Hora hasta<select className={inputClass} value={filters.hourTo} onChange={(event) => set({ hourTo: event.target.value })}><option value="">—</option>{hours.map((hour) => <option key={hour} value={hour}>{hour}:59</option>)}</select></label>
            <label className={`${labelClass} col-span-2`}>Día<select className={inputClass} value={filters.weekday} onChange={(event) => set({ weekday: event.target.value })}><option value="">Todos</option>{WEEKDAYS.map((name, day) => <option key={name} value={day}>{name}</option>)}</select></label>
          </FilterMenu>
          {([["list", "Lista"], ["stats", "Estadísticas"]] as const).map(([value, label]) => <button key={value} className={chip(view === value)} onClick={() => setView(value)}>{label}</button>)}
          <span className="text-xs text-neutral-400">{data ? `${data.total} partidos${data.total > data.items.length && view === "list" ? ` (se muestran ${data.items.length})` : ""}` : ""}</span>
        </div>
        <Status loading={loading} error={error} />
        {view === "stats" ? (data ? <div className="min-h-0 overflow-y-auto"><MatchStatsView stats={data.stats} /></div> : null) : (
          <div className={listBox}>
            {(data?.items ?? []).map((match) => (
              <button key={match.id} onClick={() => open(match.id)} className={`block w-full px-3 py-2.5 text-left hover:bg-neutral-900 ${selected === match.id ? "bg-neutral-900" : ""}`}>
                <span className="block truncate text-sm font-bold">{match.teamA.join(" y ") || "?"} vs {match.teamB.join(" y ") || "?"}</span>
                <span className="block truncate text-xs text-neutral-400">{match.leagueName ? `${match.leagueName} · J${match.round ?? "?"} · ` : ""}{fmtWhen(match.when)} · {statusLabel[match.status] ?? match.status}</span>
              </button>
            ))}
            {data && !data.items.length ? <p className="p-4 text-sm text-neutral-500">No hay partidos con estos filtros.</p> : null}
          </div>
        )}
      </div>
      {selected && view === "list" ? <DetailPane onClose={close}><MatchDetailView key={selected} id={selected} kind={filters.kind} match={current} onChanged={() => void reload()} onDeleted={() => { close(); void reload() }} /></DetailPane> : null}
    </div>
  )
}
