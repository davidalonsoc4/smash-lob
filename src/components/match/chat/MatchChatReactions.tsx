"use client"

import { useEffect, useState, type ReactNode } from "react"
import { LeagueChatMessageActions } from "@/components/league/LeagueChatMessageActions"
import { LeagueChatMessageMenu } from "@/components/league/LeagueChatMessageMenu"
import { LeagueChatReactionChips } from "@/components/league/LeagueChatReactions"
import { useI18n } from "@/i18n/I18nProvider"
import { applyLeagueChatReaction, type LeagueChatReaction, type LeagueChatReactionKey } from "@/lib/leagueChatReactions"

type Reactable = { id: string; reactions?: LeagueChatReaction[] }

/**
 * The reactions of the match chats (league match and friendly), the same as in the league chat: press and hold a message
 * (or right-click it) to react, and tap a chip to join or withdraw. The change shows at once and the server confirms it.
 */
export function useMatchChatReactions<M extends Reactable>({ endpoint, messages, onChange, onReply }: {
  /** The chat API of the match; the reaction is sent to it with PUT. */
  endpoint: string
  messages: M[]
  onChange: (messageId: string, reactions: LeagueChatReaction[] | undefined) => void
  /** Chats with replies offer it in the same menu. */
  onReply?: (message: M) => void
}) {
  const { tx } = useI18n()
  const [menu, setMenu] = useState<{ id: string; anchor: DOMRect; mine: boolean } | null>(null)
  // Reactions on screen after the last render: anything not in here yet has just appeared and pops in (null until the chat first loads).
  const [seen, setSeen] = useState<Set<string> | null>(null)
  const signature = messages.flatMap((message) => (message.reactions ?? []).map((reaction) => `${message.id}:${reaction.key}`)).join("|")
  const loaded = messages.length > 0

  useEffect(() => {
    if (!loaded) return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSeen(new Set(signature ? signature.split("|") : []))
  }, [loaded, signature])

  async function react(message: M, key: LeagueChatReactionKey) {
    const previous = message.reactions
    // Choosing the one already chosen withdraws it.
    const chosen = previous?.find((reaction) => reaction.mine)?.key === key ? null : key
    onChange(message.id, applyLeagueChatReaction(previous, chosen))
    const response = await fetch(endpoint, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messageId: message.id, reaction: chosen }) }).catch(() => null)
    const data = response?.ok ? await response.json().catch(() => null) as { reactions?: LeagueChatReaction[] } | null : null
    onChange(message.id, data?.reactions ?? previous)
  }

  /** The bubble with its gestures and the chips under it. `enabled` is false for read-only chats and messages still being sent. */
  function decorate(message: M, bubble: ReactNode, { mine, enabled }: { mine: boolean; enabled: boolean }) {
    const chips = message.reactions?.length ? <LeagueChatReactionChips reactions={message.reactions} mine={mine} disabled={!enabled} onToggle={(key) => void react(message, key)} translate={tx} isNew={(key) => seen !== null && !seen.has(`${message.id}:${key}`)} /> : null
    return <div data-message-id={message.id}>
      {enabled ? <LeagueChatMessageActions label={tx("Opciones del mensaje")} onOpen={(anchor) => setMenu({ id: message.id, anchor, mine })}>{bubble}</LeagueChatMessageActions> : bubble}
      {chips}
    </div>
  }

  const target = menu ? messages.find((message) => message.id === menu.id) : undefined
  const menuNode = menu && target ? <LeagueChatMessageMenu anchor={menu.anchor} mine={menu.mine} label={tx("Opciones del mensaje")}
    onClose={() => setMenu(null)}
    reactions={{ current: target.reactions?.find((reaction) => reaction.mine)?.key ?? null, translate: tx, onPick: (key) => { setMenu(null); void react(target, key) } }}
    items={onReply ? [{ key: "reply", icon: "reply", label: tx("Responder"), onSelect: () => { setMenu(null); onReply(target) } }] : []} /> : null

  return { decorate, menu: menuNode }
}
