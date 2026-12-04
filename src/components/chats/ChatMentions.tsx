import { useMemo, useState } from "react"
import { activeMentionQuery, applyMention, mentionSuggestionsFor, type MentionCandidate } from "@/lib/chatMentions"

const MENTION_SPLIT = /(@[A-Za-z0-9_]+)/g
const fold = (value: string) => value.toLocaleLowerCase("es-ES")

/** Message text where each `@handle` of someone in the chat is shown as that person's real name, in bold. */
export function ChatMentionText({ body, participants }: { body: string; participants: MentionCandidate[] }) {
  const nameByHandle = new Map(participants.filter((item) => item.userId).map((item) => [fold(item.handle), item.displayName] as const))
  if (!nameByHandle.size || !body.includes("@")) return <>{body}</>
  return <>{body.split(MENTION_SPLIT).map((part, index) => {
    const name = part.startsWith("@") ? nameByHandle.get(fold(part.slice(1))) : undefined
    return name ? <strong key={`${part}-${index}`} className="font-black">{name}</strong> : part
  })}</>
}

/** Suggestions while typing `@`: owns the query, the matches and how a choice is written back into the text. */
export function useChatMentions<T extends MentionCandidate>({ participants, meUserId }: { participants: T[]; meUserId: string | null | undefined }) {
  const [query, setQuery] = useState<string | null>(null)
  const suggestions = useMemo(() => mentionSuggestionsFor(query, participants, meUserId), [meUserId, participants, query])

  return {
    suggestions,
    update: (value: string, cursor: number) => setQuery(activeMentionQuery(value, cursor)),
    close: () => setQuery(null),
    /** Returns the new text and cursor, or null when there was nothing to complete. */
    choose: (value: string, cursor: number, item: T) => {
      const result = applyMention(value, cursor, item.handle)
      setQuery(null)
      return result
    },
  }
}

export function ChatMentionSuggestions<T extends MentionCandidate>({ suggestions, onChoose }: { suggestions: T[]; onChoose: (item: T) => void }) {
  if (!suggestions.length) return null
  return <div className="mx-3 mt-2 shrink-0 overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-lg">{suggestions.map((item) => <button key={item.handle} type="button" onClick={() => onChoose(item)} className="flex w-full items-center gap-2 border-b border-neutral-100 px-3 py-2 text-left last:border-b-0"><span className="min-w-0 flex-1 truncate text-sm font-black">{item.displayName}</span><span className="type-caption font-bold text-neutral-400">@{item.handle}</span></button>)}</div>
}
