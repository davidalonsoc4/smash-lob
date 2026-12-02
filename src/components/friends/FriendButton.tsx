"use client"

import { useState } from "react"
import { useI18n } from "@/i18n/I18nProvider"
import type { Relation } from "@/lib/accountPrivacy"
import { showActionFeedback } from "@/lib/actionFeedback"
import { answerFriend, removeFriend, requestFriend } from "@/lib/friendsClient"

const button = "flex items-center justify-center rounded-2xl px-4 py-2 text-center text-sm font-black disabled:opacity-60"

// Friendship state with another person, and the one action that makes sense from it.
export function FriendButton({ userId, relation: initial, canRequest }: { userId: string; relation: Relation; canRequest: boolean }) {
  const { tx } = useI18n()
  const [relation, setRelation] = useState<Relation>(initial)
  const [busy, setBusy] = useState(false)

  async function run(action: () => ReturnType<typeof requestFriend>, fallback: Relation) {
    if (busy) return
    setBusy(true)
    const { ok, result } = await action()
    setBusy(false)
    if (ok) setRelation(result?.relation ?? fallback)
    else showActionFeedback({ message: result?.error === "requests_closed" ? tx("Esta persona no recibe solicitudes de amistad.") : tx("No se ha podido completar. Inténtalo de nuevo."), tone: "error" })
  }

  if (relation === "self") return null
  if (relation === "friend") {
    return (
      <div className="flex items-center gap-2">
        <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-black text-emerald-900" data-friend-state="friend">{tx("Amigos")}</span>
        <button type="button" disabled={busy} onClick={() => void run(() => removeFriend(userId), "none")} className={`${button} bg-stone-200 text-neutral-900`}>{tx("Quitar amistad")}</button>
      </div>
    )
  }
  if (relation === "pending_out") {
    return (
      <div className="flex items-center gap-2">
        <span className="rounded-full bg-stone-200 px-3 py-1 text-xs font-black text-neutral-700" data-friend-state="pending">{tx("Solicitud enviada")}</span>
        <button type="button" disabled={busy} onClick={() => void run(() => removeFriend(userId), "none")} className={`${button} bg-stone-200 text-neutral-900`}>{tx("Cancelar")}</button>
      </div>
    )
  }
  if (relation === "pending_in") {
    return (
      <div className="flex items-center gap-2">
        <button type="button" disabled={busy} onClick={() => void run(() => answerFriend(userId, "accept"), "friend")} className={`${button} bg-neutral-950 text-white`}>{tx("Aceptar solicitud")}</button>
        <button type="button" disabled={busy} onClick={() => void run(() => answerFriend(userId, "decline"), "none")} className={`${button} bg-stone-200 text-neutral-900`}>{tx("Rechazar")}</button>
      </div>
    )
  }
  if (!canRequest) return null
  return <button type="button" disabled={busy} onClick={() => void run(() => requestFriend(userId), "pending_out")} className={`${button} bg-neutral-950 text-white`}>{tx("Añadir amigo")}</button>
}
