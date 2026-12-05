"use client"

import { AccountAvailabilitySettings } from "@/components/settings/AccountAvailabilitySettings"
import { AccountProfileSettings } from "@/components/settings/AccountProfileSettings"
import { ProfileShortcuts } from "@/components/settings/ProfileShortcuts"
import { BackButton } from "@/components/ui/BackButton"
import { useI18n } from "@/i18n/I18nProvider"

export default function MyProfileSettingsPage() {
  const { t, tx } = useI18n()

  return (
    <div className="compact-page space-y-4">
      <header className="app-page-header">
        <BackButton fallbackHref="/settings" label={t.common.back} />
        <h1 className="type-page-title font-black tracking-tight">
          {t.settings.myProfileTitle}
        </h1>
      </header>

      <AccountProfileSettings />

      <section className="scroll-mt-4 space-y-2">
        <p className="px-1 type-caption font-black uppercase tracking-[0.2em] text-neutral-600">{tx("Disponibilidad")}</p>
        <AccountAvailabilitySettings />
      </section>

      <ProfileShortcuts />
    </div>
  )
}
