"use client"

import Link from "next/link"
import { FormEvent, useCallback, useEffect, useState } from "react"
import { FriendButton } from "@/components/friends/FriendButton"
import { FavoriteStar } from "@/components/friends/FriendBadges"
import { PlayerAvatar } from "@/components/player/PlayerAvatar"
import { AppCard } from "@/components/ui/AppCard"
import { BackButton } from "@/components/ui/BackButton"
import { useI18n } from "@/i18n/I18nProvider"
import { handleProblem, normalizeHandle } from "@/lib/accountHandle"
import { answerFriend, personCardPath, removeFriend, type FoundPerson, type FriendPerson, type FriendsOverview } from "@/lib/friendsClient"

const small = "flex items-center justify-center rounded-2xl bg-stone-200 px-3 py-1.5 text-center text-xs font-black text-neutral-900 disabled:opacity-60"

function PersonRow({ person, children }: { person: FriendPerson; children?: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3 py-2">
      <PlayerAvatar player={{ displayName: person.displayName, avatarUrl: person.avatarUrl }} size="md" />
      <Link href={personCardPath(person.userId)} className="min-w-0 flex-1">
        <span className="block truncate text-sm font-black">{person.displayName}</span>
        {person.handle ? <span className="block truncate text-xs font-semibold text-neutral-500">@{person.handle}</span> : null}
      </Link>
      {children}
    </li>
  )
}

function Section({ title, people, empty, children }: { title: string; people: FriendPerson[]; empty?: string; children?: (person: FriendPerson) => React.ReactNode }) {
  if (people.length === 0 && !empty) return null
  return (
    <AppCard>
      <p className="text-xs font-black uppercase tracking-[0.18em] text-neutral-500">{title}</p>
      {people.length === 0 ? <p className="mt-2 text-sm font-semibold text-neutral-500">{empty}</p> : (
        <ul className="mt-1 divide-y divide-neutral-100">{people.map((person) => <PersonRow key={person.userId} person={person}>{children?.(person)}</PersonRow>)}</ul>
      )}
    </AppCard>
  )
}

// Friends, requests waiting for an answer, and a search by exact @username.
export function FriendsScreen() {
  const { tx } = useI18n()
  const [overview, setOverview] = useState<FriendsOverview | null | undefined>(undefined)
  const [query, setQuery] = useState("")
  const [searching, setSearching] = useState(false)
  const [found, setFound] = useState<FoundPerson | null | undefined>(undefined)
  const [busyId, setBusyId] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/friends", { cache: "no-store" })
      setOverview(response.ok ? ((await response.json()) as FriendsOverview) : null)
    } catch {
      setOverview(null)
    }
  }, [])
  useEffect(() => {
    let active = true
    void fetch("/api/friends", { cache: "no-store" })
      .then((response) => (response.ok ? (response.json() as Promise<FriendsOverview>) : null))
      .then((result) => { if (active) setOverview(result) })
      .catch(() => { if (active) setOverview(null) })
    return () => { active = false }
  }, [])

  const handle = normalizeHandle(query)
  const canSearch = Boolean(handle) && handleProblem(handle) !== "invalid_handle"

  async function search(event: FormEvent) {
    event.preventDefault()
    if (!canSearch || searching) return
    setSearching(true)
    try {
      const response = await fetch(`/api/people/search?handle=${encodeURIComponent(handle)}`, { cache: "no-store" })
      const result = response.ok ? ((await response.json()) as { person: FoundPerson | null }) : null
      setFound(result ? result.person : null)
    } catch {
      setFound(null)
    } finally {
      setSearching(false)
    }
  }

  async function answer(userId: string, action: "accept" | "decline" | "unblock" | "favorite" | "unfavorite" | "cancel") {
    if (busyId) return
    setBusyId(userId)
    await (action === "cancel" ? removeFriend(userId) : answerFriend(userId, action))
    await load()
    setBusyId(null)
  }

  return (
    <div className="compact-page space-y-3">
      <header className="app-page-header">
        <BackButton fallbackHref="/settings" label={tx("Volver")} preferHistory />
        <h1 className="type-page-title font-black tracking-tight">{tx("Amigos")}</h1>
        <p className="mt-0.5 text-sm font-medium text-neutral-500">{tx("Con tus amigos puedes montar amistosos sin compartir liga.")}</p>
      </header>

      <AppCard>
        <form onSubmit={search} className="space-y-2">
          <label htmlFor="friend-search" className="text-xs font-black uppercase tracking-[0.18em] text-neutral-500">{tx("Buscar por @usuario")}</label>
          <div className="flex gap-2">
            <input id="friend-search" value={query} onChange={(event) => { setQuery(event.target.value); setFound(undefined) }} autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="@usuario" className="min-w-0 flex-1 rounded-2xl border border-neutral-200 px-3 py-2 text-sm font-bold" />
            <button type="submit" disabled={!canSearch || searching} className="flex items-center justify-center rounded-2xl bg-neutral-950 px-4 py-2 text-center text-sm font-black text-white disabled:opacity-50">{tx("Buscar")}</button>
          </div>
          <p className="text-xs font-semibold leading-5 text-neutral-500">{tx("Hay que escribir el @usuario completo. Quien se ha ocultado no aparece.")}</p>
        </form>
        {found === null ? <p className="mt-3 text-sm font-bold text-neutral-700" data-search-empty>{tx("No hay nadie con ese @usuario.")}</p> : null}
        {found ? (
          <ul className="mt-2" data-search-result>
            <PersonRow person={found}><FriendButton key={found.userId} userId={found.userId} relation={found.relation} canRequest={found.canRequest} labeled /></PersonRow>
          </ul>
        ) : null}
      </AppCard>

      {overview === null ? <AppCard><p className="text-sm font-bold text-red-700">{tx("No se han podido cargar tus amigos.")}</p></AppCard> : null}
      {overview ? (
        <>
          <Section title={tx("Solicitudes recibidas")} people={overview.incoming}>
            {(person) => (
              <span className="flex gap-1.5">
                <button type="button" disabled={busyId !== null} onClick={() => void answer(person.userId, "accept")} className="flex items-center justify-center rounded-2xl bg-neutral-950 px-3 py-1.5 text-center text-xs font-black text-white disabled:opacity-60">{tx("Aceptar")}</button>
                <button type="button" disabled={busyId !== null} onClick={() => void answer(person.userId, "decline")} className={small}>{tx("Rechazar")}</button>
              </span>
            )}
          </Section>
          <Section title={tx("Tus amigos")} people={overview.friends} empty={tx("Todavía no tienes amigos. Busca a alguien por su @usuario.")}>
            {(person) => (
              <button type="button" disabled={busyId !== null} onClick={() => void answer(person.userId, person.favorite ? "unfavorite" : "favorite")} aria-pressed={person.favorite === true} aria-label={person.favorite ? tx("Quitar de favoritos") : tx("Marcar como favorito")} title={person.favorite ? tx("Quitar de favoritos") : tx("Marcar como favorito")} data-favorite={person.favorite ? "on" : "off"} className="flex h-9 w-9 items-center justify-center rounded-2xl bg-neutral-100 text-center disabled:opacity-60">
                <FavoriteStar filled={person.favorite === true} className={`h-5 w-5 ${person.favorite ? "text-amber-500" : "text-neutral-500"}`} />
              </button>
            )}
          </Section>
          <Section title={tx("Solicitudes enviadas")} people={overview.outgoing}>
            {(person) => (
              <button type="button" disabled={busyId !== null} onClick={() => { if (window.confirm(tx("¿Cancelar la solicitud de amistad?"))) void answer(person.userId, "cancel") }} aria-label={tx("Cancelar solicitud")} title={tx("Cancelar solicitud")} data-cancel-request className="flex h-9 w-9 items-center justify-center rounded-2xl bg-neutral-100 text-center text-neutral-600 disabled:opacity-60">
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" className="h-5 w-5"><path d="m6 6 12 12M18 6 6 18" /></svg>
              </button>
            )}
          </Section>
          <Section title={tx("Bloqueados")} people={overview.blocked}>
            {(person) => <button type="button" disabled={busyId !== null} onClick={() => void answer(person.userId, "unblock")} className={small}>{tx("Desbloquear")}</button>}
          </Section>
        </>
      ) : overview === undefined ? <AppCard><p className="text-sm font-semibold text-neutral-500">{tx("Cargando…")}</p></AppCard> : null}
    </div>
  )
}
