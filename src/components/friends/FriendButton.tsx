"use client"

import { useState } from "react"
import { useI18n } from "@/i18n/I18nProvider"
import type { Relation } from "@/lib/accountPrivacy"
import { showActionFeedback } from "@/lib/actionFeedback"
import { useResource } from "@/lib/clientResource"
import { answerFriend, removeFriend, requestFriend, type FriendsOverview } from "@/lib/friendsClient"

type IconName = "add" | "pending" | "friend" | "decline"

export function FriendIcon({ name, compact, className }: { name: IconName; compact: boolean; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className={`${className ?? (compact ? "h-4 w-4" : "h-5 w-5")} shrink-0`}>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3 20c.7-3.6 3-5.4 6-5.4s5.3 1.8 6 5.4" />
      {name === "add" ? <path d="M18 8v6M15 11h6" /> : null}
      {name === "friend" ? <path d="m15.5 11.5 2 2 3.5-4" /> : null}
      {name === "pending" ? <><circle cx="18" cy="11" r="3.5" /><path d="M18 9.5V11l1 .8" /></> : null}
      {name === "decline" ? <path d="m16 9 4 4m0-4-4 4" /> : null}
    </svg>
  )
}

const base = "flex items-center justify-center gap-1.5 rounded-2xl text-center text-xs font-black disabled:opacity-60"

function Button({ icon, label, labeled, compact, tone, busy, onClick }: { icon: IconName; label: string; labeled: boolean; compact: boolean; tone: "dark" | "light" | "good"; busy: boolean; onClick: () => void }) {
  const colors = tone === "dark" ? "bg-neutral-950 text-white" : tone === "good" ? "bg-neutral-100 text-emerald-700" : "bg-neutral-100 text-neutral-700"
  return (
    <button type="button" disabled={busy} onClick={onClick} aria-label={label} title={label} className={`${base} ${colors} ${compact ? "h-7" : "h-9"} ${labeled ? "px-3" : compact ? "w-8" : "w-9"}`}>
      <FriendIcon name={icon} compact={compact} />{labeled ? <span>{label}</span> : null}
    </button>
  )
}

function FriendButtonFor({ userId, relation: initial, canRequest, labeled, compact }: { userId: string; relation: Relation; canRequest: boolean; labeled: boolean; compact: boolean }) {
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
    return <span data-friend-state="friend"><Button icon="friend" tone="good" labeled={labeled} compact={compact} busy={busy} label={tx("Amigos")} onClick={() => { if (window.confirm(tx("¿Quitar a esta persona de tus amigos?"))) void run(() => removeFriend(userId), "none") }} /></span>
  }
  if (relation === "pending_out") {
    return <span data-friend-state="pending"><Button icon="pending" tone="light" labeled={labeled} compact={compact} busy={busy} label={tx("Solicitud enviada")} onClick={() => { if (window.confirm(tx("¿Cancelar la solicitud de amistad?"))) void run(() => removeFriend(userId), "none") }} /></span>
  }
  if (relation === "pending_in") {
    return (
      <span className="flex items-center gap-1.5" data-friend-state="incoming">
        <Button icon="friend" tone="dark" labeled={labeled} compact={compact} busy={busy} label={tx("Aceptar solicitud")} onClick={() => void run(() => answerFriend(userId, "accept"), "friend")} />
        <Button icon="decline" tone="light" labeled={false} compact={compact} busy={busy} label={tx("Rechazar")} onClick={() => void run(() => answerFriend(userId, "decline"), "none")} />
      </span>
    )
  }
  if (!canRequest) return null
  return <Button icon="add" tone="dark" labeled={labeled} compact={compact} busy={busy} label={tx("Añadir amigo")} onClick={() => void run(() => requestFriend(userId), "pending_out")} />
}

function FriendButtonLookup({ userId, canRequest, labeled, compact }: { userId: string; canRequest: boolean; labeled: boolean; compact: boolean }) {
  const overview = useResource<FriendsOverview>("/api/friends")
  if (!overview) return null
  const known: Relation = overview.friends.some((person) => person.userId === userId) ? "friend"
    : overview.incoming.some((person) => person.userId === userId) ? "pending_in"
    : overview.outgoing.some((person) => person.userId === userId) ? "pending_out" : "none"
  return <FriendButtonFor key={`${userId}:${known}`} userId={userId} relation={known} canRequest={canRequest} labeled={labeled} compact={compact} />
}

// Friendship with another person as one small icon (add, pending, friends). Without a known relation it reads it from
// the friends list, so any screen that only knows the person's account can offer it.
export function FriendButton({ userId, relation, canRequest = true, labeled = false, compact = false }: { userId: string; relation?: Relation; canRequest?: boolean; labeled?: boolean; compact?: boolean }) {
  if (relation) return <FriendButtonFor userId={userId} relation={relation} canRequest={canRequest} labeled={labeled} compact={compact} />
  return <FriendButtonLookup userId={userId} canRequest={canRequest} labeled={labeled} compact={compact} />
}
