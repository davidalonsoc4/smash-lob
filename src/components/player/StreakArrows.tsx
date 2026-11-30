import { useI18n } from "@/i18n/I18nProvider"
import { STREAK_MIN_MATCHES } from "@/lib/rating"

// Two chevrons stacked next to the Elo: up and green on a winning streak, down and red on a losing one.
export function StreakArrows({ streak = 0, className = "h-3.5 w-3.5" }: { streak?: number; className?: string }) {
  const { tx } = useI18n()
  if (!(Math.abs(streak) >= STREAK_MIN_MATCHES)) return null
  const winning = streak > 0
  const label = winning ? tx("Racha de victorias") : tx("Racha de derrotas")
  return (
    <svg role="img" aria-label={label} data-streak={winning ? "win" : "loss"} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 self-center ${winning ? "text-emerald-600" : "text-red-600"} ${className}`}>
      <title>{label}</title>
      <path d={winning ? "M6 12l6-6 6 6M6 19l6-6 6 6" : "M6 5l6 6 6-6M6 12l6 6 6-6"} />
    </svg>
  )
}
