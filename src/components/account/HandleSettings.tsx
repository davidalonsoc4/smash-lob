"use client"

import { AppCard } from "@/components/ui/AppCard"
import { useAccountProfile } from "@/context/AccountProfileProvider"
import { useI18n } from "@/i18n/I18nProvider"
import { useCopyHandle } from "@/hooks/useCopyHandle"

// Shows the account's @username. It is chosen once and stays; tapping it copies it to share.
export function HandleSettings() {
  const { tx } = useI18n()
  const { profile } = useAccountProfile()
  const copyHandle = useCopyHandle()
  if (!profile?.handle) return null

  return (
    <AppCard>
      <p className="text-xs font-black uppercase tracking-[0.18em] text-neutral-500">{tx("Tu @usuario")}</p>
      <button type="button" onClick={() => void copyHandle(profile.handle!)} className="mt-1 block text-left text-xl font-black tracking-tight" data-handle-current>@{profile.handle}</button>
      <p className="mt-1 text-xs font-semibold leading-5 text-neutral-500">{tx("Otras personas te encuentran escribiéndolo tal cual. Toca tu @usuario para copiarlo. No se puede cambiar.")}</p>
    </AppCard>
  )
}
