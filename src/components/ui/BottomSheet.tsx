"use client"

import { type ReactNode, useEffect, useRef, useState } from "react"
import { useI18n } from "@/i18n/I18nProvider"

/**
 * Card that slides up from the bottom for a self-contained action of a screen (manage players, court and payments…):
 * a handle to drag it down, a title with an optional hint, a close button and the whole height for its content.
 */
export function BottomSheet({ title, hint, onClose, children, heightClass = "h-[90dvh]", dataAttribute }: { title: string; hint?: string; onClose: () => void; children: ReactNode; heightClass?: string; dataAttribute?: string }) {
  const { tx } = useI18n()
  const [entered, setEntered] = useState(false)
  const [closing, setClosing] = useState(false)
  const [offset, setOffset] = useState(0)
  const [dragging, setDragging] = useState(false)
  const start = useRef(0)

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setEntered(true))
    return () => window.cancelAnimationFrame(frame)
  }, [])

  // The page behind must not scroll while the sheet is open.
  useEffect(() => {
    const html = document.documentElement.style.overflow
    const body = document.body.style.overflow
    document.documentElement.style.overflow = "hidden"
    document.body.style.overflow = "hidden"
    return () => { document.documentElement.style.overflow = html; document.body.style.overflow = body }
  }, [])

  function requestClose() {
    if (closing) return
    setClosing(true)
    window.setTimeout(onClose, 280)
  }
  function startDrag(event: React.PointerEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest("button")) return
    event.currentTarget.setPointerCapture(event.pointerId)
    start.current = event.clientY
    setDragging(true)
  }
  function moveDrag(event: React.PointerEvent) {
    if (dragging) setOffset(Math.max(0, event.clientY - start.current))
  }
  function endDrag() {
    if (!dragging) return
    setDragging(false)
    if (offset > 110) requestClose()
    else setOffset(0)
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={title} {...(dataAttribute ? { [dataAttribute]: "" } : {})} className={`fixed inset-x-0 top-0 z-[150] flex h-[100dvh] items-end justify-center transition-colors duration-300 ${entered && !closing ? "bg-black/55" : "bg-black/0"}`} onClick={requestClose}>
      <div
        className={`flex ${heightClass} w-full max-w-md flex-col overflow-y-auto overscroll-contain rounded-t-[28px] bg-white px-4 pt-1 shadow-2xl ${dragging ? "" : "transition-transform duration-300 ease-out"}`}
        style={{ transform: closing || !entered ? "translateY(100%)" : `translateY(${offset}px)`, paddingBottom: "max(14px, env(safe-area-inset-bottom))" }}
        onClick={(event) => event.stopPropagation()}
      >
        <div data-sheet-handle className="shrink-0 touch-none" onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag}>
          <div className="flex justify-center py-2"><div aria-hidden="true" className="h-1.5 w-12 rounded-full bg-neutral-300" /></div>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="type-panel-title text-neutral-950">{title}</p>
              {hint ? <p className="mt-0.5 type-caption font-semibold text-neutral-500">{hint}</p> : null}
            </div>
            <button type="button" onClick={requestClose} aria-label={tx("Cerrar")} className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-neutral-100 text-neutral-600 active:scale-95">✕</button>
          </div>
        </div>
        <div className="mt-3 min-h-0 flex-1">{children}</div>
      </div>
    </div>
  )
}
