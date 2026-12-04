"use client"

import { ChangeEvent, FormEvent, useEffect, useState } from "react"
import { useSession } from "next-auth/react"
import { ImageCropDialog } from "@/components/images/ImageCropDialog"
import { LeagueLocationsEditor } from "@/components/league/LeagueLocationsEditor"
import { LeagueLogo } from "@/components/league/LeagueLogo"
import { AppCard } from "@/components/ui/AppCard"
import { BackButton } from "@/components/ui/BackButton"
import { AdminBlockHeader } from "@/components/admin/AdminBlockHeader"
import { AdminSearchBox, AdminSearchProvider, useAdminSearching } from "@/components/admin/AdminSearch"
import { SeasonAdminSection } from "@/components/admin/season/SeasonAdminSection"
import { useLeagueAccess } from "@/context/LeagueAccessProvider"
import { useCurrentLeagueData } from "@/hooks/useCurrentLeagueData"
import { useI18n } from "@/i18n/I18nProvider"
import { readFileAsDataUrl, validateImageFile } from "@/lib/clientImages"
import { recordActivityEvent } from "@/lib/activity"
import { showActionFeedback } from "@/lib/actionFeedback"
import type { LeagueLocation } from "@/lib/leagueLocations"
import { DEFAULT_LEAGUE_ACCENT, normalizeAccentColor } from "@/lib/visualStyle"
import { extractLogoAccentPalette } from "@/lib/logoAccentPalette"
import { FeedbackToast } from "@/components/ui/FeedbackToast"

type LeagueIdentityFormProps = {
  leagueId: string
  seasonId: string | null
  initialName: string
  initialDescription: string
  initialLogoUrl?: string | null
  initialRecommendations: string
  initialAccentColor?: string | null
}

type LeagueLocationsFormProps = {
  leagueId: string
  seasonId: string | null
  initialLocations: LeagueLocation[]
}

type DeleteLeagueCardProps = {
  leagueId: string
  leagueName: string
  onDeleteLeague: (leagueId: string) => Promise<boolean>
}

function getActorFromSession(session: ReturnType<typeof useSession>["data"]) {
  return {
    actorEmail: session?.user?.email ?? "system@smash-lob.local",
    actorDisplayName: session?.user?.name ?? null,
  }
}

function LeagueIdentityForm({
  leagueId,
  seasonId,
  initialName,
  initialDescription,
  initialLogoUrl,
  initialRecommendations,
  initialAccentColor,
}: LeagueIdentityFormProps) {
  const { tx, t } = useI18n()
  const { data: session } = useSession()
  const { updateLeagueDetails, updateLeagueLogo, updateLeagueAccentColor } = useLeagueAccess()
  const [name, setName] = useState(initialName)
  const [description, setDescription] = useState(initialDescription)
  const [logoUrl, setLogoUrl] = useState(initialLogoUrl ?? null)
  const [recommendations, setRecommendations] = useState(initialRecommendations)
  const [accentColor, setAccentColor] = useState(normalizeAccentColor(initialAccentColor))
  const [accentTouched, setAccentTouched] = useState(false)
  const [logoCropSource, setLogoCropSource] = useState<string | null>(null)
  const [isSavingDetails, setIsSavingDetails] = useState(false)
  const [isSavingLogo, setIsSavingLogo] = useState(false)
  const [detailsError, setDetailsError] = useState<string | null>(null)
  const [logoError, setLogoError] = useState<string | null>(null)

  const cleanName = name.trim()
  const cleanDescription = description.trim()
  const canSaveDetails = cleanName.length > 0 && !isSavingDetails
  const previewLeagueName = cleanName || initialName

  useEffect(() => {
    if (!logoUrl || accentTouched || normalizeAccentColor(initialAccentColor) !== DEFAULT_LEAGUE_ACCENT) return
    let active = true
    void extractLogoAccentPalette(logoUrl).then((colors) => {
      if (active && colors[0]) setAccentColor(normalizeAccentColor(colors[0]))
    }).catch(() => null)
    return () => { active = false }
  }, [accentTouched, initialAccentColor, logoUrl])

  async function handleSubmitDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!canSaveDetails) {
      return
    }

    setIsSavingDetails(true)
    setDetailsError(null)

    const updated = await updateLeagueDetails(leagueId, {
      name: cleanName,
      description: cleanDescription,
      recommendations: recommendations.trim(),
    })

    setIsSavingDetails(false)

    if (!updated) {
      setDetailsError(
        "No se han podido guardar los datos de la liga en la base de datos. Revisa Supabase o smash-lob-last-supabase-error."
      )
      return
    }

    if (accentColor !== normalizeAccentColor(initialAccentColor)) {
      const accentUpdated = await updateLeagueAccentColor(leagueId, accentColor)
      if (!accentUpdated) {
        setIsSavingDetails(false)
        setDetailsError(t.settings.leagueAccentSaveError)
        return
      }
    }

    try {
      await recordActivityEvent({
        leagueId,
        seasonId,
        ...getActorFromSession(session),
        type: "league_updated",
        title: "Datos de liga actualizados",
        description: tx(`La liga ha pasado a llamarse ${cleanName}.`),
        metadata: {
          previousName: initialName,
          nextName: cleanName,
          previousDescription: initialDescription,
          nextDescription: cleanDescription,
          previousRecommendations: initialRecommendations,
          nextRecommendations: recommendations.trim(),
        },
      })
    } catch {
      // Los datos ya están guardados; la actividad es auxiliar.
    }

    showActionFeedback({ tone: "success", message: "Datos de liga guardados." })
  }

  async function saveLogo(nextLogoUrl: string | null) {
    setIsSavingLogo(true)
    setLogoError(null)

    const updated = await updateLeagueLogo(leagueId, nextLogoUrl)

    setIsSavingLogo(false)

    if (!updated) {
      setLogoError(
        "No se ha podido guardar el logo de la liga. Revisa Supabase o smash-lob-last-supabase-error."
      )
      return false
    }

    setLogoUrl(nextLogoUrl)

    try {
      await recordActivityEvent({
        leagueId,
        seasonId,
        ...getActorFromSession(session),
        type: "league_logo_updated",
        title: nextLogoUrl ? "Logo de liga actualizado" : "Logo de liga eliminado",
        description: nextLogoUrl
          ? "Se ha actualizado el logo de la liga."
          : "Se ha eliminado el logo personalizado de la liga.",
        metadata: {
          hadPreviousLogo: Boolean(logoUrl),
          hasLogo: Boolean(nextLogoUrl),
        },
      })
    } catch {
      // El logo ya está guardado; la actividad es auxiliar.
    }

    showActionFeedback({
      tone: "success",
      message: nextLogoUrl ? "Logo guardado." : "Logo eliminado.",
    })
    return true
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]

    if (!file) {
      return
    }

    try {
      validateImageFile(file)
      setLogoError(null)
      setLogoCropSource(await readFileAsDataUrl(file))
    } catch (imageError) {
      setLogoError(
        imageError instanceof Error
          ? imageError.message
          : "No se ha podido procesar la imagen."
      )
    } finally {
      event.target.value = ""
    }
  }

  return (
    <form onSubmit={handleSubmitDetails}>
      <AppCard>
        <p className="font-bold">{tx("Datos de la liga")}</p>
        <p className="mt-1 text-xs font-semibold text-neutral-500">
          {tx("Edita el nombre, la descripción y el logo que ven los jugadores.")}{" "}</p>

        <div className="mt-4 flex items-center gap-3 rounded-2xl bg-neutral-100 p-3">
          <LeagueLogo
            league={{ name: previewLeagueName, logoUrl }}
            size="lg"
            previewable
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-black">{previewLeagueName}</p>
            <p className="mt-1 text-xs text-neutral-500">
              {logoUrl ? "Logo personalizado activo." : tx("Se usan iniciales si no hay logo.")}
            </p>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className="block rounded-2xl bg-neutral-950 px-3 py-2.5 text-center text-sm font-black text-white">
            {isSavingLogo ? "Guardando..." : "Subir logo"}
            <input
              type="file"
              accept="image/*"
              disabled={isSavingLogo}
              onChange={handleFileChange}
              className="sr-only"
            />
          </label>

          <button
            type="button"
            onClick={() => saveLogo(null)}
            disabled={!logoUrl || isSavingLogo}
            className="inline-flex rounded-2xl bg-neutral-100 px-3 py-2.5 text-sm font-black text-neutral-800 disabled:text-neutral-400 items-center justify-center text-center"
          >
            {tx("Quitar logo")}
          </button>
        </div>

        {logoError ? (
          <p className="mt-3 text-center text-sm font-semibold text-red-600">
            {tx(logoError)}
          </p>
        ) : null}

        <div className="mt-4 space-y-4 border-t border-neutral-100 pt-5">
          <label className="block">
            <span className="text-sm font-semibold text-neutral-700">
              {tx("Nombre de la liga")}{" "}</span>
            <input
              value={name}
              disabled={isSavingDetails}
              onChange={(event) => {
                setName(event.target.value)
                setDetailsError(null)
              }}
              className="mt-2 w-full rounded-2xl border border-neutral-200 bg-white px-3 py-2.5 text-sm font-semibold text-neutral-900 shadow-sm outline-none focus:border-neutral-400 disabled:bg-neutral-100"
            />
          </label>

          <label className="block">
            <span className="text-sm font-semibold text-neutral-700">
              {tx("Descripción")}{" "}</span>
            <textarea
              value={description}
              disabled={isSavingDetails}
              rows={3}
              onChange={(event) => {
                setDescription(event.target.value)
                setDetailsError(null)
              }}
              className="mt-2 w-full resize-none rounded-2xl border border-neutral-200 bg-white px-3 py-2.5 text-sm font-semibold text-neutral-900 shadow-sm outline-none focus:border-neutral-400 disabled:bg-neutral-100"
            />
          </label>

          <label
            id="recomendaciones"
            className="settings-search-target block scroll-mt-28"
          >
            <span className="text-sm font-semibold text-neutral-700">
              {tx("Recomendaciones de la liga")}{" "}</span>
            <textarea
              value={recommendations}
              disabled={isSavingDetails}
              rows={5}
              onChange={(event) => {
                setRecommendations(event.target.value)
                setDetailsError(null)
              }}
              placeholder={tx("Bolas recomendadas, pistas habituales, equipamiento o cualquier sugerencia práctica para los jugadores.")}
              className="mt-2 w-full resize-none rounded-2xl border border-neutral-200 bg-white px-3 py-2.5 text-sm font-semibold text-neutral-900 shadow-sm outline-none focus:border-neutral-400 disabled:bg-neutral-100"
            />
            <p className="mt-1 text-xs text-neutral-500">
              {tx("Este bloque aparecerá como guía rápida para todos los miembros de la liga.")}{" "}</p>
          </label>

          <label className="block">
            <span className="text-sm font-semibold text-neutral-700">{t.settings.leagueAccentColor}</span>
            <span className="mt-1 block text-xs text-neutral-500">
              {t.settings.leagueAccentDescription}
            </span>
            <div className="mt-2 flex items-center gap-3 rounded-2xl border border-neutral-200 bg-white px-3 py-2.5 shadow-sm">
              <input
                aria-label={t.settings.leagueAccentColor}
                type="color"
                value={accentColor}
                disabled={isSavingDetails}
                onChange={(event) => {
                  setAccentTouched(true)
                  setAccentColor(normalizeAccentColor(event.target.value))
                  setDetailsError(null)
                }}
                className="h-10 w-14 cursor-pointer rounded-xl border-0 bg-transparent p-0"
              />
              <span className="font-mono text-sm font-bold uppercase text-neutral-700">{accentColor}</span>
              <button
                type="button"
                onClick={() => { setAccentTouched(true); setAccentColor(DEFAULT_LEAGUE_ACCENT) }}
                className="ml-auto inline-flex items-center justify-center rounded-xl bg-neutral-100 px-3 py-2 text-center text-xs font-black text-neutral-700"
              >
                {t.common.reset}
              </button>
            </div>
          </label>
        </div>

        <button
          type="submit"
          disabled={!canSaveDetails}
          className="flex mt-4 w-full rounded-2xl bg-neutral-950 px-3 py-2.5 text-sm font-black text-white disabled:bg-neutral-300 items-center justify-center text-center"
        >
          {isSavingDetails ? "Guardando..." : tx("Guardar datos de liga")}
        </button>

        {detailsError ? (
          <p className="mt-3 text-center text-sm font-semibold text-red-600">
            {tx(detailsError)}
          </p>
        ) : null}

      </AppCard>

      {logoCropSource ? (
        <ImageCropDialog
          src={logoCropSource}
          title={tx("Recortar logo de la liga")}
          description={tx("Ajusta el encuadre. Los PNG transparentes conservarán el fondo transparente.")}
          shape="square"
          outputSize={512}
          outputType="auto"
          maxOutputBytes={512 * 1024}
          onCancel={() => setLogoCropSource(null)}
          onConfirm={async (dataUrl) => {
            const saved = await saveLogo(dataUrl)
            if (saved) {
              setLogoCropSource(null)
            }
            return saved
          }}
        />
      ) : null}
    </form>
  )
}

function ProfileStatisticsVisibilityCard({
  leagueId,
  enabled,
}: {
  leagueId: string
  enabled: boolean
}) {
  const { t, tx } = useI18n()
  const { updateLeagueShowHistoricalProfileStats } = useLeagueAccess()
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleToggle() {
    if (isSaving) {
      return
    }

    setIsSaving(true)
    setError(null)

    const updated = await updateLeagueShowHistoricalProfileStats(
      leagueId,
      !enabled
    )

    setIsSaving(false)

    if (!updated) {
      setError(t.adminLeague.profileStatsVisibilityError)
    }
  }

  return (
    <AppCard>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-bold">{t.adminLeague.profileStatsVisibilityTitle}</p>
          <p className="mt-1 text-xs font-semibold leading-5 text-neutral-500">
            {t.adminLeague.profileStatsVisibilityDescription}
          </p>
          <p className="mt-1.5 type-caption font-black text-neutral-700">
            {enabled
              ? t.adminLeague.profileStatsVisibilityAll
              : t.adminLeague.profileStatsVisibilityCurrent}
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          onClick={handleToggle}
          disabled={isSaving}
          className={`relative h-7 w-12 shrink-0 rounded-full transition disabled:opacity-60 ${
            enabled ? "bg-neutral-950" : "bg-neutral-300"
          }`}
        >
          <span
            className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow-sm transition ${
              enabled ? "left-6" : "left-1"
            }`}
          />
        </button>
      </div>

      {error ? (
        <p className="mt-3 text-xs font-semibold text-red-600">{tx(error)}</p>
      ) : null}
    </AppCard>
  )
}

function DeleteLeagueCard({
  leagueId,
  leagueName,
  onDeleteLeague,
}: DeleteLeagueCardProps) {
  const { tx } = useI18n()
  const [confirmation, setConfirmation] = useState("")
  const [isDeleting, setIsDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const canDelete = confirmation.trim() === leagueName

  async function handleDelete() {
    if (!canDelete || isDeleting) {
      return
    }

    setIsDeleting(true)
    setError(null)

    const deleted = await onDeleteLeague(leagueId)

    setIsDeleting(false)

    if (!deleted) {
      setError(
        "No se ha podido eliminar la liga. Revisa Supabase o smash-lob-last-supabase-error."
      )
      return
    }

    window.location.replace("/leagues")
  }

  return (
    <AppCard className="border-red-200 bg-red-50">
      <p className="font-bold text-red-950">{tx("Eliminar liga")}</p>
      <p className="mt-2 text-sm text-red-900/80">
        {tx("Esta acción elimina la liga completa de la base de datos: temporadas, jugadores, partidos, resultados, invitaciones y miembros. Solo aparece para el creador de la liga.")}{" "}</p>

      <label className="mt-4 block">
        <span className="text-sm font-semibold text-red-950">
          {tx("Escribe el nombre exacto de la liga para confirmar")}{" "}</span>
        <input
          value={confirmation}
          disabled={isDeleting}
          onChange={(event) => {
            setConfirmation(event.target.value)
            setError(null)
          }}
          placeholder={leagueName}
          className="mt-2 w-full rounded-2xl border border-red-200 bg-white px-3 py-2.5 text-sm font-semibold text-neutral-900 shadow-sm outline-none focus:border-red-400 disabled:bg-red-100"
        />
      </label>

      <button
        type="button"
        onClick={handleDelete}
        disabled={!canDelete || isDeleting}
        className="flex mt-3 w-full rounded-2xl bg-red-700 px-3 py-2.5 text-sm font-black text-white disabled:bg-red-200 items-center justify-center text-center"
      >
        {isDeleting ? tx("Eliminando...") : tx("Eliminar liga definitivamente")}
      </button>

      <FeedbackToast when={error} message={error ? tx(error) : ""} />
    </AppCard>
  )
}

function LeagueLocationsForm({
  leagueId,
  seasonId,
  initialLocations,
}: LeagueLocationsFormProps) {
  const { tx } = useI18n()
  const { data: session } = useSession()
  const { t } = useI18n()
  const { updateLeagueLocations } = useLeagueAccess()

  const [locations, setLocations] = useState(initialLocations)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    setIsSaving(true)
    setError(null)

    const updated = await updateLeagueLocations(leagueId, locations)

    setIsSaving(false)

    if (!updated) {
      setError(
        "No se han podido guardar los lugares en la base de datos. Revisa Supabase o smash-lob-last-supabase-error."
      )
      return
    }

    try {
      await recordActivityEvent({
        leagueId,
        seasonId,
        ...getActorFromSession(session),
        type: "league_locations_updated",
        title: tx("Lugares actualizados"),
        description: tx(`La liga tiene ${locations.length} lugar${locations.length === 1 ? "" : "es"} habitual${locations.length === 1 ? "" : "es"}.`),
        metadata: {
          previousLocations: initialLocations,
          nextLocations: locations,
        },
      })
    } catch {
      // Los lugares ya están guardados; la actividad es auxiliar.
    }

    showActionFeedback({ tone: "success", message: t.adminLeague.saved })
  }

  return (
    <form onSubmit={handleSubmit}>
      <AppCard>
        <p className="font-bold">{t.adminLeague.locationsTitle}</p>
        <p className="mt-1 text-xs font-semibold text-neutral-500">
          {t.adminLeague.locationsDescription}
        </p>

        <div className="mt-4">
          <LeagueLocationsEditor
            locations={locations}
            onChange={(nextLocations) => {
              setLocations(nextLocations)
              setError(null)
            }}
            disabled={isSaving}
            copy={{
              emptyLocations: t.adminLeague.emptyLocations,
              addLocationTitle: t.adminLeague.addLocationTitle,
              locationName: t.adminLeague.locationName,
              locationPlaceholder: t.adminLeague.locationPlaceholder,
              town: t.adminLeague.town,
              townPlaceholder: t.adminLeague.townPlaceholder,
              googleLocation: t.adminLeague.googleLocation,
              googleLocationPlaceholder: t.adminLeague.googleLocationPlaceholder,
              courts: t.adminLeague.courts,
              courtsPlaceholder: t.adminLeague.courtsPlaceholder,
              duplicatedLocation: t.adminLeague.duplicatedLocation,
              addLocation: t.adminLeague.addLocation,
              editLocation: t.adminLeague.editLocation,
              saveLocation: t.adminLeague.saveLocation,
              cancelLocationEdit: t.adminLeague.cancelLocationEdit,
              removeLocation: t.adminLeague.removeLocation,
              openMaps: t.adminLeague.openMaps,
              searchMaps: t.adminLeague.searchMaps,
              googleApiMissing: t.adminLeague.googleApiMissing,
            }}
          />
        </div>

        <button
          type="submit"
          disabled={isSaving}
          className="flex mt-4 w-full rounded-2xl bg-neutral-950 px-3 py-2.5 text-sm font-black text-white disabled:bg-neutral-300 items-center justify-center text-center"
        >
          {isSaving ? "Guardando..." : t.adminLeague.save}
        </button>

        {error ? (
          <p className="mt-3 text-center text-sm font-semibold text-red-600">
            {tx(error)}
          </p>
        ) : null}

      </AppCard>
    </form>
  )
}

export default function AdminLeaguePage() {
  return (
    <AdminSearchProvider>
      <AdminLeaguePageContent />
    </AdminSearchProvider>
  )
}

function AdminLeaguePageContent() {
  const searching = useAdminSearching()
  const { tx } = useI18n()
  const { t } = useI18n()
  const { deleteLeague, hasLeagueAdminRole, isLeagueCreator } = useLeagueAccess()
  const { activeLeague, activeSeason } = useCurrentLeagueData()
  const canAccessAdmin = hasLeagueAdminRole(activeLeague.id)
  const canDeleteLeague = isLeagueCreator(activeLeague.id)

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

  return (
    <div className="compact-page space-y-3">
      <header className="app-page-header">
        <BackButton fallbackHref="/admin" label={t.common.back} />

        <h1 className="type-page-title mt-0.5 text-xl font-black tracking-tight">
          {t.adminLeague.title}
        </h1>

      </header>

      <AdminSearchBox />

      <AppCard hidden={searching} className="p-3">
        <p className="text-sm font-black text-neutral-950">{tx("Accesos rápidos")}</p>
        <div className={`mt-3 grid gap-2 ${canDeleteLeague ? "grid-cols-4" : "grid-cols-3"}`}>
          {[
            { href: "#bloque-identidad", label: tx("Identidad"), primary: true },
            { href: "#bloque-lugares", label: tx("Lugares") },
            { href: "#bloque-historial", label: tx("Estadísticas") },
            ...(canDeleteLeague ? [{ href: "#bloque-zona-sensible", label: tx("Zona sensible"), danger: true }] : []),
          ].map((link) => (
            <a
              key={link.href}
              href={link.href}
              onClick={() => {
                const target = document.getElementById(link.href.replace("#bloque-", ""))
                if (target instanceof HTMLDetailsElement) target.open = true
              }}
              className={`rounded-xl px-2 py-2 text-center text-xs font-black ${link.danger ? "bg-red-50 text-red-700" : link.primary ? "bg-neutral-950 text-white" : "bg-neutral-100 text-neutral-800"}`}
            >
              {link.label}
            </a>
          ))}
        </div>
      </AppCard>

      <AdminBlockHeader
        id="bloque-identidad"
        number={1}
        title={tx("Identidad")}
        description={tx("Nombre, descripción y logotipo que identifican la competición.")}
      />
      <SeasonAdminSection id="identidad" title={tx("Datos de la liga")} summary={activeLeague.name} className="settings-search-target">
        <LeagueIdentityForm
          key={`${activeLeague.id}-identity`}
          leagueId={activeLeague.id}
          seasonId={activeSeason.id}
          initialName={activeLeague.name}
          initialDescription={activeLeague.description}
          initialLogoUrl={activeLeague.logoUrl}
          initialRecommendations={activeLeague.recommendations ?? ""}
          initialAccentColor={activeLeague.accentColor}
        />
      </SeasonAdminSection>

      <AdminBlockHeader
        id="bloque-lugares"
        number={2}
        title={tx("Lugares habituales")}
        description={tx("Clubes, municipios, pistas y enlaces de localización usados con frecuencia.")}
      />
      <SeasonAdminSection id="lugares" title={tx("Lugares habituales")} summary={`${activeLeague.locations.length} ${tx("Lugares")}`} className="settings-search-target">
        <LeagueLocationsForm
          key={`${activeLeague.id}-locations`}
          leagueId={activeLeague.id}
          seasonId={activeSeason.id}
          initialLocations={activeLeague.locations}
        />
      </SeasonAdminSection>

      <AdminBlockHeader
        id="bloque-historial"
        number={3}
        title={tx("Historial y perfiles")}
        description={tx("Decide si los perfiles incluyen estadísticas de temporadas anteriores.")}
      />
      <SeasonAdminSection id="estadisticas-perfil" title={tx("Historial y perfiles")} summary={activeLeague.showHistoricalProfileStats === true ? tx("Activado") : tx("Desactivado")} className="settings-search-target">
        <ProfileStatisticsVisibilityCard
          leagueId={activeLeague.id}
          enabled={activeLeague.showHistoricalProfileStats === true}
        />
      </SeasonAdminSection>

      {canDeleteLeague ? (
        <>
          <AdminBlockHeader
            id="bloque-zona-sensible"
            number={4}
            title={tx("Zona sensible")}
            description={tx("Acciones permanentes reservadas al creador de la liga.")}
            danger
          />
          <SeasonAdminSection id="zona-sensible" title={tx("Eliminar liga")} className="settings-search-target">
            <DeleteLeagueCard
              leagueId={activeLeague.id}
              leagueName={activeLeague.name}
              onDeleteLeague={deleteLeague}
            />
          </SeasonAdminSection>
        </>
      ) : null}
    </div>
  )
}
