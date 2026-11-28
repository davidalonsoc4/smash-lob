import type { CoinScene } from "@/lib/coin3d"

/** The 3D coin with its canvas. `scene` is null when the device cannot do WebGL (the screen then shows the flat coin). */
export type PreparedCoin = { canvas: HTMLCanvasElement; scene: CoinScene | null }

/**
 * One 3D coin made ahead of time, so the screen of the toss opens without waiting: the panel of the match asks for it and the
 * screen takes it. The engine (three.js) is still fetched only when it is needed.
 */
let ready: Promise<PreparedCoin> | null = null
let holders = 0

async function make(): Promise<PreparedCoin> {
  const canvas = document.createElement("canvas")
  canvas.setAttribute("data-coin-canvas", "")
  const { createCoinScene } = await import("@/lib/coin3d")
  return { canvas, scene: await createCoinScene(canvas) }
}

function discard(coin: Promise<PreparedCoin>) {
  void coin.then(({ scene }) => scene?.dispose()).catch(() => undefined)
}

/** Keeps a coin ready until the returned function is called. */
export function prepareCoin() {
  holders += 1
  if (!ready) {
    const coin = make()
    ready = coin
    // A failure (no network for the engine or the pictures) is not remembered: the screen tries again.
    coin.then(({ scene }) => { if (!scene && ready === coin) ready = null }).catch(() => { if (ready === coin) ready = null })
  }
  let released = false
  return () => {
    if (released) return
    released = true
    holders -= 1
    // A moment later: the screen of the toss takes the coin right when the panel lets go of it.
    window.setTimeout(() => {
      if (holders > 0 || !ready) return
      discard(ready)
      ready = null
    }, 1500)
  }
}

/** The coin for a screen that opens now: the one that is ready, or a new one. Whoever takes it disposes it. */
export async function takeCoin(): Promise<PreparedCoin> {
  const prepared = ready
  ready = null
  if (prepared) {
    const coin = await prepared.catch(() => null)
    if (coin?.scene && !coin.scene.isLost()) return coin
    coin?.scene?.dispose()
  }
  return make()
}
