"use client"

import type { ReactNode } from "react"
import Link from "next/link"
import { useMemo, useState } from "react"
import { AppCard } from "@/components/ui/AppCard"
import { BackButton } from "@/components/ui/BackButton"
import { ClickableChevron } from "@/components/ui/ClickableChevron"
import { useLeagueAccess } from "@/context/LeagueAccessProvider"
import { useCurrentLeagueData } from "@/hooks/useCurrentLeagueData"
import { useI18n } from "@/i18n/I18nProvider"
import { getPublicInviteUrl } from "@/lib/inviteUrls"
import { useTournamentAccess } from "@/hooks/useTournamentAccess"
import { AdminSearchBox, AdminSearchItem, AdminSearchProvider, useAdminSearchMatch, useAdminSearching } from "@/components/admin/AdminSearch"
import { useSeasonSettings } from "@/context/SeasonSettingsProvider"

const qaModeEnabled = process.env.NEXT_PUBLIC_QA_MODE === "true"

function AdminGroup({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: ReactNode
}) {
  const searching = useAdminSearching()
  return (
    <section className={`space-y-2 ${searching ? "[&:not(:has([data-admin-search-item]))]:hidden" : ""}`}>
      <div className="px-1" hidden={searching}>
        <p className="type-caption font-black uppercase tracking-[0.2em] text-neutral-400">
          {title}
        </p>
        <p className="mt-1 text-xs font-semibold leading-5 text-neutral-500">
          {description}
        </p>
      </div>
      <AppCard accentStrip className="overflow-hidden !p-0">
        <div className="divide-y divide-neutral-100">{children}</div>
      </AppCard>
    </section>
  )
}

function AdminLinkRow({
  href,
  title,
  description,
  badge,
  tone = "default",
}: {
  href: string
  title: string
  description: string
  badge?: ReactNode
  tone?: "default" | "warning" | "qa"
}) {
  const { matches } = useAdminSearchMatch(href, [title, description])
  if (!matches) return null
  const toneClass =
    tone === "warning"
      ? "bg-amber-50"
      : tone === "qa"
        ? "bg-amber-50"
        : "bg-white"

  return (
    <Link
      href={href}
      data-admin-search-item
      className={`flex items-center gap-3 px-3 py-3 transition active:bg-neutral-50 ${toneClass}`}
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-black text-neutral-950">{title}</p>
          {badge}
        </div>
        <p className="mt-0.5 text-xs font-semibold leading-5 text-neutral-500">
          {description}
        </p>
      </div>
      <ClickableChevron className="shrink-0" />
    </Link>
  )
}

function AdminInviteCard({ leagueId }: { leagueId: string }) {
  const { tx } = useI18n()
  const { getLeagueInviteCode, regenerateLeagueInviteCode } = useLeagueAccess()
  const [inviteCode, setInviteCode] = useState(() =>
    getLeagueInviteCode(leagueId),
  )
  const [copiedLabel, setCopiedLabel] = useState<string | null>(null)
  const [isRegenerating, setIsRegenerating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inviteUrl = useMemo(
    () => (inviteCode ? getPublicInviteUrl(inviteCode) : ""),
    [inviteCode],
  )

  async function copyValue(value: string, label: string) {
    if (!value) {
      return
    }

    try {
      await navigator.clipboard.writeText(value)
      setCopiedLabel(label)
      setError(null)
      window.setTimeout(() => setCopiedLabel(null), 1800)
    } catch {
      setError("No se ha podido copiar. Copia el texto manualmente.")
    }
  }

  async function handleRegenerate() {
    if (isRegenerating) {
      return
    }

    setIsRegenerating(true)
    setCopiedLabel(null)
    setError(null)

    const nextInviteCode = await regenerateLeagueInviteCode(leagueId)

    setIsRegenerating(false)

    if (!nextInviteCode) {
      setError(
        "No se ha podido regenerar la invitación en la base de datos. Revisa Supabase o smash-lob-last-supabase-error.",
      )
      return
    }

    setInviteCode(nextInviteCode)
    setCopiedLabel("Código regenerado")
    window.setTimeout(() => setCopiedLabel(null), 1800)
  }

  return (
    <AdminSearchItem id="invitations" keywordKey="invitations" texts={[tx("Invitaciones"), tx("Código de invitación"), tx("Regenerar invitación")]} className="settings-search-target px-3 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-black text-neutral-950">{tx("Invitaciones")}</p>
          <p className="mt-0.5 text-xs font-semibold leading-5 text-neutral-500">
            {tx("Comparte el código o el enlace para que otro jugador entre y reclame su perfil.")}{" "}</p>
        </div>
        <span className="rounded-full bg-neutral-100 px-2 py-1 type-caption font-black uppercase tracking-[0.12em] text-neutral-500">
          {tx("Acceso")}
        </span>
      </div>

      <div className="mt-3 rounded-2xl bg-neutral-100 p-3">
        <p className="type-caption font-black uppercase tracking-[0.14em] text-neutral-500">
          {tx("Código de invitación")}{" "}</p>
        <p className="mt-1 break-all text-sm font-black text-neutral-950">
          {inviteCode || tx("Sin código disponible")}
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => copyValue(inviteCode, tx("Código copiado"))}
            disabled={!inviteCode}
            className="inline-flex rounded-xl bg-white px-3 py-2 text-xs font-black text-neutral-800 disabled:text-neutral-400 items-center justify-center text-center"
          >
            {tx("Copiar código")}{" "}</button>
          <button
            type="button"
            onClick={() => copyValue(inviteUrl, "URL copiada")}
            disabled={!inviteUrl}
            className="inline-flex rounded-xl bg-white px-3 py-2 text-xs font-black text-neutral-800 disabled:text-neutral-400 items-center justify-center text-center"
          >
            {tx("Copiar enlace")}{" "}</button>
        </div>
      </div>

      <button
        type="button"
        onClick={handleRegenerate}
        disabled={isRegenerating}
        className="flex mt-2 w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs font-black text-neutral-800 disabled:text-neutral-300 items-center justify-center text-center"
      >
        {isRegenerating ? "Regenerando..." : tx("Regenerar invitación")}
      </button>

      {copiedLabel ? (
        <p className="mt-2 text-center text-xs font-semibold text-neutral-600">
          {copiedLabel}
        </p>
      ) : null}
      {error ? (
        <p className="mt-2 text-center text-xs font-semibold text-red-600">
          {tx(error)}
        </p>
      ) : null}
    </AdminSearchItem>
  )
}

export default function AdminPage() {
  return (
    <AdminSearchProvider>
      <AdminPageContent />
    </AdminSearchProvider>
  )
}

function AdminPageContent() {
  const searching = useAdminSearching()
  const { tx } = useI18n()
  const { t } = useI18n()
  const { hasLeagueAdminRole, updateLeagueStatusColorsEnabled, isSuperuser, isAppAdmin } =
    useLeagueAccess()
  const { activeLeague, activeSeason, matches, roundSettings } = useCurrentLeagueData(); const { seasons } = useSeasonSettings()
  const [selectedTournamentSeasonId, setSelectedTournamentSeasonId] = useState(activeSeason.id)
  const [isUpdatingStatusColors, setIsUpdatingStatusColors] = useState(false)
  const [statusColorsError, setStatusColorsError] = useState<string | null>(null)
  const canAccessAdmin = hasLeagueAdminRole(activeLeague.id)
  const { canCreate: canCreateTournament } = useTournamentAccess(false)
  const statusColorsEnabled = activeLeague.statusColorsEnabled !== false
  const openIncidentCount = matches.filter(
    (match) => match.incidentStatus === "open",
  ).length
  const leagueSeasons = seasons.filter((season) => season.leagueId === activeLeague.id); const selectedSeasonId = leagueSeasons.some((season) => season.id === selectedTournamentSeasonId) ? selectedTournamentSeasonId : leagueSeasons.some((season) => season.id === activeSeason.id) ? activeSeason.id : leagueSeasons[0]?.id ?? ""

  if (!canAccessAdmin) {
    return (
      <div className="compact-page space-y-3">
        <header className="app-page-header">
          <BackButton fallbackHref="/settings" label={t.common.back} />
          <h1 className="type-page-title mt-1 text-xl font-black tracking-tight">
            {t.adminPanel.accessDeniedTitle}
          </h1>
        </header>
        <AppCard>
          <p className="font-bold">{t.adminPanel.accessDeniedCardTitle}</p>
          <p className="mt-1 text-xs font-semibold text-neutral-500">
            {t.adminPanel.accessDeniedDescription}
          </p>
        </AppCard>
      </div>
    )
  }

  async function handleStatusColorsToggle() {
    if (isUpdatingStatusColors) {
      return
    }

    setIsUpdatingStatusColors(true)
    setStatusColorsError(null)

    const ok = await updateLeagueStatusColorsEnabled(
      activeLeague.id,
      !statusColorsEnabled,
    )

    setIsUpdatingStatusColors(false)

    if (!ok) {
      setStatusColorsError(
        "No se ha podido guardar el ajuste. Revisa Supabase o inténtalo de nuevo.",
      )
    }
  }

  return (
    <div className="compact-page space-y-4">
      <header className="app-page-header">
        <BackButton fallbackHref="/settings" label={t.common.back} />
        <h1 className="type-page-title mt-0.5 text-xl font-black tracking-tight">
          {tx("Administración de liga")}{" "}</h1>
      </header>

      <AdminSearchBox />

      <AdminGroup
        title={tx("General y apariencia")}
        description={tx("Identidad, lugares habituales y presentación visual de la liga.")}
      >
        <AdminLinkRow
          href="/admin/league"
          title={tx("Configuración general")}
          description={tx("Edita nombre, descripción, logo, lugares y estadísticas históricas.")}
        />
        <AdminSearchItem id="status-colors" keywordKey="status-colors" texts={[tx("Código de color"), tx("Usa colores suaves en etiquetas de estado, pagos y jornadas.")]} className="settings-search-target px-3 py-3">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-black text-neutral-950">{tx("Código de color")}</p>
              <p className="mt-0.5 text-xs font-semibold leading-5 text-neutral-500">
                {tx("Usa colores suaves en etiquetas de estado, pagos y jornadas.")}{" "}</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={statusColorsEnabled}
              aria-label={tx("Código de color")}
              onClick={handleStatusColorsToggle}
              disabled={isUpdatingStatusColors}
              className={`relative h-7 w-12 shrink-0 rounded-full transition disabled:opacity-60 ${
                statusColorsEnabled ? "bg-neutral-950" : "bg-neutral-300"
              }`}
            >
              <span
                className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow-sm transition ${
                  statusColorsEnabled ? "left-6" : "left-1"
                }`}
              />
            </button>
          </div>
          {statusColorsError ? (
            <p className="mt-2 text-xs font-semibold text-red-600">
              {tx(statusColorsError)}
            </p>
          ) : null}
        </AdminSearchItem>
      </AdminGroup>

      <AdminGroup
        title={tx("Personas y accesos")}
        description="Plantilla, cuentas vinculadas, espectadores, suplentes e invitaciones."
      >
        <AdminLinkRow
          href="/admin/users"
          title={tx("Jugadores, usuarios y espectadores")}
          description={tx("Gestiona nombres visibles, vinculaciones, permisos y accesos de lectura.")}
        />
        <AdminLinkRow
          href="/admin/substitutes"
          title={tx("Suplentes y reemplazos")}
          description={tx("Gestiona la bolsa de suplentes, sustituciones puntuales y bajas permanentes.")}
        />
        <AdminInviteCard leagueId={activeLeague.id} />
      </AdminGroup>

      <AdminGroup
        title={tx("Competición")}
        description={tx("Temporada, reglas, calendario, jornadas y reconocimientos.")}
      >
        <AdminLinkRow
          href="/admin/season"
          title={tx("Administrar temporada")}
          description={tx("Gestiona estado, calendario, reglas, inscripción, plantilla y ciclo de vida.")}
        />
        <AdminLinkRow
          href="/admin/mvp"
          title={tx("Administrar MVP")}
          description={tx("Consulta los MVP de jornadas cerradas y el resultado de la temporada.")}
        />
        {canCreateTournament && leagueSeasons.length > 0 ? <div id="organize-tournament" hidden={searching} className="settings-search-target px-3 py-3">
          <p className="text-sm font-black text-neutral-950">{tx("Organizar torneo")}</p><p className="mt-0.5 text-xs font-semibold leading-5 text-neutral-500">{tx("Crea un torneo con los jugadores inscritos en esta temporada.")}</p>
          <label className="mt-3 block"><span className="mb-1 block type-caption font-black uppercase tracking-wider text-neutral-500">{tx("Temporada")}</span><select value={selectedSeasonId} onChange={(event) => setSelectedTournamentSeasonId(event.target.value)} className="min-h-11 w-full rounded-xl border border-neutral-200 bg-white px-3 text-sm font-bold text-neutral-900">{leagueSeasons.map((season) => <option key={season.id} value={season.id}>{season.name}</option>)}</select></label>
          <Link href={`/tournaments/new?sourceLeagueId=${encodeURIComponent(activeLeague.id)}&sourceSeasonId=${encodeURIComponent(selectedSeasonId)}&sourceLeagueName=${encodeURIComponent(activeLeague.name)}`} className="mt-2 flex min-h-11 items-center justify-center rounded-xl bg-neutral-950 px-4 py-2 text-center text-sm font-black text-white transition active:scale-[0.99]">{tx("Organizar torneo")}</Link>
        </div> : null}
      </AdminGroup>

      <AdminGroup
        title={tx("Operaciones")}
        description={tx("Trabajo diario, incidencias y comunicación con los jugadores.")}
      >
        <AdminLinkRow
          href="/admin/incidents"
          title={tx("Buzón de incidencias")}
          description={tx("Revisa y resuelve las incidencias pendientes de los partidos.")}
          tone={openIncidentCount > 0 ? "warning" : "default"}
          badge={
            openIncidentCount > 0 ? (
              <span className="rounded-full bg-amber-500 px-2 py-0.5 type-caption font-black text-white">
                {openIncidentCount}
              </span>
            ) : null
          }
        />
        <AdminLinkRow
          href="/admin/announcements"
          title={tx("Comunicados")}
          description={tx("Publica avisos en HOME y envía notificaciones a la liga.")}
        />
        <AdminLinkRow
          href="/admin/media-kit"
          title={tx("Centro de difusión")}
          description={tx("Genera imágenes de reglas, inscripciones, calendario, inicio y cuenta atrás listas para compartir.")}
        />
        {isSuperuser || isAppAdmin ? (
          <AdminLinkRow
            href="/admin/tutorials"
            title={tx("Tutoriales")}
            description={tx("Sube vídeos de ayuda y elige quién puede verlos: toda la app o ligas concretas.")}
          />
        ) : null}
        {roundSettings.registrationFee.enabled ? (
          <AdminLinkRow href="/admin/season/finances" title={tx("Economía de temporada")} description={tx("Controla ingresos de inscripción, gastos y saldo disponible.")} />
        ) : null}
      </AdminGroup>

      <AdminGroup
        title={tx("Datos y control")}
        description={tx("Auditoría, configuración de avisos y exportaciones.")}
      >
        <AdminLinkRow
          href="/activity?scope=admin"
          title={tx("Historial y auditoría")}
          description={tx("Revisa la actividad administrativa y configura los avisos generales de la liga.")}
        />
        <AdminLinkRow
          href="/admin/exports"
          title={tx("Exportar datos")}
          description={tx("Descarga clasificación y resultados de cualquier temporada en CSV.")}
        />
      </AdminGroup>

      {qaModeEnabled ? (
        <AdminGroup
          title={tx("Herramientas internas")}
          description={tx("Utilidades exclusivas para pruebas en entornos controlados.")}
        >
          <AdminLinkRow
            href="/admin/qa"
            title={t.adminPanel.qaTitle}
            description={t.adminPanel.qaDescription}
            tone="qa"
            badge={
              <span className="rounded-full bg-amber-200 px-2 py-0.5 type-caption font-black uppercase text-amber-950">
                QA
              </span>
            }
          />
        </AdminGroup>
      ) : null}
    </div>
  )
}
