import { useRouter } from "next/navigation"
import { useRef, useState, type PointerEvent } from "react"
import { useI18n } from "@/i18n/I18nProvider"
import { useRapidLive } from "@/hooks/useRapidLive"
import { switchRapidAlerts } from "@/lib/rapidAnnouncements"
import { unfollowRapidTournament, type FollowedTournament } from "@/lib/rapidLiveSession"
import { tournamentAccentStyle } from "@/lib/tournamentStyles"
import { formatRemaining, getTournamentPhaseLabel, type TournamentPhase } from "./TournamentClockPanel"
import styles from "./Tournament.module.css"

type Point = { x: number; y: number }
// Where it was last dragged to, kept while the app stays open.
let remembered: Point | null = null

/** The followed tournament's clock on every other screen: tap to return, drag to move. */
export function RapidFloatingClock({ tournament, phase }: { tournament: FollowedTournament; phase: TournamentPhase }) {
  const { tx, locale } = useI18n()
  const router = useRouter()
  const { sound } = useRapidLive()
  const [position, setPosition] = useState(remembered)
  const box = useRef<HTMLDivElement>(null)
  const drag = useRef<{ startX: number; startY: number; x: number; y: number; moved: boolean } | null>(null)
  const dragged = useRef(false)
  const grab = (event: PointerEvent<HTMLButtonElement>) => {
    const rect = box.current?.getBoundingClientRect()
    if (!rect || event.button !== 0) return
    dragged.current = false
    drag.current = { startX: event.clientX, startY: event.clientY, x: rect.left, y: rect.top, moved: false }
    event.currentTarget.setPointerCapture?.(event.pointerId)
  }
  const move = (event: PointerEvent<HTMLButtonElement>) => {
    const from = drag.current, rect = box.current?.getBoundingClientRect()
    if (!from || !rect) return
    const dx = event.clientX - from.startX, dy = event.clientY - from.startY
    // A small tremble of the finger is still a tap.
    if (!from.moved && Math.hypot(dx, dy) < 8) return
    from.moved = true; dragged.current = true
    const clamp = (value: number, size: number, limit: number) => Math.min(Math.max(4, value), Math.max(4, limit - size - 4))
    remembered = { x: clamp(from.x + dx, rect.width, window.innerWidth), y: clamp(from.y + dy, rect.height, window.innerHeight) }
    setPosition(remembered)
  }
  const release = () => { drag.current = null }
  const remaining = formatRemaining(phase.remaining)
  return <div ref={box} role="region" aria-label={tx("Reloj del torneo")} data-floating-clock={phase.phase} className={`${styles.theme} ${styles.floatingClock}`} style={{ ...tournamentAccentStyle(tournament.accentColor), ...(position ? { left: position.x, top: position.y, bottom: "auto" } : {}) }}>
    <button type="button" className={styles.floatingMain} onPointerDown={grab} onPointerMove={move} onPointerUp={release} onPointerCancel={release} onClick={() => { if (!dragged.current) router.push(`/tournaments/${tournament.id}`) }}>
      <span className="sr-only">{tx("Volver al torneo")} {tournament.name}: </span>
      <span className={styles.floatingLabel}>{getTournamentPhaseLabel(phase, tx)}</span>
      <span className={styles.floatingDigits}>{remaining}</span>
    </button>
    {tournament.organiser ? <button type="button" className={styles.floatingAction} aria-label={tx(sound ? "Silenciar avisos" : "Activar avisos")} onClick={() => void switchRapidAlerts(locale)}>
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 5 6.5 9H3v6h3.5L11 19Z" />{sound ? <path d="M15 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" /> : <path d="m15.500 9.500 5 5m0-5-5 5" />}</svg>
    </button> : null}
    <button type="button" className={styles.floatingAction} aria-label={tx("Cerrar reloj")} onClick={() => unfollowRapidTournament(tournament.id)}>
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="m6 6 12 12M18 6 6 18" /></svg>
    </button>
  </div>
}
