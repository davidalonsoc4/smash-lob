"use client"

import { useEffect, useState } from "react"
import { AppCard } from "@/components/ui/AppCard"
import { BackButton } from "@/components/ui/BackButton"
import { useI18n } from "@/i18n/I18nProvider"
import { DEFAULT_PRIVACY, type AccountPrivacy, type FindLevel, type FriendRequestLevel, type ShareLevel } from "@/lib/accountPrivacy"
import { showActionFeedback } from "@/lib/actionFeedback"

type Option<T extends string> = { value: T; label: string }

function Choice<T extends string>({ label, hint, value, options, onChange, disabled }: { label: string; hint?: string; value: T; options: Option<T>[]; onChange: (value: T) => void; disabled: boolean }) {
  return (
    <div className="space-y-1.5 py-3 first:pt-0 last:pb-0">
      <p className="text-sm font-black">{label}</p>
      {hint ? <p className="text-xs font-semibold leading-5 text-neutral-500">{hint}</p> : null}
      <div role="radiogroup" aria-label={label} className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
        {options.map((option) => (
          <button key={option.value} type="button" role="radio" aria-checked={value === option.value} disabled={disabled} onClick={() => onChange(option.value)} className={`flex items-center justify-center rounded-2xl px-2 py-2 text-center text-xs font-black disabled:opacity-60 ${value === option.value ? "bg-neutral-950 text-white" : "bg-stone-200 text-neutral-900"}`}>{option.label}</button>
        ))}
      </div>
    </div>
  )
}

// Who finds you, who can ask you for friendship, and what people who share nothing with you can see. Whoever shares a
// league or a friendly with you keeps the access the app already gives them.
export function PrivacySettings() {
  const { tx } = useI18n()
  const [privacy, setPrivacy] = useState<AccountPrivacy | null | undefined>(undefined)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    void fetch("/api/account/privacy", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((result: { privacy?: AccountPrivacy } | null) => { if (active) setPrivacy(result?.privacy ?? null) })
      .catch(() => { if (active) setPrivacy(null) })
    return () => { active = false }
  }, [])

  async function update(change: Partial<AccountPrivacy>) {
    if (!privacy || saving) return
    const next = { ...privacy, ...change }
    setSaving(true)
    try {
      const response = await fetch("/api/account/privacy", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(next), cache: "no-store" })
      if (!response.ok) throw new Error("save_failed")
      setPrivacy(next)
    } catch {
      showActionFeedback({ message: tx("No se ha podido guardar. Inténtalo de nuevo."), tone: "error" })
    } finally {
      setSaving(false)
    }
  }

  const share: Option<ShareLevel>[] = [
    { value: "private", label: tx("Solo yo") },
    { value: "friends", label: tx("Mis amigos") },
    { value: "public", label: tx("Todos") },
  ]
  const find: Option<FindLevel>[] = [{ value: "everyone", label: tx("Me encuentran") }, { value: "hidden", label: tx("Oculto") }]
  const requests: Option<FriendRequestLevel>[] = [{ value: "everyone", label: tx("Cualquiera") }, { value: "nobody", label: tx("Nadie") }]
  const current = privacy ?? DEFAULT_PRIVACY
  const disabled = !privacy || saving

  return (
    <div className="compact-page space-y-3">
      <header className="app-page-header">
        <BackButton fallbackHref="/settings" label={tx("Volver")} preferHistory />
        <h1 className="type-page-title font-black tracking-tight">{tx("Privacidad")}</h1>
        <p className="mt-0.5 text-sm font-medium text-neutral-500">{tx("Quien comparte una liga o un amistoso contigo siempre te ve como hasta ahora. Esto decide lo que ve el resto.")}</p>
      </header>
      {privacy === null ? <AppCard><p className="text-sm font-bold text-red-700">{tx("No se ha podido cargar tu privacidad.")}</p></AppCard> : null}
      <AppCard className="divide-y divide-neutral-100">
        <Choice label={tx("Que te encuentren por @usuario")} hint={tx("Oculto: nadie te encuentra escribiendo tu @usuario, salvo tus amigos.")} value={current.find} options={find} disabled={disabled} onChange={(value) => void update({ find: value })} />
        <Choice label={tx("Quién puede enviarte solicitud de amistad")} value={current.friendRequests} options={requests} disabled={disabled} onChange={(value) => void update({ friendRequests: value })} />
      </AppCard>
      <AppCard className="divide-y divide-neutral-100">
        <p className="pb-2 text-xs font-black uppercase tracking-[0.18em] text-neutral-500">{tx("Qué pueden ver de ti")}</p>
        <Choice label={tx("Nivel y estadísticas")} value={current.stats} options={share} disabled={disabled} onChange={(value) => void update({ stats: value })} />
        <Choice label={tx("Partidos amistosos")} value={current.friendlies} options={share} disabled={disabled} onChange={(value) => void update({ friendlies: value })} />
        <Choice label={tx("Partidos de liga")} value={current.leagueMatches} options={share} disabled={disabled} onChange={(value) => void update({ leagueMatches: value })} />
      </AppCard>
    </div>
  )
}
