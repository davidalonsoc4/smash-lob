"use client"

import { useParams, useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { AppCard } from "@/components/ui/AppCard"
import { useI18n } from "@/i18n/I18nProvider"
import { showActionFeedback } from "@/lib/actionFeedback"
import { clearPendingAccessIntent } from "@/lib/pendingAccessIntentClient"

type InviteInfo = { matchId: string; alreadyInMatch: boolean; placeName: string; title: string | null; playedAt: string | null; locationName: string | null }

/** Opened from the link a friendly's creator shares with someone who had no account: take that place in the match. */
export default function FriendlyInvitePage() {
  const { tx } = useI18n()
  const router = useRouter()
  const params = useParams<{ token: string }>()
  const token = decodeURIComponent(params.token)
  const [info, setInfo] = useState<InviteInfo | null>(null)
  const [state, setState] = useState<"loading" | "ready" | "unavailable">("loading")
  const [joining, setJoining] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetch(`/api/personal-match-invites/${encodeURIComponent(token)}`, { cache: "no-store" })
      .then(async (response) => (response.ok ? ((await response.json()) as InviteInfo) : null))
      .then((payload) => {
        if (cancelled) return
        if (!payload) { setState("unavailable"); return }
        if (payload.alreadyInMatch) { void clearPendingAccessIntent(); router.replace(`/personal-matches/${payload.matchId}`); return }
        setInfo(payload)
        setState("ready")
      })
      .catch(() => { if (!cancelled) setState("unavailable") })
    return () => { cancelled = true }
  }, [token, router])

  async function join() {
    setJoining(true)
    try {
      const response = await fetch(`/api/personal-match-invites/${encodeURIComponent(token)}/claim`, { method: "POST", cache: "no-store" })
      const payload = (await response.json().catch(() => null)) as { matchId?: string } | null
      if (response.ok || (response.status === 409 && payload?.matchId)) {
        void clearPendingAccessIntent()
        router.replace(`/personal-matches/${payload?.matchId ?? info?.matchId}`)
        return
      }
      showActionFeedback({ tone: "error", message: tx("No se ha podido ocupar la plaza. Puede que la invitación ya no esté disponible.") })
    } catch {
      showActionFeedback({ tone: "error", message: tx("No se ha podido ocupar la plaza. Inténtalo de nuevo.") })
    }
    setJoining(false)
  }

  const when = info?.playedAt ? new Date(info.playedAt).toLocaleString("es-ES", { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }) : null

  return (
    <div className="mx-auto max-w-md space-y-3 p-4">
      {state === "loading" ? <AppCard><p role="status" className="text-sm font-semibold text-neutral-500">{tx("Cargando invitación…")}</p></AppCard> : null}
      {state === "unavailable" ? (
        <AppCard>
          <p className="text-base font-black text-neutral-950">{tx("Esta invitación ya no está disponible")}</p>
          <p className="mt-1 text-sm font-semibold text-neutral-600">{tx("Puede que ya se haya usado o que quien te invitó la haya cambiado. Pídele un enlace nuevo.")}</p>
        </AppCard>
      ) : null}
      {state === "ready" && info ? (
        <AppCard>
          <p className="type-caption font-black uppercase tracking-[0.14em] text-neutral-500">{tx("Te han invitado a un amistoso")}</p>
          {info.title ? <p className="mt-1 text-xl font-black text-neutral-950">{info.title}</p> : null}
          {when || info.locationName ? <p className="mt-1 text-sm font-semibold text-neutral-600">{[when, info.locationName].filter(Boolean).join(" · ")}</p> : null}
          <p className="mt-3 text-sm font-semibold text-neutral-700">{tx("Entrarás en el lugar de")} <span className="font-black text-neutral-950">{info.placeName}</span>. {tx("Los pagos y las parejas del partido se quedan como estaban.")}</p>
          <button type="button" data-invite-join disabled={joining} onClick={() => void join()} className="app-action-button app-action-primary mt-4 flex min-h-12 w-full items-center justify-center rounded-xl border-transparent bg-neutral-950 px-3 text-center text-base font-black text-white disabled:opacity-60">{joining ? tx("Entrando…") : tx("Soy yo, unirme al partido")}</button>
        </AppCard>
      ) : null}
    </div>
  )
}
