"use client"

import { useParams, useRouter } from "next/navigation"
import { useI18n } from "@/i18n/I18nProvider"
import { requestMatchDashboardRefresh, requestPaymentLedgerRefresh, requestPersonalProfileHistoryRefresh } from "@/lib/appRefreshEvents"
import { useEffect, useMemo, useRef, useState } from "react"
import { useAccountProfile } from "@/context/AccountProfileProvider"
import { clearMatchChatCache, readMatchChatCache, writeMatchChatCache } from "@/lib/matchChatCache"
import { MatchCoinTossPanel } from "@/components/match/MatchCoinToss"
import { rememberCoinToss } from "@/lib/matchCoinTossClient"
import type { CoinToss } from "@/lib/matchCoinToss"
import { MatchDetailView } from "@/components/match/MatchDetailView"
import { ActionsMenuShell, type ActionsMenuItem } from "@/components/match/MatchActionsMenu"
import { BottomSheet } from "@/components/ui/BottomSheet"
import { MatchResultButton } from "@/components/match/MatchResultButton"
import { PersonalMatchPlayersSheet } from "@/components/personal/PersonalMatchPlayersSheet"
import { externalParticipantsOf, PersonalMatchInviteSheet } from "@/components/personal/PersonalMatchInviteSheet"
import { PersonalMatchCourtBookingPanel } from "@/components/personal/PersonalMatchCourtBookingPanel"
import { PersonalMatchResultForm } from "@/components/personal/PersonalMatchResultForm"
import { PersonalMatchSchedulePanel } from "@/components/personal/PersonalMatchSchedulePanel"
import { AppCard } from "@/components/ui/AppCard"
import { BackButton } from "@/components/ui/BackButton"
import { buildPersonalMatchDetailModel } from "@/lib/personalMatchDetailModel"
import type { PersonalMatchItem } from "@/lib/personalMatches"
import { useProfilePreload } from "@/hooks/useProfilePreload"
import { playerCardPath, rememberPlayerCardHint } from "@/lib/playerProfileData"

export default function PersonalMatchDetailPage() {
  const { account, matchDashboard, history } = useAccountProfile()
  const { id } = useParams<{ id: string }>()
  const dashboard = matchDashboard.getSnapshot().data
  const initialItem = account
    ? dashboard?.upcoming.find(match => match.id === id) ?? dashboard?.items.find(match => match.id === id) ?? history.getSnapshot().data?.find(match => match.id === id)
    : undefined
  return <PersonalMatchDetail key={JSON.stringify([account, id])} account={account} id={id} initialItem={initialItem} />
}

function PersonalMatchDetail({ account, id, initialItem }: { account: string; id: string; initialItem?: PersonalMatchItem }) {
  const { tx } = useI18n()
  const router = useRouter()
  const cacheKey = `personal-detail:${id}`
  const [item, setItem] = useState<PersonalMatchItem | null>(() =>
    (account ? readMatchChatCache(cacheKey, account) as PersonalMatchItem | null : null) ?? initialItem ?? null,
  )
  const [loading, setLoading] = useState(true)
  const [deleting, setDeleting] = useState(false)
  const [resultOpen, setResultOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [playersOpen, setPlayersOpen] = useState(false)
  const [courtOpen, setCourtOpen] = useState(false)
  const [scheduleOpen, setScheduleOpen] = useState(false)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const revision = useRef(0)

  useEffect(() => {
    const controller = new AbortController()
    const requestRevision = revision.current
    fetch(`/api/personal-matches/${encodeURIComponent(id)}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (controller.signal.aborted) return
        if ([401, 403, 404].includes(response.status)) {
          clearMatchChatCache(cacheKey, account)
          setItem(null)
        }
        const payload = (await response.json()) as { item?: PersonalMatchItem; coinToss?: CoinToss | null }
        if (!response.ok || !payload.item) throw new Error("personal_match_lookup_failed")
        // The toss comes with the match: the card of the toss shows it as soon as the match is on the screen.
        if ("coinToss" in payload) rememberCoinToss("friendly", id, payload.coinToss ?? null)
        return payload.item
      })
      .then((nextItem) => {
        if (controller.signal.aborted || !nextItem || revision.current !== requestRevision) return
        if (account) writeMatchChatCache(cacheKey, account, nextItem)
        setItem(nextItem)
      })
      .catch(() => {
        if (!controller.signal.aborted) setError("No se ha podido cargar este partido.")
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
  }, [account, cacheKey, id])

  function updateItem(nextItem: PersonalMatchItem) {
    revision.current++
    if (account) writeMatchChatCache(cacheKey, account, nextItem)
    setItem(nextItem)
  }

  const scoreboard = useMemo(() => (item ? buildPersonalMatchDetailModel(item) : null), [item])

  // The cards behind the names are read in advance, with the header drawn from what this screen already knows.
  useEffect(() => {
    scoreboard?.players.forEach((player, index) => {
      if (player.userId) rememberPlayerCardHint(player.userId, { displayName: player.displayName, avatarUrl: player.avatarUrl ?? null, preferredSide: player.preferredSide ?? null, dominantHand: player.dominantHand ?? null, isSelf: Boolean(scoreboard.participants[index]?.isCurrentUser) })
    })
  }, [scoreboard])
  useProfilePreload(scoreboard?.players.flatMap(player => player.userId ? [playerCardPath(player.userId)] : []) ?? [])

  async function deleteMatch() {
    if (!item?.canDelete || deleting) return
    if (!window.confirm("¿Eliminar este amistoso del historial de todos sus participantes?")) return

    setDeleting(true)
    setError(null)
    try {
      const response = await fetch(`/api/personal-matches/${encodeURIComponent(item.id)}`, {
        method: "DELETE",
      })
      if (!response.ok) throw new Error("personal_match_delete_failed")
      revision.current++
      clearMatchChatCache(cacheKey, account)
      requestPaymentLedgerRefresh()
      if (item.status === "finished") requestPersonalProfileHistoryRefresh()
      else requestMatchDashboardRefresh()
      router.replace("/personal-matches")
    } catch {
      setError("No se ha podido eliminar el partido.")
      setDeleting(false)
    }
  }

  if (loading && !item) {
    return (
      <div className="compact-page space-y-3">
        <BackButton fallbackHref="/personal-matches" label={tx("Mis partidos")} />
        <AppCard className="p-4">
          <p className="text-xs font-semibold text-neutral-500">{tx("Cargando partido...")}</p>
        </AppCard>
      </div>
    )
  }

  if (!item || !scoreboard) {
    return (
      <div className="compact-page space-y-3">
        <BackButton fallbackHref="/personal-matches" label={tx("Mis partidos")} />
        <AppCard className="border-red-100 bg-red-50 p-4">
          <p className="text-sm font-black text-red-800">{tx("Partido no disponible")}</p>
          <p className="mt-1 text-xs font-semibold text-red-700">{error}</p>
        </AppCard>
      </div>
    )
  }

  // Court and payments live in a popup of the floating menu; a dot says when something of yours is still unpaid.
  const courtView = buildPersonalMatchDetailModel(item)
  const hasCourtPanel = Boolean(courtView.currentUserId) && courtView.teamA.length > 0 && courtView.teamB.length > 0
  const courtPending = Boolean(item.courtBooking?.transfers.some((transfer) => !transfer.isPaid && (transfer.fromPlayerId === courtView.currentUserId || transfer.toPlayerId === courtView.currentUserId)))
  const menuItems: ActionsMenuItem[] = []
  if (item.canManage && item.status === "scheduled") menuItems.push({ key: "players", icon: "👥", label: tx("Gestionar jugadores"), onSelect: () => setPlayersOpen(true) })
  if (item.canManage && externalParticipantsOf(item).length > 0) menuItems.push({ key: "invite", icon: "🔗", label: tx("Invitar a quien no tiene cuenta"), onSelect: () => setInviteOpen(true) })
  if (item.status === "finished" && item.canManage) menuItems.push({ key: "result", icon: "✏️", label: tx("Editar resultado"), onSelect: () => setResultOpen(true) })
  if (item.canManage && item.status === "scheduled" && item.scheduledAt) menuItems.push({ key: "schedule", icon: "📅", label: tx("Gestionar programación"), onSelect: () => setScheduleOpen(true) })
  if (hasCourtPanel) menuItems.push({ key: "court", icon: "💶", label: tx("Pista y pagos"), badge: courtPending, onSelect: () => setCourtOpen(true) })

  return (
    <MatchDetailView
      backHref="/personal-matches"
      backLabel="Mis partidos"
      title={tx("Partido")}
      status={item.status}
      isParticipant={item.participants.some(participant => participant.isCurrentUser)}
      canRecordResult={item.status === "scheduled" && item.canManage}
      scheduledAt={item.scheduledAt}
      resultRecordedAt={item.resultRecordedAt}
      headerActions={
        <ActionsMenuShell
          chatHref={`/personal-matches/${item.id}/chat`}
          items={menuItems}
          menuOpen={menuOpen}
          onMenuOpenChange={setMenuOpen}
        />
      }
      resultAction={item.status === "scheduled" && item.canManage ? <MatchResultButton tour="friendly-result" label={tx("Registrar resultado")} onClick={() => setResultOpen(true)} /> : null}
      pairing={{
        teamA: scoreboard.teamA,
        teamB: scoreboard.teamB,
        players: scoreboard.players,
        pointsA: scoreboard.pointsA,
        pointsB: scoreboard.pointsB,
        sets: item.sets,
        linkPlayers: true,
        showPendingPlayerMetadata: true,
        showFinishedPlayerMetadata: false,
      }}
    >
      <div data-tour="match-coin-toss" className="empty:hidden"><MatchCoinTossPanel kind="friendly" matchId={item.id} scheduledAt={item.scheduledAt} myTeam={item.participants.find(participant => participant.isCurrentUser)?.team ?? null} canToss={item.canManage} matchOpen={item.status === "scheduled"}
        teamNames={[1, 2].map(team => item.participants.filter(participant => participant.team === team).sort((a, b) => a.slot - b.slot).map(participant => participant.displayName).join(" + ")) as [string, string]} /></div>

      {playersOpen ? <PersonalMatchPlayersSheet match={item} onClose={() => setPlayersOpen(false)} onUpdated={updateItem} /> : null}

      <div data-tour="friendly-schedule" className="empty:hidden"><PersonalMatchSchedulePanel match={item} onUpdated={updateItem} onManage={item.canManage && item.status === "scheduled" ? () => setScheduleOpen(true) : undefined} /></div>
      {scheduleOpen && item.canManage ? <BottomSheet title={tx("Gestionar programación")} onClose={() => setScheduleOpen(false)} heightClass="h-[88dvh]" dataAttribute="data-schedule-sheet"><PersonalMatchSchedulePanel sheet match={item} onUpdated={(next) => { updateItem(next); setScheduleOpen(false) }} /></BottomSheet> : null}

      {inviteOpen ? <PersonalMatchInviteSheet match={item} onClose={() => setInviteOpen(false)} /> : null}
      {courtOpen ? <BottomSheet title={tx("Pista y pagos")} hint={tx("Indica quién pagó pista y bolas. La app calcula las transferencias.")} onClose={() => setCourtOpen(false)} heightClass="h-[88dvh]" dataAttribute="data-court-sheet"><PersonalMatchCourtBookingPanel match={item} onUpdated={updateItem} /></BottomSheet> : null}

      {resultOpen && item.canManage && (item.status === "scheduled" || item.status === "finished") ? (
        <BottomSheet title={tx(item.status === "finished" ? "Editar resultado" : "Registrar resultado")} hint={item.status === "finished" ? tx("Puedes corregir los sets si detectas algún error en el amistoso.") : undefined} onClose={() => setResultOpen(false)} heightClass="h-[88dvh]" dataAttribute="data-result-sheet">
          <PersonalMatchResultForm
            match={item}
            mode={item.status === "finished" ? "edit" : "create"}
            onCancel={() => setResultOpen(false)}
            onSaved={(nextItem) => {
              updateItem(nextItem)
              setResultOpen(false)
            }}
          />
        </BottomSheet>
      ) : null}

      <AppCard data-tour="friendly-personal-note" className="border-blue-100 bg-blue-50 p-3">
        <p className="text-xs font-black text-blue-950">{tx("Partido personal")}</p>
        <p className="mt-1 type-caption font-semibold leading-4 text-blue-700">{tx("Este encuentro no pertenece a ninguna competición y no afecta a clasificación, estadísticas oficiales, récords ni MVP de tus ligas.")}</p>
      </AppCard>

      {item.canDelete ? (
        <button
          data-tour="friendly-delete"
          type="button"
          disabled={deleting}
          onClick={() => void deleteMatch()}
          className="flex w-full rounded-xl bg-red-50 px-3 py-2.5 text-xs font-black text-red-700 disabled:opacity-50 items-center justify-center text-center"
        >
          {deleting ? "Eliminando..." : tx("Eliminar partido")}
        </button>
      ) : null}

      {error ? (
        <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-bold text-red-700">{error}</p>
      ) : null}
    </MatchDetailView>
  )
}
