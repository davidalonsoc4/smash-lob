// Last tournament read of this app session, kept only in memory and per account, so
// changing tabs paints at once while a fresh read runs behind it.
const snapshots = new Map<string, unknown>()
const pending = new Map<string, Promise<TournamentRead>>()
const MAX_SNAPSHOTS = 8
// The role outlives forgotten snapshots, so the tabs do not blink while a change is read.
const roles = new Map<string, string>()
const roleListeners = new Set<() => void>()

export type TournamentRead = { ok: true; data: unknown } | { ok: false; status: number }

const keyFor = (account: string | null | undefined, tournamentId: string) => `${account?.trim().toLowerCase() ?? ""}\n${tournamentId}`

export function readTournamentSnapshot<T>(account: string | null | undefined, tournamentId: string) {
  return account ? (snapshots.get(keyFor(account, tournamentId)) as T | undefined) ?? null : null
}

export function subscribeTournamentRole(listener: () => void) {
  roleListeners.add(listener)
  return () => { roleListeners.delete(listener) }
}

/** This account's role in a tournament already read, or null before the first read. */
export function readTournamentRole(account: string | null | undefined, tournamentId: string) {
  return roles.get(keyFor(account, tournamentId)) ?? null
}

export function rememberTournamentSnapshot(account: string | null | undefined, tournamentId: string, data: unknown) {
  const key = keyFor(account, tournamentId)
  const role = (data as { access?: { role?: string } } | null)?.access?.role ?? ""
  if (roles.get(key) !== role) { roles.set(key, role); roleListeners.forEach((listener) => listener()) }
  if (!account) return
  snapshots.delete(key)
  snapshots.set(key, data)
  if (snapshots.size > MAX_SNAPSHOTS) snapshots.delete(snapshots.keys().next().value!)
}

/** Also stops later reads from joining one that started before the change. */
export function forgetTournamentSnapshot(account: string | null | undefined, tournamentId: string) {
  snapshots.delete(keyFor(account, tournamentId))
  pending.delete(tournamentId)
}

/** Reads a tournament. With `share`, joins a read already in flight instead of starting another. */
export function fetchTournament(tournamentId: string, share = false): Promise<TournamentRead> {
  const current = share ? pending.get(tournamentId) : undefined
  if (current) return current
  const request: Promise<TournamentRead> = fetch(`/api/tournaments/${encodeURIComponent(tournamentId)}`, { cache: "no-store" })
    .then(async (response): Promise<TournamentRead> => response.ok ? { ok: true, data: await response.json() } : { ok: false, status: response.status })
    .catch((): TournamentRead => ({ ok: false, status: 0 }))
    .finally(() => { if (pending.get(tournamentId) === request) pending.delete(tournamentId) })
  pending.set(tournamentId, request)
  return request
}

// How often a screen reads again to see what other devices changed. The read limit is
// shared by everyone on the same network, so bigger tournaments read less often.
export function getTournamentRefreshDelay({ status, phase, organiser, players }: { status: string; phase: string; organiser: boolean; players: number }) {
  if (status === "finished") return null
  const betweenRounds = phase === "transition" || phase === "waiting" || phase === "ended"
  // The organiser makes the changes, so it only needs to read between rounds.
  if (organiser && !(status === "in_progress" && betweenRounds)) return null
  const base = status === "draft" ? 20_000 : phase === "waiting" && !organiser ? 8_000 : betweenRounds ? 15_000 : 30_000
  return Math.max(base, players * 750)
}
