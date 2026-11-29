import { useCallback, useEffect, useState, useSyncExternalStore } from "react"
import { readIdleRapidLive, readRapidLive, subscribeRapidLive } from "@/lib/rapidLiveSession"

export function useRapidLive() {
  return useSyncExternalStore(subscribeRapidLive, readRapidLive, readIdleRapidLive)
}

/** The server's time, refreshed right as each second of the tournament turns. */
export function useRapidClock(startedAt: string, clockOffset: number, running: (now: number) => boolean) {
  const clock = useCallback(() => Date.now() + clockOffset, [clockOffset])
  const [now, setNow] = useState(clock)
  useEffect(() => {
    let timer: number | undefined
    const update = () => {
      window.clearTimeout(timer)
      const time = clock(); setNow(time)
      if (!document.hidden && running(time)) timer = window.setTimeout(update, 1010 - ((time - Date.parse(startedAt)) % 1000))
    }
    update()
    document.addEventListener("visibilitychange", update)
    return () => { window.clearTimeout(timer); document.removeEventListener("visibilitychange", update) }
  }, [clock, running, startedAt])
  return now
}
