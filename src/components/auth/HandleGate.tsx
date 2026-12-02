"use client"

import type { ReactNode } from "react"
import { HandleForm } from "@/components/account/HandleForm"
import { AppCard } from "@/components/ui/AppCard"
import { useAccountProfile } from "@/context/AccountProfileProvider"
import { useI18n } from "@/i18n/I18nProvider"
import { suggestHandle } from "@/lib/accountHandle"

// Every account needs a public @username. People who signed up before it existed are asked once, on their next visit.
export function HandleGate({ children }: { children: ReactNode }) {
  const { tx } = useI18n()
  const { profile, refreshProfile } = useAccountProfile()
  // Strictly null: the server always sends a string or null; a profile without the field comes from before it existed.
  if (!profile || profile.handle !== null) return children
  return (
    <div className="min-h-screen bg-stone-200 px-4 py-8 text-neutral-950">
      <div className="mx-auto max-w-md">
        <AppCard>
          <p className="text-xs font-black uppercase tracking-[0.18em] text-neutral-500">{tx("Último paso")}</p>
          <h1 className="mt-2 text-2xl font-black tracking-tight">{tx("Elige tu @usuario")}</h1>
          <p className="mt-2 text-sm font-semibold leading-6 text-neutral-500">
            {tx("Es tu nombre único en Smash & Lob: otras personas podrán encontrarte escribiéndolo tal cual. Después no se puede cambiar, así que elígelo bien.")}
          </p>
          <div className="mt-4">
            <HandleForm
              initial={suggestHandle(profile.firstName, profile.lastName)}
              currentHandle={null}
              submitLabel={tx("Guardar @usuario")}
              onSaved={() => void refreshProfile()}
            />
          </div>
        </AppCard>
      </div>
    </div>
  )
}
