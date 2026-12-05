"use client";

import { claimAccountStorage } from "@/lib/clientAccountStorage";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useSession } from "next-auth/react";
import { usePathname } from "next/navigation";
import { useMatchData } from "@/context/MatchDataProvider";
import { useSeasonSettings } from "@/context/SeasonSettingsProvider";
import { takeEarlyLeagueAccess } from "@/lib/earlyLeagueAccess";
import { useLeagueSnapshotPreload } from "@/hooks/useLeagueSnapshotPreload";
import type { LeagueOverview } from "@/lib/competitionOverview";
import { LEAGUE_ACCESS_REFRESH_EVENT } from "@/lib/appRefreshEvents";
import {
  deleteSupabaseLeague,
  regenerateSupabaseLeagueInviteCode,
  updateSupabaseLeagueDetails,
  updateSupabaseLeagueAccentColor,
  updateSupabaseLeagueLocations,
  updateSupabaseLeagueLogo,
  updateSupabaseLeagueShowHistoricalProfileStats,
  updateSupabaseLeagueShowRankingAvatars,
  updateSupabaseLeagueStatusColorsEnabled,
} from "@/lib/supabaseAdminLeagues";
import {
  fetchSupabaseLeagueUsers,
  unlinkSupabaseLeagueMembership,
  updateSupabaseLeagueMembershipRole,
  updateSupabasePlayerDisplayName,
  type LeagueUserManagementPlayer,
} from "@/lib/supabaseAdminUsers";
import {
  createSupabaseLeague,
  fetchSupabaseLeagueSnapshot,
  updateSupabaseLeagueExperienceMode,
} from "@/lib/supabaseLeagues";
import {
  normalizeLeagueLocations,
  type LeagueLocation,
} from "@/lib/leagueLocations";
import { normalizeAccentColor } from "@/lib/visualStyle";
import {
  readCachedSpectatorLeagueIds,
  writeCachedSpectatorLeagueIds,
} from "@/lib/leagueAccessCache";
import {
  claimSupabasePlayer,
  fetchSupabaseInviteSnapshot,
} from "@/lib/supabaseInvites";
import {
  defaultUserLeagueMemberships,
  leagueMembers,
  leagues as defaultLeagues,
  type League,
  type LeagueExperienceMode,
  type LeagueMemberRole,
  type PlayerProfile,
  type UserLeagueMembership,
} from "@/data/fakeData";

type ClaimResult =
  | { ok: true; membership: UserLeagueMembership }
  | {
      ok: false;
      error:
        | "already-in-league"
        | "player-already-claimed"
        | "profile-incomplete"
        | "roster-full"
        | "registration-closed"
        | "historical-player-unavailable"
      | "partner-unavailable";
    };

type LeagueAccessContextValue = {
  userId: string | null;
  isSuperuser: boolean;
  isAppAdmin: boolean;
  canCreateLeagues: boolean;
  isLightCreator: boolean;
  isAdminViewEnabled: boolean;
  setAdminViewEnabled: (enabled: boolean) => void;
  getLeagueExperienceMode: (leagueId: string) => LeagueExperienceMode;
  setLeagueExperienceMode: (leagueId: string, mode: LeagueExperienceMode) => Promise<boolean>;
  usesPlayerExperience: (leagueId: string) => boolean;
  canAccessLeagueAdminTools: (leagueId: string) => boolean;
  leagues: League[];
  userMemberships: UserLeagueMembership[];
  spectatorLeagueIds: string[];
  isAccessHydrated: boolean;
  overview?: LeagueOverview;
  preloadLeagueSnapshot: () => void | (() => void);
  prepareLeagueNavigation: () => void;
  userLeagues: League[];
  refreshLeagueAccess: () => Promise<boolean>;
  createLeague: (settings: {
    name: string;
    description: string;
    recommendations: string;
    locations: LeagueLocation[];
    modality?: "individual" | "fixed_pairs";
    accentColor?: string;
  }) => Promise<League | null>;
  getMembershipForLeague: (leagueId: string) => UserLeagueMembership | null;
  getLeagueInviteCode: (leagueId: string) => string;
  isPlayerClaimed: (leagueId: string, playerId: string) => boolean;
  regenerateLeagueInviteCode: (leagueId: string) => Promise<string | null>;
  updateLeagueDetails: (
    leagueId: string,
    details: { name: string; description: string; recommendations: string },
  ) => Promise<boolean>;
  updateLeagueAccentColor: (
    leagueId: string,
    accentColor: string,
  ) => Promise<boolean>;
  updateLeagueLogo: (
    leagueId: string,
    logoUrl: string | null,
  ) => Promise<boolean>;
  updateLeagueLocations: (
    leagueId: string,
    locations: LeagueLocation[],
  ) => Promise<boolean>;
  updateLeagueStatusColorsEnabled: (
    leagueId: string,
    enabled: boolean,
  ) => Promise<boolean>;
  updateLeagueShowRankingAvatars: (
    leagueId: string,
    enabled: boolean,
  ) => Promise<boolean>;
  updateLeagueShowHistoricalProfileStats: (
    leagueId: string,
    enabled: boolean,
  ) => Promise<boolean>;
  deleteLeague: (leagueId: string) => Promise<boolean>;
  fetchLeagueUsers: (leagueId: string) => Promise<LeagueUserManagementPlayer[]>;
  updateLeagueUserRole: (
    leagueId: string,
    playerId: string,
    role: Extract<LeagueMemberRole, "admin" | "player">,
  ) => Promise<boolean>;
  unlinkLeaguePlayerAccount: (
    leagueId: string,
    playerId: string,
  ) => Promise<boolean>;
  updateLeaguePlayerName: (
    leagueId: string,
    playerId: string,
    displayName: string,
  ) => Promise<boolean>;
  getLeagueByInviteCode: (code: string) => League | null;
  resolveLeagueInvite: (
    code: string,
    leagueIdHint?: string | null,
  ) => Promise<League | null>;
  getUnclaimedPlayersForLeague: (leagueId: string) => PlayerProfile[];
  claimPlayer: (
    leagueId: string,
    playerId: string,
    inviteCode?: string,
    historicalPlayerId?: string | null,
      partnerPlayerId?: string | null,
  ) => Promise<ClaimResult>;
  linkCurrentUserToLeaguePlayer: (leagueId: string, playerId: string) => void;
  canAccessLeague: (leagueId: string) => boolean;
  isLeagueSpectator: (leagueId: string) => boolean;
  canShareSpectatorInvite: (leagueId: string) => boolean;
  isLeagueAdmin: (leagueId: string) => boolean;
  hasLeagueAdminRole: (leagueId: string) => boolean;
  isLeagueCreator: (leagueId: string) => boolean;
};

type LeagueAccessProviderProps = {
  children: ReactNode;
};

const storageKey = "smash-lob-user-league-memberships";
const leaguesStorageKey = "smash-lob-leagues";
const inviteCodesStorageKey = "smash-lob-league-invite-codes";
const adminViewStorageKey = "smash-lob-admin-view-enabled";
const adminRoles: LeagueMemberRole[] = ["creator", "admin"];
const claimedMembershipUserId = "__claimed__";
const LeagueAccessContext = createContext<LeagueAccessContextValue | null>(
  null,
);
const supabaseUuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isDemoDataEnabled() {
  return process.env.NEXT_PUBLIC_ENABLE_DEMO_DATA === "true";
}

function isPersistentLeagueId(leagueId: string) {
  return isDemoDataEnabled() || supabaseUuidPattern.test(leagueId);
}

function uniqueLeaguesById(items: League[]) {
  const leaguesById = new Map<string, League>();

  items.forEach((league) => {
    leaguesById.set(league.id, league);
  });

  return Array.from(leaguesById.values());
}

function normalizeUserId(email: string | null | undefined) {
  return email?.trim().toLowerCase() || null;
}

function normalizeInviteCode(code: string) {
  return code.trim().toUpperCase();
}

function readStoredAdminViewEnabled() {
  if (typeof window === "undefined") {
    return true;
  }

  return window.localStorage.getItem(adminViewStorageKey) !== "false";
}

function readStoredInviteCodes() {
  if (typeof window === "undefined") {
    return {};
  }

  const storedValue = window.localStorage.getItem(inviteCodesStorageKey);

  if (!storedValue) {
    return {};
  }

  try {
    const parsedValue = JSON.parse(storedValue);

    if (typeof parsedValue !== "object" || parsedValue === null) {
      return {};
    }

    return Object.fromEntries(
      Object.entries(parsedValue).filter(
        ([leagueId, code]) =>
          typeof leagueId === "string" && typeof code === "string",
      ),
    ) as Record<string, string>;
  } catch {
    return {};
  }
}

function readStoredMemberships() {
  const fallbackMemberships = isDemoDataEnabled()
    ? defaultUserLeagueMemberships
    : [];

  if (typeof window === "undefined") {
    return fallbackMemberships;
  }

  const storedValue = window.localStorage.getItem(storageKey);

  if (!storedValue) {
    return fallbackMemberships;
  }

  try {
    const parsedValue = JSON.parse(storedValue);

    if (!Array.isArray(parsedValue)) {
      return fallbackMemberships;
    }

    const storedMemberships = parsedValue
      .filter(isValidStoredMembership)
      .filter((membership) => isPersistentLeagueId(membership.leagueId));

    return mergeMemberships(fallbackMemberships, storedMemberships);
  } catch {
    return fallbackMemberships;
  }
}

function normalizeStoredLeague(league: unknown): League | null {
  if (typeof league !== "object" || league === null) {
    return null;
  }

  const item = league as Record<string, unknown>;

  if (
    typeof item.id !== "string" ||
    typeof item.slug !== "string" ||
    typeof item.name !== "string" ||
    typeof item.description !== "string" ||
    typeof item.activeSeasonId !== "string" ||
    typeof item.inviteCode !== "string" ||
    (item.joinMode !== "closed" && item.joinMode !== "open") ||
    !Array.isArray(item.locations) ||
    (typeof item.logoUrl !== "undefined" &&
      item.logoUrl !== null &&
      typeof item.logoUrl !== "string") ||
    (typeof item.createdByUserId !== "undefined" &&
      item.createdByUserId !== null &&
      typeof item.createdByUserId !== "string") ||
    (typeof item.recommendations !== "undefined" && typeof item.recommendations !== "string")
    || (typeof item.accentColor !== "undefined" && item.accentColor !== null && typeof item.accentColor !== "string")
  ) {
    return null;
  }

  return {
    id: item.id,
    slug: item.slug,
    name: item.name,
    description: item.description,
    activeSeasonId: item.activeSeasonId,
    inviteCode: item.inviteCode,
    joinMode: item.joinMode,
    locations: normalizeLeagueLocations(item.locations),
    logoUrl: typeof item.logoUrl === "string" ? item.logoUrl : null,
    statusColorsEnabled: item.statusColorsEnabled !== false,
    modality: item.modality === "fixed_pairs" ? "fixed_pairs" : "individual",
    showRankingAvatars: item.showRankingAvatars !== false,
    showHistoricalProfileStats: item.showHistoricalProfileStats === true,
    createdByUserId:
      typeof item.createdByUserId === "string" ? item.createdByUserId : null,
    recommendations: typeof item.recommendations === "string" ? item.recommendations : "",
    accentColor: normalizeAccentColor(item.accentColor),
  };
}

function readStoredLeagues() {
  const fallbackLeagues = isDemoDataEnabled() ? defaultLeagues : [];

  if (typeof window === "undefined") {
    return fallbackLeagues;
  }

  const storedValue = window.localStorage.getItem(leaguesStorageKey);

  if (!storedValue) {
    return fallbackLeagues;
  }

  try {
    const parsedValue = JSON.parse(storedValue);

    if (!Array.isArray(parsedValue)) {
      return fallbackLeagues;
    }

    const storedLeagues = uniqueLeaguesById(
      parsedValue
        .map(normalizeStoredLeague)
        .filter((league): league is League => Boolean(league))
        .filter((league) => isPersistentLeagueId(league.id)),
    );
    const storedLeagueIds = new Set(storedLeagues.map((league) => league.id));

    return uniqueLeaguesById([
      ...fallbackLeagues.filter((league) => !storedLeagueIds.has(league.id)),
      ...storedLeagues,
    ]);
  } catch {
    return fallbackLeagues;
  }
}

function mergeLeagues(current: League[], incoming: League[]) {
  return uniqueLeaguesById([...current, ...incoming]);
}

function mergeMemberships(
  current: UserLeagueMembership[],
  incoming: UserLeagueMembership[],
) {
  const items = new Map(
    current.map((membership) => [
      `${membership.userId}:${membership.leagueId}:${membership.playerId}`,
      membership,
    ]),
  );

  incoming.forEach((membership) => {
    items.set(
      `${membership.userId}:${membership.leagueId}:${membership.playerId}`,
      membership,
    );
  });

  return Array.from(items.values());
}

function isValidStoredMembership(
  membership: unknown,
): membership is UserLeagueMembership {
  if (typeof membership !== "object" || membership === null) {
    return false;
  }

  const item = membership as Record<string, unknown>;

  return (
    typeof item.userId === "string" &&
    typeof item.leagueId === "string" &&
    typeof item.playerId === "string" &&
    (item.role === "creator" || item.role === "admin" || item.role === "player")
  );
}

function getBaseRole(leagueId: string, playerId: string): LeagueMemberRole {
  return (
    leagueMembers.find(
      (member) => member.leagueId === leagueId && member.playerId === playerId,
    )?.role ?? "player"
  );
}


function getInitials(name: string) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  return initials || "JG";
}

function slugifyLeagueName(name: string) {
  return (
    name
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "liga"
  );
}

function getRandomCodeSegment(length: number) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const randomValues = new Uint8Array(length);
  window.crypto.getRandomValues(randomValues);

  return Array.from(randomValues)
    .map((value) => alphabet[value % alphabet.length])
    .join("");
}

function getInvitePrefix(leagueId: string) {
  const league = defaultLeagues.find((item) => item.id === leagueId);
  const source = league?.slug ?? leagueId;
  const prefix = source
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 2)
    .toUpperCase();

  return prefix.padEnd(2, "X");
}

function generateInviteCode(leagueId: string, existingCodes: string[]) {
  const normalizedExistingCodes = new Set(
    existingCodes.map(normalizeInviteCode),
  );

  for (let attempt = 0; attempt < 20; attempt += 1) {
    const code = [
      getInvitePrefix(leagueId),
      getRandomCodeSegment(4),
      getRandomCodeSegment(4),
      getRandomCodeSegment(4),
    ].join("-");

    if (!normalizedExistingCodes.has(normalizeInviteCode(code))) {
      return code;
    }
  }

  return [
    getInvitePrefix(leagueId),
    getRandomCodeSegment(6),
    getRandomCodeSegment(6),
    getRandomCodeSegment(6),
  ].join("-");
}

function isSupabaseBackedId(id: string) {
  return supabaseUuidPattern.test(id);
}

function recordSupabaseError(action: string, error: unknown) {
  const details =
    typeof error === "object" && error !== null
      ? error
      : { message: String(error) };

  window.localStorage.setItem(
    "smash-lob-last-supabase-error",
    JSON.stringify({
      action,
      ...details,
      createdAt: new Date().toISOString(),
    }),
  );
}

export function LeagueAccessProvider({ children }: LeagueAccessProviderProps) {
  const { data: session, status: sessionStatus } = useSession();
  const pathname = usePathname();
  const adminSnapshotContext = pathname === "/admin" || pathname.startsWith("/admin/");
  const overviewOnly = pathname === "/leagues";
  const acceptsOverview = overviewOnly || pathname === "/personal-matches" || pathname === "/personal-matches/profile";
  const requiredScope = acceptsOverview ? "overview" : adminSnapshotContext ? "admin" : "full";
  const { hydrateMatches } = useMatchData();
  const {
    hydrateSeasonSnapshot,
    playerProfiles,
    seasonPlayers,
    seasons,
    updatePlayerProfile,
  } = useSeasonSettings();
  const userId = normalizeUserId(session?.user?.email);
  const userDisplayName = session?.user?.name;
  const [isSuperuserFromDb, setIsSuperuserFromDb] = useState(false);
  const [isAppAdminFromDb, setIsAppAdminFromDb] = useState(false);
  const [canCreateLeaguesFromDb, setCanCreateLeaguesFromDb] = useState(false);
  const [isLightCreatorFromDb, setIsLightCreatorFromDb] = useState(false);
  const isSuperuser = Boolean(userId) && isSuperuserFromDb;
  const isAppAdmin = Boolean(userId) && isAppAdminFromDb;
  const canCreateLeagues = Boolean(userId) && canCreateLeaguesFromDb;
  const isLightCreator = canCreateLeagues && isLightCreatorFromDb;
  const [isAdminViewEnabled, setIsAdminViewEnabledState] = useState(
    readStoredAdminViewEnabled,
  );
  const setAdminViewEnabled = useCallback((enabled: boolean) => {
    setIsAdminViewEnabledState(enabled);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(adminViewStorageKey, String(enabled));
    }
  }, []);
  const [leagues, setLeagues] = useState<League[]>(readStoredLeagues);
  const [memberships, setMemberships] = useState<UserLeagueMembership[]>(
    readStoredMemberships,
  );
  const [inviteClaimablePlayerIds, setInviteClaimablePlayerIds] = useState<
    Record<string, string[]>
  >({});
  const [spectatorLeagueIds, setSpectatorLeagueIds] = useState<string[]>([]);
  const [hydration, setHydration] = useState<{ userId: string; scope: "overview" | "full" | "admin"; overview?: LeagueOverview }>();
  const currentHydration = hydration?.userId === userId ? hydration : undefined;
  const overview = overviewOnly ? currentHydration?.overview : undefined;
  const refreshCompactOverview = Boolean(overview);
  const scopeReady = Boolean(currentHydration?.scope === requiredScope || (requiredScope === "overview" && currentHydration?.scope === "full"));
  const isAccessHydrated = sessionStatus === "unauthenticated" || scopeReady;
  const { schedule: preloadLeagueSnapshot, start: startLeagueSnapshot, take: takePreloadedAccess, clear: clearPreloadedAccess } = useLeagueSnapshotPreload(userId);
  const prepareLeagueNavigation = useCallback(() => {
    if (overview) startLeagueSnapshot("high");
  }, [overview, startLeagueSnapshot]);

  function persistLeagues(nextLeaguesInput: League[]) {
    const nextLeagues = uniqueLeaguesById(nextLeaguesInput);

    setLeagues(nextLeagues);
    const customLeagues = nextLeagues.filter(
      (league) =>
        !defaultLeagues.some((defaultLeague) => defaultLeague.id === league.id),
    );
    window.localStorage.setItem(
      leaguesStorageKey,
      JSON.stringify(customLeagues),
    );

    return nextLeagues;
  }
  useEffect(() => {
    // Another account's cached leagues must never be shown to this one.
    if (userId && claimAccountStorage(userId)) window.location.reload();
  }, [userId]);
  const [inviteCodeOverrides, setInviteCodeOverrides] = useState<
    Record<string, string>
  >(readStoredInviteCodes);

  useEffect(() => {
    if (sessionStatus === "loading") {
      return;
    }

    if (!userId || (scopeReady && !refreshCompactOverview)) {
      return;
    }

    let isCancelled = false;
    let isLoadingSnapshot = false;
    const cachedSpectatorLeagueIds = readCachedSpectatorLeagueIds(userId);
    const cachedAccessTimer = refreshCompactOverview ? undefined : window.setTimeout(() => {
      if (!isCancelled) {
        setSpectatorLeagueIds(cachedSpectatorLeagueIds);
      }
    }, 0);

    async function hydrateSupabaseAccess() {
      if (isLoadingSnapshot) return;
      isLoadingSnapshot = true;
      try {
        const preloaded = (await takeEarlyLeagueAccess({ adminContext: adminSnapshotContext, overview: requiredScope === "overview" })) ?? (requiredScope === "full" ? await takePreloadedAccess() : null);
        if (isCancelled) return;
        const snapshot = preloaded ?? await fetchSupabaseLeagueSnapshot({ adminContext: adminSnapshotContext, overview: requiredScope === "overview" });

        if (isCancelled) {
          return;
        }

        setIsSuperuserFromDb(snapshot.isSuperuser);
        setIsAppAdminFromDb(Boolean(snapshot.isAppAdmin));
        setCanCreateLeaguesFromDb(snapshot.canCreateLeagues);
        setIsLightCreatorFromDb(Boolean(snapshot.isLightCreator));
        setSpectatorLeagueIds(snapshot.spectatorLeagueIds);
        writeCachedSpectatorLeagueIds(
          userId as string,
          snapshot.spectatorLeagueIds,
        );

        const fallbackLeagues = isDemoDataEnabled() ? defaultLeagues : [];
        const nextLeagues = mergeLeagues(fallbackLeagues, snapshot.leagues);

        persistLeagues(nextLeagues);
        setMemberships(() => {
          const fallbackMemberships = isDemoDataEnabled()
            ? defaultUserLeagueMemberships
            : [];
          const nextMemberships = mergeMemberships(
            fallbackMemberships,
            snapshot.memberships,
          );

          window.localStorage.setItem(
            storageKey,
            JSON.stringify(nextMemberships),
          );

          return nextMemberships;
        });
        if (!snapshot.overview) {
          hydrateMatches(snapshot.matches);
          hydrateSeasonSnapshot(snapshot.seasonSnapshot);
        }
        setHydration({ userId: userId as string, scope: snapshot.overview ? "overview" : adminSnapshotContext ? "admin" : "full", overview: snapshot.overview });
      } catch (error) {
        const details =
          typeof error === "object" && error !== null
            ? error
            : { message: String(error) };
        window.localStorage.setItem(
          "smash-lob-last-supabase-error",
          JSON.stringify({
            ...details,
            createdAt: new Date().toISOString(),
          }),
        );
        if (!isCancelled && !refreshCompactOverview) setHydration({ userId: userId as string, scope: requiredScope });
      } finally {
        isLoadingSnapshot = false;
      }
    }

    const refreshTimer = refreshCompactOverview ? window.setInterval(() => {
      if (!document.hidden) void hydrateSupabaseAccess();
    }, 60_000) : undefined;
    if (!refreshCompactOverview) void hydrateSupabaseAccess();

    return () => {
      isCancelled = true;
      window.clearTimeout(cachedAccessTimer);
      window.clearInterval(refreshTimer);
    };
  }, [
    adminSnapshotContext,
    refreshCompactOverview,
    requiredScope,
    scopeReady,
    takePreloadedAccess,
    hydrateMatches,
    hydrateSeasonSnapshot,
    sessionStatus,
    userId,
  ]);

  const refreshLeagueAccess = useCallback(async () => {
    if (!userId) {
      return false;
    }

    try {
      clearPreloadedAccess();
      const snapshot = await fetchSupabaseLeagueSnapshot({ adminContext: adminSnapshotContext });
      if (snapshot.overview) return false;
      const fallbackLeagues = isDemoDataEnabled() ? defaultLeagues : [];
      const fallbackMemberships = isDemoDataEnabled()
        ? defaultUserLeagueMemberships
        : [];

      setIsSuperuserFromDb(snapshot.isSuperuser);
      setIsAppAdminFromDb(Boolean(snapshot.isAppAdmin));
      setCanCreateLeaguesFromDb(snapshot.canCreateLeagues);
      setIsLightCreatorFromDb(Boolean(snapshot.isLightCreator));
      setSpectatorLeagueIds(snapshot.spectatorLeagueIds);
      writeCachedSpectatorLeagueIds(userId, snapshot.spectatorLeagueIds);

      setLeagues((currentLeagues) => {
        const nextLeagues = mergeLeagues(
          mergeLeagues(fallbackLeagues, currentLeagues),
          snapshot.leagues,
        );
        const customLeagues = nextLeagues.filter(
          (league) =>
            !defaultLeagues.some(
              (defaultLeague) => defaultLeague.id === league.id,
            ),
        );

        window.localStorage.setItem(
          leaguesStorageKey,
          JSON.stringify(customLeagues),
        );

        return nextLeagues;
      });
      setMemberships((currentMemberships) => {
        const nextMemberships = mergeMemberships(
          mergeMemberships(fallbackMemberships, currentMemberships),
          snapshot.memberships,
        );

        window.localStorage.setItem(
          storageKey,
          JSON.stringify(nextMemberships),
        );

        return nextMemberships;
      });
      hydrateMatches(snapshot.matches);
      hydrateSeasonSnapshot(snapshot.seasonSnapshot);
      setHydration({ userId, scope: adminSnapshotContext ? "admin" : "full" });

      return true;
    } catch (error) {
      recordSupabaseError("refresh-league-access", error);
      return false;
    }
  }, [adminSnapshotContext, clearPreloadedAccess, hydrateMatches, hydrateSeasonSnapshot, userId]);

  useEffect(() => {
    const handleLeagueAccessRefresh = () => {
      void refreshLeagueAccess();
    };

    window.addEventListener(LEAGUE_ACCESS_REFRESH_EVENT, handleLeagueAccessRefresh);
    return () => window.removeEventListener(LEAGUE_ACCESS_REFRESH_EVENT, handleLeagueAccessRefresh);
  }, [refreshLeagueAccess]);

  const persistMemberships = useCallback(
    (nextMemberships: UserLeagueMembership[]) => {
      setMemberships(nextMemberships);
      window.localStorage.setItem(storageKey, JSON.stringify(nextMemberships));
    },
    [],
  );

  const userMemberships = useMemo(() => {
    if (!userId) {
      return [];
    }

    return memberships.filter((membership) => membership.userId === userId);
  }, [memberships, userId]);

  const getLeagueInviteCode = useCallback(
    (leagueId: string) => {
      const league = leagues.find((item) => item.id === leagueId);

      return inviteCodeOverrides[leagueId] ?? league?.inviteCode ?? "";
    },
    [inviteCodeOverrides, leagues],
  );

  const createLeague = useCallback(
    async ({
      name,
      description,
      locations,
      recommendations,
      accentColor,
      modality,
    }: {
      name: string;
      description: string;
      recommendations: string;
      modality?: "individual" | "fixed_pairs";
      accentColor?: string;
      locations: LeagueLocation[];
    }) => {
      if (!userId || !canCreateLeagues) {
        return null;
      }

      const baseSlug = slugifyLeagueName(name);
      const existingSlugs = new Set(leagues.map((league) => league.slug));
      let slug = baseSlug;
      let suffix = 2;

      while (existingSlugs.has(slug)) {
        slug = `${baseSlug}-${suffix}`;
        suffix += 1;
      }

      const inviteCode = generateInviteCode(
        slug,
        leagues.map((league) => getLeagueInviteCode(league.id)),
      );

      try {
        const result = await createSupabaseLeague({
          leagueName: name,
          leagueDescription: description,
          leagueSlug: slug,
          inviteCode,
          locations,
          leagueRecommendations: recommendations.trim(),
          accentColor,
          modality,
        });

        setLeagues((currentLeagues) => {
          const nextLeagues = mergeLeagues(currentLeagues, [result.league]);

          persistLeagues(nextLeagues);

          return nextLeagues;
        });
        const createdMembership = result.membership;

        if (createdMembership) {
          setMemberships((currentMemberships) => {
            const nextMemberships = mergeMemberships(currentMemberships, [
              createdMembership,
            ]);

            window.localStorage.setItem(
              storageKey,
              JSON.stringify(nextMemberships),
            );

            return nextMemberships;
          });
        }
        hydrateSeasonSnapshot(result.seasonSnapshot);

        return result.league;
      } catch (error) {
        const details =
          typeof error === "object" && error !== null
            ? error
            : { message: String(error) };
        window.localStorage.setItem(
          "smash-lob-last-supabase-error",
          JSON.stringify({
            ...details,
            createdAt: new Date().toISOString(),
          }),
        );

        return null;
      }
    },
    [
      canCreateLeagues,
      getLeagueInviteCode,
      hydrateSeasonSnapshot,
      leagues,
      userId,
    ],
  );

  const isPlayerClaimed = useCallback(
    (leagueId: string, playerId: string) =>
      memberships.some(
        (membership) =>
          membership.leagueId === leagueId && membership.playerId === playerId,
      ),
    [memberships],
  );

  const getLeagueWithInviteCode = useCallback(
    (league: League): League => ({
      ...league,
      inviteCode: getLeagueInviteCode(league.id),
    }),
    [getLeagueInviteCode],
  );

  const userLeagues = useMemo(() => {
    if (isSuperuser) {
      return uniqueLeaguesById(leagues).map(getLeagueWithInviteCode);
    }

    const accessibleLeagueIds = new Set([
      ...userMemberships.map((membership) => membership.leagueId),
      ...spectatorLeagueIds,
    ]);
    const accessibleLeagues = leagues.filter((league) =>
      accessibleLeagueIds.has(league.id),
    );

    return uniqueLeaguesById(accessibleLeagues).map(getLeagueWithInviteCode);
  }, [
    getLeagueWithInviteCode,
    isSuperuser,
    leagues,
    spectatorLeagueIds,
    userMemberships,
  ]);

  const getMembershipForLeague = useCallback(
    (leagueId: string) =>
      userMemberships.find((membership) => membership.leagueId === leagueId) ??
      null,
    [userMemberships],
  );

  const regenerateLeagueInviteCode = useCallback(
    async (leagueId: string) => {
      if (!userId) {
        return null;
      }

      const existingCodes = leagues.map((league) =>
        league.id === leagueId
          ? ""
          : (inviteCodeOverrides[league.id] ?? league.inviteCode),
      );
      const code = generateInviteCode(leagueId, existingCodes);

      if (isSupabaseBackedId(leagueId)) {
        try {
          const result = await regenerateSupabaseLeagueInviteCode({
            leagueId,
            code,
            email: userId,
            displayName: userDisplayName,
          });

          setLeagues((currentLeagues) => {
            const nextLeagues = currentLeagues.map((league) =>
              league.id === result.leagueId
                ? {
                    ...league,
                    inviteCode: result.inviteCode,
                  }
                : league,
            );

            persistLeagues(nextLeagues);

            return nextLeagues;
          });

          const nextInviteCodeOverrides = { ...inviteCodeOverrides };
          delete nextInviteCodeOverrides[leagueId];

          setInviteCodeOverrides(nextInviteCodeOverrides);
          window.localStorage.setItem(
            inviteCodesStorageKey,
            JSON.stringify(nextInviteCodeOverrides),
          );

          return result.inviteCode;
        } catch (error) {
          recordSupabaseError("regenerate-invite-code", error);
          return null;
        }
      }

      const nextInviteCodeOverrides = {
        ...inviteCodeOverrides,
        [leagueId]: code,
      };

      setInviteCodeOverrides(nextInviteCodeOverrides);
      window.localStorage.setItem(
        inviteCodesStorageKey,
        JSON.stringify(nextInviteCodeOverrides),
      );

      return code;
    },
    [inviteCodeOverrides, leagues, userDisplayName, userId],
  );

  const updateLeagueDetails = useCallback(
    async (
      leagueId: string,
      details: { name: string; description: string; recommendations: string },
    ) => {
      const name = details.name.trim();
      const description = details.description.trim();
      const recommendations = details.recommendations.trim();

      if (!name) {
        return false;
      }

      if (isSupabaseBackedId(leagueId)) {
        try {
          const result = await updateSupabaseLeagueDetails({
            leagueId,
            name,
            description,
            recommendations,
          });

          setLeagues((currentLeagues) => {
            const nextLeagues = currentLeagues.map((league) =>
              league.id === result.leagueId
                ? {
                    ...league,
                    name: result.name,
                    description: result.description,
                    recommendations: result.recommendations,
                  }
                : league,
            );

            persistLeagues(nextLeagues);

            return nextLeagues;
          });

          return true;
        } catch (error) {
          recordSupabaseError("update-league-details", error);
          return false;
        }
      }

      setLeagues((currentLeagues) => {
        const nextLeagues = currentLeagues.map((league) =>
          league.id === leagueId
            ? {
                ...league,
                name,
                description,
                recommendations,
              }
            : league,
        );

        persistLeagues(nextLeagues);

        return nextLeagues;
      });

      return true;
    },
    [],
  );

  const updateLeagueLogo = useCallback(
    async (leagueId: string, logoUrl: string | null) => {
      if (isSupabaseBackedId(leagueId)) {
        try {
          const result = await updateSupabaseLeagueLogo({
            leagueId,
            logoUrl,
          });

          setLeagues((currentLeagues) => {
            const nextLeagues = currentLeagues.map((league) =>
              league.id === result.leagueId
                ? {
                    ...league,
                    logoUrl: result.logoUrl,
                  }
                : league,
            );

            persistLeagues(nextLeagues);

            return nextLeagues;
          });

          return true;
        } catch (error) {
          recordSupabaseError("update-league-logo", error);
          return false;
        }
      }

      setLeagues((currentLeagues) => {
        const nextLeagues = currentLeagues.map((league) =>
          league.id === leagueId
            ? {
                ...league,
                logoUrl,
              }
            : league,
        );

        persistLeagues(nextLeagues);

        return nextLeagues;
      });

      return true;
    },
    [],
  );

  const updateLeagueAccentColor = useCallback(
    async (leagueId: string, accentColor: string) => {
      const normalizedAccentColor = normalizeAccentColor(accentColor);

      if (isSupabaseBackedId(leagueId)) {
        try {
          const result = await updateSupabaseLeagueAccentColor({
            leagueId,
            accentColor: normalizedAccentColor,
          });

          setLeagues((currentLeagues) => {
            const nextLeagues = currentLeagues.map((league) =>
              league.id === result.leagueId
                ? { ...league, accentColor: normalizeAccentColor(result.accentColor) }
                : league,
            );

            persistLeagues(nextLeagues);
            return nextLeagues;
          });

          return true;
        } catch (error) {
          recordSupabaseError("update-league-accent-color", error);
          return false;
        }
      }

      setLeagues((currentLeagues) => {
        const nextLeagues = currentLeagues.map((league) =>
          league.id === leagueId
            ? { ...league, accentColor: normalizedAccentColor }
            : league,
        );

        persistLeagues(nextLeagues);
        return nextLeagues;
      });

      return true;
    },
    [],
  );

  const updateLeagueLocations = useCallback(
    async (leagueId: string, locations: LeagueLocation[]) => {
      const normalizedLocations = normalizeLeagueLocations(locations);

      if (isSupabaseBackedId(leagueId)) {
        try {
          const result = await updateSupabaseLeagueLocations({
            leagueId,
            locations: normalizedLocations,
          });

          setLeagues((currentLeagues) => {
            const nextLeagues = currentLeagues.map((league) =>
              league.id === result.leagueId
                ? {
                    ...league,
                    locations: result.locations,
                  }
                : league,
            );

            persistLeagues(nextLeagues);

            return nextLeagues;
          });

          return true;
        } catch (error) {
          recordSupabaseError("update-league-locations", error);
          return false;
        }
      }

      setLeagues((currentLeagues) => {
        const nextLeagues = currentLeagues.map((league) =>
          league.id === leagueId
            ? {
                ...league,
                locations: normalizedLocations,
              }
            : league,
        );

        persistLeagues(nextLeagues);

        return nextLeagues;
      });

      return true;
    },
    [],
  );

  const updateLeagueStatusColorsEnabled = useCallback(
    async (leagueId: string, enabled: boolean) => {
      if (isSupabaseBackedId(leagueId)) {
        try {
          const result = await updateSupabaseLeagueStatusColorsEnabled({
            leagueId,
            enabled,
          });

          setLeagues((currentLeagues) => {
            const nextLeagues = currentLeagues.map((league) =>
              league.id === result.leagueId
                ? {
                    ...league,
                    statusColorsEnabled: result.statusColorsEnabled,
                  }
                : league,
            );

            persistLeagues(nextLeagues);

            return nextLeagues;
          });

          return true;
        } catch (error) {
          recordSupabaseError("update-league-status-colors", error);
          return false;
        }
      }

      setLeagues((currentLeagues) => {
        const nextLeagues = currentLeagues.map((league) =>
          league.id === leagueId
            ? {
                ...league,
                statusColorsEnabled: enabled,
              }
            : league,
        );

        persistLeagues(nextLeagues);

        return nextLeagues;
      });

      return true;
    },
    [],
  );


  const updateLeagueShowRankingAvatars = useCallback(
    async (leagueId: string, enabled: boolean) => {
      if (isSupabaseBackedId(leagueId)) {
        try {
          const result = await updateSupabaseLeagueShowRankingAvatars({
            leagueId,
            enabled,
          });

          setLeagues((currentLeagues) => {
            const nextLeagues = currentLeagues.map((league) =>
              league.id === result.leagueId
                ? {
                    ...league,
                    showRankingAvatars: result.showRankingAvatars,
                  }
                : league,
            );

            persistLeagues(nextLeagues);

            return nextLeagues;
          });

          return true;
        } catch (error) {
          recordSupabaseError("update-league-ranking-avatars", error);
          return false;
        }
      }

      setLeagues((currentLeagues) => {
        const nextLeagues = currentLeagues.map((league) =>
          league.id === leagueId
            ? {
                ...league,
                showRankingAvatars: enabled,
              }
            : league,
        );

        persistLeagues(nextLeagues);

        return nextLeagues;
      });

      return true;
    },
    [],
  );

  const updateLeagueShowHistoricalProfileStats = useCallback(
    async (leagueId: string, enabled: boolean) => {
      if (isSupabaseBackedId(leagueId)) {
        try {
          const result = await updateSupabaseLeagueShowHistoricalProfileStats({
            leagueId,
            enabled,
          });

          setLeagues((currentLeagues) => {
            const nextLeagues = currentLeagues.map((league) =>
              league.id === result.leagueId
                ? {
                    ...league,
                    showHistoricalProfileStats:
                      result.showHistoricalProfileStats,
                  }
                : league,
            );

            persistLeagues(nextLeagues);

            return nextLeagues;
          });

          return true;
        } catch (error) {
          recordSupabaseError("update-league-profile-history", error);
          return false;
        }
      }

      setLeagues((currentLeagues) => {
        const nextLeagues = currentLeagues.map((league) =>
          league.id === leagueId
            ? {
                ...league,
                showHistoricalProfileStats: enabled,
              }
            : league,
        );

        persistLeagues(nextLeagues);

        return nextLeagues;
      });

      return true;
    },
    [],
  );

  const deleteLeague = useCallback(
    async (leagueId: string) => {
      if (!userId) {
        return false;
      }

      const membership = memberships.find(
        (item) => item.userId === userId && item.leagueId === leagueId,
      );

      if (membership?.role !== "creator") {
        return false;
      }

      if (isSupabaseBackedId(leagueId)) {
        try {
          await deleteSupabaseLeague({
            leagueId,
            email: userId,
            displayName: userDisplayName,
          });
        } catch (error) {
          recordSupabaseError("delete-league", error);
          return false;
        }
      }

      setLeagues((currentLeagues) => {
        const nextLeagues = currentLeagues.filter(
          (league) => league.id !== leagueId,
        );

        persistLeagues(nextLeagues);

        return nextLeagues;
      });
      persistMemberships(
        memberships.filter((membership) => membership.leagueId !== leagueId),
      );
      setInviteCodeOverrides((currentInviteCodeOverrides) => {
        const nextInviteCodeOverrides = { ...currentInviteCodeOverrides };
        delete nextInviteCodeOverrides[leagueId];

        window.localStorage.setItem(
          inviteCodesStorageKey,
          JSON.stringify(nextInviteCodeOverrides),
        );

        return nextInviteCodeOverrides;
      });
      window.localStorage.removeItem("smash-lob-active-league");

      return true;
    },
    [memberships, persistMemberships, userDisplayName, userId],
  );

  const fetchLeagueUsers = useCallback(async (leagueId: string) => {
    try {
      return await fetchSupabaseLeagueUsers(leagueId);
    } catch (error) {
      recordSupabaseError("fetch-league-users", error);
      return [];
    }
  }, []);

  const updateLeagueUserRole = useCallback(
    async (
      leagueId: string,
      playerId: string,
      role: Extract<LeagueMemberRole, "admin" | "player">,
    ) => {
      try {
        const result = await updateSupabaseLeagueMembershipRole({
          leagueId,
          playerId,
          role,
        });

        setMemberships((currentMemberships) => {
          const nextMemberships = mergeMemberships(
            currentMemberships.filter(
              (membership) =>
                !(
                  membership.leagueId === leagueId &&
                  membership.playerId === playerId &&
                  membership.userId === claimedMembershipUserId
                ),
            ),
            [result],
          );

          window.localStorage.setItem(
            storageKey,
            JSON.stringify(nextMemberships),
          );

          return nextMemberships;
        });

        return true;
      } catch (error) {
        recordSupabaseError("update-league-user-role", error);
        return false;
      }
    },
    [],
  );

  const unlinkLeaguePlayerAccount = useCallback(
    async (leagueId: string, playerId: string) => {
      try {
        if (
          isSupabaseBackedId(leagueId) &&
          isSupabaseBackedId(playerId)
        ) {
          await unlinkSupabaseLeagueMembership({ leagueId, playerId });
        }

        setMemberships((currentMemberships) => {
          const nextMemberships = currentMemberships.filter(
            (membership) =>
              !(
                membership.leagueId === leagueId &&
                membership.playerId === playerId
              ),
          );

          window.localStorage.setItem(
            storageKey,
            JSON.stringify(nextMemberships),
          );

          return nextMemberships;
        });

        await refreshLeagueAccess();
        return true;
      } catch (error) {
        recordSupabaseError("unlink-league-player-account", error);
        return false;
      }
    },
    [refreshLeagueAccess],
  );

  const updateLeaguePlayerName = useCallback(
    async (leagueId: string, playerId: string, displayName: string) => {
      const cleanName = displayName.trim();

      if (!cleanName) {
        return false;
      }

      if (!isSupabaseBackedId(leagueId) || !isSupabaseBackedId(playerId)) {
        updatePlayerProfile({
          playerId,
          displayName: cleanName,
          avatarInitials: getInitials(cleanName),
        });

        return true;
      }

      try {
        const result = await updateSupabasePlayerDisplayName({
          leagueId,
          playerId,
          displayName: cleanName,
        });

        updatePlayerProfile(result);

        return true;
      } catch (error) {
        recordSupabaseError("update-league-player-name", error);
        return false;
      }
    },
    [updatePlayerProfile],
  );

  const getLeagueByInviteCode = useCallback(
    (code: string) => {
      const normalizedCode = normalizeInviteCode(code);

      const league = leagues.find(
        (item) =>
          normalizeInviteCode(getLeagueInviteCode(item.id)) === normalizedCode,
      );

      return league ? getLeagueWithInviteCode(league) : null;
    },
    [getLeagueInviteCode, getLeagueWithInviteCode, leagues],
  );

  const resolveLeagueInvite = useCallback(
    async (code: string, leagueIdHint?: string | null) => {
      const localLeague = getLeagueByInviteCode(code);

      try {
        const snapshot = await fetchSupabaseInviteSnapshot(code, leagueIdHint);

        if (!snapshot) {
          return localLeague;
        }

        setLeagues((currentLeagues) => {
          const nextLeagues = mergeLeagues(currentLeagues, [snapshot.league]);

          persistLeagues(nextLeagues);

          return nextLeagues;
        });
        setMemberships((currentMemberships) =>
          mergeMemberships(currentMemberships, snapshot.claimedMemberships),
        );
        setInviteClaimablePlayerIds((current) => ({
          ...current,
          [snapshot.league.id]: snapshot.claimablePlayerIds,
        }));
        hydrateMatches(snapshot.matches);
        hydrateSeasonSnapshot(snapshot.seasonSnapshot);

        return snapshot.league;
      } catch (error) {
        recordSupabaseError("resolve-league-invite", error);
        return localLeague;
      }
    },
    [getLeagueByInviteCode, hydrateMatches, hydrateSeasonSnapshot],
  );

  const getUnclaimedPlayersForLeague = useCallback(
    (leagueId: string) => {
      const claimedPlayerIds = new Set(
        memberships
          .filter((membership) => membership.leagueId === leagueId)
          .map((membership) => membership.playerId),
      );
      const league = leagues.find((item) => item.id === leagueId);
      const latestLeagueSeason = [...seasons]
        .filter((season) => season.leagueId === leagueId)
        .at(-1);
      const joinableSeasonId =
        league?.activeSeasonId || latestLeagueSeason?.id || "";
      const joinableSeasonPlayerIds = new Set([
        ...(joinableSeasonId
          ? seasonPlayers
              .filter(
                (seasonPlayer) =>
                  seasonPlayer.seasonId === joinableSeasonId &&
                  seasonPlayer.status !== "withdrawn",
              )
              .map((seasonPlayer) => seasonPlayer.playerId)
          : []),
        ...(inviteClaimablePlayerIds[leagueId] ?? []),
      ]);

      return playerProfiles.filter((player) => {
        if (player.leagueId !== leagueId || claimedPlayerIds.has(player.id)) {
          return false;
        }

        if (joinableSeasonPlayerIds.size > 0) {
          return joinableSeasonPlayerIds.has(player.id);
        }

        return true;
      });
    },
    [
      inviteClaimablePlayerIds,
      leagues,
      memberships,
      playerProfiles,
      seasonPlayers,
      seasons,
    ],
  );

  const claimPlayer = useCallback(
    async (
      leagueId: string,
      playerId: string,
      inviteCode?: string,
      historicalPlayerId?: string | null,
      partnerPlayerId?: string | null,
    ): Promise<ClaimResult> => {
      if (!userId) {
        return { ok: false, error: "already-in-league" };
      }

      const alreadyInLeague = memberships.some(
        (membership) =>
          membership.userId === userId && membership.leagueId === leagueId,
      );

      if (alreadyInLeague) {
        return { ok: false, error: "already-in-league" };
      }

      const isSelfRegistrationClaim = playerId === "__self_registration__";
      const playerAlreadyClaimed =
        !isSelfRegistrationClaim &&
        memberships.some(
          (membership) =>
            membership.leagueId === leagueId && membership.playerId === playerId,
        );

      if (playerAlreadyClaimed) {
        return { ok: false, error: "player-already-claimed" };
      }

      if (
        isSupabaseBackedId(leagueId) &&
        (isSupabaseBackedId(playerId) || isSelfRegistrationClaim)
      ) {
        try {
          const result = await claimSupabasePlayer({
            code: inviteCode ?? getLeagueInviteCode(leagueId),
            leagueId,
            playerId: isSelfRegistrationClaim ? undefined : playerId,
            partnerPlayerId: isSelfRegistrationClaim ? partnerPlayerId : undefined,
            historicalPlayerId: isSelfRegistrationClaim
              ? historicalPlayerId
              : null,
          });

          if (result.ok) {
            const normalizedMembership = {
              ...result.membership,
              userId,
            };

            persistMemberships(
              mergeMemberships(memberships, [normalizedMembership]),
            );
            void refreshLeagueAccess();

            return { ok: true, membership: normalizedMembership };
          }

          return result;
        } catch (error) {
          recordSupabaseError("claim-player", error);
          return { ok: false, error: "player-already-claimed" };
        }
      }

      const membership = {
        userId,
        leagueId,
        playerId,
        role: getBaseRole(leagueId, playerId),
      };

      persistMemberships([...memberships, membership]);

      return { ok: true, membership };
    },
    [
      getLeagueInviteCode,
      memberships,
      persistMemberships,
      refreshLeagueAccess,
      userId,
    ],
  );

  const linkCurrentUserToLeaguePlayer = useCallback(
    (leagueId: string, playerId: string) => {
      if (!userId || !playerId) {
        return;
      }

      setMemberships((currentMemberships) => {
        const currentMembership = currentMemberships.find(
          (membership) =>
            membership.userId === userId && membership.leagueId === leagueId,
        );
        const linkedMembership: UserLeagueMembership = {
          userId,
          leagueId,
          playerId,
          role: currentMembership?.role ?? getBaseRole(leagueId, playerId),
        };
        const nextMemberships = mergeMemberships(
          currentMemberships.filter(
            (membership) =>
              !(
                membership.userId === userId && membership.leagueId === leagueId
              ),
          ),
          [linkedMembership],
        );

        window.localStorage.setItem(
          storageKey,
          JSON.stringify(nextMemberships),
        );

        return nextMemberships;
      });
    },
    [userId],
  );

  const isLeagueSpectator = useCallback(
    (leagueId: string) =>
      !getMembershipForLeague(leagueId) && spectatorLeagueIds.includes(leagueId),
    [getMembershipForLeague, spectatorLeagueIds],
  );

  const canShareSpectatorInvite = useCallback(
    (leagueId: string) =>
      isSuperuser || Boolean(getMembershipForLeague(leagueId)),
    [getMembershipForLeague, isSuperuser],
  );

  const canAccessLeague = useCallback(
    (leagueId: string) =>
      isSuperuser ||
      Boolean(getMembershipForLeague(leagueId)) ||
      spectatorLeagueIds.includes(leagueId),
    [getMembershipForLeague, isSuperuser, spectatorLeagueIds],
  );

  const hasLeagueAdminRole = useCallback(
    (leagueId: string) => {
      if (isSuperuser) {
        return true;
      }

      const membership = getMembershipForLeague(leagueId);

      return Boolean(membership && adminRoles.includes(membership.role));
    },
    [getMembershipForLeague, isSuperuser],
  );

  const getLeagueExperienceMode = useCallback(
    (leagueId: string): LeagueExperienceMode => {
      if (isSuperuser && !getMembershipForLeague(leagueId)) return "admin"
      const membership = getMembershipForLeague(leagueId)
      if (!membership || !adminRoles.includes(membership.role)) return "player"
      return membership.experienceMode === "player" ||
        membership.experienceMode === "player_experience"
        ? membership.experienceMode
        : "admin"
    },
    [getMembershipForLeague, isSuperuser],
  )

  const usesPlayerExperience = useCallback(
    (leagueId: string) => getLeagueExperienceMode(leagueId) !== "admin",
    [getLeagueExperienceMode],
  )

  const canAccessLeagueAdminTools = useCallback(
    (leagueId: string) =>
      hasLeagueAdminRole(leagueId) && getLeagueExperienceMode(leagueId) !== "player",
    [getLeagueExperienceMode, hasLeagueAdminRole],
  )

  const isLeagueAdmin = useCallback(
    (leagueId: string) => {
      if (!hasLeagueAdminRole(leagueId)) return false
      const mode = getLeagueExperienceMode(leagueId)
      return mode === "admin" || (mode === "player_experience" && adminSnapshotContext)
    },
    [adminSnapshotContext, getLeagueExperienceMode, hasLeagueAdminRole],
  )

  const isLeagueCreator = useCallback(
    (leagueId: string) => {
      if (getLeagueExperienceMode(leagueId) === "player") return false
      if (isSuperuser) return true
      const membership = getMembershipForLeague(leagueId)
      return membership?.role === "creator"
    },
    [getLeagueExperienceMode, getMembershipForLeague, isSuperuser],
  )

  const setLeagueExperienceMode = useCallback(
    async (leagueId: string, mode: LeagueExperienceMode) => {
      if (!hasLeagueAdminRole(leagueId)) return false

      try {
        if (isPersistentLeagueId(leagueId) && !isDemoDataEnabled()) {
          await updateSupabaseLeagueExperienceMode({ leagueId, mode })
        }

        setMemberships((currentMemberships) => {
          const nextMemberships = currentMemberships.map((membership) =>
            membership.leagueId === leagueId && membership.userId === userId
              ? { ...membership, experienceMode: mode }
              : membership,
          )
          if (typeof window !== "undefined") {
            window.localStorage.setItem(storageKey, JSON.stringify(nextMemberships))
          }
          return nextMemberships
        })

        if (isPersistentLeagueId(leagueId) && !isDemoDataEnabled()) {
          window.setTimeout(() => { void refreshLeagueAccess() }, 0)
        }
        return true
      } catch (error) {
        recordSupabaseError("update-league-experience-mode", error)
        return false
      }
    },
    [hasLeagueAdminRole, refreshLeagueAccess, userId],
  )

  const value = useMemo(
    () => ({
      userId,
      isSuperuser,
      isAppAdmin,
      canCreateLeagues,
      isLightCreator,
      isAdminViewEnabled,
      setAdminViewEnabled,
      getLeagueExperienceMode,
      setLeagueExperienceMode,
      usesPlayerExperience,
      canAccessLeagueAdminTools,
      leagues,
      userMemberships,
      spectatorLeagueIds,
      isAccessHydrated,
      overview,
      preloadLeagueSnapshot,
      prepareLeagueNavigation,
      userLeagues,
      refreshLeagueAccess,
      createLeague,
      getMembershipForLeague,
      getLeagueInviteCode,
      isPlayerClaimed,
      regenerateLeagueInviteCode,
      updateLeagueDetails,
      updateLeagueAccentColor,
      updateLeagueLogo,
      updateLeagueLocations,
      updateLeagueStatusColorsEnabled,
      updateLeagueShowRankingAvatars,
      updateLeagueShowHistoricalProfileStats,
      deleteLeague,
      fetchLeagueUsers,
      updateLeagueUserRole,
      unlinkLeaguePlayerAccount,
      updateLeaguePlayerName,
      getLeagueByInviteCode,
      resolveLeagueInvite,
      getUnclaimedPlayersForLeague,
      claimPlayer,
      linkCurrentUserToLeaguePlayer,
      canAccessLeague,
      isLeagueSpectator,
      canShareSpectatorInvite,
      isLeagueAdmin,
      hasLeagueAdminRole,
      isLeagueCreator,
    }),
    [
      canAccessLeague,
      canAccessLeagueAdminTools,
      canShareSpectatorInvite,
      createLeague,
      claimPlayer,
      deleteLeague,
      fetchLeagueUsers,
      updateLeagueUserRole,
      unlinkLeaguePlayerAccount,
      updateLeaguePlayerName,
      getLeagueByInviteCode,
      getLeagueExperienceMode,
      setLeagueExperienceMode,
      usesPlayerExperience,
      getLeagueInviteCode,
      getMembershipForLeague,
      getUnclaimedPlayersForLeague,
      isPlayerClaimed,
      linkCurrentUserToLeaguePlayer,
      regenerateLeagueInviteCode,
      updateLeagueDetails,
      updateLeagueAccentColor,
      updateLeagueLogo,
      updateLeagueLocations,
      updateLeagueStatusColorsEnabled,
      updateLeagueShowRankingAvatars,
      updateLeagueShowHistoricalProfileStats,
      resolveLeagueInvite,
      refreshLeagueAccess,
      isLeagueAdmin,
      isLeagueSpectator,
      hasLeagueAdminRole,
      isLeagueCreator,
      isSuperuser,
      isAppAdmin,
      canCreateLeagues,
      isLightCreator,
      isAdminViewEnabled,
      setAdminViewEnabled,
      leagues,
      spectatorLeagueIds,
      isAccessHydrated,
      overview,
      preloadLeagueSnapshot,
      prepareLeagueNavigation,
      userId,
      userLeagues,
      userMemberships,
    ],
  );

  return (
    <LeagueAccessContext.Provider value={value}>
      {children}
    </LeagueAccessContext.Provider>
  );
}

export function useLeagueAccess() {
  const context = useContext(LeagueAccessContext);

  if (!context) {
    throw new Error("useLeagueAccess must be used inside LeagueAccessProvider");
  }

  return context;
}
