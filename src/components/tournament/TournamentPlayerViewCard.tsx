"use client"

import { FeedbackToast } from "@/components/ui/FeedbackToast"
import { useState } from "react"
import { AppCard } from "@/components/ui/AppCard"
import { useI18n } from "@/i18n/I18nProvider"
import { showActionFeedback } from "@/lib/actionFeedback"
import { requestTournamentListRefresh } from "@/lib/appRefreshEvents"

/** Whether the linked participants can follow this tournament. Creator and admins decide. */
export function TournamentPlayerViewCard({ tournamentId, initial }: { tournamentId: string; initial: boolean }) {
  const { tx } = useI18n()
  const [open, setOpen] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  async function toggle() {
    if (busy) return
    const next = !open
    setBusy(true)
    setFailed(false)
    try {
      const response = await fetch(`/api/tournaments/${encodeURIComponent(tournamentId)}/visibility`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ playersCanView: next }) })
      if (!response.ok) throw new Error("tournament_player_view_failed")
      setOpen(next)
      requestTournamentListRefresh()
      showActionFeedback({ tone: "success", message: next ? "Los jugadores ya pueden ver el torneo." : "Los jugadores ya no ven el torneo." })
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AppCard accentStrip>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p id="tournament-player-view" className="type-panel-title font-black">{tx("Los jugadores pueden verlo")}</p>
          <p id="tournament-player-view-help" className="mt-1 text-xs font-semibold leading-5 text-neutral-500">{tx("Los participantes con cuenta vinculada ven su partido y la clasificación, sin poder cambiar nada.")}</p>
        </div>
        <button type="button" role="switch" aria-checked={open} aria-labelledby="tournament-player-view" aria-describedby="tournament-player-view-help" disabled={busy} onClick={() => void toggle()} className={`relative h-7 w-12 shrink-0 rounded-full transition disabled:opacity-50 ${open ? "bg-neutral-950" : "bg-neutral-300"}`}>
          <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow-sm transition ${open ? "left-6" : "left-1"}`} />
        </button>
      </div>
      <p className="mt-2 text-xs font-bold">{tx(open ? "Encendido: sus jugadores ya lo tienen en Mis torneos." : "Apagado: solo lo ven quien lo ha creado y sus admins.")}</p>
      <FeedbackToast when={failed} message={tx("No se ha podido cambiar quién ve el torneo.")} />
    </AppCard>
  )
}
