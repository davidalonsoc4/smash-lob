import { useState, type ReactNode } from "react"
import { Status, buttonClass, consolePost, dangerClass, inputClass, useConsoleData } from "@/components/console/ConsoleBase"

type Column = { name: string; type: string; pk: boolean; required: boolean; references: string | null; locked: boolean }
type RecordData = { row: Record<string, unknown>; columns: Column[] }

const PRIORITY = ["name", "display_name", "status", "scheduled_at", "played_at", "date_label", "location", "location_name", "role", "experience_mode", "modality", "join_mode"]
const isTime = (type: string) => /^timestamp/.test(type)
const isNumber = (type: string) => /^(integer|smallint|bigint|numeric|double precision|real)$/.test(type)
const isStructured = (type: string) => type === "json" || type === "jsonb" || type.endsWith("[]")

const pad = (value: number) => String(value).padStart(2, "0")
function toLocalInput(value: unknown) {
  if (typeof value !== "string") return ""
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? "" : `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function toInput(value: unknown, type: string): string | boolean {
  if (type === "boolean") return Boolean(value)
  if (value === null || value === undefined) return ""
  if (isTime(type)) return toLocalInput(value)
  if (isStructured(type)) return JSON.stringify(value)
  return String(value)
}

function toPatchValue(value: string | boolean, type: string): unknown {
  if (typeof value === "boolean") return value
  if (value === "") return null
  if (isTime(type)) return new Date(value).toISOString()
  if (isNumber(type)) return Number(value)
  return value
}

export function DeleteButton({ entity, id, label, onDeleted }: { entity: string; id: string; label: string; onDeleted: () => void }) {
  const [busy, setBusy] = useState(false)
  const run = async () => {
    if (window.prompt(`${label}\n\nEsta acción no se puede deshacer. Escribe ELIMINAR para confirmar.`) !== "ELIMINAR") return
    setBusy(true)
    try { await consolePost({ action: "delete_record", entity, id, confirm: true }); onDeleted() } catch (failure) { window.alert(`No se pudo eliminar: ${failure instanceof Error ? failure.message : "error"}`) } finally { setBusy(false) }
  }
  return <button type="button" className={dangerClass} disabled={busy} onClick={() => void run()}>Eliminar</button>
}

/** Every column of a record as a compact form; only what changes is sent. */
export function RecordEditor({ entity, id, title = "Configuración completa", open = false, onSaved }: { entity: string; id: string; title?: string; open?: boolean; onSaved?: () => void }) {
  const { data, error, loading, reload } = useConsoleData<RecordData>(`section=record&entity=${entity}&id=${id}`)
  const [edits, setEdits] = useState<Record<string, string | boolean>>({})
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  if (!data) return <Status loading={loading} error={error} />
  const columns = [...data.columns].sort((a, b) => {
    const rank = (column: Column) => (column.locked ? 2 : PRIORITY.includes(column.name) ? 0 : 1)
    return rank(a) - rank(b) || (PRIORITY.indexOf(a.name) === -1 ? 99 : PRIORITY.indexOf(a.name)) - (PRIORITY.indexOf(b.name) === -1 ? 99 : PRIORITY.indexOf(b.name))
  })
  const original = (column: Column) => toInput(data.row[column.name], column.type)
  const value = (column: Column) => (Object.hasOwn(edits, column.name) ? edits[column.name] : original(column))
  const changed = columns.filter((column) => Object.hasOwn(edits, column.name) && edits[column.name] !== original(column))
  const save = async () => {
    setBusy(true); setMessage(null)
    try {
      const patch: Record<string, unknown> = {}
      for (const column of changed) patch[column.name] = toPatchValue(edits[column.name], column.type)
      await consolePost({ action: "update_record", entity, id, patch })
      setEdits({}); await reload(); onSaved?.(); setMessage("Guardado")
    } catch (failure) { setMessage(`No se pudo guardar: ${failure instanceof Error ? failure.message : "error"}`) } finally { setBusy(false) }
  }
  const field = (column: Column): ReactNode => {
    const current = value(column)
    const common = { disabled: column.locked || column.pk, className: `${inputClass} !py-1 text-xs ${column.locked ? "opacity-50" : ""}` }
    if (column.type === "boolean") return <input type="checkbox" className="h-5 w-5" disabled={common.disabled} checked={Boolean(current)} onChange={(event) => setEdits({ ...edits, [column.name]: event.target.checked })} />
    if (isStructured(column.type) || String(current).length > 70) return <textarea {...common} rows={2} className={`${common.className} font-mono`} value={String(current)} onChange={(event) => setEdits({ ...edits, [column.name]: event.target.value })} />
    return <input {...common} type={isTime(column.type) ? "datetime-local" : isNumber(column.type) ? "number" : "text"} value={String(current)} onChange={(event) => setEdits({ ...edits, [column.name]: event.target.value })} />
  }
  return (
    <details open={open} className="rounded-lg border border-neutral-800 bg-neutral-950/40">
      <summary className="cursor-pointer px-3 py-2 text-xs font-black uppercase tracking-wider text-neutral-300">{title} <span className="font-normal normal-case text-neutral-500">({columns.length} campos)</span></summary>
      <div className="space-y-2 border-t border-neutral-800 p-3">
        {columns.map((column) => (
          <label key={column.name} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)] items-center gap-2 text-xs">
            <span className="min-w-0"><span className="block truncate font-bold text-neutral-300">{column.name}</span><span className="block truncate type-caption text-neutral-500">{column.type}{column.references ? ` → ${column.references}` : ""}{column.required ? " *" : ""}</span></span>
            <span className="min-w-0">{field(column)}</span>
          </label>
        ))}
        <div className="sticky bottom-0 flex items-center gap-2 bg-neutral-950 py-2">
          <button type="button" className={`${buttonClass} !bg-neutral-100 !text-neutral-950`} disabled={busy || !changed.length} onClick={() => void save()}>Guardar{changed.length ? ` (${changed.length})` : ""}</button>
          {changed.length ? <button type="button" className={buttonClass} onClick={() => setEdits({})}>Descartar</button> : null}
          {message ? <span className="text-xs text-neutral-400">{message}</span> : null}
        </div>
      </div>
    </details>
  )
}

type Player = { id: string; display_name: string | null }

/** Changes the four players of a league match from the league's own player list. */
export function MatchPlayersEditor({ matchId, leagueId, teamA, teamB, onSaved }: { matchId: string; leagueId: string; teamA: string[]; teamB: string[]; onSaved: () => void }) {
  const { data } = useConsoleData<{ items: Player[] }>(`section=leagueplayers&id=${leagueId}`)
  const [slots, setSlots] = useState<string[]>([teamA[0] ?? "", teamA[1] ?? "", teamB[0] ?? "", teamB[1] ?? ""])
  const [busy, setBusy] = useState(false)
  const labels = ["Pareja A · jugador 1", "Pareja A · jugador 2", "Pareja B · jugador 1", "Pareja B · jugador 2"]
  const save = async () => {
    setBusy(true)
    try { await consolePost({ action: "set_match_players", id: matchId, teamA: slots.slice(0, 2).filter(Boolean), teamB: slots.slice(2).filter(Boolean) }); onSaved() } catch (failure) { window.alert(`No se pudo: ${failure instanceof Error ? failure.message : "error"}`) } finally { setBusy(false) }
  }
  return (
    <div className="space-y-2 rounded-lg border border-neutral-800 bg-neutral-950/40 p-3">
      <p className="text-xs font-black uppercase tracking-wider text-neutral-300">Jugadores</p>
      {labels.map((label, index) => (
        <label key={label} className="grid grid-cols-[minmax(0,8rem)_minmax(0,1fr)] items-center gap-2 text-xs"><span className="font-bold text-neutral-400">{label}</span>
          <select className={`${inputClass} !py-1 text-xs`} value={slots[index]} onChange={(event) => setSlots(slots.map((slot, i) => (i === index ? event.target.value : slot)))}>
            <option value="">—</option>{(data?.items ?? []).map((player) => <option key={player.id} value={player.id}>{player.display_name ?? "Jugador"}</option>)}
          </select>
        </label>
      ))}
      <button type="button" className={buttonClass} disabled={busy} onClick={() => void save()}>Guardar jugadores</button>
    </div>
  )
}

type Participant = { id: string; team: number; slot: number; display_name: string; user_id: string | null; app_users: { email: string } | null }

function ParticipantRow({ participant, onSaved }: { participant: Participant; onSaved: () => void }) {
  const [name, setName] = useState(participant.display_name)
  const [email, setEmail] = useState(participant.app_users?.email ?? "")
  const [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true)
    try {
      if (name !== participant.display_name) await consolePost({ action: "update_record", entity: "participant", id: participant.id, patch: { display_name: name } })
      if (email !== (participant.app_users?.email ?? "")) await consolePost({ action: "link_participant", id: participant.id, email: email.trim() || null })
      onSaved()
    } catch (failure) { window.alert(`No se pudo: ${failure instanceof Error ? failure.message : "error"}`) } finally { setBusy(false) }
  }
  return (
    <div className="space-y-1 rounded-lg bg-neutral-950 p-2">
      <p className="text-xs font-bold text-neutral-400">Pareja {participant.team === 1 ? "A" : "B"} · jugador {participant.slot}</p>
      <input className={`${inputClass} !py-1 text-xs`} value={name} onChange={(event) => setName(event.target.value)} placeholder="Nombre" />
      <input className={`${inputClass} !py-1 text-xs`} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Correo de la cuenta vinculada (vacío = externo)" />
      <button type="button" className={buttonClass} disabled={busy} onClick={() => void save()}>Guardar jugador</button>
    </div>
  )
}

/** Friendly players: external name or linked account, changeable one by one. */
export function ParticipantsEditor({ matchId, onSaved }: { matchId: string; onSaved: () => void }) {
  const { data, error, loading, reload } = useConsoleData<{ items: Participant[] }>(`section=participants&id=${matchId}`)
  if (!data) return <Status loading={loading} error={error} />
  return (
    <div className="space-y-2 rounded-lg border border-neutral-800 bg-neutral-950/40 p-3">
      <p className="text-xs font-black uppercase tracking-wider text-neutral-300">Jugadores del amistoso</p>
      {data.items.map((participant) => <ParticipantRow key={`${participant.id}:${participant.display_name}:${participant.user_id}`} participant={participant} onSaved={() => { void reload(); onSaved() }} />)}
    </div>
  )
}
