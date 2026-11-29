"use client"

import { useEffect, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { useTournamentAccess } from "@/hooks/useTournamentAccess"

function useLeaveWhen(blocked: boolean) {
  const router = useRouter()
  useEffect(() => { if (blocked) router.replace("/leagues") }, [blocked, router])
}

/** Only accounts that can create tournaments reach the creation form. */
export function TournamentCreationGate({ children }: { children: ReactNode }) {
  const { canCreate, isAccessHydrated } = useTournamentAccess(false)
  useLeaveWhen(isAccessHydrated && !canCreate)
  return canCreate ? children : null
}

/** Without any tournament permission the list does not exist for the account. */
export function TournamentListGate({ children }: { children: ReactNode }) {
  const { canView, isAccessHydrated, isListResolved, failed } = useTournamentAccess()
  const blocked = isAccessHydrated && isListResolved && !failed && !canView
  useLeaveWhen(blocked)
  return canView || failed ? children : null
}
