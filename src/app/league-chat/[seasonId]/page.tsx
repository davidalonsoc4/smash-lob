"use client"

import { FeedbackToast } from "@/components/ui/FeedbackToast"
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { useSession } from "next-auth/react"
import { openChatWithPreview } from "@/lib/chatEntryRequest"
import { useParams } from "next/navigation"
import { BackButton } from "@/components/ui/BackButton"
import { ChatDaySeparator, isNewChatDay, MatchChatComposer, MatchChatReadOnlyBar, MatchChatTextMessage, resizeMatchChatComposer, useMatchChatViewport } from "@/components/match/chat/MatchChatShared"
import type { MatchChatParticipant } from "@/components/match/chat/MatchChatShared"
import { FloatingDialog } from "@/components/ui/FloatingDialog"
import { LeagueChatParticipantsDialog, leagueChatProfileHref } from "@/components/league/LeagueChatParticipantsDialog"
import { LeagueChatMessageActions } from "@/components/league/LeagueChatMessageActions"
import { LeagueChatMessageMenu } from "@/components/league/LeagueChatMessageMenu"
import { LeagueChatReactionChips } from "@/components/league/LeagueChatReactions"
import { applyLeagueChatReaction, type LeagueChatReaction, type LeagueChatReactionKey } from "@/lib/leagueChatReactions"
import { LeagueChatAnnouncementCard } from "@/components/league/LeagueChatAnnouncementCard"
import { ChatMentionSuggestions, ChatMentionText, useChatMentions } from "@/components/chats/ChatMentions"
import { LeagueChatComposerTools } from "@/components/league/LeagueChatComposerTools"
import { LeagueChatPollBody, type LeagueChatPoll } from "@/components/league/LeagueChatPollBody"
import { canDeleteLeagueChatMessage, canEditLeagueChatMessage } from "@/lib/leagueChatChangeWindow"
import { CHAT_LIST_ACCOUNT_HEADER } from "@/lib/chatListMemory"
import { LeagueLogo } from "@/components/league/LeagueLogo"
import { DEFAULT_LEAGUE_ACCENT, normalizeAccentColor } from "@/lib/visualStyle"
import { useLeagueAccess } from "@/context/LeagueAccessProvider"
import { useActiveLeague } from "@/context/ActiveLeagueProvider"
import { useSeasonSettings } from "@/context/SeasonSettingsProvider"
import { isScheduledSeasonHomeLocked } from "@/lib/seasonScheduling"
import { useI18n } from "@/i18n/I18nProvider"
import { CHAT_UNREAD_LOCAL_REFRESH_EVENT, subscribeChatRealtime } from "@/lib/chatRealtimeClient"
import { createCoalescedRunner } from "@/lib/coalescedRunner"
import { LeagueChatMediaBody } from "@/components/league/LeagueChatMedia"
import { getLeagueChatMediaRule } from "@/lib/leagueChatMedia"
import { uploadLeagueChatMedia } from "@/lib/leagueChatMediaClient"
import { inspectMp4, moveMoovToFront } from "@/lib/mp4"
import { extractVideoPoster, readImageSize } from "@/lib/videoPoster"

/** Distance from the bottom (px) under which the reader counts as "following" the conversation. */
const FOLLOW_THRESHOLD = 96
type Mentionable = MatchChatParticipant & { handle: string }
const NO_MENTIONABLE: Mentionable[] = []

type ReplyPreview = { id: string; sender_user_id?: string; sender_display_name: string; body: string; deleted?: boolean; media_kind?: "image" | "video" | null }
type Message = { id: string; sender_user_id: string; sender_display_name: string; body: string; created_at: string; edited_at?: string | null; deleted_at?: string | null; media_kind?: "image" | "video" | null; media_url?: string | null; media_poster_url?: string | null; media_width?: number | null; media_height?: number | null; media_duration_ms?: number | null; reply_to_id?: string | null; poll?: LeagueChatPoll | null; reply?: ReplyPreview | null; upload_progress?: number | null; is_announcement?: boolean; reactions?: LeagueChatReaction[] }
type Attachment = { file: File; previewUrl: string; kind: "image" | "video"; poster: Blob | null; posterUrl: string | null; width: number | null; height: number | null; durationMs: number | null }
type Chat = { unread?: number; messages: Message[]; participants?: MatchChatParticipant[]; me: string; readOnly: boolean; hasMore: boolean; canPublishMedia?: boolean; canAnnounce?: boolean; season: { name: string; league_id?: string }; realtimeTopic: string | null }

export default function LeagueSeasonChatPage() {
  const { seasonId } = useParams<{ seasonId: string }>()
  const account = useSession().data?.user?.email
  return <LeagueSeasonChat key={seasonId + ":" + (account ?? "")} seasonId={seasonId} account={account} />
}

function mergeMessages(previous: Message[], incoming: Message[]) {
  const byId = new Map(previous.map(message => [message.id, message]))
  for (const message of incoming) {
    const current = byId.get(message.id)
    const version = (value?: Message) => value?.deleted_at ?? value?.edited_at ?? ""
    if (version(message) < version(current)) continue
    // A refresh signs media again with a new URL; keep the one already loaded so players do not reload.
    byId.set(message.id, current?.media_url && message.media_url ? { ...message, media_url: current.media_url, media_poster_url: current.media_poster_url ?? message.media_poster_url } : message)
  }
  return [...byId.values()]
    .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id))
}

function LeagueSeasonChat({ seasonId, account }: { seasonId: string; account?: string | null }) {
  const { tx } = useI18n()
  const { leagues, isLeagueAdmin } = useLeagueAccess()
  const { seasons, seasonSettings } = useSeasonSettings()
  const [chat, setChat] = useState<Chat | null>(null)
  const league = leagues.find((item) => item.id === chat?.season.league_id)
  // Same rule as the app shell: while the season is scheduled, profiles (like the rest of the league) are closed to non-admins.
  const chatSeason = seasons.find((item) => item.id === seasonId)
  const profilesLocked = Boolean(chatSeason && !isLeagueAdmin(chatSeason.leagueId)
    && isScheduledSeasonHomeLocked(chatSeason.status, seasonSettings.find((item) => item.seasonId === seasonId)?.scheduledStartAt, false))
  const profileHref = (participant: Parameters<typeof leagueChatProfileHref>[0]) => (profilesLocked ? null : leagueChatProfileHref(participant))
  // The profile screen looks the player up in the active league: make the chat's league the active one before opening it.
  const { activeLeagueId, activateLeague } = useActiveLeague()
  function openProfileInChatLeague(event: React.MouseEvent) {
    const leagueId = chat?.season.league_id
    if (leagueId && leagueId !== activeLeagueId && (event.target as HTMLElement).closest("a[href^='/player/']")) activateLeague(leagueId)
  }
  const [body, setBody] = useState("")
  const [error, setError] = useState(false)
  const [pending, setPending] = useState<Message | null>(null)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [unseenCount, setUnseenCount] = useState(0)
  const followingBottom = useRef(true)
  const renderedCount = useRef(0)
  const [action, setAction] = useState<{ id: string; mode: "menu" | "edit" | "delete" } | null>(null)
  const [editBody, setEditBody] = useState("")
  const [actionError, setActionError] = useState<"failed" | "expired" | false>(false)
  const [changing, setChanging] = useState(false)
  const [replyTo, setReplyTo] = useState<Message | null>(null)
  const [menuAnchor, setMenuAnchor] = useState<DOMRect | null>(null)
  const [announce, setAnnounce] = useState(false)
  const [asLeague, setAsLeague] = useState(false)
  // Reactions on screen after the last render: anything not in here yet has just appeared and pops in (null until the chat first loads).
  const [seenReactions, setSeenReactions] = useState<Set<string> | null>(null)
  const [participantsOpen, setParticipantsOpen] = useState(false)
  const endpoint = `/api/league-season-chats/${encodeURIComponent(seasonId)}`
  const accountHeader = account ? encodeURIComponent(account.trim().toLowerCase()) : null
  const editorRef = useRef<HTMLTextAreaElement>(null)
  const composerRef = useRef<HTMLTextAreaElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const messagesRef = useRef<HTMLDivElement>(null)
  const olderScrollHeight = useRef<number | null>(null)
  const [attachment, setAttachment] = useState<Attachment | null>(null)
  const [mediaError, setMediaError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const sending = useRef(false)
  const refreshAfterSend = useRef(false)
  const messages = pending && chat ? [...chat.messages, pending] : chat?.messages ?? []
  useMatchChatViewport({ viewportRef, composerRef, messagesRef })
  const load = useCallback(async () => {
    if (sending.current) { refreshAfterSend.current = true; return }
    const response = await fetch(`/api/league-season-chats/${encodeURIComponent(seasonId)}`, { cache: "no-store" }).catch(() => null)
    const next = response?.ok ? await response.json().catch(() => null) as Chat | null : null
    if (!next) {
      if (response && [401, 403, 404].includes(response.status)) setChat(null)
      setError(true)
      return
    }
    if (sending.current) { refreshAfterSend.current = true; return }
    if (next.unread) window.dispatchEvent(new Event(CHAT_UNREAD_LOCAL_REFRESH_EVENT))
    setChat((current) => {
      if (!current || current.me !== next.me) return next
      const hasOlder = current.messages.length > 0 && next.messages.length > 0 && current.messages[0].created_at < next.messages[0].created_at
      return { ...next, hasMore: hasOlder ? current.hasMore : next.hasMore, messages: mergeMessages(current.messages, next.messages) }
    })
    setError(false)
  }, [seasonId])
  useEffect(() => {
    let active = true
    const timer = window.setTimeout(() => void openChatWithPreview(account, `/api/league-season-chats/${encodeURIComponent(seasonId)}`, payload => {
      if (active) setChat({ ...(payload as Chat), realtimeTopic: null })
    }, load), 0)
    return () => { active = false; window.clearTimeout(timer) }
  }, [account, load, seasonId])
  const realtimeTopic = chat?.realtimeTopic
  useEffect(() => {
    const controller = new AbortController()
    // Several people writing at once fire many "refresh" notices: reload one at a time.
    const runLoad = createCoalescedRunner(load)
    const unsubscribe = subscribeChatRealtime(realtimeTopic, (_leagueDataChanged, changedMessageId) => {
      if (!changedMessageId || !accountHeader) { void runLoad(); return }
      void fetch(endpoint + "?messageId=" + encodeURIComponent(changedMessageId), {
        signal: controller.signal, cache: "no-store", headers: { [CHAT_LIST_ACCOUNT_HEADER]: accountHeader },
      }).then(async response => {
        if (!response.ok) return
        const { message } = await response.json() as { message: Message }
        if (!controller.signal.aborted) setChat(current => current?.messages.some(item => item.id === message.id)
          ? { ...current, messages: mergeMessages(current.messages, [message]) } : current)
      }).catch(() => undefined)
    })
    return () => { controller.abort(); unsubscribe() }
  }, [accountHeader, endpoint, load, realtimeTopic])
  const messageCount = messages.length
  const lastSenderId = messages.at(-1)?.sender_user_id
  useLayoutEffect(() => {
    const panel = messagesRef.current
    if (!panel) return
    const previousCount = renderedCount.current
    renderedCount.current = messageCount
    if (olderScrollHeight.current !== null) {
      panel.scrollTop += panel.scrollHeight - olderScrollHeight.current
      olderScrollHeight.current = null
      return
    }
    const added = messageCount - previousCount
    const lastIsMine = lastSenderId === chat?.me
    // Only follow new messages when already at the bottom (or when the user wrote); otherwise do not move
    // the reader away from what they are reading and offer a shortcut instead.
    if (previousCount === 0 || followingBottom.current || lastIsMine) {
      panel.scrollTop = panel.scrollHeight
      followingBottom.current = true
      setUnseenCount(0)
    } else if (added > 0) setUnseenCount(count => count + added)
  }, [messageCount, lastSenderId, chat?.me])
  function handleMessagesScroll() {
    const panel = messagesRef.current
    if (!panel) return
    followingBottom.current = panel.scrollHeight - panel.scrollTop - panel.clientHeight < FOLLOW_THRESHOLD
    if (followingBottom.current) setUnseenCount(count => count === 0 ? count : 0)
  }
  function scrollToLatest() {
    const panel = messagesRef.current
    if (!panel) return
    followingBottom.current = true
    setUnseenCount(0)
    panel.scrollTo({ top: panel.scrollHeight, behavior: "smooth" })
  }
  async function loadOlder() {
    const first = chat?.messages[0]
    if (!first || loadingOlder) return
    setLoadingOlder(true)
    const response = await fetch(`/api/league-season-chats/${encodeURIComponent(seasonId)}?before=${encodeURIComponent(first.id)}&markRead=0`, { cache: "no-store" }).catch(() => null)
    if (response?.ok) {
      const older = await response.json() as Chat
      if (older.messages.some(message => !chat.messages.some(current => current.id === message.id))) olderScrollHeight.current = messagesRef.current?.scrollHeight ?? null
      setChat((current) => current ? { ...current, hasMore: older.hasMore, messages: mergeMessages(current.messages, older.messages) } : current)
    } else setError(true)
    setLoadingOlder(false)
  }
  function clearAttachment() {
    setAttachment(current => { if (current) { URL.revokeObjectURL(current.previewUrl); if (current.posterUrl) URL.revokeObjectURL(current.posterUrl) } return null })
    if (fileInputRef.current) fileInputRef.current.value = ""
  }
  async function pickFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file) return
    const rule = getLeagueChatMediaRule(file.type)
    if (!rule || file.size > rule.maxBytes) {
      setMediaError(tx("Archivo no admitido o demasiado grande (vídeo MP4 hasta 50 MB, foto hasta 10 MB)."))
      return
    }
    setMediaError(null)
    clearAttachment()
    let prepared = file
    if (rule.kind === "video") {
      // Lossless: put the index at the start so the video begins playing before it is fully downloaded.
      const info = await inspectMp4(file).catch(() => null)
      if (info && !info.faststart && !info.fragmented) {
        const moved = await moveMoovToFront(file).catch(() => null)
        if (moved) prepared = new File([moved], file.name, { type: "video/mp4" })
      }
    }
    // Automatic thumbnail and measures, so the bubble is drawn at its final size without loading the video.
    const poster = rule.kind === "video" ? await extractVideoPoster(prepared) : null
    const size = poster ? { width: poster.width, height: poster.height } : rule.kind === "image" ? await readImageSize(prepared) : null
    setAttachment({
      file: prepared, kind: rule.kind, previewUrl: URL.createObjectURL(prepared),
      poster: poster?.blob ?? null, posterUrl: poster ? URL.createObjectURL(poster.blob) : null,
      width: size?.width ?? null, height: size?.height ?? null, durationMs: poster?.durationMs ?? null,
    })
  }
  async function send(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = body.trim()
    if ((!text && !attachment) || sending.current || !chat || chat.readOnly) return
    sending.current = true
    const sender = chat.participants?.find(participant => participant.userId === chat.me)
    const sentAttachment = attachment
    const sentReplyId = replyTo?.id
    const sentAsAnnouncement = announce && Boolean(chat.canAnnounce)
    const sentAsLeague = asLeague && Boolean(chat.canAnnounce) && !attachment && !replyTo
    setPending({ id: "pending", sender_user_id: sentAsLeague ? "league" : chat.me, sender_display_name: sentAsLeague ? tx("La liga") : sender?.displayName ?? tx("Tú"), body: text, created_at: new Date().toISOString(), ...(sentAsAnnouncement ? { is_announcement: true } : {}), ...(replyTo ? { reply_to_id: replyTo.id, reply: { id: replyTo.id, sender_user_id: replyTo.sender_user_id, sender_display_name: replyTo.sender_display_name, body: replyTo.body.slice(0, 140), media_kind: replyTo.media_kind ?? null } } : {}), ...(sentAttachment ? { media_kind: sentAttachment.kind, media_url: sentAttachment.previewUrl, media_poster_url: sentAttachment.posterUrl, media_width: sentAttachment.width, media_height: sentAttachment.height, media_duration_ms: sentAttachment.durationMs } : {}) })
    setError(false)
    setMediaError(null)
    setBody("")
    if (composerRef.current) composerRef.current.style.height = "auto"
    let mediaPath: string | undefined
    let posterPath: string | undefined
    if (sentAttachment) {
      const upload = await uploadLeagueChatMedia(seasonId, sentAttachment.file, fraction => setPending(current => current ? { ...current, upload_progress: fraction } : current))
      if (!upload.ok) {
        setBody(current => current || text)
        setMediaError(tx(upload.error === "forbidden" ? "Solo el creador de la liga puede publicar fotos y vídeos." : upload.error === "invalid_media" ? "Archivo no admitido o demasiado grande (vídeo MP4 hasta 50 MB, foto hasta 10 MB)." : "No se ha podido subir el archivo. Revisa la conexión y vuelve a intentarlo."))
        setPending(null)
        sending.current = false
        return
      }
      mediaPath = upload.path
      if (sentAttachment.poster) {
        // The thumbnail is a convenience: if it fails the video is still published.
        const posterUpload = await uploadLeagueChatMedia(seasonId, new File([sentAttachment.poster], "poster.jpg", { type: "image/jpeg" }))
        if (posterUpload.ok) posterPath = posterUpload.path
      }
      setPending(current => current ? { ...current, upload_progress: null } : current)
    }
    const response = await fetch(`/api/league-season-chats/${encodeURIComponent(seasonId)}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body: text, ...(mediaPath ? { mediaPath, ...(posterPath ? { posterPath } : {}), ...(sentAttachment?.width && sentAttachment.height ? { mediaWidth: sentAttachment.width, mediaHeight: sentAttachment.height } : {}), ...(sentAttachment?.durationMs !== null && sentAttachment?.durationMs !== undefined ? { mediaDurationMs: sentAttachment.durationMs } : {}) } : {}), ...(sentReplyId ? { replyToId: sentReplyId } : {}), ...(sentAsAnnouncement ? { announcement: true } : {}), ...(sentAsLeague ? { asLeague: true } : {}) }),
    }).catch(() => null)
    const confirmed = response?.ok ? (await response.json().catch(() => null))?.message as Message | undefined : undefined
    if (response?.ok) {
      if (sentAttachment) clearAttachment()
      setReplyTo(null)
      setAnnounce(false)
      setAsLeague(false)
      if (confirmed?.id) setChat(current => current ? { ...current, messages: mergeMessages(current.messages, [confirmed]) } : current)
      window.dispatchEvent(new Event(CHAT_UNREAD_LOCAL_REFRESH_EVENT))
    } else {
      setBody(current => current || text)
      if (response && [401, 403, 404].includes(response.status)) setChat(null)
      if (response?.status === 409) setChat(current => current ? { ...current, readOnly: true } : current)
      setError(true)
    }
    setPending(null)
    sending.current = false
    const refresh = refreshAfterSend.current
    refreshAfterSend.current = false
    if (refresh || (response?.ok && !confirmed?.id)) void load()
  }
  async function changeMessage() {
    if (!action || action.mode === "menu" || !accountHeader || changing) return
    setChanging(true)
    setActionError(false)
    const response = await fetch(endpoint, {
      method: "PATCH", headers: { "Content-Type": "application/json", [CHAT_LIST_ACCOUNT_HEADER]: accountHeader },
      body: JSON.stringify({ messageId: action.id, body: action.mode === "delete" ? null : editBody.trim() }),
    }).catch(() => null)
    const message = response?.ok ? (await response.json().catch(() => null))?.message as Message | undefined : undefined
    if (message?.id) {
      setChat(current => current ? { ...current, messages: mergeMessages(current.messages, [message]) } : current)
      setAction(null)
      window.dispatchEvent(new Event(CHAT_UNREAD_LOCAL_REFRESH_EVENT))
    } else {
      const expired = response?.status === 409 && (await response.json().catch(() => null))?.error === "league_chat_change_expired"
      setActionError(expired ? "expired" : "failed")
    }
    setChanging(false)
  }

  useEffect(() => { if (action?.mode === "edit") editorRef.current?.focus({ preventScroll: true }) }, [action?.mode])
  useEffect(() => {
    if (!chat) return
    // Exactly what is on screen now, so a reaction that is withdrawn and chosen again pops in again.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSeenReactions(new Set(chat.messages.flatMap(message => (message.reactions ?? []).map(reaction => `${message.id}:${reaction.key}`))))
  }, [chat])

  function replyPreviewText(reply: ReplyPreview) {
    if (reply.deleted) return tx("Mensaje eliminado")
    const kind = reply.media_kind ? tx(reply.media_kind === "video" ? "Vídeo" : "Foto") : ""
    return kind && reply.body ? `${kind} · ${reply.body}` : kind || reply.body
  }
  function startReply(message: Message) {
    setReplyTo(message)
    setAction(null)
    setMenuAnchor(null)
    composerRef.current?.focus({ preventScroll: true })
  }
  function findMessageElement(id: string) {
    return messagesRef.current?.querySelector<HTMLElement>(`[data-message-id="${id}"]`) ?? null
  }
  /** Scrolls to the quoted message, loading earlier pages first when it is not on screen yet. */
  async function jumpToMessage(id: string) {
    let target = findMessageElement(id)
    let cursor = chat?.messages[0]?.id
    let more = Boolean(chat?.hasMore)
    for (let page = 0; !target && more && cursor && page < 10; page++) {
      const response = await fetch(`${endpoint}?before=${encodeURIComponent(cursor)}&markRead=0`, { cache: "no-store" }).catch(() => null)
      if (!response?.ok) return
      const older = await response.json() as Chat
      setChat(current => current ? { ...current, hasMore: older.hasMore, messages: mergeMessages(current.messages, older.messages) } : current)
      more = older.hasMore
      cursor = older.messages[0]?.id
      await new Promise(resolve => window.setTimeout(resolve, 60))
      target = findMessageElement(id)
    }
    if (!target) return
    target.scrollIntoView({ block: "center", behavior: "smooth" })
    target.classList.add("league-chat-jump-highlight")
    window.setTimeout(() => target?.classList.remove("league-chat-jump-highlight"), 1400)
  }
  /** Posts an existing tutorial: the server copies its files into this chat, then the normal message is sent. */
  async function shareTutorial(tutorialId: string, announcement = false) {
    if (!chat || chat.readOnly) return false
    const prepared = await fetch(`/api/league-season-chats/${encodeURIComponent(seasonId)}/tutorial`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tutorialId }),
    }).catch(() => null)
    const media = prepared?.ok ? await prepared.json().catch(() => null) as { mediaPath?: string; posterPath?: string | null; width?: number | null; height?: number | null; durationMs?: number | null; title?: string } | null : null
    if (!media?.mediaPath) return false
    const response = await fetch(endpoint, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: media.title ?? "", mediaPath: media.mediaPath, ...(media.posterPath ? { posterPath: media.posterPath } : {}), ...(media.width && media.height ? { mediaWidth: media.width, mediaHeight: media.height } : {}), ...(typeof media.durationMs === "number" ? { mediaDurationMs: media.durationMs } : {}), ...(announcement ? { announcement: true } : {}) }),
    }).catch(() => null)
    const message = response?.ok ? (await response.json().catch(() => null))?.message as Message | undefined : undefined
    if (!message?.id) return false
    setChat(current => current ? { ...current, messages: mergeMessages(current.messages, [message]) } : current)
    window.dispatchEvent(new Event(CHAT_UNREAD_LOCAL_REFRESH_EVENT))
    return true
  }
  async function createPoll(question: string, options: string[]) {
    if (!chat || chat.readOnly) return false
    const response = await fetch(endpoint, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body: question, poll: { options } }),
    }).catch(() => null)
    const message = response?.ok ? (await response.json().catch(() => null))?.message as Message | undefined : undefined
    if (!message?.id) return false
    setChat(current => current ? { ...current, messages: mergeMessages(current.messages, [message]) } : current)
    window.dispatchEvent(new Event(CHAT_UNREAD_LOCAL_REFRESH_EVENT))
    return true
  }
  /** Votes at once on screen and then confirms with the server; the answer carries the real result. */
  async function vote(message: Message, optionId: string | null) {
    if (!chat || chat.readOnly || !message.poll) return
    const previous = message.poll
    const next: LeagueChatPoll = {
      myVote: optionId,
      total: previous.total + (previous.myVote ? 0 : 1) - (optionId ? 0 : 1),
      options: previous.options.map(option => {
        const withoutMe = option.voterIds.filter(id => id !== chat.me)
        const voterIds = option.id === optionId ? [...withoutMe, chat.me] : withoutMe
        return { ...option, voterIds, votes: voterIds.length }
      }),
    }
    setChat(current => current ? { ...current, messages: current.messages.map(item => item.id === message.id ? { ...item, poll: next } : item) } : current)
    const response = await fetch(`${endpoint}/poll`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messageId: message.id, optionId }),
    }).catch(() => null)
    const confirmed = response?.ok ? (await response.json().catch(() => null))?.message as Message | undefined : undefined
    if (confirmed?.id) setChat(current => current ? { ...current, messages: mergeMessages(current.messages, [confirmed]) } : current)
    else setChat(current => current ? { ...current, messages: current.messages.map(item => item.id === message.id ? { ...item, poll: previous } : item) } : current)
  }
  async function react(message: Message, key: LeagueChatReactionKey) {
    if (!chat || chat.readOnly || message.deleted_at) return
    const previous = message.reactions
    // Choosing the one already chosen withdraws it; the server decides the same way.
    const chosen = previous?.find(reaction => reaction.mine)?.key === key ? null : key
    const setReactions = (reactions: LeagueChatReaction[] | undefined) => setChat(current => current ? { ...current, messages: current.messages.map(item => item.id === message.id ? { ...item, reactions } : item) } : current)
    setReactions(applyLeagueChatReaction(previous, chosen))
    const response = await fetch(`${endpoint}/reaction`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messageId: message.id, reaction: chosen }),
    }).catch(() => null)
    const confirmed = response?.ok ? (await response.json().catch(() => null))?.message as Message | undefined : undefined
    if (confirmed?.id) setChat(current => current ? { ...current, messages: mergeMessages(current.messages, [confirmed]) } : current)
    else setReactions(previous)
  }
  const chatParticipants = chat?.participants
  const mentionable = useMemo(() => chatParticipants?.filter((item): item is Mentionable => Boolean(item.handle)) ?? NO_MENTIONABLE, [chatParticipants])
  const mentions = useChatMentions({ participants: mentionable, meUserId: chat?.me })
  function insertMention(participant: Mentionable) {
    const input = composerRef.current
    if (!input) return
    const result = mentions.choose(body, input.selectionStart ?? body.length, participant)
    if (!result) return
    setBody(result.text)
    window.requestAnimationFrame(() => { input.focus({ preventScroll: true }); input.setSelectionRange(result.cursor, result.cursor); resizeMatchChatComposer(input) })
  }
  const participantNames = new Map((chat?.participants ?? []).flatMap(participant => participant.userId ? [[participant.userId, participant.displayName] as const] : []))
  function openMenuFor(message: Message, rect: DOMRect) {
    setEditBody(message.body)
    setActionError(false)
    setAction({ id: message.id, mode: "menu" })
    setMenuAnchor(rect)
  }
  const actionMessage = action ? chat?.messages.find(item => item.id === action.id) : undefined
  const actionIsMine = Boolean(actionMessage && chat && actionMessage.sender_user_id === chat.me)
  const optionsLabel = tx("Opciones del mensaje")
  const editLabel = tx("Editar mensaje")
  const deleteLabel = tx("Eliminar mensaje")
  return <div ref={viewportRef} onClickCapture={openProfileInChatLeague} className="fixed inset-x-0 top-0 z-[60] mx-auto flex h-[100dvh] w-full max-w-md min-h-0 flex-col overflow-hidden bg-stone-50">
    <header data-compact-chat-header className="app-page-header app-match-chat-header shrink-0 border-b border-neutral-200 bg-stone-50 px-3 pb-2">
      <div className="flex min-h-10 items-center gap-2 pr-11">
        <BackButton fallbackHref="/chats" label={tx("Volver")} iconOnly />
        {league?.logoUrl ? <LeagueLogo league={league} size="sm" /> : null}
        <div className="min-w-0 flex-1">
          <h1 className="type-page-title truncate font-black tracking-tight">{league?.name ?? tx("Chat de liga")}</h1>
          <div className="flex min-w-0 items-center gap-2 text-xs leading-4 text-neutral-500 dark:text-neutral-400">
            {chat?.season.name ? <span className="min-w-0 truncate">{chat.season.name}</span> : null}
            {chat?.participants?.length ? <>
              {chat.season.name ? <span aria-hidden="true">·</span> : null}
              <button type="button" data-league-chat-participants-trigger onClick={() => setParticipantsOpen(true)} className="shrink-0 underline-offset-2 active:underline">{chat.participants.length} {tx(chat.participants.length === 1 ? "participante" : "participantes")}</button>
              <LeagueChatParticipantsDialog open={participantsOpen} onClose={() => setParticipantsOpen(false)} participants={chat.participants} me={chat.me} profilesLocked={profilesLocked} />
            </> : null}
          </div>
        </div>
      </div>
    </header>
    <FeedbackToast when={error} message={tx("No se ha podido cargar o enviar el mensaje. Inténtalo de nuevo.")} />
    <div ref={messagesRef} onScroll={handleMessagesScroll} className="league-season-chat-messages min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain px-3 py-4" aria-live="polite">
      {chat?.hasMore ? <button type="button" className="mx-auto flex items-center justify-center text-center type-small font-bold" onClick={() => void loadOlder()} disabled={loadingOlder}>{tx("Cargar mensajes anteriores")}</button> : null}
      {chat && messages.length === 0 ? <p className="text-center type-small">{tx("Todavía no hay mensajes. ¡Empieza la conversación!")}</p> : null}
      {chat && messages.map((message, index) => {
        const previous = index > 0 ? messages[index - 1] : null
        const newDay = isNewChatDay(previous?.created_at, message.created_at)
        const sameGroup = Boolean(previous) && !newDay && previous!.sender_user_id === message.sender_user_id && !message.is_announcement && !previous!.is_announcement
        const quoted = message.reply && !message.deleted_at ? { senderDisplayName: message.reply.sender_display_name, authorUserId: message.reply.sender_user_id ?? null, href: profileHref(chat.participants?.find(item => item.userId === message.reply!.sender_user_id)), body: replyPreviewText(message.reply) } : null
        const bubble = message.is_announcement && !message.deleted_at ? <LeagueChatAnnouncementCard
          author={message.sender_display_name} createdAt={message.created_at} body={message.body} pending={message === pending}
          editedLabel={message.edited_at ? tx("Editado") : undefined}
          quote={quoted ? <button type="button" onClick={() => void jumpToMessage(message.reply!.id)} className="league-chat-announcement-meta mt-1 block w-full truncate text-left type-caption italic">{quoted.senderDisplayName}: {quoted.body}</button> : null}
        >{message.media_url ? <LeagueChatMediaBody message={{ ...message, body: "" }} /> : null}</LeagueChatAnnouncementCard> : <MatchChatTextMessage
          message={message} me={chat.me} participants={chat.participants ?? []} pending={message === pending}
          rowClassName={message === pending ? "opacity-70" : ""}
          previousSameSender={sameGroup}
          {...(message.sender_user_id === "league" ? { senderAvatar: <LeagueLogo league={league ?? { name: message.sender_display_name, logoUrl: null }} size="sm" className="!h-7 !w-7 !rounded-full" />, senderColor: normalizeAccentColor(league?.accentColor ?? DEFAULT_LEAGUE_ACCENT) } : {})}
          senderHref={profileHref(chat.participants?.find(item => item.userId === message.sender_user_id))}
          bodyContent={message.deleted_at ? <em>{tx("Mensaje eliminado")}</em> : message.poll ? <LeagueChatPollBody question={message.body} poll={message.poll} names={participantNames} mine={message.sender_user_id === chat.me} disabled={message === pending || chat.readOnly} onVote={optionId => void vote(message, optionId)} /> : message.media_url ? <LeagueChatMediaBody message={message} mine={message.sender_user_id === chat.me || message === pending} /> : message.body.includes("@") ? <ChatMentionText body={message.body} participants={mentionable} /> : undefined}
          ownTimeSpacer={Boolean(message.media_url) || Boolean(message.poll)}
          editedLabel={message.edited_at && !message.deleted_at ? tx("Editado") : undefined}
          overlayMeta={Boolean(message.media_url && !message.body.trim() && !message.deleted_at && !message.edited_at)}
          quotedReply={message.reply && !message.deleted_at ? { senderDisplayName: message.reply.sender_display_name, authorUserId: message.reply.sender_user_id ?? null, href: profileHref(chat.participants?.find(item => item.userId === message.reply!.sender_user_id)), body: replyPreviewText(message.reply) } : null}
          onQuotedReplyClick={message.reply ? () => void jumpToMessage(message.reply!.id) : undefined}
        />
        const chips = message.reactions?.length && !message.deleted_at ? <LeagueChatReactionChips reactions={message.reactions} mine={message.sender_user_id === chat.me} disabled={chat.readOnly || message === pending} onToggle={key => void react(message, key)} translate={tx} isNew={key => seenReactions !== null && !seenReactions.has(`${message.id}:${key}`)} /> : null
        const spacing = index === 0 ? "" : sameGroup ? "mt-0.5" : "mt-3"
        const separator = newDay ? <ChatDaySeparator key={`day-${message.id}`} iso={message.created_at} first={index === 0} /> : null
        if (chat.readOnly || message === pending || message.deleted_at) {
          return <Fragment key={message.id}>{separator}<div data-message-id={message.id} className={newDay ? "" : spacing}>{bubble}{chips}</div></Fragment>
        }
        return <Fragment key={message.id}>{separator}<div data-message-id={message.id} className={newDay ? "" : spacing}><LeagueChatMessageActions label={optionsLabel} replyLabel={tx("Responder")} onOpen={rect => openMenuFor(message, rect)} onReply={() => startReply(message)}>{bubble}</LeagueChatMessageActions>{chips}</div></Fragment>
      })}
    </div>
    {unseenCount > 0 ? <div className="relative h-0 shrink-0"><button type="button" onClick={scrollToLatest} className="absolute bottom-2 left-1/2 z-10 inline-flex min-h-9 -translate-x-1/2 items-center justify-center rounded-full text-center bg-neutral-950 px-4 text-xs font-black text-white shadow-lg active:scale-[0.97]">↓ {unseenCount} {tx(unseenCount === 1 ? "mensaje nuevo" : "mensajes nuevos")}</button></div> : null}
    <FeedbackToast when={mediaError} message={mediaError ?? ""} />
    {asLeague && !announce && !attachment && !replyTo && chat?.canAnnounce && !chat.readOnly ? <div data-league-chat-as-league-bar className="flex shrink-0 items-center gap-2 border-t border-neutral-200 bg-white px-3 py-2">
      <span className="min-w-0 flex-1 text-xs font-bold leading-snug">{tx("Mensaje de la liga")} · {tx("Aparecerá como si lo escribiera la liga, sin avisar a todos.")}</span>
      <button type="button" onClick={() => setAsLeague(false)} aria-label={tx("Quitar mensaje de la liga")} className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-neutral-700"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="h-4 w-4"><path d="M6 6l12 12M18 6 6 18" /></svg></button>
    </div> : null}
    {announce && chat?.canAnnounce && !chat.readOnly ? <div data-league-chat-announce-bar className="league-chat-announcement flex shrink-0 items-center gap-2 border-x-0 border-b-0 border-t-2 px-3 py-2">
      <span className="min-w-0 flex-1 text-xs font-bold leading-snug"><span className="league-chat-announcement-label uppercase tracking-wide">{tx("Novedad")}</span> · {tx("Se avisará a todos los participantes con una notificación, aunque la tengan silenciada.")}</span>
      {!attachment && !replyTo ? <label className="flex shrink-0 items-center gap-1.5 text-xs font-bold"><input type="checkbox" data-league-chat-as-league checked={asLeague} onChange={(event) => setAsLeague(event.target.checked)} className="h-4 w-4" />{tx("Como la liga")}</label> : null}
      <button type="button" onClick={() => { setAnnounce(false); setAsLeague(false) }} aria-label={tx("Quitar novedad")} className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/10"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="h-4 w-4"><path d="M6 6l12 12M18 6 6 18" /></svg></button>
    </div> : null}
    {replyTo && !chat?.readOnly ? <div data-league-chat-reply className="flex shrink-0 items-center gap-2 border-t border-neutral-200 bg-white px-3 pt-2">
      <span aria-hidden="true" className="h-9 w-1 shrink-0 rounded-full bg-neutral-400" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-black text-neutral-800">{tx("Respondiendo a")} {replyTo.sender_display_name}</span>
        <span className="block truncate text-xs text-neutral-600">{replyTo.media_kind ? tx(replyTo.media_kind === "video" ? "Vídeo" : "Foto") + (replyTo.body ? " · " : "") : ""}{replyTo.body}</span>
      </span>
      <button type="button" onClick={() => setReplyTo(null)} aria-label={tx("Cancelar respuesta")} className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-neutral-700"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="h-4 w-4"><path d="M6 6l12 12M18 6 6 18" /></svg></button>
    </div> : null}
    {attachment && !chat?.readOnly ? <div data-league-chat-attachment className="flex shrink-0 items-center gap-2 border-t border-neutral-200 bg-white px-3 pt-2">
      <span className="min-w-0 flex-1 truncate text-xs font-bold text-neutral-700">{tx(attachment.kind === "video" ? "Vídeo" : "Foto")}: {attachment.file.name} · {(attachment.file.size / 1048576).toFixed(1)} MB</span>
      <button type="button" onClick={clearAttachment} aria-label={tx("Quitar archivo")} className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-neutral-700"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="h-4 w-4"><path d="M6 6l12 12M18 6 6 18" /></svg></button>
    </div> : null}
    {chat?.readOnly ? <MatchChatReadOnlyBar>{tx("Temporada finalizada · Solo lectura")}</MatchChatReadOnlyBar> : chat ? <><ChatMentionSuggestions suggestions={mentions.suggestions} onChoose={insertMention} /><MatchChatComposer body={body} composerRef={composerRef} onSubmit={send} onBodyChange={(value, element) => { setBody(value); resizeMatchChatComposer(element); mentions.update(value, element.selectionStart ?? value.length) }} onTextareaClick={event => mentions.update(event.currentTarget.value, event.currentTarget.selectionStart ?? event.currentTarget.value.length)} onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey && mentions.suggestions[0]) { event.preventDefault(); insertMention(mentions.suggestions[0]) } }} sending={pending !== null} hasTopAttachment={Boolean(attachment) || Boolean(replyTo)} allowEmpty={Boolean(attachment)} leadingAction={chat.canPublishMedia || chat.canAnnounce ? <LeagueChatComposerTools seasonId={seasonId} onShareTutorial={shareTutorial} canPublishMedia={Boolean(chat.canPublishMedia)} canAnnounce={Boolean(chat.canAnnounce)} disabled={pending !== null} fileInputRef={fileInputRef} onPickFile={pickFile} onAnnounce={() => setAnnounce(true)} onAsLeague={() => { setAsLeague(true); setAnnounce(false) }} onCreatePoll={createPoll} /> : undefined} /></> : null}
    {action?.mode === "menu" && menuAnchor && actionMessage ? <LeagueChatMessageMenu anchor={menuAnchor} mine={actionIsMine} label={optionsLabel}
      onClose={() => { setAction(null); setMenuAnchor(null) }}
      reactions={{ current: actionMessage.reactions?.find(reaction => reaction.mine)?.key ?? null, translate: tx, onPick: key => { setAction(null); setMenuAnchor(null); void react(actionMessage, key) } }}
      items={[
        { key: "reply", icon: "reply", label: tx("Responder"), onSelect: () => startReply(actionMessage) },
        // Own messages can only be edited for a short time and deleted for a little longer.
        ...(actionIsMine && !actionMessage.poll && canEditLeagueChatMessage(actionMessage.created_at) ? [
          { key: "edit", icon: "edit" as const, label: editLabel, onSelect: () => { setMenuAnchor(null); setAction({ id: actionMessage.id, mode: "edit" }) } },
        ] : []),
        ...(actionIsMine && canDeleteLeagueChatMessage(actionMessage.created_at) ? [
          { key: "delete", icon: "delete" as const, danger: true, label: deleteLabel, onSelect: () => { setMenuAnchor(null); setAction({ id: actionMessage.id, mode: "delete" }) } },
        ] : []),
      ]} /> : null}
    <FloatingDialog open={Boolean(action) && action?.mode !== "menu"} onClose={() => setAction(null)} busy={changing} className="league-chat-edit-dialog"
      title={action?.mode === "edit" ? editLabel : deleteLabel}>
      {action && action.mode !== "menu" ? <form className="space-y-3" onSubmit={event => { event.preventDefault(); void changeMessage() }}>
        <h2 className="font-bold">{action.mode === "edit" ? editLabel : deleteLabel}</h2>
        {action.mode === "edit" ? <textarea aria-label={editLabel} ref={editorRef} value={editBody} maxLength={2000} rows={3}
          className="w-full rounded-lg border border-neutral-400 p-2" disabled={changing} onChange={event => setEditBody(event.target.value)} />
          : <p>{tx("El texto se eliminará para todos los participantes.")}</p>}
        <FeedbackToast when={actionError} message={tx(actionError === "expired" ? "Ya ha pasado el tiempo para modificar este mensaje." : "No se ha podido modificar el mensaje.")} />
        <div className="flex justify-end gap-3">
          <button type="button" disabled={changing} onClick={() => setAction(null)}>{tx("Cancelar")}</button>
          <button type="submit" disabled={changing || (action.mode === "edit" && !editBody.trim() && !actionMessage?.media_url)}
            className="inline-flex items-center justify-center rounded-lg bg-neutral-950 px-3 py-2 text-center font-bold text-white disabled:opacity-50">
            {action.mode === "edit" ? tx("Guardar cambios") : deleteLabel}
          </button>
        </div>
      </form> : null}
    </FloatingDialog>
  </div>
}
