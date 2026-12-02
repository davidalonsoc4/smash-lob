import { useI18n } from "@/i18n/I18nProvider"

export function FavoriteStar({ filled, className = "h-4 w-4" }: { filled: boolean; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth={2} strokeLinejoin="round" className={`shrink-0 ${className}`}>
      <path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.9L12 3.5Z" />
    </svg>
  )
}

// Marks next to a name in the player lists: a friend (person with a tick) and, when marked, a favourite (star).
export function FriendBadges({ isFriend, isFavorite }: { isFriend?: boolean; isFavorite?: boolean }) {
  const { tx } = useI18n()
  if (!isFriend) return null
  return (
    <span className="inline-flex shrink-0 items-center gap-0.5 align-middle">
      <svg role="img" aria-label={tx("Amigo")} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5 text-emerald-600">
        <circle cx="9" cy="8" r="3.2" /><path d="M3 20c.7-3.6 3-5.4 6-5.4s5.3 1.8 6 5.4" /><path d="m15.5 11.5 2 2 3.5-4" />
      </svg>
      {isFavorite ? <span role="img" aria-label={tx("Favorito")}><FavoriteStar filled className="h-3.5 w-3.5 text-amber-500" /></span> : null}
    </span>
  )
}
