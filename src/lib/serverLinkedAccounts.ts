import "server-only"

import { cookies } from "next/headers"
import { decode } from "next-auth/jwt"

/** One active account plus up to two parked ones. */
export const MAX_LINKED_ACCOUNTS = 3
export const LINKED_SLOT_COUNT = MAX_LINKED_ACCOUNTS - 1

const SLOT_COOKIES = ["sl-linked-1", "sl-linked-2"] as const
const SESSION_COOKIE_NAMES = ["__Secure-authjs.session-token", "authjs.session-token"] as const
const COOKIE_MAX_AGE_SECONDS = 30 * 24 * 60 * 60

export type LinkedAccountSummary = {
  /** null for the account that is signed in right now. */
  slot: number | null
  name: string
  email: string
  image: string | null
  active: boolean
}

type CookieStore = Awaited<ReturnType<typeof cookies>>
type TokenIdentity = { name: string; email: string; image: string | null }

function readSessionCookie(store: CookieStore) {
  for (const name of SESSION_COOKIE_NAMES) {
    const value = store.get(name)?.value
    if (value) return { name, value }
  }
  return null
}

async function readIdentity(value: string | undefined, salt: string): Promise<TokenIdentity | null> {
  const secret = process.env.AUTH_SECRET
  if (!value || !secret) return null
  try {
    const payload = await decode({ token: value, secret, salt })
    const email = typeof payload?.email === "string" ? payload.email.trim().toLowerCase() : ""
    if (!email) return null
    return {
      name: typeof payload?.name === "string" ? payload.name : email,
      email,
      image: typeof payload?.picture === "string" ? payload.picture : null,
    }
  } catch {
    return null
  }
}

function cookieOptions(secure: boolean) {
  return { httpOnly: true, sameSite: "lax" as const, secure, path: "/", maxAge: COOKIE_MAX_AGE_SECONDS }
}

type ReadState = {
  store: CookieStore
  session: { name: string; value: string; identity: TokenIdentity } | null
  slots: Array<{ slot: number; value: string; identity: TokenIdentity } | null>
}

async function readState(): Promise<ReadState> {
  const store = await cookies()
  const sessionCookie = readSessionCookie(store)
  const sessionSalt = sessionCookie?.name ?? SESSION_COOKIE_NAMES[1]
  const identity = sessionCookie ? await readIdentity(sessionCookie.value, sessionCookie.name) : null
  const session = sessionCookie && identity ? { ...sessionCookie, identity } : null
  const seen = new Set(session ? [session.identity.email] : [])
  const slots: ReadState["slots"] = []

  for (let index = 0; index < LINKED_SLOT_COUNT; index += 1) {
    const value = store.get(SLOT_COOKIES[index])?.value
    const slotIdentity = await readIdentity(value, sessionSalt)
    // Expired, unreadable or duplicated entries are dropped instead of shown.
    if (!value || !slotIdentity || seen.has(slotIdentity.email)) {
      slots.push(null)
      continue
    }
    seen.add(slotIdentity.email)
    slots.push({ slot: index, value, identity: slotIdentity })
  }

  return { store, session, slots }
}

function sessionIsSecure(name: string) {
  return name.startsWith("__Secure-")
}

export async function listLinkedAccounts(): Promise<LinkedAccountSummary[]> {
  const { session, slots } = await readState()
  const accounts: LinkedAccountSummary[] = []
  if (session) accounts.push({ slot: null, active: true, ...session.identity })
  for (const entry of slots) {
    if (entry) accounts.push({ slot: entry.slot, active: false, ...entry.identity })
  }
  return accounts
}

/** Parks the current session in a free slot so a new sign-in can replace it. */
export async function parkCurrentAccount(): Promise<"parked" | "already_parked" | "limit_reached" | "no_session"> {
  const { store, session, slots } = await readState()
  if (!session) return "no_session"
  const free = slots.findIndex((entry) => entry === null)
  if (free < 0) return "limit_reached"
  // The cookie of a stale or duplicated slot is overwritten, so reuse it freely.
  store.set(SLOT_COOKIES[free], session.value, cookieOptions(sessionIsSecure(session.name)))
  return "parked"
}

/** Swaps the active session with a parked one. */
export async function switchToLinkedAccount(slot: number): Promise<boolean> {
  const { store, session, slots } = await readState()
  const target = slots[slot]
  if (!session || !target) return false
  const options = cookieOptions(sessionIsSecure(session.name))
  store.set(session.name, target.value, options)
  store.set(SLOT_COOKIES[slot], session.value, options)
  return true
}

export async function removeLinkedAccount(slot: number): Promise<boolean> {
  const { store, slots } = await readState()
  if (!slots[slot]) return false
  store.delete(SLOT_COOKIES[slot])
  return true
}

/** Leaves the current account for the first parked one; false means there is nobody to fall back to. */
export async function promoteNextAccount(): Promise<boolean> {
  const { store, session, slots } = await readState()
  const next = slots.find((entry) => entry !== null)
  if (!session || !next) return false
  store.set(session.name, next.value, cookieOptions(sessionIsSecure(session.name)))
  store.delete(SLOT_COOKIES[next.slot])
  return true
}
