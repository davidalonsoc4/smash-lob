// The public @username of an account: lowercase letters, digits and single underscores in between.
export const HANDLE_MIN_LENGTH = 3
export const HANDLE_MAX_LENGTH = 20
export const HANDLE_CHANGE_COOLDOWN_DAYS = 30

// Names that could pass for the app, its team or a role.
const RESERVED_HANDLES = new Set([
  "admin", "administrador", "administrator", "superadmin", "superusuario", "superuser", "root", "system", "sistema",
  "soporte", "support", "ayuda", "help", "moderador", "moderator", "mod", "staff", "oficial", "official", "equipo", "team",
  "smash", "lob", "smashlob", "smash_lob", "smashandlob", "smash_and_lob", "smashylob", "davo_wololo", "davidalonsoc4", "davidalonsoc", "app", "api", "www", "web",
  "null", "undefined", "anonimo", "anonymous", "jugador", "player", "usuario", "user", "creador", "creator", "liga", "league",
])

export function normalizeHandle(value: unknown) {
  return typeof value === "string" ? value.trim().replace(/^@+/, "").toLowerCase() : ""
}

export type HandleProblem = "invalid_handle" | "reserved_handle"

export function handleProblem(handle: string): HandleProblem | null {
  if (handle.length < HANDLE_MIN_LENGTH || handle.length > HANDLE_MAX_LENGTH) return "invalid_handle"
  if (!/^[a-z0-9]+(_[a-z0-9]+)*$/.test(handle) || !/[a-z]/.test(handle)) return "invalid_handle"
  return RESERVED_HANDLES.has(handle) ? "reserved_handle" : null
}

// A first proposal from the name, so most people only have to accept it.
export function suggestHandle(firstName: string, lastName: string) {
  const clean = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "")
  const first = clean(firstName)
  const last = clean(lastName)
  const joined = [first, last].filter(Boolean).join("_").slice(0, HANDLE_MAX_LENGTH).replace(/_+$/, "")
  return handleProblem(joined) ? "" : joined
}

export function handleChangeAvailableAt(changedAt: string | null | undefined) {
  if (!changedAt) return null
  const time = new Date(changedAt).getTime()
  return Number.isFinite(time) ? new Date(time + HANDLE_CHANGE_COOLDOWN_DAYS * 86_400_000) : null
}
