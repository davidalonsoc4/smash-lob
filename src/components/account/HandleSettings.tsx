"use client"

import { useState } from "react"
import { HandleForm } from "@/components/account/HandleForm"
import { AppCard } from "@/components/ui/AppCard"
import { useAccountProfile } from "@/context/AccountProfileProvider"
import { useI18n } from "@/i18n/I18nProvider"
import { handleChangeAvailableAt } from "@/lib/accountHandle"
import { showActionFeedback } from "@/lib/actionFeedback"

// Shows the account's @username and lets it be changed, once every 30 days.
export function HandleSettings() {
  const { tx } = useI18n()
  const { profile, refreshProfile } = useAccountProfile()
  const [editing, setEditing] = useState(false)
  const [now] = useState(() => Date.now())
  if (!profile?.handle) return null
  const next = handleChangeAvailableAt(profile.handleChangedAt)
  const locked = Boolean(next && next.getTime() > now)

  return (
    <AppCard>
      <p className="text-xs font-black uppercase tracking-[0.18em] text-neutral-500">{tx("Tu @usuario")}</p>
      <p className="mt-1 text-xl font-black tracking-tight" data-handle-current>@{profile.handle}</p>
      <p className="mt-1 text-xs font-semibold leading-5 text-neutral-500">
        {locked && next ? `${tx("Podrás cambiarlo de nuevo el")} ${next.toLocaleDateString()}` : tx("Otras personas te encuentran escribiéndolo tal cual. Puedes cambiarlo una vez cada 30 días.")}
      </p>
      {editing && !locked ? (
        <div className="mt-3">
          <HandleForm
            initial={profile.handle}
            currentHandle={profile.handle}
            submitLabel={tx("Cambiar @usuario")}
            onSaved={() => { setEditing(false); showActionFeedback({ message: tx("@usuario actualizado"), tone: "success" }); void refreshProfile() }}
          />
        </div>
      ) : !locked ? (
        <button type="button" onClick={() => setEditing(true)} className="mt-3 flex items-center justify-center rounded-2xl bg-stone-200 px-4 py-2 text-center text-sm font-black text-neutral-900">{tx("Cambiar")}</button>
      ) : null}
    </AppCard>
  )
}
