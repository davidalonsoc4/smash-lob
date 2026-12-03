"use client"

import { FeedbackToast } from "@/components/ui/FeedbackToast"
import { useCallback, useEffect, useState } from "react"
import { PlayerAvatar } from "@/components/player/PlayerAvatar"
import { AppCard } from "@/components/ui/AppCard"
import { BackButton } from "@/components/ui/BackButton"
import { useI18n } from "@/i18n/I18nProvider"
import { showActionFeedback } from "@/lib/actionFeedback"
import { requestTournamentListRefresh } from "@/lib/appRefreshEvents"
import type { TournamentMember } from "@/lib/tournamentPermissions"

const roleLabels = { creator: "Creador", admin: "Admin", player: "Jugador" } as const
const roleClasses = { creator: "bg-neutral-950 text-white", admin: "bg-neutral-800 text-white", player: "bg-neutral-100 text-neutral-800" } as const

function MemberCard({ member, busy, onChange }: { member: TournamentMember; busy: boolean; onChange: (member: TournamentMember) => void }) {
  const { tx } = useI18n()
  const account = [member.accountName, member.accountEmail].filter(Boolean).join(" · ")
  const note = member.role === "creator" ? "El creador siempre puede gestionar el torneo."
    : member.inherited ? "Es admin de la liga de origen. Se cambia desde la liga."
      : member.isSelf ? "No puedes cambiar tus propios permisos." : null
  return (
    <li className="rounded-2xl border border-neutral-200 bg-neutral-50 p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <PlayerAvatar player={{ displayName: member.name, avatarUrl: member.avatarUrl }} size="md" />
          <div className="min-w-0">
            <p className="break-words text-base font-black">{member.name}</p>
            <p className={`mt-1 text-xs font-semibold text-neutral-500 ${member.role ? "break-all" : ""}`}>{member.role ? account : tx("Este jugador todavía no tiene cuenta vinculada.")}</p>
          </div>
        </div>
        <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-black ${member.role ? roleClasses[member.role] : "bg-orange-100 text-orange-900"}`}>{tx(member.role ? roleLabels[member.role] : "Sin vincular")}</span>
      </div>
      {member.role && note ? <p className="mt-3 rounded-2xl bg-white p-3 text-xs font-semibold text-neutral-500">{tx(note)}</p>
        : member.role && member.playerId ? <button type="button" disabled={busy} onClick={() => onChange(member)} className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-2xl bg-neutral-950 px-3 text-center text-sm font-black text-white disabled:bg-neutral-300">{busy ? tx("Guardando...") : tx(member.role === "admin" ? "Quitar admin" : "Convertir en admin")}</button> : null}
    </li>
  )
}

export function TournamentPeoplePanel({ tournamentId }: { tournamentId: string }) {
  const { tx } = useI18n()
  const [items, setItems] = useState<TournamentMember[] | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [search, setSearch] = useState("")
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState("")
  const url = `/api/tournaments/${encodeURIComponent(tournamentId)}/members`

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await fetch(url, { cache: "no-store", signal })
      if (!response.ok) throw new Error("tournament_members_failed")
      const payload = await response.json() as { items: TournamentMember[] }
      setItems(payload.items)
      setLoadFailed(false)
    } catch {
      if (!signal?.aborted) setLoadFailed(true)
    }
  }, [url])

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => void load(controller.signal), 0)
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [load])

  async function changeRole(member: TournamentMember) {
    if (!member.playerId || busyId) return
    const role = member.role === "admin" ? "player" : "admin"
    setBusyId(member.playerId)
    setError("")
    try {
      const response = await fetch(`${url}/${encodeURIComponent(member.playerId)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role }) })
      if (!response.ok) throw new Error("tournament_member_update_failed")
      await load()
      requestTournamentListRefresh()
      showActionFeedback({ tone: "success", message: role === "admin" ? "Usuario convertido en admin." : "Permiso de admin retirado." })
    } catch {
      setError("No se ha podido cambiar el rol del usuario.")
    } finally {
      setBusyId(null)
    }
  }

  const query = search.trim().toLocaleLowerCase()
  const visible = items?.filter((member) => `${member.name} ${member.accountName ?? ""}`.toLocaleLowerCase().includes(query)) ?? []
  return (
    <div className="compact-page space-y-4">
      <header className="app-page-header">
        <BackButton fallbackHref={`/tournaments/${encodeURIComponent(tournamentId)}/settings`} label={tx("Volver")} />
        <h1 className="type-page-title mt-0.5 text-xl font-black tracking-tight">{tx("Personas y accesos")}</h1>
      </header>
      <AppCard>
        <p className="text-sm font-semibold leading-5 text-neutral-500">{tx("El creador y los admins gestionan este torneo. El resto de participantes solo lo ve si lo permites en los ajustes. Para que un participante lo vea o sea admin, primero tiene que vincular su cuenta con la invitación del torneo.")}</p>
        {!items ? <p role={loadFailed ? "alert" : "status"} className="mt-3 text-sm font-bold">{tx(loadFailed ? "No se han podido cargar las personas del torneo." : "Cargando usuarios...")}</p> : <>
          <label className="mt-3 block text-sm font-semibold">{tx("Buscar")}<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} className="mt-1 min-h-10 w-full rounded-xl border border-neutral-200 bg-white px-3 text-sm" /></label>
          <FeedbackToast when={error} message={error ? tx(error) : ""} />
          <ul className="mt-4 space-y-3">{visible.map((member) => <MemberCard key={member.playerId ?? "organiser"} member={member} busy={busyId !== null && busyId === member.playerId} onChange={(target) => void changeRole(target)} />)}</ul>
        </>}
      </AppCard>
    </div>
  )
}
