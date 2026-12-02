"use client"

import { FormEvent, useEffect, useState } from "react"
import { useI18n } from "@/i18n/I18nProvider"
import { handleProblem, normalizeHandle } from "@/lib/accountHandle"

type Check = "idle" | "checking" | "available" | "taken" | "invalid" | "reserved"

// Chooses or changes the @username, telling at once whether the typed one is free.
export function HandleForm({ initial, currentHandle, submitLabel, onSaved }: {
  initial: string
  currentHandle: string | null
  submitLabel: string
  onSaved: (handle: string, handleChangedAt: string | null) => void
}) {
  const { tx } = useI18n()
  const [value, setValue] = useState(initial)
  const [remote, setRemote] = useState<{ handle: string; result: Check } | null>(null)
  const [taken, setTaken] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const handle = normalizeHandle(value)
  const problem = handle ? handleProblem(handle) : null
  const needsRemote = Boolean(handle) && !problem && handle !== currentHandle

  useEffect(() => {
    if (!needsRemote) return
    let active = true
    const timer = window.setTimeout(() => {
      void fetch(`/api/account/handle?handle=${encodeURIComponent(handle)}`, { cache: "no-store" })
        .then((response) => (response.ok ? response.json() : null))
        .then((result: { available?: boolean; reason?: string } | null) => {
          if (!active) return
          setRemote({ handle, result: !result ? "idle" : result.available ? "available" : result.reason === "taken" ? "taken" : result.reason === "reserved_handle" ? "reserved" : "invalid" })
        })
        .catch(() => { if (active) setRemote({ handle, result: "idle" }) })
    }, 400)
    return () => { active = false; window.clearTimeout(timer) }
  }, [handle, needsRemote])

  const check: Check = !handle ? "idle"
    : problem ? (problem === "reserved_handle" ? "reserved" : "invalid")
    : handle === currentHandle ? "available"
    : taken === handle ? "taken"
    : remote?.handle === handle ? remote.result : "checking"

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (saving || check !== "available") return
    setSaving(true)
    setMessage(null)
    try {
      const response = await fetch("/api/account/handle", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ handle }), cache: "no-store" })
      const result = await response.json().catch(() => null) as { handle?: string; handleChangedAt?: string | null; error?: string } | null
      if (response.ok && result?.handle) { onSaved(result.handle, result.handleChangedAt ?? null); return }
      if (result?.error === "taken") setTaken(handle)
      else setMessage(result?.error === "handle_change_too_soon" ? tx("Todavía no puedes cambiarlo de nuevo.") : tx("No se ha podido guardar. Inténtalo de nuevo."))
    } catch {
      setMessage(tx("No se ha podido guardar. Inténtalo de nuevo."))
    } finally {
      setSaving(false)
    }
  }

  const status = !handle ? null : {
    idle: null,
    checking: { text: tx("Comprobando..."), tone: "text-neutral-500" },
    available: { text: tx("Disponible"), tone: "text-emerald-700" },
    taken: { text: tx("Ya está en uso"), tone: "text-red-700" },
    reserved: { text: tx("Ese nombre está reservado"), tone: "text-red-700" },
    invalid: { text: tx("De 3 a 20 caracteres: letras, números y guion bajo entre medias."), tone: "text-red-700" },
  }[check]

  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-3">
      <label className="block">
        <span className="sr-only">{tx("@usuario")}</span>
        <div className="flex items-center rounded-2xl border border-stone-300 bg-white px-3 dark:border-neutral-700 dark:bg-neutral-900">
          <span className="text-base font-black text-neutral-400" aria-hidden="true">@</span>
          <input
            value={value}
            onChange={(event) => { setValue(event.target.value); setMessage(null) }}
            autoCapitalize="none"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            maxLength={21}
            inputMode="text"
            data-handle-input
            className="min-w-0 flex-1 bg-transparent px-1 py-3 text-base font-black text-neutral-950 outline-none dark:text-white"
          />
        </div>
      </label>
      <p className={`min-h-5 text-xs font-bold ${status?.tone ?? "text-neutral-500"}`} role="status">{status?.text ?? tx("De 3 a 20 caracteres: letras, números y guion bajo entre medias.")}</p>
      {message ? <p className="text-xs font-bold text-red-700" role="alert">{message}</p> : null}
      <button
        type="submit"
        disabled={saving || check !== "available" || handle === currentHandle}
        className="flex w-full items-center justify-center rounded-2xl bg-neutral-950 px-3 py-3 text-center text-sm font-black text-white disabled:opacity-50"
      >
        {saving ? tx("Guardando...") : submitLabel}
      </button>
    </form>
  )
}
