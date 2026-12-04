import { signIn, signOut } from "next-auth/react"

export type LinkedAccountView = {
  slot: number | null
  name: string
  email: string
  image: string | null
  active: boolean
}

export async function fetchLinkedAccounts(): Promise<{ max: number; accounts: LinkedAccountView[] } | null> {
  try {
    const response = await fetch("/api/linked-accounts", { cache: "no-store" })
    return response.ok ? await response.json() : null
  } catch {
    return null
  }
}

async function post(body: Record<string, unknown>) {
  try {
    const response = await fetch("/api/linked-accounts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
    return response.ok ? ((await response.json()) as { ok?: boolean; switched?: boolean }) : null
  } catch {
    return null
  }
}

/** Device preferences that must survive an account change; everything else under smash-lob- belongs to the account. */
const DEVICE_STORAGE_PREFIXES = [
  "smash-lob-locale",
  "smash-lob-theme",
  "smash-lob-visual-style",
  "smash-lob-palette",
  "smash-lob-colorful-palette",
  "smash-lob-competition-accent",
  "smash-lob-font-size",
  "smash-lob-appearance-preference-set",
  "smash-lob-pwa-install",
  "smash-lob-push-auto",
  "smash-lob-guided-onboarding",
  "smash-lob-google-maps",
  "smash-lob-avatar-lab",
]

/** Leagues, seasons, chats and other cached data of the previous account must never reach the next one. */
export function clearAccountBoundStorage() {
  try {
    const keys = Array.from({ length: window.localStorage.length }, (_, index) => window.localStorage.key(index))
    for (const key of keys) {
      if (key === STORAGE_OWNER_KEY) continue
      if (key?.startsWith("smash-lob-") && !DEVICE_STORAGE_PREFIXES.some((prefix) => key.startsWith(prefix))) window.localStorage.removeItem(key)
    }
    window.sessionStorage.clear()
  } catch {
    // Storage can be unavailable (private mode); the server still decides what each account sees.
  }
}

const STORAGE_OWNER_KEY = "smash-lob-storage-owner"

/**
 * Cached leagues and memberships are not keyed by account. Whatever way the account changed (switching, signing out
 * and in again, a session that expired), data stamped for another person is dropped. True when the page must reload.
 */
export function claimAccountStorage(email: string) {
  try {
    const owner = window.localStorage.getItem(STORAGE_OWNER_KEY)
    if (owner === email) return false
    // Keys that already exist without an owner may belong to anyone, so they are cleared as well.
    clearAccountBoundStorage()
    window.localStorage.setItem(STORAGE_OWNER_KEY, email)
    return true
  } catch {
    return false
  }
}

/** A hard navigation drops every in-memory and session cache that belonged to the previous account. */
function reloadAtHome() {
  window.location.assign("/")
}

export async function switchLinkedAccount(slot: number) {
  if (await post({ action: "switch", slot })) {
    clearAccountBoundStorage()
    reloadAtHome()
  }
}

export async function removeLinkedAccount(slot: number) {
  return Boolean(await post({ action: "remove", slot }))
}

/** Parks the current session and opens Google's account chooser; cancelling keeps the current account. */
export async function addLinkedAccount() {
  if (!(await post({ action: "park" }))) return false
  clearAccountBoundStorage()
  await signIn("google", { callbackUrl: "/" }, { prompt: "select_account" })
  return true
}

/** Leaves only the current account; the next parked one becomes active, or the user signs out fully. */
export async function signOutCurrentAccount() {
  const result = await post({ action: "leave" })
  clearAccountBoundStorage()
  if (result?.switched) reloadAtHome()
  else await signOut({ callbackUrl: "/" })
}
