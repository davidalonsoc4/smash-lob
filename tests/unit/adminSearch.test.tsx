// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { AdminSearchBox, AdminSearchItem, AdminSearchProvider } from "@/components/admin/AdminSearch"

vi.mock("@/i18n/I18nProvider", () => ({ useI18n: () => ({ tx: (text: string) => text }) }))
afterEach(cleanup)

function Screen() {
  return (
    <AdminSearchProvider>
      <AdminSearchBox />
      <AdminSearchItem keywordKey="mvp" texts={["Sistema MVP", "Automático"]}>Bloque MVP</AdminSearchItem>
      <AdminSearchItem keywordKey="inscripcion" texts={["Inscripción de temporada", "Sin cuota"]}>Bloque inscripción</AdminSearchItem>
    </AdminSearchProvider>
  )
}

describe("admin search box", () => {
  it("shows everything while empty and filters ignoring accents and case", async () => {
    const user = userEvent.setup()
    render(<Screen />)
    expect(screen.getByText("Bloque MVP")).toBeInTheDocument()
    expect(screen.getByText("Bloque inscripción")).toBeInTheDocument()

    await user.type(screen.getByRole("searchbox"), "INSCRIPCION")
    expect(screen.queryByText("Bloque MVP")).not.toBeInTheDocument()
    expect(screen.getByText("Bloque inscripción")).toBeInTheDocument()
  })

  it("finds a section through its extra keywords and every word must match", async () => {
    const user = userEvent.setup()
    render(<Screen />)
    await user.type(screen.getByRole("searchbox"), "cuota")
    expect(screen.getByText("Bloque inscripción")).toBeInTheDocument()

    await user.clear(screen.getByRole("searchbox"))
    await user.type(screen.getByRole("searchbox"), "votos cuota")
    expect(screen.queryByText("Bloque inscripción")).not.toBeInTheDocument()
    expect(screen.queryByText("Bloque MVP")).not.toBeInTheDocument()
  })

  it("clears the search with the button", async () => {
    const user = userEvent.setup()
    render(<Screen />)
    await user.type(screen.getByRole("searchbox"), "zzz")
    expect(screen.queryByText("Bloque MVP")).not.toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Borrar búsqueda" }))
    expect(screen.getByText("Bloque MVP")).toBeInTheDocument()
  })
})
