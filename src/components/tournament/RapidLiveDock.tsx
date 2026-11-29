"use client"

import { useSession } from "next-auth/react"
import { useEffect, useRef, useState } from "react"
import { useRapidLive } from "@/hooks/useRapidLive"
import { readStoredRapidFollow, unfollowRapidTournament } from "@/lib/rapidLiveSession"
import type { RapidLiveRunner } from "./RapidLiveRunner"

/** Lives above every screen, so a followed tournament survives navigation. */
export function RapidLiveDock() {
  const { data, status } = useSession()
  const { tournament } = useRapidLive()
  const account = data?.user?.email?.toLowerCase()
  const known = useRef("")
  useEffect(() => {
    if (!account) return
    // Another account on this device must not inherit what the previous one followed.
    if (known.current && known.current !== account) unfollowRapidTournament()
    known.current = account
  }, [account])
  const restoreId = status === "authenticated" && !tournament ? readStoredRapidFollow() : null
  const needed = Boolean(tournament || restoreId)
  // Loaded only once there is a tournament to follow, so other screens carry none of it. A plain
  // import mounts it at once; a suspended component would delay the first announcement.
  const [Runner, setRunner] = useState<typeof RapidLiveRunner | null>(null)
  useEffect(() => {
    if (!needed || Runner) return
    let active = true
    void import("./RapidLiveRunner").then((module) => { if (active) setRunner(() => module.RapidLiveRunner) }).catch(() => {})
    return () => { active = false }
  }, [needed, Runner])
  return needed && Runner ? <Runner restoreId={restoreId} account={account} signedOut={status === "unauthenticated"} /> : null
}
