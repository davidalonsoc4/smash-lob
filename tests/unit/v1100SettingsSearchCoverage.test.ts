import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  buildSettingsSearchEntries,
  searchSettingsEntries,
} from "@/lib/settingsSearch"

const adminCapabilities = {
  isSpectator: false,
  hasAdminRole: true,
  canAccessAdmin: true,
  canCreateLeague: true,
  canSelfUnlink: true,
  qaEnabled: false,
  isSuperuser: false,
  avatarLabEnabled: false,
  availabilityRecommendationsEnabled: true,
}

describe("v1.10.0 settings search coverage", () => {
  beforeEach(() => vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://pre.smashandlob.com"))
  afterEach(() => vi.unstubAllEnvs())
  it("offers no tournament administration or sounds in production without tournament access", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://smashandlob.com")
    const entries = buildSettingsSearchEntries("es", { ...adminCapabilities, isSuperuser: true })
    expect(entries.some(entry => ["organizeTournament", "sounds"].includes(entry.id))).toBe(false)
  })
  it("finds every new season/admin setting from its natural Spanish terms", () => {
    const entries = buildSettingsSearchEntries("es", adminCapabilities)

    expect(searchSettingsEntries(entries, "inicio programado", "es")[0]?.id).toBe("scheduledStart")
    expect(searchSettingsEntries(entries, "fecha de inicio", "es")[0]?.id).toBe("scheduledStart")
    expect(searchSettingsEntries(entries, "cuenta atrás", "es")[0]?.id).toBe("scheduledStart")
    expect(searchSettingsEntries(entries, "centro de difusión", "es")[0]?.id).toBe("mediaKit")
    expect(searchSettingsEntries(entries, "imagen cuenta atrás", "es")[0]?.id).toBe("mediaKit")
    expect(searchSettingsEntries(entries, "activar inscripción", "es")[0]?.id).toBe("registration")
    expect(searchSettingsEntries(entries, "gastos temporada", "es")[0]?.id).toBe("seasonFinances")
    expect(searchSettingsEntries(entries, "saldo", "es")[0]?.id).toBe("seasonFinances")
    expect(searchSettingsEntries(entries, "sin inscripción", "es")[0]?.id).toBe("registration")
    expect(searchSettingsEntries(entries, "vista admin", "es")[0]?.id).toBe("adminView")
    expect(searchSettingsEntries(entries, "modo de experiencia", "es")[0]?.id).toBe("adminView")
    expect(searchSettingsEntries(entries, "fase secreta", "es")[0]?.id).toBe("preseasonSecrets")
    expect(searchSettingsEntries(entries, "jornada de apertura", "es")[0]?.id).toBe("openingRound")
    expect(searchSettingsEntries(entries, "ubicación apertura", "es")[0]?.id).toBe("openingRound")
    expect(searchSettingsEntries(entries, "bolas asignadas por la organización", "es")[0]?.id).toBe("organizationBalls")
    expect(searchSettingsEntries(entries, "custodio de bolas", "es")[0]?.id).toBe("organizationBalls")
    expect(entries.find((entry) => entry.id === "organizationBalls")?.href).toBe("/admin/season#bolas-organizacion")
    expect(searchSettingsEntries(entries, "calendario progresivo", "es")[0]?.id).toBe("calendarVisibility")
    expect(searchSettingsEntries(entries, "desbloqueo progresivo", "es")[0]?.id).toBe("calendarVisibility")
    expect(searchSettingsEntries(entries, "reroll", "es")[0]?.id).toBe("rerollCalendar")
    expect(searchSettingsEntries(entries, "foto perfil", "es").some((entry) => entry.id === "account")).toBe(true)
  })

  it("finds tournament organization from settings only for league admins who can create tournaments", () => {
    expect(buildSettingsSearchEntries("es", adminCapabilities).some((entry) => entry.id === "organizeTournament")).toBe(false)
    const adminEntries = buildSettingsSearchEntries("es", { ...adminCapabilities, canCreateTournaments: true })
    const tournament = searchSettingsEntries(adminEntries, "organizar torneo", "es")[0]
    expect(tournament?.id).toBe("organizeTournament"); expect(tournament?.href).toBe("/admin#organize-tournament")
    expect(buildSettingsSearchEntries("es", { ...adminCapabilities, canCreateTournaments: true, canAccessAdmin: false }).some((entry) => entry.id === "organizeTournament")).toBe(false)
  })

  it("finds superadmin competitive-player images directly", () => {
    const entries = buildSettingsSearchEntries("es", {
      ...adminCapabilities,
      isSuperuser: true,
    })

    expect(searchSettingsEntries(entries, "imagen competitiva", "es")[0]?.id).toBe(
      "competitivePlayerImages",
    )
  })

  it("keeps the new searchable settings translated in all supported locales", () => {
    for (const locale of ["es", "en", "eu"] as const) {
      const entries = buildSettingsSearchEntries(locale, {
        ...adminCapabilities,
        isSuperuser: true,
      })

      expect(entries.some((entry) => entry.id === "scheduledStart")).toBe(true)
      expect(entries.some((entry) => entry.id === "registration")).toBe(true)
      expect(entries.some((entry) => entry.id === "seasonFinances")).toBe(true)
      expect(entries.some((entry) => entry.id === "adminView")).toBe(true)
      expect(entries.some((entry) => entry.id === "preseasonSecrets")).toBe(true)
      expect(entries.some((entry) => entry.id === "openingRound")).toBe(true)
      expect(entries.some((entry) => entry.id === "organizationBalls")).toBe(true)
      expect(entries.some((entry) => entry.id === "calendarVisibility")).toBe(true)
      expect(entries.some((entry) => entry.id === "rerollCalendar")).toBe(true)
      expect(entries.some((entry) => entry.id === "mediaKit")).toBe(true)
      expect(entries.some((entry) => entry.id === "competitivePlayerImages")).toBe(true)
    }
  })
})
