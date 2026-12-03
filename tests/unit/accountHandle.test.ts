import { describe, expect, it } from "vitest"
import { handleChangeAvailableAt, handleProblem, normalizeHandle, suggestHandle } from "@/lib/accountHandle"

describe("@username rules", () => {
  it("normalizes what the person types", () => {
    expect(normalizeHandle("  @@Davo_Alonso ")).toBe("davo_alonso")
    expect(normalizeHandle(42)).toBe("")
  })

  it("accepts 3 to 20 lowercase letters, digits and single underscores in between", () => {
    for (const ok of ["abc", "davo", "davo_alonso", "a1b", "padel2026", "a".repeat(20)]) expect(handleProblem(ok)).toBeNull()
  })

  it("rejects everything else", () => {
    for (const bad of ["ab", "a".repeat(21), "_davo", "davo_", "da__vo", "da-vo", "da vo", "dávo", "12345", "", "dav.o"]) expect(handleProblem(bad)).toBe("invalid_handle")
  })

  it("reserves names that could pass for the app or its team", () => {
    for (const reserved of ["admin", "soporte", "smashandlob", "superadmin", "davo_wololo", "davidalonsoc4", "davidalonsoc"]) expect(handleProblem(reserved)).toBe("reserved_handle")
  })

  it("proposes a valid handle from the name, without accents", () => {
    expect(suggestHandle("José Luis", "Muñoz")).toBe("joseluis_munoz")
    expect(suggestHandle("Ana", "")).toBe("ana")
    expect(suggestHandle("", "")).toBe("")
    expect(suggestHandle("Admin", "")).toBe("")
    expect(handleProblem(suggestHandle("Alexandra Maria", "Fernandez-Gonzalez de la Torre"))).toBeNull()
  })

  it("allows a change 30 days after the last one", () => {
    expect(handleChangeAvailableAt(null)).toBeNull()
    expect(handleChangeAvailableAt("2026-12-01T00:00:00Z")?.toISOString()).toBe("2026-12-31T00:00:00.000Z")
  })
})
