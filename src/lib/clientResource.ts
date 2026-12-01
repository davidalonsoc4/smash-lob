import { useEffect, useState } from "react"

// Answers already read in this session, by address: a screen that shows one of them paints at once and reads it
// again behind. It lives in memory only, so signing out (a full page load) drops everything.
const known = new Map<string, unknown>()
const readAt = new Map<string, number>()
const pending = new Map<string, Promise<unknown>>()

// One request per address, shared by whoever asks. A refusal forgets what was known; a failure does not.
export function readResource<T>(path: string): Promise<T | null> {
  let request = pending.get(path)
  if (!request) {
    request = fetch(path, { cache: "no-store" })
      .then(async (response) => {
        if (response.status >= 500) throw new Error("resource_unavailable")
        const payload: unknown = response.ok ? await response.json() : null
        if (payload) {
          known.set(path, payload)
          readAt.set(path, Date.now())
        } else {
          known.delete(path)
          readAt.delete(path)
        }
        return payload
      })
      .catch(() => known.get(path) ?? null)
      .finally(() => { pending.delete(path) })
    pending.set(path, request)
  }
  return request as Promise<T | null>
}

// Reads an address before the screen that needs it is opened. A recent answer is not asked for again.
export function preloadResource(path: string, freshForMs = 60_000) {
  const last = readAt.get(path)
  if (last === undefined || Date.now() - last >= freshForMs) void readResource(path)
}

// undefined while nothing is known yet; null when there is nothing to show.
export function useResource<T>(path: string): T | null | undefined {
  const [loaded, setLoaded] = useState<{ path: string; payload: T | null } | null>(null)
  useEffect(() => {
    let active = true
    void readResource<T>(path).then((payload) => { if (active) setLoaded({ path, payload }) })
    return () => { active = false }
  }, [path])
  // Never show the answer of the previous address while the next one loads.
  return loaded?.path === path ? loaded.payload : (known.get(path) as T | undefined)
}
