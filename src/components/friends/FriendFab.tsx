"use client"

import { useState, type ReactNode } from "react"
import { FriendIcon } from "@/components/friends/FriendButton"
import { FavoriteStar } from "@/components/friends/FriendBadges"
import { DialogCloseButton, FloatingDialog } from "@/components/ui/FloatingDialog"
import { useTheme } from "@/context/ThemeProvider"
import { useI18n } from "@/i18n/I18nProvider"
import type { Relation } from "@/lib/accountPrivacy"
import { showActionFeedback } from "@/lib/actionFeedback"
import { useResource } from "@/lib/clientResource"
import { getFloatingIconStroke } from "@/lib/visualStyle"
import { answerFriend, removeFriend, requestFriend, type FriendsOverview } from "@/lib/friendsClient"

const round = "app-floating-primary-control app-floating-outline flex h-11 w-11 items-center justify-center rounded-full bg-neutral-950 text-center text-white transition active:scale-95 disabled:opacity-60"
const row = "flex w-full items-center justify-center gap-2 rounded-2xl bg-neutral-100 px-4 py-3 text-center text-sm font-black text-neutral-900 disabled:opacity-60"

function Fab({ relation: initial, userId, canRequest, favorite: initialFavorite }: { relation: Relation; userId: string; canRequest: boolean; favorite: boolean }) {
  const { tx } = useI18n()
  const { visualStyle, competitionAccent } = useTheme()
  const iconColor = { color: getFloatingIconStroke(visualStyle, competitionAccent) }
  const [relation, setRelation] = useState<Relation>(initial)
  const [favorite, setFavorite] = useState(initialFavorite)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)

  async function run(action: () => ReturnType<typeof requestFriend>, fallback: Relation, done?: string) {
    if (busy) return
    setBusy(true)
    const { ok, result } = await action()
    setBusy(false)
    if (ok) {
      setRelation(result?.relation ?? fallback)
      if (done) showActionFeedback({ message: done, tone: "success" })
    } else showActionFeedback({ message: result?.error === "requests_closed" ? tx("Esta persona no recibe solicitudes de amistad.") : tx("No se ha podido completar. Inténtalo de nuevo."), tone: "error" })
  }

  async function toggleFavorite() {
    if (busy) return
    setBusy(true)
    const { ok } = await answerFriend(userId, favorite ? "unfavorite" : "favorite")
    setBusy(false)
    if (ok) setFavorite(!favorite)
    else showActionFeedback({ message: tx("No se ha podido completar. Inténtalo de nuevo."), tone: "error" })
    setOpen(false)
  }

  async function remove() {
    if (!window.confirm(tx("¿Quitar a esta persona de tus amigos?"))) return
    setOpen(false)
    await run(() => removeFriend(userId), "none")
  }

  if (relation === "self") return null
  let content: ReactNode = null
  if (relation === "friend") {
    content = (
      <>
        <button type="button" onClick={() => setOpen(true)} aria-label={tx("Amigos")} title={tx("Amigos")} data-friend-fab="friend" style={iconColor} className={round}>
          <FriendIcon name="friend" compact={false} />
        </button>
        <FloatingDialog open={open} onClose={() => setOpen(false)} title={tx("Amigos")} variant="actions">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <p className="type-caption font-black uppercase tracking-[0.14em] text-neutral-500">{tx("Amigos")}</p>
              <DialogCloseButton onClick={() => setOpen(false)} />
            </div>
            <button type="button" disabled={busy} data-friend-favorite onClick={() => void toggleFavorite()} className={row}>
              <FavoriteStar filled={favorite} className={`h-5 w-5 ${favorite ? "text-amber-500" : "text-neutral-500"}`} />{favorite ? tx("Quitar de favoritos") : tx("Marcar como favorito")}
            </button>
            <button type="button" disabled={busy} data-friend-remove onClick={() => void remove()} className={`${row} text-red-700`}>{tx("Quitar de amigos")}</button>
          </div>
        </FloatingDialog>
      </>
    )
  } else if (relation === "pending_out") {
    content = (
      <button type="button" disabled={busy} data-friend-fab="pending" aria-label={tx("Solicitud enviada")} title={tx("Solicitud enviada")} onClick={() => { if (window.confirm(tx("¿Cancelar la solicitud de amistad?"))) void run(() => removeFriend(userId), "none") }} style={iconColor} className={round}>
        <FriendIcon name="pending" compact={false} />
      </button>
    )
  } else if (relation === "pending_in") {
    content = (
      <div className="flex flex-col items-center gap-2" data-friend-fab="incoming">
        <button type="button" disabled={busy} aria-label={tx("Rechazar")} title={tx("Rechazar")} onClick={() => void run(() => answerFriend(userId, "decline"), "none")} style={iconColor} className={round.replace("h-11 w-11", "h-9 w-9")}><FriendIcon name="decline" compact={false} /></button>
        <button type="button" disabled={busy} aria-label={tx("Aceptar solicitud")} title={tx("Aceptar solicitud")} onClick={() => void run(() => answerFriend(userId, "accept"), "friend")} style={iconColor} className={round}><FriendIcon name="friend" compact={false} /></button>
      </div>
    )
  } else if (canRequest) {
    content = (
      <button type="button" disabled={busy} data-friend-fab="add" aria-label={tx("Añadir amigo")} title={tx("Añadir amigo")} onClick={() => void run(() => requestFriend(userId), "pending_out", tx("Solicitud enviada"))} style={iconColor} className={round}>
        <FriendIcon name="add" compact={false} />
      </button>
    )
  }
  if (!content) return null
  return <div className="fixed z-40" style={{ right: "max(14px, calc((100vw - var(--app-shell-width, 448px)) / 2 + 14px))", bottom: "calc(84px + env(safe-area-inset-bottom, 0px))" }}>{content}</div>
}

// Floating friendship action of another person's global profile: add, pending, answer, or (friends) favourite / remove.
export function FriendFab({ userId, relation, canRequest }: { userId: string; relation: Relation; canRequest: boolean }) {
  const overview = useResource<FriendsOverview>("/api/friends")
  if (overview === undefined) return null
  const favorite = overview?.friends.find((person) => person.userId === userId)?.favorite === true
  return <Fab key={`${userId}:${relation}:${favorite}`} userId={userId} relation={relation} canRequest={canRequest} favorite={favorite} />
}
