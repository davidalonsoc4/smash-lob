"use client"

import Link from "next/link"
import {
  useEffect,
  useLayoutEffect,
  useRef,
  type FormEventHandler,
  type HTMLAttributes,
  type KeyboardEventHandler,
  type MouseEventHandler,
  type ReactNode,
  type RefObject,
} from "react"
import { MatchChatSendIcon } from "@/components/match/MatchChatSendIcon"
import { PlayerAvatar } from "@/components/player/PlayerAvatar"
import { BackButton } from "@/components/ui/BackButton"
import { useI18n } from "@/i18n/I18nProvider"
import { getIntlLocale } from "@/i18n/localeFormatting"
import { getChatDayKey, getChatDayLabel } from "@/lib/chatDayLabel"
import { MATCH_CHAT_TIME_ZONE } from "@/lib/matchChatWindow"
import type { Locale } from "@/i18n/translations"

export type MatchChatParticipant = {
  userId: string | null
  displayName: string
  avatarUrl: string | null
  lastReadAt: string | null
  /** League chats know the linked player, so names and photos can open the profile. */
  playerId?: string | null
  /** Name people can type after "@" to mention this person. */
  handle?: string
  /** League chats mark the people who run the league. */
  role?: "creator" | "admin" | null
}

export type MatchChatTextMessageData = {
  id: string
  sender_user_id: string
  sender_display_name: string
  body: string
  created_at: string
}

export type MatchChatQuotedReply = {
  senderDisplayName: string
  /** Author of the quoted message, so the quote can use that person's chat colour. */
  authorUserId?: string | null
  body: string
  href?: string | null
}

const CHAT_PERSON_COLORS = [
  "text-sky-700",
  "text-violet-700",
  "text-amber-700",
  "text-teal-700",
] as const

/** Same palette index as the sender colour, exposed so quotes can match the quoted author. */
export function getMatchChatParticipantTone(userId: string, participants: MatchChatParticipant[]) {
  const index = participants.findIndex((item) => item.userId === userId)
  return (index < 0 ? 0 : index) % CHAT_PERSON_COLORS.length
}

export function getMatchChatParticipantColorClass(
  userId: string,
  participants: MatchChatParticipant[],
) {
  const index = participants.findIndex((item) => item.userId === userId)
  return CHAT_PERSON_COLORS[(index < 0 ? 0 : index) % CHAT_PERSON_COLORS.length]
}

export function MatchChatMessageReceipt({
  message,
  me,
  participants,
  pending = false,
}: {
  message: MatchChatTextMessageData
  me: string
  participants: MatchChatParticipant[]
  pending?: boolean
}) {
  const { tx } = useI18n()
  const others = participants.filter((item) => item.userId && item.userId !== me)
  const readCount = others.filter(
    (item) =>
      item.lastReadAt &&
      Date.parse(item.lastReadAt) >= Date.parse(message.created_at),
  ).length
  const allRead = !pending && others.length > 0 && readCount === others.length
  const label = pending
    ? tx("Enviando")
    : allRead
      ? tx("Leído por todos")
      : readCount
        ? tx(`Leído por ${readCount}`)
        : tx("Enviado")

  return (
    <span
      className={`app-match-chat-receipt ml-1 inline-flex align-middle type-caption font-black ${
        allRead ? "text-sky-400" : "text-neutral-400"
      }`}
      data-read={allRead ? "true" : "false"}
      data-pending={pending ? "true" : "false"}
      title={label}
      aria-label={label}
    >
      {pending ? "·" : allRead ? "✓✓" : "✓"}
    </span>
  )
}

/** A message opens a new day when it is the first one or the previous one was written on another local day. */
export function isNewChatDay(previousIso: string | undefined, iso: string) {
  return !previousIso || getChatDayKey(previousIso) !== getChatDayKey(iso)
}

/** The date pill ("Hoy", "Ayer", a full date) that every chat shows when the day changes; the first one only needs room below. */
export function ChatDaySeparator({ iso, first }: { iso: string; first: boolean }) {
  const { tx, locale } = useI18n()
  return (
    <div data-chat-day-separator className={`flex justify-center ${first ? "pb-3" : "py-3"}`}>
      <span className="chat-day-pill rounded-full px-3 py-1 type-micro font-bold uppercase tracking-wide">
        {getChatDayLabel(iso, new Date(), getIntlLocale(locale), { today: tx("Hoy"), yesterday: tx("Ayer") })}
      </span>
    </div>
  )
}

/** Room for the time at the end of the last line (the time itself is positioned in the corner). */
export function ChatTimeSpacer({ mine }: { mine: boolean }) {
  return (
    <span aria-hidden="true" data-chat-time-spacer="" className={`inline-block align-bottom ${mine ? "w-[4.25rem]" : "w-[2.75rem]"}`}>
      {"\u00a0"}
    </span>
  )
}

export function MatchChatTextMessage({
  message,
  me,
  participants,
  previousSameSender,
  senderHref,
  quotedReply,
  onQuotedReplyClick,
  bodyContent,
  editedLabel,
  overlayMeta = false,
  ownTimeSpacer = false,
  pending = false,
  rowClassName = "",
  gestureProps,
  senderAvatar,
  senderColor: senderColorOverride,
}: {
  message: MatchChatTextMessageData
  me: string
  participants: MatchChatParticipant[]
  previousSameSender: boolean
  senderHref?: string | null
  quotedReply?: MatchChatQuotedReply | null
  /** Jump to the quoted message when the quote is tapped. */
  onQuotedReplyClick?: () => void
  bodyContent?: ReactNode
  editedLabel?: string
  /** Photo/video without text: the time floats over the picture instead of taking a line. */
  overlayMeta?: boolean
  /** The body already places the time spacer itself (a picture with a caption keeps both in one block). */
  ownTimeSpacer?: boolean
  pending?: boolean
  rowClassName?: string
  gestureProps?: HTMLAttributes<HTMLDivElement>
  /** A sender that is not a person (the league itself): its own picture instead of a profile photo. */
  senderAvatar?: ReactNode
  /** Accent colour for the sender name (the league accent), shown with enough contrast, instead of the person palette. */
  senderColor?: string | null
}) {
  const { locale } = useI18n()
  const mine = (message.sender_user_id === me || pending) && !senderAvatar
  const sender = participants.find((item) => item.userId === message.sender_user_id)
  const senderColor = getMatchChatParticipantColorClass(
    message.sender_user_id,
    participants,
  )

  return (
    <div
      {...gestureProps}
      className={`flex items-start gap-1 ${mine ? "justify-end" : "justify-start"} ${rowClassName}`}
    >
      {!mine ? (
        <span className="flex h-7 w-7 shrink-0 items-start">
          {!previousSameSender ? (
            senderAvatar ? senderAvatar : senderHref ? (
              <Link href={senderHref} aria-label={message.sender_display_name} onClick={(event) => event.stopPropagation()} data-chat-sender-avatar="" className="block rounded-full">
                <PlayerAvatar player={{ displayName: sender?.displayName ?? message.sender_display_name, avatarUrl: sender?.avatarUrl ?? null }} size="sm" />
              </Link>
            ) : (
              <PlayerAvatar
                player={{
                  displayName: sender?.displayName ?? message.sender_display_name,
                  avatarUrl: sender?.avatarUrl ?? null,
                }}
                size="sm"
              />
            )
          ) : null}
        </span>
      ) : null}

      <div
        className={`max-w-[86%] rounded-2xl px-2.5 py-1.5 shadow-sm ${
          mine
            ? `${!previousSameSender ? "rounded-tr-md " : ""}border border-transparent bg-clip-padding bg-neutral-950 text-white`
            : `${!previousSameSender ? "rounded-tl-md " : ""}border border-neutral-200 bg-white text-neutral-950`
        }`}
      >
        {!mine && !previousSameSender ? (
          senderHref ? (
            <Link
              href={senderHref}
              onClick={(event) => event.stopPropagation()}
              data-chat-sender="" className={`block w-fit max-w-full truncate whitespace-nowrap type-caption font-black underline-offset-2 active:underline ${senderColor}`}
            >
              {message.sender_display_name}
            </Link>
          ) : (
            <p data-chat-sender="" style={senderColorOverride ? ({ "--chat-league-accent": senderColorOverride } as React.CSSProperties) : undefined} className={`max-w-full truncate whitespace-nowrap type-caption font-black ${senderColorOverride ? "chat-league-sender" : senderColor}`}>
              {message.sender_display_name}
            </p>
          )
        ) : null}

        {quotedReply ? (
          <div
            {...(onQuotedReplyClick ? { role: "button", tabIndex: 0, onClick: onQuotedReplyClick, onKeyDown: (event: React.KeyboardEvent) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onQuotedReplyClick() } } } : {})}
            data-chat-quote=""
            data-tone={quotedReply.authorUserId ? getMatchChatParticipantTone(quotedReply.authorUserId, participants) : undefined}
            className={`chat-quote mb-1 rounded-lg px-2 py-1 ${onQuotedReplyClick ? "cursor-pointer" : ""}`}
          >
            {quotedReply.href ? (
              <Link
                href={quotedReply.href}
                onClick={(event) => event.stopPropagation()}
                className="chat-quote-name block truncate type-caption font-black underline-offset-2 active:underline"
              >
                {quotedReply.senderDisplayName}
              </Link>
            ) : (
              <p className="chat-quote-name truncate type-caption font-black">
                {quotedReply.senderDisplayName}
              </p>
            )}
            <p className="chat-quote-text truncate type-caption font-semibold">
              {quotedReply.body}
            </p>
          </div>
        ) : null}

        <div className="relative">
          <p
            className={`whitespace-pre-wrap break-words ${
              editedLabel ? "pb-4" : ""
            } text-sm leading-5`}
          >
            {bodyContent ?? message.body}
            {editedLabel || overlayMeta || ownTimeSpacer ? null : <ChatTimeSpacer mine={mine} />}
          </p>
          <span
            className={`app-match-chat-metadata absolute inline-flex whitespace-nowrap leading-none ${
              overlayMeta ? "bottom-1.5 right-1.5 rounded-full bg-black/55 px-1.5 py-1 text-white" : "bottom-0 right-0"
            } ${mine ? "text-neutral-300" : "text-neutral-400"}`}
            data-overlay={overlayMeta ? "true" : undefined}
            data-mine={mine ? "true" : "false"}
          >
            <span className="origin-right scale-90 type-caption">
              {editedLabel ? <span className="mr-1 italic">{editedLabel}</span> : null}
              {new Date(message.created_at).toLocaleTimeString(getIntlLocale(locale), {
                hour: "2-digit",
                minute: "2-digit",
              })}
              {mine ? (
                <MatchChatMessageReceipt
                  message={message}
                  me={me}
                  participants={participants}
                  pending={pending}
                />
              ) : null}
            </span>
          </span>
        </div>
      </div>
    </div>
  )
}

export function MatchChatComposer({
  body,
  composerRef,
  onSubmit,
  onBodyChange,
  onTextareaClick,
  onKeyDown,
  leadingAction,
  disabled = false,
  sending = false,
  hasTopAttachment = false,
  allowEmpty = false,
}: {
  body: string
  composerRef: RefObject<HTMLTextAreaElement | null>
  onSubmit: FormEventHandler<HTMLFormElement>
  onBodyChange: (value: string, element: HTMLTextAreaElement) => void
  onTextareaClick?: MouseEventHandler<HTMLTextAreaElement>
  onKeyDown?: KeyboardEventHandler<HTMLTextAreaElement>
  leadingAction?: ReactNode
  disabled?: boolean
  sending?: boolean
  hasTopAttachment?: boolean
  /** Sending is allowed without text (a photo or video is attached). */
  allowEmpty?: boolean
}) {
  const { tx } = useI18n()
  return (
    <form
      data-tour="chat-composer"
      onSubmit={onSubmit}
      className={`flex shrink-0 items-end gap-2 bg-white px-3 pt-2 shadow-[0_-4px_16px_rgba(0,0,0,0.05)] ${
        hasTopAttachment ? "" : "border-t border-neutral-200"
      }`}
      style={{
        paddingBottom:
          "max(8px, var(--match-chat-bottom-inset, env(safe-area-inset-bottom, 0px)))",
      }}
    >
      {leadingAction}
      <textarea
        ref={composerRef}
        value={body}
        onChange={(event) => onBodyChange(event.target.value, event.currentTarget)}
        onClick={onTextareaClick}
        maxLength={2000}
        rows={1}
        enterKeyHint="send"
        placeholder={tx("Escribe un mensaje…")}
        onKeyDown={
          onKeyDown ??
          ((event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              event.currentTarget.form?.requestSubmit()
            }
          })
        }
        disabled={disabled}
        className="max-h-32 min-h-10 min-w-0 flex-1 resize-none overflow-y-auto [scrollbar-width:none] rounded-xl bg-neutral-100 px-3 py-2 text-base leading-5 outline-none disabled:opacity-60"
      />
      <button
        type="submit"
        disabled={disabled || sending || (!allowEmpty && !body.trim())}
        onPointerDown={(event) => event.preventDefault()}
        aria-label={tx("Enviar mensaje")}
        title={tx("Enviar mensaje")}
        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-neutral-950 text-white transition active:scale-95 disabled:opacity-40 app-match-chat-send"
      >
        <MatchChatSendIcon />
      </button>
    </form>
  )
}

export function MatchChatReadOnlyBar({ children }: { children: ReactNode }) {
  return (
    <div
      data-tour="chat-read-only"
      className="flex min-h-14 shrink-0 items-center justify-center border-t border-neutral-200 bg-white px-3 pt-2 text-center type-caption font-bold text-neutral-500"
      style={{
        paddingBottom:
          "max(8px, var(--match-chat-bottom-inset, env(safe-area-inset-bottom, 0px)))",
      }}
    >
      {children}
    </div>
  )
}

export function MatchChatWriteWindowBanner({
  writeUntil,
}: {
  writeUntil: string | null
}) {
  const { tx, locale } = useI18n()
  const closeDay = formatMatchChatWriteUntil(writeUntil, locale)
  const lastWritableDay = formatMatchChatLastWritableDay(writeUntil, locale)
  return (
    <div className="shrink-0 border-b border-amber-100 bg-amber-50 px-3 py-1.5 text-center type-caption font-bold text-amber-800">
      {closeDay && lastWritableDay ? (
        <>
          {tx("Partido finalizado · Puedes seguir escribiendo durante todo el día")} {lastWritableDay}.{" "}
          {tx("El chat finalizará el")} {closeDay}.
        </>
      ) : (
        tx("Partido finalizado")
      )}
    </div>
  )
}


export function MatchChatFrame({
  viewportRef,
  backHref,
  title,
  titleHref,
  children,
}: {
  viewportRef: RefObject<HTMLDivElement | null>
  backHref: string
  title: string
  titleHref?: string | null
  children: ReactNode
}) {
  const { tx } = useI18n()
  return (
    <div
      ref={viewportRef}
      className="fixed inset-x-0 top-0 z-[60] mx-auto flex w-full max-w-md min-h-0 flex-col overflow-hidden bg-stone-50"
      style={{ height: "100dvh" }}
    >
      <header data-compact-chat-header className="app-page-header app-match-chat-header shrink-0 border-b border-neutral-200 bg-stone-50 px-3 pb-2">
        <div className="flex min-h-10 items-center gap-2 pr-11">
          <BackButton fallbackHref={backHref} label={tx("Volver")} iconOnly />
          {titleHref ? (
            <Link
              href={titleHref}
              aria-label={tx("Abrir detalle del partido")}
              className="min-w-0 flex-1 px-1 text-left transition active:scale-[0.98]"
            >
              <h1 className="type-page-title truncate font-black tracking-tight">{title}</h1>
            </Link>
          ) : (
            <div className="min-w-0 flex-1 px-1 text-left">
              <h1 className="type-page-title truncate font-black tracking-tight">{title}</h1>
            </div>
          )}
        </div>
      </header>
      {children}
    </div>
  )
}

export function MatchChatScreen({
  viewportRef,
  backHref,
  title,
  titleHref,
  messagesRef,
  loading,
  error,
  hasMessages,
  emptyState,
  topContent,
  messages,
  footer,
}: {
  viewportRef: RefObject<HTMLDivElement | null>
  backHref: string
  title: string
  titleHref?: string | null
  messagesRef: RefObject<HTMLDivElement | null>
  loading: boolean
  error?: string | null
  hasMessages: boolean
  emptyState: ReactNode
  topContent?: ReactNode
  messages: ReactNode
  footer: ReactNode
}) {
  const { tx } = useI18n()

  return (
    <MatchChatFrame
      viewportRef={viewportRef}
      backHref={backHref}
      title={title}
      titleHref={titleHref}
    >
      <div
        data-tour="chat-messages"
        className="flex min-h-0 flex-1 flex-col overflow-hidden bg-neutral-100"
      >
        {topContent}
        <div
          ref={messagesRef}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-2"
        >
          {loading ? (
            <p className="py-8 text-center text-xs font-bold text-neutral-400">{tx("Cargando chat...")}</p>
          ) : error && !hasMessages ? (
            <p className="rounded-xl bg-red-50 px-3 py-2 text-center text-xs font-bold text-red-700">
              {tx(error)}
            </p>
          ) : !hasMessages ? (
            emptyState
          ) : (
            messages
          )}
        </div>

        {error && hasMessages ? (
          <div className="shrink-0 border-t border-red-100 bg-red-50 px-3 py-1.5 text-center type-caption font-bold text-red-700">
            {tx(error)}
          </div>
        ) : null}

        {footer}
      </div>
    </MatchChatFrame>
  )
}

export function resizeMatchChatComposer(element: HTMLTextAreaElement) {
  element.style.height = "auto"
  element.style.height = `${Math.min(element.scrollHeight, 128)}px`
}

function formatMatchChatDay(value: Date, locale: Locale) {
  return new Intl.DateTimeFormat(getIntlLocale(locale), {
    timeZone: MATCH_CHAT_TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(value)
}

export function formatMatchChatWriteUntil(value: string | null, locale: Locale = "es") {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return formatMatchChatDay(date, locale)
}

export function formatMatchChatLastWritableDay(value: string | null, locale: Locale = "es") {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return formatMatchChatDay(new Date(date.getTime() - 1), locale)
}

export function useMatchChatAutoScroll({
  messagesRef,
  messageCount,
  mode = "always",
}: {
  messagesRef: RefObject<HTMLDivElement | null>
  messageCount: number
  mode?: "always" | "stick"
}) {
  const initialScrollDoneRef = useRef(false)

  useLayoutEffect(() => {
    const container = messagesRef.current
    if (!container) return

    const shouldScroll =
      mode === "always" ||
      !initialScrollDoneRef.current ||
      container.scrollHeight - container.scrollTop - container.clientHeight < 120

    if (shouldScroll) {
      container.scrollTop = container.scrollHeight
      initialScrollDoneRef.current = true
    }
  }, [messageCount, messagesRef, mode])
}

export function useMatchChatViewport({
  viewportRef,
  composerRef,
  messagesRef,
}: {
  viewportRef: RefObject<HTMLDivElement | null>
  composerRef: RefObject<HTMLTextAreaElement | null>
  messagesRef: RefObject<HTMLDivElement | null>
}) {
  useEffect(() => {
    const root = viewportRef.current
    if (!root) return

    const visualViewport = window.visualViewport
    const html = document.documentElement
    const pageBody = document.body
    const previous = {
      htmlOverflow: html.style.overflow,
      bodyOverflow: pageBody.style.overflow,
      bodyOverscroll: pageBody.style.overscrollBehavior,
      bodyPosition: pageBody.style.position,
      bodyInset: pageBody.style.inset,
      bodyWidth: pageBody.style.width,
      matchChatActive: html.dataset.matchChatActive,
      scrollY: window.scrollY,
    }
    let restingViewportHeight = visualViewport?.height ?? window.innerHeight
    let lastHeight = -1
    let lastTop = -1
    let lastInset = ""
    let frame = 0

    html.dataset.matchChatActive = "true"
    html.style.overflow = "hidden"
    pageBody.style.overflow = "hidden"
    pageBody.style.overscrollBehavior = "none"
    // The page itself must never move: iOS pans it to reveal the focused field, which is what made the chat jump.
    pageBody.style.position = "fixed"
    pageBody.style.inset = "0"
    pageBody.style.width = "100%"

    // One measurement per frame, applied only when something changed, so the bar and the messages never fight each other.
    const applyViewport = (keepLatestVisible: boolean, forceComposerFocused: boolean) => {
      if (window.scrollY !== 0 || window.scrollX !== 0) window.scrollTo(0, 0)
      const visibleHeight = Math.round(visualViewport?.height ?? window.innerHeight)
      const visibleTop = Math.round(visualViewport?.offsetTop ?? 0)
      const composerFocused = forceComposerFocused || document.activeElement === composerRef.current

      if (!composerFocused) restingViewportHeight = visibleHeight
      const keyboardLikelyOpen = composerFocused && restingViewportHeight - visibleHeight > 120
      const inset = keyboardLikelyOpen ? "0px" : "env(safe-area-inset-bottom, 0px)"

      if (inset !== lastInset) {
        root.style.setProperty("--match-chat-bottom-inset", inset)
        lastInset = inset
      }
      if (visibleHeight === lastHeight && visibleTop === lastTop) return

      const panel = messagesRef.current
      const distanceFromBottom = panel ? panel.scrollHeight - panel.scrollTop - panel.clientHeight : 0
      const stickToLatest = keepLatestVisible && distanceFromBottom < 120
      lastHeight = visibleHeight
      lastTop = visibleTop
      root.style.height = `${visibleHeight}px`
      root.style.top = `${visibleTop}px`
      // Same messages in view after the resize: keep the distance to the bottom (or stay glued to the latest one).
      if (panel) panel.scrollTop = panel.scrollHeight - panel.clientHeight - (stickToLatest ? 0 : distanceFromBottom)
    }

    let pendingLatest = false
    let pendingFocused = false
    const schedule = (keepLatestVisible = false, forceComposerFocused = false) => {
      pendingLatest ||= keepLatestVisible
      pendingFocused ||= forceComposerFocused
      if (frame) return
      frame = window.requestAnimationFrame(() => {
        frame = 0
        const latest = pendingLatest
        const focused = pendingFocused
        pendingLatest = false
        pendingFocused = false
        applyViewport(latest, focused)
      })
    }

    const handleViewportResize = () => schedule(true)
    const handleViewportScroll = () => schedule(false)
    const focusTimers: number[] = []
    const clearFocusTimers = () => focusTimers.splice(0).forEach(timer => window.clearTimeout(timer))

    const handleComposerFocus = (event: FocusEvent) => {
      if (event.target !== composerRef.current) return
      clearFocusTimers()
      restingViewportHeight = Math.max(restingViewportHeight, window.innerHeight, visualViewport?.height ?? 0)
      schedule(true, true)
      // The keyboard animates for a while: re-check until it settles (nothing is applied when nothing changed).
      for (const delay of [80, 180, 320, 500]) {
        focusTimers.push(window.setTimeout(() => schedule(true, true), delay))
      }
    }

    applyViewport(false, false)
    visualViewport?.addEventListener("resize", handleViewportResize)
    visualViewport?.addEventListener("scroll", handleViewportScroll)
    window.addEventListener("resize", handleViewportResize)
    window.addEventListener("scroll", handleViewportScroll)
    root.addEventListener("focusin", handleComposerFocus)
    root.addEventListener("focusout", clearFocusTimers)

    return () => {
      visualViewport?.removeEventListener("resize", handleViewportResize)
      visualViewport?.removeEventListener("scroll", handleViewportScroll)
      window.removeEventListener("resize", handleViewportResize)
      window.removeEventListener("scroll", handleViewportScroll)
      root.removeEventListener("focusin", handleComposerFocus)
      root.removeEventListener("focusout", clearFocusTimers)
      clearFocusTimers()
      if (frame) window.cancelAnimationFrame(frame)
      html.style.overflow = previous.htmlOverflow
      pageBody.style.overflow = previous.bodyOverflow
      pageBody.style.overscrollBehavior = previous.bodyOverscroll
      pageBody.style.position = previous.bodyPosition
      pageBody.style.inset = previous.bodyInset
      pageBody.style.width = previous.bodyWidth
      window.scrollTo(0, previous.scrollY)
      if (previous.matchChatActive === undefined) delete html.dataset.matchChatActive
      else html.dataset.matchChatActive = previous.matchChatActive
    }
  }, [composerRef, messagesRef, viewportRef])
}
