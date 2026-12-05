import "server-only"

import { auth } from "@/auth"
import { normalizeSessionEmail } from "@/lib/serverAuth"
import { createSupabaseServiceClient } from "@/lib/supabaseServer"

/** Accounts that may open the standalone administration console (admin.smashandlob.com). */
const BUILT_IN_CONSOLE_ADMINS = ["smashlobadmin@gmail.com", "davidalonsoc4@gmail.com"]

export function getConsoleAdminEmails() {
  const extra = (process.env.CONSOLE_ADMIN_EMAILS ?? "").split(",").map(normalizeSessionEmail).filter(Boolean)
  return new Set([...BUILT_IN_CONSOLE_ADMINS, ...extra])
}

/** Authenticated Google session whose email is on the console allowlist; everyone else is refused. */
export async function requireConsoleAdmin(): Promise<
  | { ok: true; email: string; supabase: NonNullable<ReturnType<typeof createSupabaseServiceClient>> }
  | { ok: false; status: number; error: string }
> {
  const session = await auth()
  const email = normalizeSessionEmail(session?.user?.email)
  if (!email) return { ok: false, status: 401, error: "unauthenticated" }
  if (!getConsoleAdminEmails().has(email)) return { ok: false, status: 403, error: "forbidden" }
  const supabase = createSupabaseServiceClient()
  if (!supabase) return { ok: false, status: 501, error: "missing_service_role" }
  return { ok: true, email, supabase }
}
