"use client"
import Link from "next/link"
import { useCallback, useEffect, useMemo, useState } from "react"
import { CompetitivePlayerAvatarEditor } from "@/components/application-admin/CompetitivePlayerAvatarEditor"
import { AppCard } from "@/components/ui/AppCard"
import { BackButton } from "@/components/ui/BackButton"
import { useLeagueAccess } from "@/context/LeagueAccessProvider"
import { formatProfileName } from "@/lib/accountProfile"
import { showActionFeedback } from "@/lib/actionFeedback"
import { createLeagueLocation, normalizeMapsUrl } from "@/lib/leagueLocations"
type LeagueAccessRole = "creator" | "admin" | "player" | "spectator"
type UserLeagueAccess = {
  leagueId: string
  leagueName: string
  playerId: string | null
  playerDisplayName: string | null
  competitiveAvatarUrl: string | null
  role: LeagueAccessRole
  isOwner: boolean
}
type ApplicationUser = {
  id: string
  email: string
  displayName: string
  avatarUrl: string | null
  firstName: string
  lastName: string
  isSuperuser: boolean
  canCreateLeagues: boolean
  lightCreator: boolean
  profileCompleted: boolean
  availabilityCompleted: boolean
  createdAt: string
  suspendedAt: string | null
  suspensionReason: string | null
  leagueCount: number
  spectatorLeagueCount: number
  adminLeagueCount: number
  ownedLeagueCount: number
  leagueNames: string[]
  ownedLeagueNames: string[]
  leagueAccesses: UserLeagueAccess[]
  pushSubscriptionCount: number
  enabledPushSubscriptionCount: number
  notificationPreferenceCount: number
}
type ApplicationPlayer = {
  id: string
  leagueId: string
  leagueName: string
  displayName: string
  linkedUserId: string | null
  linkedUserEmail: string | null
  accountAvatarUrl: string | null
  competitiveAvatarUrl: string | null
}
type ApplicationSummary = {
  userCount: number
  activeUserCount: number
  suspendedUserCount: number
  leagueCount: number
  activeSeasonCount: number
  incompleteProfileCount: number
  incompleteAvailabilityCount: number
  activePushSubscriptionCount: number
}
type AuditItem = {
  id: string
  actorEmail: string
  targetEmail: string | null
  leagueId: string | null
  leagueName: string | null
  action: string
  metadata: Record<string, unknown>
  createdAt: string
}
type UsersPayload = {
  currentUserId: string
  summary: ApplicationSummary
  items: ApplicationUser[]
  players: ApplicationPlayer[]
  auditItems: AuditItem[]
}
type UserAction =
  | "suspend"
  | "reactivate"
  | "reset_profile"
  | "reset_availability"
  | "revoke_push"
  | "reset_notifications"
const EMPTY_SUMMARY: ApplicationSummary = {
  userCount: 0,
  activeUserCount: 0,
  suspendedUserCount: 0,
  leagueCount: 0,
  activeSeasonCount: 0,
  incompleteProfileCount: 0,
  incompleteAvailabilityCount: 0,
  activePushSubscriptionCount: 0,
}
function getApiErrorMessage(error: string, leagues?: string[]) {
  if (error === "cannot_delete_self") return "No puedes eliminar tu propia cuenta."
  if (error === "cannot_suspend_self") return "No puedes suspender tu propia cuenta."
  if (error === "protected_superuser") {
    return "Esta acción está protegida para cuentas superusuarias."
  }
  if (error === "user_owns_leagues") {
    return `La cuenta es propietaria de ${leagues?.join(", ") || "una liga"}. Transfiere o elimina esas ligas antes.`
  }
  if (error === "new_owner_suspended") {
    return "La nueva persona propietaria tiene la cuenta suspendida."
  }
  if (error === "new_owner_membership_not_found") {
    return "La nueva persona propietaria debe pertenecer a la liga."
  }
  if (error === "owner_mismatch") {
    return "La propiedad de la liga ha cambiado. Actualiza la pantalla e inténtalo de nuevo."
  }
  if (error === "same_owner") return "Selecciona otra persona propietaria."
  return `No se ha podido completar la operación (${error}).`
}
function formatDate(value: string | null) {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return new Intl.DateTimeFormat("es-ES", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date)
}
function formatDateTime(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "Fecha desconocida"
  return new Intl.DateTimeFormat("es-ES", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date)
}
function roleLabel(role: LeagueAccessRole) {
  if (role === "creator") return "Creador"
  if (role === "admin") return "Administrador"
  if (role === "spectator") return "Espectador"
  return "Jugador"
}
function metadataNumber(metadata: Record<string, unknown>, key: string) {
  const value = metadata[key]
  return typeof value === "number" && Number.isFinite(value) ? value : 0
}
function metadataString(metadata: Record<string, unknown>, key: string) {
  const value = metadata[key]
  return typeof value === "string" ? value : ""
}
function auditDescription(item: AuditItem) {
  const target = item.targetEmail ?? "una cuenta eliminada"
  if (item.action === "user_updated") {
    return `actualizó los datos de ${target}`
  }
  if (item.action === "user_suspended") {
    const reason = metadataString(item.metadata, "reason")
    return `suspendió la cuenta ${target}${reason ? ` · ${reason}` : ""}`
  }
  if (item.action === "user_reactivated") return `reactivó la cuenta ${target}`
  if (item.action === "profile_onboarding_reset") {
    return `reinició el perfil de ${target}`
  }
  if (item.action === "standard_availability_reset") {
    return `reinició la disponibilidad habitual de ${target}`
  }
  if (item.action === "push_devices_revoked") {
    return `revocó ${metadataNumber(item.metadata, "revokedCount")} dispositivo(s) de ${target}`
  }
  if (item.action === "notification_preferences_reset") {
    return `restableció las notificaciones de ${target}`
  }
  if (item.action === "league_ownership_transferred") {
    const previousOwner = metadataString(item.metadata, "previousOwnerEmail")
    return `transfirió ${item.leagueName ?? "una liga"} de ${previousOwner || "su propietario anterior"} a ${target}`
  }
  if (item.action === "user_deleted") return `eliminó la cuenta ${target}`
  return `realizó ${item.action} sobre ${target}`
}
async function fetchApplicationUsers() {
  const response = await fetch("/api/application-admin/users", {
    cache: "no-store",
  })
  const nextPayload = (await response.json()) as UsersPayload & { error?: string }
  if (!response.ok) {
    throw new Error(nextPayload.error ?? "application_users_lookup_failed")
  }
  return nextPayload
}
function SummaryMetric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl bg-neutral-100 px-2.5 py-2">
      <p className="text-lg font-black leading-none text-neutral-950">{value}</p>
      <p className="mt-1 type-caption font-black uppercase leading-3 text-neutral-500">
        {label}
      </p>
    </div>
  )
}
function ApplicationUsersView() {
  const { isSuperuser } = useLeagueAccess()
  const [payload, setPayload] = useState<UsersPayload | null>(null)
  const [query, setQuery] = useState("")
  const [loading, setLoading] = useState(true)
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [transferTargets, setTransferTargets] = useState<Record<string, string>>({})
  const loadUsers = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setPayload(await fetchApplicationUsers())
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? getApiErrorMessage(caughtError.message)
          : "No se han podido cargar los usuarios.",
      )
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => {
    if (!isSuperuser) return
    let cancelled = false
    fetchApplicationUsers()
      .then((nextPayload) => {
        if (!cancelled) {
          setPayload(nextPayload)
          setError(null)
        }
      })
      .catch((caughtError: unknown) => {
        if (!cancelled) {
          setError(
            caughtError instanceof Error
              ? getApiErrorMessage(caughtError.message)
              : "No se han podido cargar los usuarios.",
          )
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [isSuperuser])
  const visibleUsers = useMemo(() => {
    const cleanQuery = query.trim().toLocaleLowerCase("es-ES")
    if (!cleanQuery) return payload?.items ?? []
    return (payload?.items ?? []).filter((user) =>
      [
        user.email,
        user.displayName,
        user.suspendedAt ? "suspendido" : "activo",
        ...user.leagueNames,
      ]
        .join(" ")
        .toLocaleLowerCase("es-ES")
        .includes(cleanQuery),
    )
  }, [payload, query])
  function updateLocalUser(userId: string, changes: Partial<ApplicationUser>) {
    setPayload((current) =>
      current
        ? {
            ...current,
            items: current.items.map((user) =>
              user.id === userId ? { ...user, ...changes } : user,
            ),
          }
        : current,
    )
  }
  const visiblePlayers = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("es")
    const players = payload?.players ?? []
    if (!normalizedQuery) return players
    return players.filter((player) =>
      [player.displayName, player.leagueName, player.linkedUserEmail ?? ""]
        .join(" ")
        .toLocaleLowerCase("es")
        .includes(normalizedQuery),
    )
  }, [payload?.players, query])

  function getTransferCandidates(leagueId: string, ownerUserId: string) {
    return (payload?.items ?? []).filter(
      (candidate) =>
        candidate.id !== ownerUserId &&
        !candidate.suspendedAt &&
        candidate.leagueAccesses.some(
          (access) => access.leagueId === leagueId && access.role !== "spectator",
        ),
    )
  }
  async function saveUser(user: ApplicationUser) {
    if (busyKey) return
    setBusyKey(`${user.id}:save`)
    setError(null)
    try {
      const response = await fetch(`/api/application-admin/users/${encodeURIComponent(user.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: formatProfileName(user.firstName),
          lastName: formatProfileName(user.lastName),
          canCreateLeagues: user.canCreateLeagues,
          lightCreator: user.lightCreator,
        }),
      })
      const result = (await response.json()) as { error?: string }
      if (!response.ok) throw new Error(result.error ?? "application_user_update_failed")
      await loadUsers()
      showActionFeedback({ tone: "success", message: `Cuenta de ${user.email} actualizada.` })
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? getApiErrorMessage(caughtError.message)
          : "No se ha podido actualizar la cuenta.",
      )
    } finally {
      setBusyKey(null)
    }
  }
  async function runUserAction(
    user: ApplicationUser,
    action: UserAction,
    confirmation: string,
  ) {
    if (busyKey || !window.confirm(confirmation)) return
    let reason: string | null = null
    if (action === "suspend") {
      reason = window.prompt("Motivo de la suspensión (opcional):", "")
      if (reason === null) return
    }
    setBusyKey(`${user.id}:${action}`)
    setError(null)
    try {
      const response = await fetch(
        `/api/application-admin/users/${encodeURIComponent(user.id)}/actions`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, reason }),
        },
      )
      const result = (await response.json()) as {
        error?: string
        affectedCount?: number
      }
      if (!response.ok) throw new Error(result.error ?? "application_user_action_failed")
      await loadUsers()
      const messages: Record<UserAction, string> = {
        suspend: `Cuenta ${user.email} suspendida.`,
        reactivate: `Cuenta ${user.email} reactivada.`,
        reset_profile: `El perfil de ${user.email} deberá completarse de nuevo.`,
        reset_availability: `La disponibilidad habitual de ${user.email} se ha reiniciado.`,
        revoke_push: `${result.affectedCount ?? 0} dispositivo(s) revocado(s) para ${user.email}.`,
        reset_notifications: `Preferencias de notificación restablecidas para ${user.email}.`,
      }
      showActionFeedback({ tone: "success", message: messages[action] })
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? getApiErrorMessage(caughtError.message)
          : "No se ha podido completar la acción.",
      )
    } finally {
      setBusyKey(null)
    }
  }
  async function transferOwnership(
    owner: ApplicationUser,
    access: UserLeagueAccess,
  ) {
    const newOwnerUserId = transferTargets[access.leagueId]
    const newOwner = payload?.items.find((user) => user.id === newOwnerUserId)
    if (!newOwnerUserId || !newOwner || busyKey) return
    const confirmed = window.confirm(
      `¿Transferir la propiedad de ${access.leagueName} de ${owner.email} a ${newOwner.email}? El propietario anterior pasará a ser administrador.`,
    )
    if (!confirmed) return
    setBusyKey(`${access.leagueId}:transfer`)
    setError(null)
    try {
      const response = await fetch(
        `/api/application-admin/leagues/${encodeURIComponent(access.leagueId)}/transfer`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            currentOwnerUserId: owner.id,
            newOwnerUserId,
          }),
        },
      )
      const result = (await response.json()) as { error?: string }
      if (!response.ok) throw new Error(result.error ?? "league_ownership_transfer_failed")
      setTransferTargets((current) => ({ ...current, [access.leagueId]: "" }))
      await loadUsers()
      showActionFeedback({
        tone: "success",
        message: `Propiedad de ${access.leagueName} transferida a ${newOwner.email}.`,
      })
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? getApiErrorMessage(caughtError.message)
          : "No se ha podido transferir la liga.",
      )
    } finally {
      setBusyKey(null)
    }
  }
  async function deleteUser(user: ApplicationUser) {
    if (busyKey) return
    const confirmed = window.confirm(
      `¿Eliminar la cuenta ${user.email}? Se borrarán sus accesos a ligas, preferencias y suscripciones push. Los jugadores, partidos y resultados históricos se conservarán.`,
    )
    if (!confirmed) return
    setBusyKey(`${user.id}:delete`)
    setError(null)
    try {
      const response = await fetch(`/api/application-admin/users/${encodeURIComponent(user.id)}`, {
        method: "DELETE",
      })
      const result = (await response.json()) as { error?: string; leagues?: string[] }
      if (!response.ok) {
        throw Object.assign(new Error(result.error ?? "application_user_delete_failed"), {
          leagues: result.leagues,
        })
      }
      await loadUsers()
      showActionFeedback({ tone: "success", message: `Cuenta ${user.email} eliminada.` })
    } catch (caughtError) {
      const apiError = caughtError as Error & { leagues?: string[] }
      setError(getApiErrorMessage(apiError.message, apiError.leagues))
    } finally {
      setBusyKey(null)
    }
  }
  if (!isSuperuser) {
    return (
      <div className="compact-page space-y-3">
        <header className="app-page-header">
          <BackButton fallbackHref="/application-admin" label="Volver" />
          <h1 className="type-page-title mt-2 text-xl font-black">Acceso restringido</h1>
        </header>
        <AppCard>
          <p className="text-sm font-semibold text-neutral-600">
            Esta pantalla solo está disponible para superusuarios de Smash & Lob.
          </p>
        </AppCard>
      </div>
    )
  }
  const summary = payload?.summary ?? EMPTY_SUMMARY
  return (
    <div className="compact-page space-y-3">
      <header className="app-page-header">
        <BackButton fallbackHref="/application-admin" label="Volver" />
        <h1 className="type-page-title font-black tracking-tight">Gestión de usuarios</h1>
        <p className="mt-0.5 text-xs font-black uppercase tracking-[0.16em] text-red-600">
          Superusuario
        </p>
      </header>
<AppCard>
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="font-bold">Resumen global</p>
            <p className="mt-0.5 text-xs font-semibold text-neutral-500">
              Estado actual de Smash & Lob
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadUsers()}
            disabled={loading}
            className="inline-flex rounded-full bg-neutral-100 px-3 py-1.5 text-xs font-black text-neutral-700 disabled:text-neutral-300 items-center justify-center text-center"
          >
            Actualizar
          </button>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <SummaryMetric label="Usuarios" value={summary.userCount} />
          <SummaryMetric label="Activos" value={summary.activeUserCount} />
          <SummaryMetric label="Suspendidos" value={summary.suspendedUserCount} />
          <SummaryMetric label="Ligas" value={summary.leagueCount} />
          <SummaryMetric label="Temporadas activas" value={summary.activeSeasonCount} />
          <SummaryMetric label="Perfil pendiente" value={summary.incompleteProfileCount} />
          <SummaryMetric
            label="Disponibilidad pendiente"
            value={summary.incompleteAvailabilityCount}
          />
          <SummaryMetric
            label="Dispositivos push"
            value={summary.activePushSubscriptionCount}
          />
        </div>
      </AppCard>
      <AppCard className="p-3">
        <p className="font-bold">Usuarios</p>
        <p className="text-xs font-semibold text-neutral-500">
          {visibleUsers.length} de {payload?.items.length ?? 0} cuentas
        </p>
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Buscar por nombre, correo, estado o liga"
          className="mt-3 w-full rounded-2xl border border-neutral-200 bg-white px-3 py-2.5 text-sm font-semibold outline-none"
        />
      </AppCard>
      <AppCard className="p-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-bold">Imágenes competitivas de jugadores</p>
            <p className="mt-0.5 text-xs font-semibold text-neutral-500">
              Override independiente de la imagen global de cuenta · {visiblePlayers.length} jugadores
            </p>
          </div>
          <span className="rounded-full bg-red-50 px-2 py-1 type-caption font-black text-red-700">
            SUPERUSER
          </span>
        </div>
        <div className="mt-3 max-h-[32rem] space-y-2 overflow-y-auto pr-1">
          {visiblePlayers.map((player) => (
            <div key={player.id} className="rounded-xl border border-neutral-200 p-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-xs font-black text-neutral-900">{player.displayName}</p>
                  <p className="mt-0.5 type-caption font-semibold text-neutral-500">
                    {player.leagueName}
                    {player.linkedUserEmail ? ` · ${player.linkedUserEmail}` : " · Sin cuenta vinculada"}
                  </p>
                </div>
              </div>
              <CompetitivePlayerAvatarEditor
                playerId={player.id}
                playerName={player.displayName}
                accountAvatarUrl={player.accountAvatarUrl}
                competitiveAvatarUrl={player.competitiveAvatarUrl}
                onSaved={(avatarUrl) =>
                  setPayload((current) =>
                    current
                      ? {
                          ...current,
                          players: current.players.map((item) =>
                            item.id === player.id
                              ? { ...item, competitiveAvatarUrl: avatarUrl }
                              : item,
                          ),
                        }
                      : current,
                  )
                }
              />
            </div>
          ))}
          {!loading && visiblePlayers.length === 0 ? (
            <p className="rounded-xl bg-neutral-50 px-3 py-3 text-xs font-semibold text-neutral-500">
              No hay jugadores que coincidan con la búsqueda.
            </p>
          ) : null}
        </div>
      </AppCard>
      {error ? (
        <p className="rounded-2xl bg-red-50 px-3 py-2 text-xs font-bold text-red-700">
          {error}
        </p>
      ) : null}
      {loading ? (
        <AppCard>
          <p className="text-sm font-semibold text-neutral-500">Cargando usuarios...</p>
        </AppCard>
      ) : null}
      <div className="space-y-3">
        {visibleUsers.map((user) => {
          const isCurrentUser = user.id === payload?.currentUserId
          const isBusy = busyKey?.startsWith(`${user.id}:`) === true
          const ownedAccesses = user.leagueAccesses.filter((access) => access.isOwner)
          return (
            <AppCard key={user.id}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="truncate font-black">{user.displayName || user.email}</p>
                    {user.isSuperuser ? (
                      <span className="rounded-full bg-red-100 px-2 py-0.5 type-caption font-black text-red-700">
                        SUPERUSER
                      </span>
                    ) : null}
                    {user.suspendedAt ? (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 type-caption font-black text-amber-800">
                        SUSPENDIDA
                      </span>
                    ) : (
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 type-caption font-black text-emerald-700">
                        ACTIVA
                      </span>
                    )}
                    {isCurrentUser ? (
                      <span className="rounded-full bg-neutral-100 px-2 py-0.5 type-caption font-black text-neutral-600">
                        TÚ
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 truncate text-xs font-semibold text-neutral-500">
                    {user.email}
                  </p>
                </div>
                <span className="shrink-0 type-caption font-black text-neutral-400">
                  Alta {formatDate(user.createdAt)}
                </span>
              </div>
              {user.suspendedAt ? (
                <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 type-caption font-bold leading-4 text-amber-800">
                  Suspendida desde {formatDate(user.suspendedAt)}
                  {user.suspensionReason ? ` · ${user.suspensionReason}` : ""}
                </p>
              ) : null}
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-xl bg-neutral-100 px-2.5 py-2">
                  <p className="type-caption font-black uppercase text-neutral-400">Perfil</p>
                  <p className="mt-0.5 text-xs font-black">
                    {user.profileCompleted ? "Completo" : "Pendiente"}
                  </p>
                </div>
                <div className="rounded-xl bg-neutral-100 px-2.5 py-2">
                  <p className="type-caption font-black uppercase text-neutral-400">
                    Disponibilidad
                  </p>
                  <p className="mt-0.5 text-xs font-black">
                    {user.availabilityCompleted ? "Completa" : "Pendiente"}
                  </p>
                </div>
                <div className="rounded-xl bg-neutral-100 px-2.5 py-2">
                  <p className="type-caption font-black uppercase text-neutral-400">Accesos</p>
                  <p className="mt-0.5 text-xs font-black">
                    {user.leagueCount} miembro · {user.spectatorLeagueCount} espectador
                  </p>
                </div>
                <div className="rounded-xl bg-neutral-100 px-2.5 py-2">
                  <p className="type-caption font-black uppercase text-neutral-400">Push</p>
                  <p className="mt-0.5 text-xs font-black">
                    {user.enabledPushSubscriptionCount}/{user.pushSubscriptionCount} activos
                  </p>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <label>
                  <span className="type-caption font-black uppercase text-neutral-400">Nombre</span>
                  <input
                    value={user.firstName}
                    onChange={(event) =>
                      updateLocalUser(user.id, { firstName: event.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-neutral-200 px-2.5 py-2 text-xs font-bold outline-none"
                  />
                </label>
                <label>
                  <span className="type-caption font-black uppercase text-neutral-400">Apellido</span>
                  <input
                    value={user.lastName}
                    onChange={(event) =>
                      updateLocalUser(user.id, { lastName: event.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-neutral-200 px-2.5 py-2 text-xs font-bold outline-none"
                  />
                </label>
              </div>
              <label className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-neutral-100 px-3 py-2">
                <span>
                  <span className="block text-xs font-black text-neutral-700">
                    Puede crear ligas
                  </span>
                  <span className="block type-caption font-semibold text-neutral-500">
                    {user.ownedLeagueCount} en propiedad · {user.adminLeagueCount} administradas
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={user.canCreateLeagues}
                  onChange={(event) =>
                    updateLocalUser(user.id, {
                      canCreateLeagues: event.target.checked,
                    })
                  }
                />
              </label>
              <label className="mt-2 flex items-center justify-between gap-3 rounded-xl bg-neutral-100 px-3 py-2">
                <span>
                  <span className="block text-xs font-black text-neutral-700">Creador Ligero</span>
                  <span className="block type-caption font-semibold text-neutral-500">Solo ligas individuales con límites; sin torneos</span>
                </span>
                <input
                  type="checkbox"
                  checked={user.lightCreator}
                  disabled={user.canCreateLeagues}
                  onChange={(event) => updateLocalUser(user.id, { lightCreator: event.target.checked })}
                />
              </label>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void saveUser(user)}
                  disabled={Boolean(busyKey)}
                  className="inline-flex rounded-xl bg-neutral-950 px-3 py-2 text-xs font-black text-white disabled:bg-neutral-300 items-center justify-center text-center"
                >
                  {busyKey === `${user.id}:save` ? "Guardando..." : "Guardar"}
                </button>
                {user.suspendedAt ? (
                  <button
                    type="button"
                    onClick={() =>
                      void runUserAction(
                        user,
                        "reactivate",
                        `¿Reactivar la cuenta ${user.email}?`,
                      )
                    }
                    disabled={Boolean(busyKey)}
                    className="inline-flex rounded-xl bg-emerald-50 px-3 py-2 text-xs font-black text-emerald-700 disabled:text-emerald-200 items-center justify-center text-center"
                  >
                    Reactivar cuenta
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      void runUserAction(
                        user,
                        "suspend",
                        `¿Suspender la cuenta ${user.email}? No podrá utilizar la aplicación hasta que la reactives.`,
                      )
                    }
                    disabled={Boolean(busyKey) || isCurrentUser || user.isSuperuser}
                    className="inline-flex rounded-xl bg-amber-50 px-3 py-2 text-xs font-black text-amber-800 disabled:text-amber-200 items-center justify-center text-center"
                  >
                    Suspender cuenta
                  </button>
                )}
              </div>
              <details className="mt-3 rounded-xl border border-neutral-200">
                <summary className="cursor-pointer px-3 py-2.5 text-xs font-black text-neutral-700">
                  Accesos, recuperación y dispositivos
                </summary>
                <div className="border-t border-neutral-200 px-3 pb-3 pt-3">
                  <p className="type-caption font-black uppercase text-neutral-400">
                    Accesos a ligas
                  </p>
                  {user.leagueAccesses.length > 0 ? (
                    <div className="mt-2 space-y-2">
                      {user.leagueAccesses.map((access) => (
                        <div
                          key={`${user.id}:${access.leagueId}:${access.role}`}
                          className="rounded-xl bg-neutral-100 px-3 py-2"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <p className="truncate text-xs font-black">{access.leagueName}</p>
                              <p className="type-caption font-semibold text-neutral-500">
                                {roleLabel(access.role)}
                                {access.isOwner ? " · Propietario" : ""}
                              </p>
                            </div>
                            {access.playerId ? (
                              <span className="type-caption font-black text-neutral-400">
                                JUGADOR VINCULADO
                              </span>
                            ) : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-2 text-xs font-semibold text-neutral-500">
                      No tiene accesos a ligas.
                    </p>
                  )}
                  {ownedAccesses.length > 0 ? (
                    <div className="mt-4">
                      <p className="type-caption font-black uppercase text-neutral-400">
                        Transferir propiedad
                      </p>
                      <div className="mt-2 space-y-2">
                        {ownedAccesses.map((access) => {
                          const candidates = getTransferCandidates(access.leagueId, user.id)
                          return (
                            <div
                              key={`${user.id}:${access.leagueId}:transfer`}
                              className="rounded-xl border border-neutral-200 p-2.5"
                            >
                              <p className="text-xs font-black">{access.leagueName}</p>
                              {candidates.length > 0 ? (
                                <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_auto]">
                                  <select
                                    value={transferTargets[access.leagueId] ?? ""}
                                    onChange={(event) =>
                                      setTransferTargets((current) => ({
                                        ...current,
                                        [access.leagueId]: event.target.value,
                                      }))
                                    }
                                    className="min-w-0 rounded-xl border border-neutral-200 bg-white px-2.5 py-2 text-xs font-bold"
                                  >
                                    <option value="">Seleccionar nuevo propietario</option>
                                    {candidates.map((candidate) => (
                                      <option key={candidate.id} value={candidate.id}>
                                        {candidate.displayName || candidate.email} · {candidate.email}
                                      </option>
                                    ))}
                                  </select>
                                  <button
                                    type="button"
                                    onClick={() => void transferOwnership(user, access)}
                                    disabled={
                                      Boolean(busyKey) || !transferTargets[access.leagueId]
                                    }
                                    className="inline-flex rounded-xl bg-neutral-950 px-3 py-2 text-xs font-black text-white disabled:bg-neutral-300 items-center justify-center text-center"
                                  >
                                    Transferir
                                  </button>
                                </div>
                              ) : (
                                <p className="mt-1 type-caption font-semibold text-neutral-500">
                                  No hay otro miembro activo al que transferirla.
                                </p>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  ) : null}
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void runUserAction(
                          user,
                          "reset_profile",
                          `¿Hacer que ${user.email} complete de nuevo su perfil? Los nombres actuales se conservarán como valores iniciales.`,
                        )
                      }
                      disabled={Boolean(busyKey)}
                      className="inline-flex rounded-xl bg-neutral-100 px-3 py-2 text-xs font-black text-neutral-700 disabled:text-neutral-300 items-center justify-center text-center"
                    >
                      Repetir perfil
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void runUserAction(
                          user,
                          "reset_availability",
                          `¿Borrar la disponibilidad habitual de ${user.email}? No se modificará la disponibilidad ya guardada en temporadas.`,
                        )
                      }
                      disabled={Boolean(busyKey)}
                      className="inline-flex rounded-xl bg-neutral-100 px-3 py-2 text-xs font-black text-neutral-700 disabled:text-neutral-300 items-center justify-center text-center"
                    >
                      Reiniciar disponibilidad
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void runUserAction(
                          user,
                          "revoke_push",
                          `¿Revocar los ${user.pushSubscriptionCount} dispositivo(s) push de ${user.email}? Tendrá que volver a permitir las notificaciones.`,
                        )
                      }
                      disabled={Boolean(busyKey) || user.pushSubscriptionCount === 0}
                      className="inline-flex rounded-xl bg-neutral-100 px-3 py-2 text-xs font-black text-neutral-700 disabled:text-neutral-300 items-center justify-center text-center"
                    >
                      Revocar dispositivos
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void runUserAction(
                          user,
                          "reset_notifications",
                          `¿Restablecer las preferencias de notificación de ${user.email}? Volverán a sus valores predeterminados.`,
                        )
                      }
                      disabled={Boolean(busyKey) || user.notificationPreferenceCount === 0}
                      className="inline-flex rounded-xl bg-neutral-100 px-3 py-2 text-xs font-black text-neutral-700 disabled:text-neutral-300 items-center justify-center text-center"
                    >
                      Restablecer notificaciones
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => void deleteUser(user)}
                    disabled={
                      Boolean(busyKey) ||
                      isCurrentUser ||
                      user.isSuperuser ||
                      user.ownedLeagueCount > 0
                    }
                    className="flex mt-2 w-full rounded-xl bg-red-50 px-3 py-2 text-xs font-black text-red-700 disabled:text-red-200 items-center justify-center text-center"
                  >
                    {isBusy ? "Procesando..." : "Eliminar cuenta"}
                  </button>
                </div>
              </details>
            </AppCard>
          )
        })}
      </div>
      {!loading && visibleUsers.length === 0 ? (
        <AppCard>
          <p className="text-sm font-semibold text-neutral-500">
            No hay cuentas que coincidan con la búsqueda.
          </p>
        </AppCard>
      ) : null}
      <AppCard>
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="font-bold">Registro de auditoría</p>
            <p className="mt-0.5 text-xs font-semibold text-neutral-500">
              Últimas {payload?.auditItems.length ?? 0} acciones administrativas
            </p>
          </div>
        </div>
        {payload?.auditItems.length ? (
          <div className="mt-3 space-y-2">
            {payload.auditItems.map((item) => (
              <div key={item.id} className="rounded-xl bg-neutral-100 px-3 py-2.5">
                <p className="text-xs font-semibold leading-5 text-neutral-700">
                  <span className="font-black">{item.actorEmail}</span>{" "}
                  {auditDescription(item)}
                </p>
                <p className="mt-0.5 type-caption font-black uppercase text-neutral-400">
                  {formatDateTime(item.createdAt)}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-xs font-semibold text-neutral-500">
            Todavía no hay acciones administrativas registradas.
          </p>
        )}
      </AppCard>
    </div>
  )
}
type ManagedLocationUsageItem = {
  source: "league" | "friendly"
  matchId: string
  leagueId: string | null
  leagueName: string | null
  seasonId: string | null
  seasonName: string | null
  round: number | null
  scheduledAt: string | null
  status: string
  players: string[]
  isFuture: boolean
  href: string
}
type ManagedGlobalLocation = {
  id: string
  name: string
  town?: string | null
  address?: string | null
  courtCount?: number | null
  requiresAccessPin?: boolean
  usage: {
    leagueCount: number
    personalMatchCount: number
    matchCount: number
    items: ManagedLocationUsageItem[]
  }
}
type ManagedLocationsPayload = { locations: ManagedGlobalLocation[]; error?: string }

async function fetchManagedLocations() {
  const response = await fetch("/api/application-admin/locations", { cache: "no-store" })
  const payload = (await response.json()) as ManagedLocationsPayload
  if (!response.ok) throw new Error(payload.error ?? "application_locations_lookup_failed")
  return payload.locations
}

function formatManagedMatchDate(value: string | null) {
  if (!value) return "Sin fecha"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "Fecha no válida"
  return new Intl.DateTimeFormat("es-ES", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date)
}

function ApplicationLocationsView() {
  const { isSuperuser: isSuperuserAccount, isAppAdmin } = useLeagueAccess()
  const isSuperuser = isSuperuserAccount || isAppAdmin
  const [locations, setLocations] = useState<ManagedGlobalLocation[]>([])
  const [query, setQuery] = useState("")
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState({ name: "", town: "", address: "", courts: "", pin: false })

  const loadLocations = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setLocations(await fetchManagedLocations())
    } catch {
      setError("No se han podido cargar las ubicaciones.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!isSuperuser) return
    let cancelled = false
    fetchManagedLocations()
      .then((nextLocations) => {
        if (!cancelled) {
          setLocations(nextLocations)
          setError(null)
        }
      })
      .catch(() => {
        if (!cancelled) setError("No se han podido cargar las ubicaciones.")
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [isSuperuser])

  const visibleLocations = useMemo(() => {
    const clean = query.trim().toLocaleLowerCase("es-ES")
    return clean
      ? locations.filter((location) =>
          [location.name, location.town, location.address]
            .filter(Boolean)
            .join(" ")
            .toLocaleLowerCase("es-ES")
            .includes(clean),
        )
      : locations
  }, [locations, query])

  async function removeLocation(location: ManagedGlobalLocation) {
    if (busyId) return
    const usageCount = location.usage.matchCount
    if (
      !window.confirm(
        `¿Eliminar "${location.name}" del catálogo global?${usageCount ? ` Tiene ${usageCount} partido(s) asociado(s), pero su histórico se conservará.` : ""}`,
      )
    ) return

    setBusyId(location.id)
    setError(null)
    try {
      const response = await fetch("/api/application-admin/locations", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locationId: location.id }),
      })
      const payload = (await response.json()) as { error?: string }
      if (!response.ok) throw new Error(payload.error ?? "application_location_delete_failed")
      setLocations((current) => current.filter((item) => item.id !== location.id))
      showActionFeedback({
        message: `${location.name} eliminada del catálogo. El histórico de partidos se conserva.`,
        tone: "success",
      })
    } catch {
      const message = "No se ha podido eliminar la ubicación."
      setError(message)
      showActionFeedback({ message, tone: "error" })
    } finally {
      setBusyId(null)
    }
  }

  async function createLocation() {
    if (busyId) return
    const mapsUrl = normalizeMapsUrl(draft.address.trim())
    const location = createLeagueLocation({
      name: draft.name,
      town: draft.town,
      address: mapsUrl ? null : draft.address,
      courtCount: draft.courts ? Number.parseInt(draft.courts, 10) : null,
      selectedCourt: null,
      googlePlaceId: null,
      googlePlaceName: null,
      googleMapsUrl: mapsUrl,
      latitude: null,
      longitude: null,
      requiresAccessPin: draft.pin,
    })
    if (!location) return
    setBusyId("new-location")
    try {
      const response = await fetch("/api/application-admin/locations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ location }) })
      if (!response.ok) throw new Error("application_location_create_failed")
      setDraft({ name: "", town: "", address: "", courts: "", pin: false })
      setAdding(false)
      await loadLocations()
      showActionFeedback({ message: "Ubicación guardada en el catálogo.", tone: "success" })
    } catch {
      showActionFeedback({ message: "No se ha podido guardar la ubicación.", tone: "error" })
    } finally {
      setBusyId(null)
    }
  }

  async function togglePin(location: ManagedGlobalLocation) {
    if (busyId) return
    const next = !location.requiresAccessPin
    setBusyId(location.id)
    try {
      const response = await fetch("/api/application-admin/locations", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "set_access_pin", locationId: location.id, requiresAccessPin: next }) })
      if (!response.ok) throw new Error("application_location_pin_failed")
      setLocations((current) => current.map((item) => (item.id === location.id ? { ...item, requiresAccessPin: next } : item)))
      showActionFeedback({ message: next ? "Esta pista ahora pide PIN de acceso." : "Esta pista ya no pide PIN de acceso.", tone: "success" })
    } catch {
      showActionFeedback({ message: "No se ha podido cambiar el PIN de acceso.", tone: "error" })
    } finally {
      setBusyId(null)
    }
  }

  async function changeUsage(
    location: ManagedGlobalLocation,
    usage: ManagedLocationUsageItem,
    nextLocationId: string,
  ) {
    if (busyId || !usage.isFuture || !nextLocationId || nextLocationId === location.id) return
    setBusyId(usage.matchId)
    setError(null)
    try {
      const response = await fetch("/api/application-admin/locations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "change_usage",
          source: usage.source,
          matchId: usage.matchId,
          locationId: nextLocationId,
        }),
      })
      const payload = (await response.json()) as { error?: string }
      if (!response.ok) throw new Error(payload.error ?? "location_usage_update_failed")
      await loadLocations()
      setExpandedId(nextLocationId)
      showActionFeedback({ message: "Ubicación del partido actualizada.", tone: "success" })
    } catch {
      const message = "No se ha podido cambiar la ubicación del partido."
      setError(message)
      showActionFeedback({ message, tone: "error" })
    } finally {
      setBusyId(null)
    }
  }

  async function clearUsage(location: ManagedGlobalLocation, usage: ManagedLocationUsageItem) {
    if (busyId || !usage.isFuture) return
    if (!window.confirm(`¿Quitar ${location.name} de este partido futuro?`)) return
    setBusyId(usage.matchId)
    setError(null)
    try {
      const response = await fetch("/api/application-admin/locations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "clear_usage",
          source: usage.source,
          matchId: usage.matchId,
        }),
      })
      const payload = (await response.json()) as { error?: string }
      if (!response.ok) throw new Error(payload.error ?? "location_usage_update_failed")
      await loadLocations()
      setExpandedId(location.id)
      showActionFeedback({ message: "Ubicación quitada del partido futuro.", tone: "success" })
    } catch {
      const message = "No se ha podido quitar la ubicación del partido."
      setError(message)
      showActionFeedback({ message, tone: "error" })
    } finally {
      setBusyId(null)
    }
  }

  if (!isSuperuser) {
    return <div className="compact-page space-y-3"><header className="pt-2"><BackButton fallbackHref="/settings" label="Volver" /><h1 className="mt-2 text-xl font-black">Acceso restringido</h1></header><AppCard><p className="text-sm font-semibold text-neutral-600">Esta pantalla solo está disponible para administradores de Smash & Lob.</p></AppCard></div>
  }

  return <div className="compact-page space-y-3">
    <header className="pt-2"><BackButton fallbackHref="/application-admin" label="Volver" /><p className="mt-2 text-xs font-black uppercase tracking-[0.16em] text-red-600">Administración de la app</p><h1 className="mt-0.5 text-xl font-black">Gestión de ubicaciones</h1><p className="mt-1 text-xs font-semibold leading-5 text-neutral-500">El catálogo global es la fuente maestra. Puedes eliminar ubicaciones aunque tengan histórico; los partidos ya jugados conservan su snapshot.</p></header>
    <AppCard><div className="flex items-center justify-between gap-3"><div><p className="font-bold">Ubicaciones</p><p className="mt-0.5 text-xs font-semibold text-neutral-500">{locations.length} en el catálogo global</p></div><div className="flex gap-1.5"><button type="button" data-location-add onClick={() => setAdding((current) => !current)} className="inline-flex items-center justify-center rounded-full bg-neutral-950 px-3 py-1.5 text-center text-xs font-black text-white">{adding ? "Cancelar" : "+ Nueva"}</button><button type="button" onClick={() => void loadLocations()} disabled={loading} className="inline-flex items-center justify-center rounded-full bg-neutral-100 px-3 py-1.5 text-center text-xs font-black text-neutral-700 disabled:text-neutral-300">Actualizar</button></div></div>
    {adding ? <div data-location-form className="mt-3 grid gap-2 rounded-xl bg-neutral-100 p-2.5 sm:grid-cols-2">
      <input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="Nombre del club" className="rounded-lg border border-neutral-200 bg-white px-2.5 py-2 text-sm font-semibold outline-none focus:border-neutral-400" />
      <input value={draft.town} onChange={(event) => setDraft({ ...draft, town: event.target.value })} placeholder="Localidad" className="rounded-lg border border-neutral-200 bg-white px-2.5 py-2 text-sm font-semibold outline-none focus:border-neutral-400" />
      <input value={draft.address} onChange={(event) => setDraft({ ...draft, address: event.target.value })} placeholder="Dirección o enlace de Google Maps" className="rounded-lg border border-neutral-200 bg-white px-2.5 py-2 text-sm font-semibold outline-none focus:border-neutral-400 sm:col-span-2" />
      <input value={draft.courts} onChange={(event) => setDraft({ ...draft, courts: event.target.value.replace(/[^0-9]/g, "").slice(0, 2) })} inputMode="numeric" placeholder="Número de pistas (opcional)" className="rounded-lg border border-neutral-200 bg-white px-2.5 py-2 text-sm font-semibold outline-none focus:border-neutral-400" />
      <label className="flex min-h-10 items-center gap-2 rounded-lg border border-neutral-200 bg-white px-2.5 py-2 text-sm font-black"><input type="checkbox" data-location-pin-toggle checked={draft.pin} onChange={(event) => setDraft({ ...draft, pin: event.target.checked })} className="h-4 w-4" style={{ accentColor: "var(--app-accent, #0a0a0a)" }} />PIN de acceso</label>
      <button type="button" onClick={() => void createLocation()} disabled={!draft.name.trim() || Boolean(busyId)} className="inline-flex items-center justify-center rounded-lg bg-neutral-950 px-3 py-2 text-center text-sm font-black text-white disabled:bg-neutral-300 sm:col-span-2">{busyId === "new-location" ? "Guardando..." : "Guardar ubicación"}</button>
    </div> : null}<input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar ubicación..." className="mt-3 w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm font-semibold outline-none focus:border-neutral-400" /></AppCard>
    {error ? <AppCard><p className="text-sm font-semibold text-red-700">{error}</p></AppCard> : null}
    {loading ? <AppCard><p className="text-sm font-semibold text-neutral-500">Cargando ubicaciones...</p></AppCard> : null}
    {!loading ? <div className="space-y-2">{visibleLocations.map((location) => {
      const usageCount = location.usage.matchCount
      const expanded = expandedId === location.id
      return <AppCard key={location.id} className="!p-3">
        <div className="flex items-start justify-between gap-3">
          <button type="button" onClick={() => setExpandedId(expanded ? null : location.id)} className="min-w-0 flex-1 text-left">
            <p className="truncate text-sm font-black text-neutral-950">{location.name}</p>
            {location.town || location.address ? <p className="mt-0.5 text-xs font-semibold text-neutral-500">{[location.town, location.address].filter(Boolean).join(" · ")}</p> : null}
            {location.requiresAccessPin ? <p className="mt-0.5 text-xs font-black text-neutral-700">PIN de acceso</p> : null}
            <p className="mt-1 type-caption font-black uppercase tracking-[0.12em] text-neutral-400">{usageCount ? `${usageCount} partido(s) · ${location.usage.leagueCount} liga(s)` : location.usage.leagueCount ? `${location.usage.leagueCount} liga(s) configurada(s)` : "Sin uso"} · {expanded ? "Ocultar usos" : "Ver usos"}</p>
          </button>
          <button type="button" onClick={() => void removeLocation(location)} disabled={Boolean(busyId)} className="inline-flex shrink-0 items-center justify-center rounded-xl bg-red-50 px-3 py-2 text-center text-xs font-black text-red-700 disabled:bg-neutral-100 disabled:text-neutral-300">{busyId === location.id ? "Eliminando..." : "Eliminar"}</button>
        </div>
        {expanded ? <div className="mt-3 space-y-2 border-t border-neutral-100 pt-3">
          <label className="flex min-h-10 items-center gap-2 rounded-xl bg-neutral-100 px-2.5 py-2 text-sm font-black text-neutral-900"><input type="checkbox" data-location-pin-switch checked={location.requiresAccessPin === true} disabled={Boolean(busyId)} onChange={() => void togglePin(location)} className="h-4 w-4" style={{ accentColor: "var(--app-accent, #0a0a0a)" }} />La pista pide PIN de acceso</label>
          {location.usage.items.length === 0 ? <p className="text-xs font-semibold text-neutral-500">No hay partidos asociados a esta ubicación.</p> : location.usage.items.map((usage) => <div key={`${usage.source}-${usage.matchId}`} className="rounded-xl bg-neutral-100 p-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-black text-neutral-900">{usage.source === "league" ? [usage.leagueName ?? "Liga", usage.seasonName, usage.round ? `Jornada ${usage.round}` : null].filter(Boolean).join(" · ") : "Amistoso"}</p>
                <p className="mt-0.5 text-xs font-semibold text-neutral-600">{formatManagedMatchDate(usage.scheduledAt)} · {usage.isFuture ? "Futuro" : usage.status === "finished" ? "Finalizado" : "Pasado"}</p>
                {usage.players.length ? <p className="mt-0.5 truncate type-caption font-semibold text-neutral-500">{usage.players.join(" · ")}</p> : null}
              </div>
              <div className="flex shrink-0 gap-1.5">
                <Link href={usage.href} className="inline-flex items-center justify-center rounded-lg bg-white px-2.5 py-1.5 text-center type-caption font-black text-neutral-700">Abrir</Link>
                {usage.isFuture ? <>
                  <select
                    aria-label="Cambiar ubicación"
                    defaultValue=""
                    disabled={Boolean(busyId)}
                    onChange={(event) => {
                      const nextLocationId = event.target.value
                      event.currentTarget.value = ""
                      if (nextLocationId) void changeUsage(location, usage, nextLocationId)
                    }}
                    className="max-w-36 rounded-lg border border-neutral-200 bg-white px-2 py-1.5 type-caption font-black text-neutral-700 disabled:text-neutral-300"
                  >
                    <option value="">Cambiar…</option>
                    {locations.filter((candidate) => candidate.id !== location.id).map((candidate) => (
                      <option key={candidate.id} value={candidate.id}>{candidate.name}</option>
                    ))}
                  </select>
                  <button type="button" onClick={() => void clearUsage(location, usage)} disabled={Boolean(busyId)} className="inline-flex items-center justify-center rounded-lg bg-amber-50 px-2.5 py-1.5 text-center type-caption font-black text-amber-800 disabled:text-neutral-300">{busyId === usage.matchId ? "Quitando..." : "Quitar ubicación"}</button>
                </> : null}
              </div>
            </div>
          </div>)}
        </div> : null}
      </AppCard>
    })}</div> : null}
    {!loading && visibleLocations.length === 0 ? <AppCard><p className="text-sm font-semibold text-neutral-500">No hay ubicaciones que coincidan con la búsqueda.</p></AppCard> : null}
  </div>
}
export default function ApplicationAdminManagement({ mode }: { mode: "users" | "locations" }) { return mode === "locations" ? <ApplicationLocationsView /> : <ApplicationUsersView /> }
