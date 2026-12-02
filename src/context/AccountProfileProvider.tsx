"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react"
import { takeEarlyProfile } from "@/lib/earlyProfile"
import { useSession } from "next-auth/react"
import type { AccountProfile, DominantHand, PreferredPlayerSide } from "@/lib/accountProfile"
import type { WeeklyAvailability } from "@/lib/playerAvailability"
import { CHAT_UNREAD_LOCAL_REFRESH_EVENT, LEAGUE_MEMBERSHIP_CHANGED_EVENT, MATCH_DASHBOARD_REFRESH_EVENT, PAYMENT_LEDGER_REFRESH_EVENT, PERSONAL_PROFILE_HISTORY_REFRESH_EVENT, TOURNAMENT_LIST_REFRESH_EVENT } from "@/lib/appRefreshEvents"
import { createPaymentLedger } from "@/lib/paymentLedger"
import { createChatListMemory } from "@/lib/chatListMemory"
import { clearChatListCache } from "@/lib/chatListCache"
import { createPersonalMatchesDashboard } from "@/lib/personalMatchesDashboard"
import { clearChatEntryPreviews } from "@/lib/chatEntryRequest"
import { clearMatchChatMemory } from "@/lib/matchChatCache"
import { createLeagueScreenData } from "@/lib/leagueScreenData"
import { ANNOUNCEMENTS_REFRESH_EVENT } from "@/lib/announcements"
import { createTournamentList } from "@/lib/tournamentList"
import { createPersonalProfileHistory } from "@/lib/personalProfileHistory"

type AccountProfileContextValue = {
  account: string
  chatList: ReturnType<typeof createChatListMemory>
  history: ReturnType<typeof createPersonalProfileHistory>
  matchDashboard: ReturnType<typeof createPersonalMatchesDashboard>
  competitionEntrance: { hasShown: () => boolean; markShown: () => void }
  leagueScreenData: ReturnType<typeof createLeagueScreenData>
  tournamentList: ReturnType<typeof createTournamentList>
  ledger: ReturnType<typeof createPaymentLedger>
  profile: AccountProfile | null
  isLoading: boolean
  error: string | null
  refreshProfile: () => Promise<AccountProfile | null>
  saveProfile: (
    firstName: string,
    lastName: string,
    availability?: {
      timezone: string
      weeklySlots: WeeklyAvailability
    },
    preferredSide?: PreferredPlayerSide | null,
    dominantHand?: DominantHand | null,
  ) => Promise<AccountProfile | null>
  saveAvatar: (avatarUrl: string | null) => Promise<AccountProfile | null>
  saveAvailability: (availability: { timezone: string; weeklySlots: WeeklyAvailability }) => Promise<boolean>
}

const AccountProfileContext = createContext<AccountProfileContextValue | null>(null)

async function readProfileResponse(response: Response) {
  const payload = (await response.json().catch(() => null)) as {
    profile?: AccountProfile
    error?: string
  } | null

  if (!response.ok || !payload?.profile) {
    throw new Error(payload?.error ?? `profile-api-${response.status}`)
  }

  return payload.profile
}

export function AccountProfileProvider({ children }: { children: React.ReactNode }) {
  const { data: session } = useSession()
  const account = session?.user?.email ?? ""
  const [chatList] = useState(createChatListMemory)
  const [history] = useState(() => createPersonalProfileHistory(account))
  const [ledger] = useState(() => createPaymentLedger(account))
  const [matchDashboard] = useState(() => createPersonalMatchesDashboard(account))
  const [competitionEntrance] = useState(() => {
    let shown = false
    return { hasShown: () => shown, markShown: () => { shown = true } }
  })
  const [leagueScreenData] = useState(() => createLeagueScreenData(account))
  const [tournamentList] = useState(() => createTournamentList(account))
  const [profile, setProfile] = useState<AccountProfile | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refreshProfile = useCallback(async () => {
    setIsLoading(true)
    setError(null)

    try {
      const nextProfile = await readProfileResponse(
        await fetch("/api/account/profile", { cache: "no-store" }),
      )
      setProfile(nextProfile)
      return nextProfile
    } catch (profileError) {
      setError(profileError instanceof Error ? profileError.message : "profile_load_failed")
      return null
    } finally {
      setIsLoading(false)
    }
  }, [])

  const saveProfile = useCallback(
    async (
      firstName: string,
      lastName: string,
      availability?: {
        timezone: string
        weeklySlots: WeeklyAvailability
      },
      preferredSide?: PreferredPlayerSide | null,
      dominantHand?: DominantHand | null,
    ) => {
      setError(null)

      try {
        const nextProfile = await readProfileResponse(
          await fetch("/api/account/profile", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              firstName,
              lastName,
              timezone: availability?.timezone,
              weeklySlots: availability?.weeklySlots,
              preferredSide,
              dominantHand,
            }),
            cache: "no-store",
          }),
        )
        setProfile(nextProfile)
        return nextProfile
      } catch (profileError) {
        setError(profileError instanceof Error ? profileError.message : "profile_save_failed")
        return null
      }
    },
    [],
  )

  const saveAvatar = useCallback(async (avatarUrl: string | null) => {
    setError(null)

    try {
      const nextProfile = await readProfileResponse(
        await fetch("/api/account/profile", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ avatarUrl }),
          cache: "no-store",
        }),
      )
      setProfile(nextProfile)
      return nextProfile
    } catch (profileError) {
      setError(
        profileError instanceof Error
          ? profileError.message
          : "profile_avatar_save_failed",
      )
      return null
    }
  }, [])

  const saveAvailability = useCallback(async (availability: { timezone: string; weeklySlots: WeeklyAvailability }) => {
    setError(null)

    try {
      const response = await fetch("/api/account/availability", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(availability),
        cache: "no-store",
      })
      const payload = (await response.json().catch(() => null)) as {
        availability?: Pick<AccountProfile, "availabilityCompletedAt" | "standardAvailabilityTimezone" | "standardAvailabilityWeeklySlots">
        error?: string
      } | null

      if (!response.ok || !payload?.availability) {
        throw new Error(payload?.error ?? `availability-api-${response.status}`)
      }

      const saved = payload.availability
      setProfile((current) => (current ? { ...current, ...saved } : current))
      return true
    } catch (availabilityError) {
      setError(availabilityError instanceof Error ? availabilityError.message : "availability_save_failed")
      return false
    }
  }, [])

  useEffect(() => {
    let isActive = true
    const controller = new AbortController()

    void (takeEarlyProfile() ?? Promise.resolve(null))
      .then((early) => early ?? fetch("/api/account/profile", {
        cache: "no-store",
        signal: controller.signal,
      }))
      .then(readProfileResponse)
      .then((nextProfile) => {
        if (!isActive) return
        setProfile(nextProfile)
      })
      .catch((profileError: unknown) => {
        if (!isActive || controller.signal.aborted) return
        setError(
          profileError instanceof Error ? profileError.message : "profile_load_failed",
        )
      })
      .finally(() => {
        if (!isActive) return
        setIsLoading(false)
      })

    return () => {
      isActive = false
      controller.abort()
    }
  }, [])

  // Warm the friendlies list as soon as the account is known, so "Competiciones" already has them when it opens.
  useEffect(() => {
    if (profile) void matchDashboard.refresh()
  }, [matchDashboard, profile])

  useEffect(() => {
    const { chats, preview, announcements, activity, notificationReads } = leagueScreenData
    const chatChanged = () => { chatList.invalidate(); chats.invalidate(); preview.invalidate() }
    const matchChanged = () => {
      chats.invalidate()
      matchDashboard.invalidate()
      activity.invalidate()
      chatList.invalidate()
    }
    const historyChanged = () => {
      history.invalidate()
      matchChanged()
    }
    const membershipChanged = () => {
      clearChatEntryPreviews()
      clearMatchChatMemory()
      chats.discard()
      leagueScreenData.stopPreview()
      preview.discard()
      announcements.discard()
      activity.discard()
      notificationReads.discard()
      chatList.discard()
      clearChatListCache()
      history.discard()
      matchDashboard.discard()
      ledger.discard()
    }
    window.addEventListener(CHAT_UNREAD_LOCAL_REFRESH_EVENT, chatChanged)
    window.addEventListener(ANNOUNCEMENTS_REFRESH_EVENT, announcements.invalidate)
    window.addEventListener(LEAGUE_MEMBERSHIP_CHANGED_EVENT, membershipChanged)
    window.addEventListener(PERSONAL_PROFILE_HISTORY_REFRESH_EVENT, historyChanged)
    window.addEventListener(MATCH_DASHBOARD_REFRESH_EVENT, matchChanged)
    window.addEventListener(TOURNAMENT_LIST_REFRESH_EVENT, tournamentList.invalidate)
    window.addEventListener(PAYMENT_LEDGER_REFRESH_EVENT, ledger.invalidate)
    return () => {
      window.removeEventListener(CHAT_UNREAD_LOCAL_REFRESH_EVENT, chatChanged)
      window.removeEventListener(ANNOUNCEMENTS_REFRESH_EVENT, announcements.invalidate)
      clearChatEntryPreviews()
      clearMatchChatMemory()
      chats.cancel()
      leagueScreenData.stopPreview()
      preview.cancel()
      announcements.cancel()
      activity.cancel()
      notificationReads.cancel()
      window.removeEventListener(LEAGUE_MEMBERSHIP_CHANGED_EVENT, membershipChanged)
      window.removeEventListener(PERSONAL_PROFILE_HISTORY_REFRESH_EVENT, historyChanged)
      window.removeEventListener(MATCH_DASHBOARD_REFRESH_EVENT, matchChanged)
      window.removeEventListener(TOURNAMENT_LIST_REFRESH_EVENT, tournamentList.invalidate)
      matchDashboard.cancel()
      tournamentList.cancel()
      window.removeEventListener(PAYMENT_LEDGER_REFRESH_EVENT, ledger.invalidate)
      history.cancel()
      ledger.cancel()
    }
  }, [chatList, history, leagueScreenData, ledger, matchDashboard, tournamentList])

  const value = useMemo(
    () => ({ account, chatList, competitionEntrance, history, leagueScreenData, ledger, matchDashboard, tournamentList, profile, isLoading, error, refreshProfile, saveProfile, saveAvatar, saveAvailability }),
    [account, chatList, competitionEntrance, error, history, isLoading, leagueScreenData, ledger, matchDashboard, profile, refreshProfile, saveAvailability, saveAvatar, saveProfile, tournamentList],
  )

  return (
    <AccountProfileContext.Provider value={value}>
      {children}
    </AccountProfileContext.Provider>
  )
}

export function useAccountProfile() {
  const context = useContext(AccountProfileContext)

  if (!context) {
    throw new Error("useAccountProfile must be used inside AccountProfileProvider")
  }

  return context
}
