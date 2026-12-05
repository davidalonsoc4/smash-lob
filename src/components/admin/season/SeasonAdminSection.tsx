import { useEffect, useRef, type ReactNode } from "react"
import { useAdminSearchMatch } from "@/components/admin/AdminSearch"
import { useLeagueAccess } from "@/context/LeagueAccessProvider"
import { useTheme } from "@/context/ThemeProvider"

/** Sections a light creator never sees: date margins, ball custody, registration fees and result confirmations. */
const LIGHT_CREATOR_HIDDEN_SECTIONS = new Set(["margen-jornadas", "bolas-organizacion", "inscripcion", "confirmaciones"])

/** Keep forms mounted so collapsing a section preserves unsaved edits. */
export function SeasonAdminSection({ id, title, summary, children, className = "", ...props }: {
  id: string
  title: string
  /** Current value shown under the title while the section is closed. */
  summary?: string
  children: ReactNode
  className?: string
  "data-tour"?: string
}) {
  const { visualStyle } = useTheme()
  const { isLightCreator } = useLeagueAccess()
  const search = useAdminSearchMatch(id, [title, summary])
  const forceOpen = search.searching && search.matches
  const disclosure = useRef<HTMLDetailsElement>(null)

  useEffect(() => {
    function revealLinkedSection() {
      if (window.location.hash !== `#${id}` || !disclosure.current) return
      disclosure.current.open = true
      disclosure.current.scrollIntoView({ block: "start" })
    }
    revealLinkedSection()
    window.addEventListener("hashchange", revealLinkedSection)
    return () => window.removeEventListener("hashchange", revealLinkedSection)
  }, [id, visualStyle])

  useEffect(() => {
    if (forceOpen && disclosure.current) disclosure.current.open = true
  }, [forceOpen])

  if (isLightCreator && LIGHT_CREATOR_HIDDEN_SECTIONS.has(id)) return null
  // Hidden, not unmounted, so unsaved edits survive while searching.
  const searchProps = { "data-admin-search-item": search.matches ? "" : undefined, style: search.matches ? undefined : { display: "none" } }

  if (visualStyle !== "competition") {
    return <div id={id} {...searchProps} className={className} {...props}>{children}</div>
  }

  return (
    <details ref={disclosure} id={id} {...searchProps} className={`season-admin-section ${className}`} {...props}>
      <summary className="cursor-pointer px-4 py-3 text-sm font-black">{title}{summary ? <span className="mt-0.5 block type-caption font-semibold text-neutral-500">{summary}</span> : null}</summary>
      <div className="season-admin-section-content px-2 pb-2">{children}</div>
    </details>
  )
}
