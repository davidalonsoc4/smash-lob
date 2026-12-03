"use client"

import { useEffect, useRef } from "react"
import type { MatchData } from "@/context/MatchDataProvider"
import type { PlayerProfile } from "@/data/fakeData"
import { matchIncidentTypeLabels } from "@/lib/matchIncidents"
import { MatchIncidentPanel } from "@/components/match/MatchIncidentPanel"
import { MatchSubstitutionPanel } from "@/components/match/MatchSubstitutionPanel"
import { ClickableChevron } from "@/components/ui/ClickableChevron"
import { MatchChatActionLink } from "@/components/match/MatchChatFloatingAction"
import { useI18n } from "@/i18n/I18nProvider"

export type MatchActionPanel = "incident" | "substitution" | null
type MatchActionBaseProps = { match: MatchData; players: PlayerProfile[]; isAdmin: boolean; canReportIncident: boolean; canManageSubstitutions: boolean }
type MatchActionsTriggerProps = MatchActionBaseProps & { /** Entries of the screen placed before the league ones. */ extraItems?: ActionsMenuItem[]; /** Dot on the button even when no entry carries its own. */ pending?: boolean; chatHref?: string | null; menuOpen: boolean; onMenuOpenChange: (open: boolean) => void; onSelectPanel: (panel: Exclude<MatchActionPanel, null>) => void }
type MatchActionsContentProps = MatchActionBaseProps & { openPanel: MatchActionPanel; onOpenPanelChange: (panel: MatchActionPanel) => void }

const playerName = (id: string, players: PlayerProfile[], fallback: string) => players.find((player) => player.id === id)?.displayName ?? fallback
function availability({ match, isAdmin, canReportIncident, canManageSubstitutions }: Omit<MatchActionBaseProps, "players">) {
  const hasOpenIncident = match.incidentStatus === "open"
  const canOpenIncident = isAdmin || canReportIncident || Boolean(match.incidentStatus)
  const canOpenSubstitution = match.status !== "finished" && !hasOpenIncident && (isAdmin || canManageSubstitutions)
  return { hasOpenIncident, canOpenIncident, canOpenSubstitution, hasMenuActions: canOpenIncident || canOpenSubstitution }
}

export type ActionsMenuItem = { key: string; icon: string; label: string; onSelect: () => void; /** Something is waiting for the person in this action. */ badge?: boolean }

// Floating chat link plus the three-dots menu; shared by league matches and friendlies.
export function ActionsMenuShell({ chatHref, items, menuOpen, onMenuOpenChange, pending: forcedPending = false }: { chatHref?: string | null; items: ActionsMenuItem[]; menuOpen: boolean; onMenuOpenChange: (open: boolean) => void; pending?: boolean }) {
  const { tx } = useI18n()
  const menuRef = useRef<HTMLDivElement | null>(null)
  // The menu closes when you tap elsewhere, scroll, press Escape or go back.
  const entryRef = useRef(false)
  // Opening adds a history entry so that "back" only closes the menu; closing another way takes that entry away again.
  useEffect(() => {
    if (menuOpen && !entryRef.current) {
      entryRef.current = true
      window.history.pushState({ ...(window.history.state ?? {}), smashMenu: true }, "", window.location.href)
    } else if (!menuOpen && entryRef.current) {
      entryRef.current = false
      window.setTimeout(() => { if (window.history.state?.smashMenu) window.history.back() }, 0)
    }
  }, [menuOpen])
  useEffect(() => {
    if (!menuOpen) return
    const close = () => onMenuOpenChange(false)
    const back = () => { entryRef.current = false; close() }
    const outside = (event: Event) => { if (!menuRef.current?.contains(event.target as Node)) close() }
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") close() }
    document.addEventListener("pointerdown", outside, true)
    window.addEventListener("scroll", close, { capture: true, passive: true })
    window.addEventListener("keydown", escape)
    window.addEventListener("popstate", back)
    return () => {
      document.removeEventListener("pointerdown", outside, true)
      window.removeEventListener("scroll", close, true)
      window.removeEventListener("keydown", escape)
      window.removeEventListener("popstate", back)
    }
  }, [menuOpen, onMenuOpenChange])
  if (items.length === 0 && !chatHref) return null
  const pending = forcedPending || items.some((item) => item.badge)
  return (
    <>
    {menuOpen ? <div aria-hidden="true" data-menu-scrim className="fixed inset-0 z-30 bg-black/40 backdrop-blur-[3px]" /> : null}
    <div className="app-match-actions fixed z-40 flex flex-col items-end gap-2" style={{ right: "max(14px, calc((100vw - var(--app-shell-width, 448px)) / 2 + 14px))", bottom: "calc(84px + env(safe-area-inset-bottom, 0px))" }}>
      {items.length > 0 ? <div ref={menuRef} data-tour="match-actions-menu" className="relative">
        <button type="button" aria-expanded={menuOpen} aria-label={tx("Más acciones del partido")} title={tx("Más acciones")} onClick={() => onMenuOpenChange(!menuOpen)} className="app-floating-control relative grid h-10 w-10 place-items-center rounded-full border border-neutral-200 bg-white/95 text-neutral-600 shadow-lg backdrop-blur transition active:scale-95 active:bg-neutral-100">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor"><circle cx="5" cy="12" r="1.75" /><circle cx="12" cy="12" r="1.75" /><circle cx="19" cy="12" r="1.75" /></svg>
          {pending ? <span data-menu-pending aria-label={tx("Hay algo pendiente")} className="absolute -right-1 -top-1 h-3 w-3 rounded-full bg-red-600" /> : null}
        </button>
        {menuOpen ? <div className="app-match-actions-menu absolute bottom-12 right-0 z-30 w-max min-w-52 max-w-[calc(100vw-28px)] overflow-hidden rounded-2xl border border-neutral-200 bg-white p-1.5 text-left shadow-xl">
          {items.map((item) => <button key={item.key} type="button" onClick={() => { item.onSelect(); onMenuOpenChange(false) }} className="flex w-full items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2.5 text-left text-sm font-black hover:bg-neutral-100"><span aria-hidden="true">{item.icon}</span>{item.label}{item.badge ? <span aria-label={tx("Hay algo pendiente")} className="ml-1 h-2.5 w-2.5 rounded-full bg-red-600" /> : null}</button>)}
        </div> : null}
      </div> : null}
      {chatHref ? <MatchChatActionLink href={chatHref} outlined /> : null}
    </div>
    </>
  )
}

export function MatchActionsTrigger({ match, isAdmin, canReportIncident, canManageSubstitutions, chatHref, menuOpen, onMenuOpenChange, onSelectPanel, extraItems = [], pending }: MatchActionsTriggerProps) {
  const { tx } = useI18n()
  const { canOpenIncident, canOpenSubstitution } = availability({ match, isAdmin, canReportIncident, canManageSubstitutions })
  const items: ActionsMenuItem[] = [...extraItems]
  if (canOpenIncident) items.push({ key: "incident", icon: "⚠", label: tx(match.incidentStatus ? "Ver o gestionar incidencia" : "Comunicar incidencia"), onSelect: () => onSelectPanel("incident") })
  if (canOpenSubstitution) items.push({ key: "substitution", icon: "↔", label: tx("Gestionar suplente"), onSelect: () => onSelectPanel("substitution") })
  return <ActionsMenuShell chatHref={chatHref} items={items} menuOpen={menuOpen} onMenuOpenChange={onMenuOpenChange} pending={pending} />
}

export function MatchActionsContent({ match, players, isAdmin, canReportIncident, canManageSubstitutions, openPanel, onOpenPanelChange }: MatchActionsContentProps) {
  const { tx } = useI18n()
  const substitutions = match.substitutions ?? []
  const { hasOpenIncident, canOpenSubstitution } = availability({ match, isAdmin, canReportIncident, canManageSubstitutions })
  const selectPanel = (panel: Exclude<MatchActionPanel, null>) => onOpenPanelChange(openPanel === panel ? null : panel)
  if (!match.incidentStatus && substitutions.length === 0 && !openPanel) return null
  return <div className="space-y-2">
    {match.incidentStatus || substitutions.length > 0 ? <div className="space-y-1.5">
      {match.incidentStatus ? <button type="button" onClick={() => selectPanel("incident")} className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left ${hasOpenIncident ? "bg-amber-50 text-amber-900" : "bg-emerald-50 text-emerald-800"}`}><span className="min-w-0 truncate text-sm font-black">{hasOpenIncident ? tx("Incidencia pendiente") : tx("Incidencia resuelta")}{match.incidentType ? ` · ${tx(matchIncidentTypeLabels[match.incidentType])}` : ""}</span><ClickableChevron className="shrink-0" /></button> : null}
      {substitutions.map((substitution) => <button key={substitution.id} type="button" onClick={() => { if (canOpenSubstitution) selectPanel("substitution") }} disabled={!canOpenSubstitution} className="flex w-full items-center justify-between gap-2 rounded-xl bg-red-50 px-3 py-2 text-left text-red-800 disabled:cursor-default"><span className="min-w-0 truncate text-sm font-black">{playerName(substitution.substitutePlayerId, players, tx("Jugador"))} {tx("sustituye a")} {playerName(substitution.originalPlayerId, players, tx("Jugador"))}</span>{canOpenSubstitution ? <ClickableChevron className="shrink-0" /> : null}</button>)}
    </div> : null}
    {openPanel === "incident" ? <MatchIncidentPanel match={match} players={players} canReport={isAdmin || canReportIncident} isAdmin={isAdmin} /> : null}
    {openPanel === "substitution" && canOpenSubstitution ? <MatchSubstitutionPanel match={match} players={players} /> : null}
  </div>
}
