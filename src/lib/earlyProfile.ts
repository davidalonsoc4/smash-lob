// Same idea as the early access snapshot: the profile is asked for by the session cookie, so it can leave while the
// session is still being read. Only a good answer is kept; anything else makes the caller ask again.
let early: { at: number; response: Promise<Response | null> } | null = null

export function startEarlyProfile() {
  if (early) return
  early = { at: Date.now(), response: fetch("/api/account/profile", { cache: "no-store", priority: "high" }).then((response) => (response.ok ? response : null)).catch(() => null) }
}

export function takeEarlyProfile(): Promise<Response | null> | null {
  const request = early
  early = null
  if (!request || Date.now() - request.at > 30_000) return null
  return request.response
}
