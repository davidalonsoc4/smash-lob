import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"

// No "use client" here: these panels are only imported by ConsoleApp, which is the client boundary.

export async function consoleGet<T>(query: string): Promise<T> {
  const response = await fetch(`/api/console?${query}`, { cache: "no-store" })
  if (!response.ok) throw new Error(((await response.json().catch(() => null)) as { error?: string } | null)?.error ?? "error")
  return response.json() as Promise<T>
}

export async function consolePost(body: Record<string, unknown>) {
  const response = await fetch("/api/console", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
  if (!response.ok) throw new Error(((await response.json().catch(() => null)) as { error?: string } | null)?.error ?? "error")
}

/** Loads a section and offers a reload; shows the failure instead of an empty screen. */
export function useConsoleData<T>(query: string | null) {
  const [tick, setTick] = useState(0)
  const [result, setResult] = useState<{ key: string; data: T | null; error: string | null } | null>(null)
  const key = `${query}#${tick}`
  useEffect(() => {
    if (!query) return
    let cancelled = false
    consoleGet<T>(query)
      .then((data) => { if (!cancelled) setResult({ key, data, error: null }) })
      .catch((error: unknown) => { if (!cancelled) setResult({ key, data: null, error: error instanceof Error ? error.message : "error" }) })
    return () => { cancelled = true }
  }, [query, key])
  const reload = useCallback(async () => { setTick((current) => current + 1) }, [])
  return { data: result?.data ?? null, error: result?.key === key ? result.error : null, loading: Boolean(query) && result?.key !== key, reload }
}

export const card = "rounded-xl border border-neutral-800 bg-neutral-900 p-4"
export const inputClass = "w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-neutral-100 outline-none focus:border-neutral-400"
export const buttonClass = "rounded-lg border border-neutral-700 px-3 py-1.5 text-xs font-bold text-neutral-100 hover:bg-neutral-800 disabled:opacity-40"
export const splitClass = (open: boolean) => `grid h-full min-h-0 min-w-0 grid-cols-[minmax(0,1fr)] gap-4 ${open ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)]" : ""}`
export const listBox = "min-h-0 max-h-[40vh] flex-1 divide-y divide-neutral-800 overflow-y-auto rounded-xl border border-neutral-800 lg:max-h-none"
export const detailBox = "console-slide min-h-0 min-w-0 overflow-x-hidden overflow-y-auto break-words rounded-xl border border-neutral-800 p-4"

/** Side panel that only exists while something is selected; it slides in from the right. */
export function DetailPane({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  return (
    <div className={`${detailBox} max-lg:fixed max-lg:inset-x-0 max-lg:top-0 max-lg:bottom-[calc(4rem+env(safe-area-inset-bottom))] max-lg:z-40 max-lg:rounded-none max-lg:border-0 max-lg:bg-neutral-950 max-lg:pt-[max(1rem,env(safe-area-inset-top))]`}>
      <div className="mb-2 flex justify-end"><button className={buttonClass} onClick={onClose} aria-label="Cerrar panel">✕ Cerrar</button></div>
      {children}
    </div>
  )
}

/** Selection whose opening adds a history entry, so the phone's back button closes the detail first. */
export function useDetailSelection<T>(initial: T | null = null) {
  const [selected, setSelected] = useState<T | null>(initial)
  const open = useCallback((value: T) => {
    const state = (window.history.state ?? {}) as Record<string, unknown>
    if (state.detail) window.history.replaceState({ ...state, detail: true }, "")
    else window.history.pushState({ ...state, detail: true }, "")
    setSelected(value)
  }, [])
  const close = useCallback(() => {
    if ((window.history.state as { detail?: boolean } | null)?.detail) window.history.back()
    else setSelected(null)
  }, [])
  useEffect(() => {
    const onPop = (event: PopStateEvent) => { if (!(event.state as { detail?: boolean } | null)?.detail) setSelected(null) }
    window.addEventListener("popstate", onPop)
    return () => window.removeEventListener("popstate", onPop)
  }, [])
  return { selected, open, close }
}

/** Filters live in a floating menu so they take no room in the page. */
export function FilterMenu({ active, onClear, children }: { active: number; onClear: () => void; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (event: PointerEvent) => { if (box.current && !box.current.contains(event.target as Node)) setOpen(false) }
    const esc = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false) }
    document.addEventListener("pointerdown", away)
    document.addEventListener("keydown", esc)
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc) }
  }, [open])
  return (
    <div ref={box} className="relative">
      <button type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)} className={`${buttonClass} ${active ? "border-amber-400 text-amber-300" : ""}`}>⚲ Filtros{active ? ` (${active})` : ""} ▾</button>
      {open ? (
        <div className="absolute left-0 top-full z-30 mt-2 w-[min(92vw,28rem)] space-y-3 rounded-xl border border-neutral-700 bg-neutral-950 p-3 shadow-2xl">
          <div className="grid grid-cols-2 gap-2">{children}</div>
          <div className="flex justify-between gap-2">
            <button type="button" className={buttonClass} onClick={onClear}>Quitar filtros</button>
            <button type="button" className={buttonClass} onClick={() => setOpen(false)}>Listo</button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
export const dangerClass = "rounded-lg border border-red-900 px-3 py-1.5 text-xs font-bold text-red-300 hover:bg-red-950 disabled:opacity-40"

export function Status({ loading, error }: { loading: boolean; error: string | null }) {
  if (loading) return <p className="py-6 text-sm text-neutral-400">Cargando…</p>
  if (error) return <p className="py-6 text-sm text-red-400">Error: {error}</p>
  return null
}

export function Pill({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "good" | "warn" | "bad" }) {
  const tones = { neutral: "bg-neutral-800 text-neutral-200", good: "bg-emerald-950 text-emerald-300", warn: "bg-amber-950 text-amber-300", bad: "bg-red-950 text-red-300" }
  return <span className={`inline-block rounded-full px-2 py-0.5 type-caption font-bold ${tones[tone]}`}>{children}</span>
}

