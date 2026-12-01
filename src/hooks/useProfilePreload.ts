import { useEffect } from "react"
import { preloadResource } from "@/lib/clientResource"

// Reads the profiles reachable from a screen shortly after it appears, so they are ready when a name is tapped.
export function useProfilePreload(paths: string[]) {
  const key = paths.join("\n")
  useEffect(() => {
    if (!key) return
    // A short wait leaves the network to what the screen itself needs.
    const timer = window.setTimeout(() => key.split("\n").forEach((path) => preloadResource(path)), 300)
    return () => window.clearTimeout(timer)
  }, [key])
}
