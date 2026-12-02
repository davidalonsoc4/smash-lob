// Short address of a profile for the share QR: the user id (a UUID, 36 characters) as 22 url-safe base64 characters.
// A shorter link makes a smaller QR, small enough to keep the app logo in the middle without covering any alignment pattern.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function encodeProfileShortId(userId: string): string | null {
  if (!UUID.test(userId)) return null
  const hex = userId.replace(/-/g, "")
  let binary = ""
  for (let index = 0; index < 32; index += 2) binary += String.fromCharCode(Number.parseInt(hex.slice(index, index + 2), 16))
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

export function decodeProfileShortId(shortId: string): string | null {
  if (!/^[A-Za-z0-9_-]{22}$/.test(shortId)) return null
  let binary: string
  try {
    binary = atob(`${shortId.replace(/-/g, "+").replace(/_/g, "/")}==`)
  } catch {
    return null
  }
  if (binary.length !== 16) return null
  const hex = Array.from(binary, (char) => char.charCodeAt(0).toString(16).padStart(2, "0")).join("")
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}
