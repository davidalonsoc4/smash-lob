/** Mentions typed as `@handle` in any group chat (match, league season, friendly). */

export const MENTION_TOKEN_PATTERN = /@([A-Za-z0-9_]+)/g
const ACTIVE_MENTION_PATTERN = /(?:^|\s)@([A-Za-z0-9_]*)$/

export type MentionCandidate = { userId: string | null; displayName: string; handle: string }

const fold = (value: string) => value.toLocaleLowerCase("es-ES")

/** Name without accents or symbols, so it can be typed on any keyboard. */
export function mentionHandle(displayName: string) {
  const compact = displayName.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9_]+/g, "")
  return compact.slice(0, 40) || "Jugador"
}

/** One handle per name; repeated names get a numeric suffix so every mention points to one person. */
export function assignMentionHandles(names: string[]) {
  const used = new Set<string>()
  return names.map((name) => {
    const base = mentionHandle(name)
    let handle = base
    let suffix = 2
    while (used.has(fold(handle))) handle = `${base}${suffix++}`
    used.add(fold(handle))
    return handle
  })
}

/** People (other than the sender) whose `@handle` appears in the text. Only linked accounts can be notified. */
export function findMentionedCandidates<T extends MentionCandidate>(text: string, candidates: T[], senderUserId: string) {
  const tokens = new Set(Array.from(text.matchAll(MENTION_TOKEN_PATTERN), (match) => fold(match[1])))
  if (!tokens.size) return []
  return candidates.filter((item) => item.userId && item.userId !== senderUserId && tokens.has(fold(item.handle)))
}

/** The `@text` being typed right before the cursor, or null when the cursor is not on a mention. */
export function activeMentionQuery(value: string, cursor: number) {
  const found = value.slice(0, cursor).match(ACTIVE_MENTION_PATTERN)
  return found ? found[1] : null
}

export function mentionSuggestionsFor<T extends MentionCandidate>(query: string | null, candidates: T[], meUserId: string | null | undefined, limit = 5) {
  if (query === null) return []
  const needle = fold(query)
  return candidates
    .filter((item) => item.userId && item.userId !== meUserId && (fold(item.handle).startsWith(needle) || fold(item.displayName).includes(needle)))
    .slice(0, limit)
}

/** Text with the typed `@handle` replaced by the chosen one; null when the cursor is not on a mention. */
export function applyMention(value: string, cursor: number, handle: string) {
  const query = activeMentionQuery(value, cursor)
  if (query === null) return null
  const tokenStart = cursor - query.length - 1
  const inserted = `@${handle} `
  return { text: `${value.slice(0, tokenStart)}${inserted}${value.slice(cursor)}`, cursor: tokenStart + inserted.length }
}

/**
 * Handle per person, stable whatever order a query returns people in. People with an account use their real
 * `@handle` (what they see in their profile); the rest get a name-based one that never clashes with a real one.
 */
export function assignMentionHandlesByKey(entries: Array<{ key: string; name: string; handle?: string | null }>) {
  const sorted = [...entries].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
  const used = new Set(sorted.flatMap((entry) => (entry.handle ? [fold(entry.handle)] : [])))
  const result = new Map<string, string>()
  for (const entry of sorted) {
    if (entry.handle) { result.set(entry.key, entry.handle); continue }
    const base = mentionHandle(entry.name)
    let handle = base
    let suffix = 2
    while (used.has(fold(handle))) handle = `${base}${suffix++}`
    used.add(fold(handle))
    result.set(entry.key, handle)
  }
  return result
}
