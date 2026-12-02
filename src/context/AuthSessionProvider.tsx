"use client"

import { useEffect } from "react"
import { SessionProvider } from "next-auth/react"
import { usePathname } from "next/navigation"
import { leagueAccessScope, startEarlyLeagueAccess } from "@/lib/earlyLeagueAccess"
import { startEarlyProfile } from "@/lib/earlyProfile"

type AuthSessionProviderProps = {
  children: React.ReactNode
}

// Pages that open without an account have nothing to ask for.
const publicPrefixes = ["/invite", "/spectate", "/tournament-invite", "/auth", "/privacy", "/terms", "/offline"]

export function AuthSessionProvider({ children }: AuthSessionProviderProps) {
  const pathname = usePathname()
  // On a cold start the app used to read the session first and only then ask for the profile and the leagues. They
  // are asked for by the session cookie, so they leave together with the session.
  useEffect(() => {
    if (publicPrefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) return
    startEarlyProfile()
    startEarlyLeagueAccess(leagueAccessScope(pathname))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps -- only the address the app was opened at matters
  return <SessionProvider>{children}</SessionProvider>
}
