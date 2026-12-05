import { signOut } from "next-auth/react"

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

const STORAGE_OWNER_KEY = "smash-lob-storage-owner"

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

/**
 * Cached leagues and memberships are not keyed by account. Whatever way the account changed (signing out and in
 * with another one, a session that expired), data stamped for another person is dropped. True when the page must reload.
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

/** Signs out and drops the cached data of the account that leaves. */
export async function signOutCurrentAccount() {
  clearAccountBoundStorage()
  await signOut({ callbackUrl: "/" })
}
