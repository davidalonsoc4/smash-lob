"use client"

import { createContext, useContext, useMemo, useState, type ReactNode } from "react"
import { useI18n } from "@/i18n/I18nProvider"
import { ADMIN_SEARCH_KEYWORDS } from "@/lib/adminSearchKeywords"

const AdminSearchContext = createContext<{ query: string; setQuery: (value: string) => void }>({
  query: "",
  setQuery: () => {},
})

function normalize(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
}

export function AdminSearchProvider({ children }: { children: ReactNode }) {
  const [query, setQuery] = useState("")
  const value = useMemo(() => ({ query, setQuery }), [query])
  return <AdminSearchContext.Provider value={value}>{children}</AdminSearchContext.Provider>
}

/** True while the visitor has typed something in the admin search box. */
export function useAdminSearching() {
  return useContext(AdminSearchContext).query.trim().length > 0
}

/** Every typed word must appear (ignoring accents and case) in the item's visible text or keywords. */
export function useAdminSearchMatch(keywordKey: string, texts: Array<string | undefined>) {
  const searching = useAdminSearching()
  const { query } = useContext(AdminSearchContext)
  if (!searching) return { searching: false, matches: true }
  const haystack = normalize([...texts, ADMIN_SEARCH_KEYWORDS[keywordKey] ?? ""].join(" "))
  const matches = normalize(query).split(/\s+/).filter(Boolean).every((word) => haystack.includes(word))
  return { searching: true, matches }
}

/** Hides what is not part of the results while searching (summaries, navigation, headings). */
export function AdminSearchHide({ children }: { children: ReactNode }) {
  return useAdminSearching() ? null : <>{children}</>
}

/** A searchable block of the admin panel with custom content. */
export function AdminSearchItem({ id, keywordKey, texts, children, className }: { id?: string; keywordKey: string; texts: string[]; children: ReactNode; className?: string }) {
  const { matches } = useAdminSearchMatch(keywordKey, texts)
  if (!matches) return null
  return <div id={id} data-admin-search-item className={className}>{children}</div>
}

export function AdminSearchBox() {
  const { tx } = useI18n()
  const { query, setQuery } = useContext(AdminSearchContext)
  return (
    <div role="search" className="space-y-2">
      <label className="flex items-center gap-2 rounded-2xl border border-neutral-200 bg-white px-3 py-2.5 shadow-sm">
        <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 shrink-0 text-neutral-500" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={tx("Buscar en esta pantalla")}
          aria-label={tx("Buscar en esta pantalla")}
          className="min-w-0 flex-1 bg-transparent text-sm font-semibold text-neutral-900 outline-none"
        />
        {query ? (
          <button type="button" onClick={() => setQuery("")} aria-label={tx("Borrar búsqueda")} className="text-xs font-black text-neutral-500">
            {tx("Borrar")}
          </button>
        ) : null}
      </label>
      {/* Shown by CSS only when no result is left on the page. */}
      {query.trim() ? <p className="hidden px-1 text-xs font-semibold text-neutral-500 [.compact-page:not(:has([data-admin-search-item]))_&]:block">{tx("Sin resultados")}</p> : null}
    </div>
  )
}
