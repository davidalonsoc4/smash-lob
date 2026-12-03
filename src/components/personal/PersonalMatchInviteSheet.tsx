"use client"

import { useState } from "react"
import { BottomSheet } from "@/components/ui/BottomSheet"
import { useI18n } from "@/i18n/I18nProvider"
import { showActionFeedback } from "@/lib/actionFeedback"
import { createOrGetPersonalMatchInvite } from "@/lib/personalMatchInvite"
import type { PersonalMatchItem } from "@/lib/personalMatches"

/** People of the match typed by hand: they have no account yet. */
export function externalParticipantsOf(match: PersonalMatchItem) {
  return match.participants.filter((participant) => participant.personKey?.startsWith("external:"))
}

/**
 * One invitation link per person without an account: when they open it, sign in (or sign up) and accept, their place
 * in the match is linked to their account, with the payments and the pairing as they were.
 */
export function PersonalMatchInviteSheet({ match, onClose }: { match: PersonalMatchItem; onClose: () => void }) {
  const { tx } = useI18n()
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const people = externalParticipantsOf(match)

  async function getLink(personKey: string) {
    setBusyKey(personKey)
    try {
      return (await createOrGetPersonalMatchInvite(match.id, personKey)).url
    } catch {
      showActionFeedback({ tone: "error", message: tx("No se ha podido crear el enlace de invitación.") })
      return null
    } finally {
      setBusyKey(null)
    }
  }

  async function copy(personKey: string) {
    const url = await getLink(personKey)
    if (!url) return
    try {
      await navigator.clipboard.writeText(url)
      showActionFeedback({ tone: "success", message: tx("Enlace copiado") })
    } catch {
      showActionFeedback({ tone: "error", message: tx("No se ha podido copiar el enlace.") })
    }
  }

  async function share(personKey: string, name: string) {
    const url = await getLink(personKey)
    if (!url) return
    if (navigator.share) {
      try {
        await navigator.share({ title: tx("Amistoso en Smash & Lob"), text: `${name}, ${tx("te invito a un amistoso en Smash & Lob. Abre el enlace, entra con tu cuenta y ocupa tu plaza.")}`, url })
        return
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      showActionFeedback({ tone: "success", message: tx("Enlace copiado") })
    } catch {
      showActionFeedback({ tone: "error", message: tx("No se ha podido copiar el enlace.") })
    }
  }

  return (
    <BottomSheet title={tx("Invitar a quien no tiene cuenta")} hint={tx("Cada persona tiene su propio enlace. Al abrirlo y entrar con su cuenta, ocupa su plaza en el partido y se quedan sus pagos tal como estaban.")} onClose={onClose} heightClass="h-[70dvh]" dataAttribute="data-invite-sheet">
      {people.length === 0 ? <p className="text-sm font-semibold text-neutral-500">{tx("Todos los jugadores de este partido ya tienen cuenta.")}</p> : (
        <ul className="space-y-2">
          {people.map((person) => (
            <li key={person.personKey} data-invite-row className="rounded-2xl border border-neutral-200 bg-neutral-50 p-3">
              <p className="truncate text-base font-black text-neutral-950">{person.displayName}</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button type="button" data-invite-share disabled={busyKey === person.personKey} onClick={() => void share(person.personKey!, person.displayName)} className="app-action-button app-action-primary flex min-h-11 items-center justify-center rounded-xl border-transparent bg-neutral-950 px-3 text-center text-sm font-black text-white disabled:opacity-60">{tx("Compartir enlace")}</button>
                <button type="button" data-invite-copy disabled={busyKey === person.personKey} onClick={() => void copy(person.personKey!)} className="app-action-button app-action-secondary flex min-h-11 items-center justify-center rounded-xl px-3 text-center text-sm font-black disabled:opacity-60">{tx("Copiar enlace")}</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </BottomSheet>
  )
}
