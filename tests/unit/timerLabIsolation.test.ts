import { readFile } from "node:fs/promises"
import { describe, expect, it } from "vitest"

describe("background test screen isolation", () => {
  it("only exists in PRE and local", async () => {
    const layout = await readFile("src/app/experimental/timer-lab/layout.tsx", "utf8")
    const proxy = await readFile("src/proxy.ts", "utf8")
    expect(layout).toContain("isAvatarLabRequestContext()")
    expect(layout).toContain("notFound()")
    expect(proxy).toContain('"/experimental/timer-lab"')
  })
})
