// @vitest-environment jsdom
import { readFileSync } from "node:fs"
import { render } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { AppBootSkeleton } from "@/components/loading/PageSkeletons"
import { BOOT_WATCHDOG_DELAY_MS, BOOT_WATCHDOG_SCRIPT } from "@/lib/bootWatchdog"

const reload = vi.fn()
// Evaluated as the browser does, with a stand-in for location so the retry can be observed.
const start = () => new Function("location", BOOT_WATCHDOG_SCRIPT)({ reload })
const notice = () => document.getElementById("app-boot-watchdog")
const showSkeleton = () => { const skeleton = document.createElement("div"); skeleton.dataset.appBoot = "true"; document.body.appendChild(skeleton); return skeleton }

describe("boot watchdog", () => {
  beforeEach(() => { vi.useFakeTimers(); localStorage.clear(); reload.mockClear(); document.body.innerHTML = "" })
  afterEach(() => { vi.clearAllTimers(); vi.useRealTimers() })

  it("marks the boot skeleton the script looks for", () => {
    const { container } = render(<AppBootSkeleton />)
    expect(container.querySelectorAll("[data-app-boot]")).toHaveLength(1)
  })

  it("is loaded by the root layout without depending on React", () => {
    expect(readFileSync("src/app/layout.tsx", "utf8")).toContain("<script dangerouslySetInnerHTML={{ __html: BOOT_WATCHDOG_SCRIPT }} />")
  })

  it("offers a retry only after the skeleton has been on screen too long", () => {
    showSkeleton(); start()
    vi.advanceTimersByTime(BOOT_WATCHDOG_DELAY_MS)
    expect(notice()).toBeNull()
    vi.advanceTimersByTime(1000)
    expect(notice()?.textContent).toBe("Está tardando más de lo normalReintentar")
    expect(notice()?.getAttribute("role")).toBe("status")
    vi.advanceTimersByTime(10_000)
    expect(document.querySelectorAll("#app-boot-watchdog")).toHaveLength(1)
    notice()!.querySelector("button")!.click()
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it("goes away with the skeleton and counts again from zero", () => {
    const skeleton = showSkeleton(); start()
    vi.advanceTimersByTime(BOOT_WATCHDOG_DELAY_MS + 1000)
    expect(notice()).not.toBeNull()
    skeleton.remove(); vi.advanceTimersByTime(1000)
    expect(notice()).toBeNull()
    showSkeleton(); vi.advanceTimersByTime(BOOT_WATCHDOG_DELAY_MS)
    expect(notice()).toBeNull()
    vi.advanceTimersByTime(1000)
    expect(notice()).not.toBeNull()
  })

  it("stays silent when the app starts in time", () => {
    const skeleton = showSkeleton(); start()
    vi.advanceTimersByTime(5000); skeleton.remove()
    vi.advanceTimersByTime(60_000)
    expect(notice()).toBeNull()
  })

  it.each([["en", "This is taking longer than usualRetry"], ["eu", "Ohi baino gehiago ari da kostatzenSaiatu berriro"], ["fr", "Está tardando más de lo normalReintentar"]])("speaks the saved language (%s)", (locale, text) => {
    localStorage.setItem("smash-lob-locale", locale)
    showSkeleton(); start()
    vi.advanceTimersByTime(BOOT_WATCHDOG_DELAY_MS + 1000)
    expect(notice()?.textContent).toBe(text)
  })

  it("falls back to Spanish when the device refuses storage", () => {
    const blocked = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked") })
    showSkeleton(); start()
    vi.advanceTimersByTime(BOOT_WATCHDOG_DELAY_MS + 1000)
    expect(notice()?.textContent).toContain("Reintentar")
    blocked.mockRestore()
  })
})
