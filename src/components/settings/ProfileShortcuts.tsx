"use client"

import Link from "next/link"
import { AppCard } from "@/components/ui/AppCard"
import { ClickableChevron } from "@/components/ui/ClickableChevron"
import { SettingsSectionIcon, type SettingsSectionIconName } from "@/components/settings/SettingsSectionIcon"
import { useI18n } from "@/i18n/I18nProvider"

/** Direct links to everything that belongs to the person, so their profile is the one place to start from. */
export function ProfileShortcuts() {
  const { tx } = useI18n()
  const groups: Array<{ title: string; items: Array<{ href: string; icon: SettingsSectionIconName; title: string; description: string }> }> = [
    {
      title: tx("Tu juego"),
      items: [
        { href: "/profile", icon: "profile", title: tx("Mi perfil de jugador"), description: tx("Tus estadísticas, rendimiento y parejas.") },
        { href: "/personal-matches", icon: "matches", title: tx("Mis partidos"), description: tx("Amistosos y partidos que has jugado.") },
        { href: "/leagues", icon: "leagues", title: tx("Mis Competiciones"), description: tx("Tus ligas y torneos en un único lugar.") },
      ],
    },
    {
      title: tx("Amigos y privacidad"),
      items: [
        { href: "/friends", icon: "friends", title: tx("Amigos"), description: tx("Busca por @usuario, acepta solicitudes y monta amistosos con ellos.") },
        { href: "/settings/privacy", icon: "admin", title: tx("Privacidad"), description: tx("Elige quién te encuentra y qué pueden ver de ti.") },
      ],
    },
    {
      title: tx("Preferencias"),
      items: [
        { href: "/settings/notifications", icon: "notifications", title: tx("Notificaciones"), description: tx("Activa push y elige qué avisos quieres recibir en este dispositivo.") },
        { href: "/settings/appearance", icon: "appearance", title: tx("Apariencia e idioma"), description: tx("Tema, colores, tamaño de letra e idioma.") },
      ],
    },
  ]

  return (
    <div id="accesos" className="scroll-mt-4 space-y-4">
      {groups.map((group) => (
        <section key={group.title} className="space-y-2">
          <p className="px-1 type-caption font-black uppercase tracking-[0.2em] text-neutral-600">{group.title}</p>
          <AppCard accentStrip className="overflow-hidden !p-0">
            <div className="divide-y divide-neutral-100">
              {group.items.map((item) => (
                <Link key={item.href} href={item.href} className="flex items-center gap-3 px-3 py-3 transition active:bg-neutral-50">
                  <div className="shrink-0"><SettingsSectionIcon name={item.icon} /></div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-black text-neutral-950">{item.title}</p>
                    <p className="mt-0.5 text-xs font-semibold leading-5 text-neutral-500">{item.description}</p>
                  </div>
                  <ClickableChevron className="shrink-0" />
                </Link>
              ))}
            </div>
          </AppCard>
        </section>
      ))}
    </div>
  )
}
