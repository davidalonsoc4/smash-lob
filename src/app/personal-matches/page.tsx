"use client"

import { useState } from "react"
import { usePersonalMatchesDashboard } from "@/hooks/usePersonalMatchesDashboard"
import { PersonalMatchCard } from "@/components/personal/PersonalMatchCard"
import { AppCard } from "@/components/ui/AppCard"
import { BackButton } from "@/components/ui/BackButton"
import { EmptyState } from "@/components/ui/EmptyState"
import { FloatingCreateButton } from "@/components/ui/FloatingCreateButton"
import { useI18n } from "@/i18n/I18nProvider"
import type { PersonalMatchesDashboardPayload } from "@/lib/personalMatches"
import { cardListEntrance } from "@/lib/cardListEntrance"
import { selectCompetitionHighlights } from "@/lib/competitionOverview"
import styles from "@/components/competitions/CompetitionsOverview.module.css"

const pageSize = 10
const emptyDashboard: PersonalMatchesDashboardPayload = { items: [], hasMore: false, nextOffset: null, upcoming: [] }

export default function PersonalMatchesPage() {
  const { t, tx } = useI18n()
  const { account, dashboard: firstPage, failed, refreshing } = usePersonalMatchesDashboard()
  const [animateHistory] = useState(firstPage === null)
  const [expanded, setExpanded] = useState<{ account: string; dashboard: PersonalMatchesDashboardPayload }>()
  const dashboard = (expanded?.account === account ? expanded.dashboard : firstPage) ?? emptyDashboard
  const loading = !firstPage && !failed
  const [loadingMore, setLoadingMore] = useState(false)
  const [paginationError, setError] = useState<string | null>(null)
  const error = paginationError ?? (failed ? "No se ha podido cargar tu historial de partidos." : null)

  // The match of the home carousel that comes first gets the same gold strip and name tiles here (never one of the history).
  const first = selectCompetitionHighlights([...(dashboard.live ?? []), ...(dashboard.pending ?? []), ...dashboard.upcoming, ...dashboard.items], new Date())[0]
  const featured = first && first.kind !== "last" ? `${first.match.origin}-${first.match.id}` : null
  const card = (match: PersonalMatchesDashboardPayload["items"][number], key: string) => <div key={key} className={featured === `${match.origin}-${match.id}` ? styles.overview : undefined}><div className={featured === `${match.origin}-${match.id}` ? styles.activityHero : undefined}><PersonalMatchCard match={match} compactBadges /></div></div>

  async function loadMore() {
    if (refreshing || loadingMore || !dashboard.hasMore || dashboard.nextOffset === null) return

    setLoadingMore(true)
    setError(null)
    try {
      const response = await fetch(
        `/api/personal-matches?limit=${pageSize}&offset=${dashboard.nextOffset}&includeUpcoming=0`,
        { cache: "no-store" },
      )
      const payload = (await response.json()) as PersonalMatchesDashboardPayload & {
        error?: string
      }
      if (!response.ok) throw new Error(payload.error ?? "personal_matches_lookup_failed")

      setExpanded({ account, dashboard: { ...dashboard, items: [...dashboard.items, ...payload.items], hasMore: payload.hasMore, nextOffset: payload.nextOffset } })
    } catch {
      setError("No se han podido cargar más partidos.")
    } finally {
      setLoadingMore(false)
    }
  }

  return (
    <div className="compact-page space-y-4">
      <header className="app-page-header">
        <BackButton fallbackHref="/leagues" label={t.common.back} alwaysFallback />
        <h1 className="type-page-title font-black tracking-tight">Mis partidos</h1>
        <p className="mt-0.5 type-caption font-black uppercase tracking-[0.2em] text-neutral-400">
          Actividad personal
        </p>
      </header>

      <FloatingCreateButton href="/personal-matches/new" label={tx("Crear nuevo encuentro")} />

      {([["live", tx("En juego")], ["pending", tx("Pendiente de resultado")]] as const).map(([key, title]) => !loading && dashboard[key]?.length ? (
        <section key={key} data-tour={`personal-${key}`} className="space-y-2">
          <p className="px-1 type-caption font-black uppercase tracking-[0.2em] text-neutral-400">{title}</p>
          {dashboard[key].map((match) => card(match, `${key}-${match.origin}-${match.id}`))}
        </section>
      ) : null)}

      {!loading && dashboard.upcoming.length > 0 ? (
        <section data-tour="friendly-upcoming" className="space-y-2">
          <div className="flex items-center justify-between gap-3 px-1">
            <p className="type-caption font-black uppercase tracking-[0.2em] text-neutral-400">{tx("Próximos partidos")}</p>
            <span className="type-caption font-bold text-neutral-400">
              {dashboard.upcoming.length} amistoso{dashboard.upcoming.length === 1 ? "" : "s"}
            </span>
          </div>
          <div className="space-y-2">
            {dashboard.upcoming.map((match) => card(match, `upcoming-${match.id}`))}
          </div>
        </section>
      ) : null}

      <section data-tour="friendly-history" className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <p className="type-caption font-black uppercase tracking-[0.2em] text-neutral-400">
            Historial
          </p>
          {dashboard.items.length > 0 ? (
            <span className="type-caption font-bold text-neutral-400">{tx("Más recientes primero")}</span>
          ) : null}
        </div>

        {loading ? (
          <AppCard className="p-4">
            <p className="text-xs font-semibold text-neutral-500">{tx("Cargando los últimos 10 partidos...")}</p>
          </AppCard>
        ) : error && dashboard.items.length === 0 ? (
          <AppCard className="border-red-100 bg-red-50 p-3">
            <p className="text-xs font-bold text-red-700">{error}</p>
          </AppCard>
        ) : dashboard.items.length === 0 ? (
          <EmptyState
            title={tx("Todavía no hay partidos en tu historial")}
            description={tx("Aquí aparecerán tus partidos terminados de liga y los amistosos terminados o cuya fecha ya haya pasado.")}
            action={{ label: tx("Crear mi primer encuentro"), href: "/personal-matches/new" }}
          />
        ) : (
          <div className="space-y-2" {...(animateHistory ? cardListEntrance : {})}>
            {dashboard.items.map((match) => (
              <PersonalMatchCard key={`${match.origin}-${match.id}`} match={match} compactBadges />
            ))}
          </div>
        )}

        {dashboard.hasMore ? (
          <button
            type="button"
            onClick={() => void loadMore()}
            disabled={refreshing || loadingMore}
            className="flex w-full rounded-xl border border-neutral-200 bg-white px-3 py-2.5 text-xs font-black text-neutral-800 shadow-sm disabled:text-neutral-400 items-center justify-center text-center"
          >
            {loadingMore ? "Cargando..." : tx("Cargar 10 más")}
          </button>
        ) : null}

        {error && dashboard.items.length > 0 ? (
          <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-bold text-red-700">{error}</p>
        ) : null}
      </section>
    </div>
  )
}
