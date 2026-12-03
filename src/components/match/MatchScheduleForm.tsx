"use client";

import { type FormEvent, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FloatingDialog, DialogCloseButton } from "@/components/ui/FloatingDialog";
import type { PlayerProfile } from "@/data/fakeData";
import { useMatchData } from "@/context/MatchDataProvider";
import { MatchAvailabilitySuggestions } from "@/components/match/MatchAvailabilitySuggestions";
import { AppCard } from "@/components/ui/AppCard";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { DirectionsPicker } from "@/components/ui/DirectionsPicker";
import { matchPrimaryButton, matchSecondaryButton, matchDestructiveButton, matchToggleClass } from "./matchPanelStyles";
import { useI18n } from "@/i18n/I18nProvider";
import { getIntlLocale } from "@/i18n/localeFormatting";
import type { Locale } from "@/i18n/translations";
import {
  ACCESS_PIN_MAX_LENGTH,
  cleanAccessPin,
  createLeagueLocation,
  createScheduledLeagueLocationValue,
  findLeagueLocationByScheduleLocation,
  getLeagueLocationIdentityKey,
  getLeagueLocationCourts,
  getLeagueLocationMapsUrl,
  getLeagueLocationCompactText,
  getLeagueLocationSubtitle,
  getLeagueLocationTownNameLabel,
  getScheduleLocationFallbackText,
  getScheduleLocationMapsUrl,
  normalizeLeagueLocations,
  normalizeMapsUrl,
  sortLeagueLocationsByTownNameLabel,
  type LeagueLocation,
} from "@/lib/leagueLocations";
import { isDateTimeInsideRoundWindow } from "@/lib/rounds";
import {
  dateTimeLocalToUtcIso,
  formatMatchScheduleLongLabel,
  formatNextFullHourForDateTimeInput,
  formatScheduleForDateTimeInput,
} from "@/lib/matchScheduleTime";

function capitalizeFirstLetter(value: string | null | undefined, locale: Locale) {
  const cleanValue = value?.trim();

  if (!cleanValue) {
    return value ?? null;
  }

  return cleanValue.charAt(0).toLocaleUpperCase(getIntlLocale(locale)) + cleanValue.slice(1);
}

type MatchScheduleActions = {
  update?: (input: { scheduledAt: string; location: string }) => Promise<boolean>;
  postpone?: () => Promise<boolean>;
  clear?: () => Promise<boolean>;
};

type MatchScheduleFormProps = {
  matchId: string;
  leagueId: string;
  seasonId: string;
  status: string;
  scheduledAt: string | null;
  dateLabel: string | null;
  location: string | null;
  availableLocations: LeagueLocation[];
  playerIds: string[];
  players: PlayerProfile[];
  roundStartsAt: string | null;
  roundEndsAt: string | null;
  canManage: boolean;
  canClearSchedule?: boolean;
  calendarAction?: ReactNode;
  coordinationAction?: ReactNode;
  availabilityRecommendationsEnabled?: boolean;
  allowPostpone?: boolean;
  actions?: MatchScheduleActions;
  /** Inside a bottom sheet: no card and no heading of its own, the sheet title is the heading. */
  embedded?: boolean;
  /** League: edit, postpone and clear live in the actions menu of the screen, not in this panel. */
  actionsInMenu?: boolean;
  /** The manage sheet: the schedule as in the detail screen, with edit, postpone and clear underneath. */
  manage?: boolean;
};

const otherLocationValue = "__other__";

export function MatchScheduleForm({
  matchId,
  leagueId,
  seasonId,
  status,
  scheduledAt,
  dateLabel,
  location,
  availableLocations,
  playerIds,
  players,
  roundStartsAt,
  roundEndsAt,
  canManage,
  canClearSchedule = false,
  calendarAction,
  coordinationAction,
  availabilityRecommendationsEnabled = false,
  allowPostpone = true,
  actions,
  embedded = false,
  actionsInMenu = false,
  manage = false,
}: MatchScheduleFormProps) {
  const { tx, t, locale } = useI18n();
  const { updateMatchSchedule, postponeMatch, clearMatchSchedule } = useMatchData();
  const [addedLeagueLocations, setAddedLeagueLocations] = useState<LeagueLocation[]>([]);
  const [globalLocations, setGlobalLocations] = useState<LeagueLocation[]>([]);
  const [loadingGlobalLocations, setLoadingGlobalLocations] = useState(true);
  const [locationSearch, setLocationSearch] = useState("");
  const [isLocationPickerOpen, setIsLocationPickerOpen] = useState(false);
  const locationSearchInputRef = useRef<HTMLInputElement>(null);
  const [isAddingLeagueLocation, setIsAddingLeagueLocation] = useState(false);
  const [newLocationName, setNewLocationName] = useState("");
  const [newLocationTown, setNewLocationTown] = useState("");
  const [newLocationAddress, setNewLocationAddress] = useState("");
  const [newLocationCourtCount, setNewLocationCourtCount] = useState("");
  const [newLocationRequiresPin, setNewLocationRequiresPin] = useState(false);
  const [isSavingLocation, setIsSavingLocation] = useState(false);

  const recommendedLocations = useMemo(
    () =>
      sortLeagueLocationsByTownNameLabel(
        normalizeLeagueLocations(availableLocations),
      ),
    [availableLocations],
  );
  const recommendedIdentityKeys = useMemo(
    () =>
      new Set(
        recommendedLocations.map((recommendedLocation) =>
          getLeagueLocationIdentityKey(recommendedLocation),
        ),
      ),
    [recommendedLocations],
  );
  const normalizedAvailableLocations = useMemo(
    () =>
      sortLeagueLocationsByTownNameLabel(
        normalizeLeagueLocations([
          ...globalLocations,
          ...availableLocations,
          ...addedLeagueLocations,
        ]),
      ),
    [addedLeagueLocations, availableLocations, globalLocations],
  );
  const hasAvailableLocations = normalizedAvailableLocations.length > 0;
  const filteredAvailableLocations = useMemo(() => {
    const query = locationSearch.trim().toLocaleLowerCase("es-ES");
    if (!query) return normalizedAvailableLocations;
    return normalizedAvailableLocations.filter((availableLocation) =>
      [
        getLeagueLocationTownNameLabel(availableLocation),
        getLeagueLocationSubtitle(availableLocation),
        availableLocation.address,
        availableLocation.town,
      ]
        .filter((value): value is string => Boolean(value))
        .some((value) => value.toLocaleLowerCase("es-ES").includes(query)),
    );
  }, [locationSearch, normalizedAvailableLocations]);
  const recommendedFilteredLocations = useMemo(
    () =>
      filteredAvailableLocations.filter((availableLocation) =>
        recommendedIdentityKeys.has(getLeagueLocationIdentityKey(availableLocation)),
      ),
    [filteredAvailableLocations, recommendedIdentityKeys],
  );
  const otherFilteredLocations = useMemo(
    () =>
      filteredAvailableLocations.filter(
        (availableLocation) =>
          !recommendedIdentityKeys.has(getLeagueLocationIdentityKey(availableLocation)),
      ),
    [filteredAvailableLocations, recommendedIdentityKeys],
  );

  const isFinished = status === "finished";
  const isPostponed = status === "postponed";
  const hasSchedule =
    !isPostponed && Boolean(scheduledAt || dateLabel || location);
  const isUnscheduled =
    (status === "scheduling" || (isFinished && canManage)) && !hasSchedule;

  const scheduledLeagueLocation = findLeagueLocationByScheduleLocation({
    locations: normalizedAvailableLocations,
    scheduleLocation: location,
  });

  const initialLocationValue = scheduledLeagueLocation
    ? scheduledLeagueLocation.id
    : hasSchedule && location
      ? otherLocationValue
      : "";

  const [isPanelOpen, setIsPanelOpen] = useState(
    isUnscheduled || manage || (isPostponed && canManage),
  );
  const [editingRequested, setIsEditing] = useState(isUnscheduled && canManage);
  const [manualScheduleRequested, setManualScheduleRequested] = useState(false);
  const isEditing = editingRequested && (!coordinationAction || manualScheduleRequested);
  const [scheduledAtValue, setScheduledAtValue] = useState(
    hasSchedule ? formatScheduleForDateTimeInput(scheduledAt) : "",
  );
  const hasInitializedDefaultSchedule = useRef(false);
  const autoScheduledAtValueRef = useRef<string | null>(null);
  const hasUserChangedScheduledAtRef = useRef(false);
  const [selectedLocation, setSelectedLocation] =
    useState(initialLocationValue);
  const [selectedCourt, setSelectedCourt] = useState(
    scheduledLeagueLocation?.selectedCourt ?? "",
  );
  const [accessPin, setAccessPin] = useState(scheduledLeagueLocation?.accessPin ?? "");
  const [customLocation, setCustomLocation] = useState(
    hasSchedule && location && !scheduledLeagueLocation
      ? (getScheduleLocationFallbackText(location) ?? "")
      : "",
  );
  const [isSaving, setIsSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    fetch("/api/locations", { cache: "no-store" })
      .then(async (response) => {
        const payload = (await response.json()) as { locations?: LeagueLocation[] };
        if (!response.ok) throw new Error("global_locations_lookup_failed");
        return sortLeagueLocationsByTownNameLabel(
          normalizeLeagueLocations(payload.locations ?? []),
        );
      })
      .then((locations) => {
        if (cancelled) return;
        setGlobalLocations(locations);
        const scheduledGlobalLocation = findLeagueLocationByScheduleLocation({
          locations,
          scheduleLocation: location,
        });
        if (scheduledGlobalLocation) {
          setSelectedLocation((current) =>
            !current || current === otherLocationValue
              ? scheduledGlobalLocation.id
              : current,
          );
          setSelectedCourt(
            (current) => current || scheduledGlobalLocation.selectedCourt || "",
          );
          setAccessPin((current) => current || scheduledGlobalLocation.accessPin || "");
        }
      })
      .catch(() => {
        if (!cancelled) setGlobalLocations([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingGlobalLocations(false);
      });

    return () => {
      cancelled = true;
    };
  }, [location]);

  useEffect(() => {
    if (!isLocationPickerOpen) return;
    const frame = window.requestAnimationFrame(() => locationSearchInputRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [isLocationPickerOpen]);

  const applyAutomaticScheduledAtValue = useCallback(
    (nextValue: string) => {
      if (
        isFinished ||
        hasSchedule ||
        !isEditing ||
        hasUserChangedScheduledAtRef.current
      ) {
        return;
      }

      setScheduledAtValue((currentValue) => {
        const cleanCurrentValue = currentValue.trim();

        if (
          cleanCurrentValue &&
          cleanCurrentValue !== autoScheduledAtValueRef.current
        ) {
          return currentValue;
        }

        autoScheduledAtValueRef.current = nextValue;
        return nextValue;
      });
    },
    [hasSchedule, isEditing, isFinished],
  );

  useEffect(() => {
    if (
      hasInitializedDefaultSchedule.current ||
      isFinished ||
      hasSchedule ||
      !isEditing
    ) {
      return;
    }

    applyAutomaticScheduledAtValue(formatNextFullHourForDateTimeInput());
    hasInitializedDefaultSchedule.current = true;
  }, [applyAutomaticScheduledAtValue, hasSchedule, isEditing, isFinished]);

  const selectedLeagueLocation = normalizedAvailableLocations.find(
    (availableLocation) => availableLocation.id === selectedLocation,
  );
  const selectedLocationLabel = selectedLeagueLocation
    ? getLeagueLocationTownNameLabel(selectedLeagueLocation)
    : selectedLocation === otherLocationValue
      ? customLocation.trim() || "Otra ubicación"
      : tx("Seleccionar ubicación");
  const selectedLocationCourts = selectedLeagueLocation
    ? getLeagueLocationCourts(selectedLeagueLocation)
    : [];
  const shouldSelectCourt = selectedLocationCourts.length > 0;

  const finalLocation = useMemo(() => {
    if (selectedLocation === otherLocationValue) {
      return customLocation.trim();
    }

    const leagueLocation = normalizedAvailableLocations.find(
      (availableLocation) => availableLocation.id === selectedLocation,
    );

    if (!leagueLocation) {
      return selectedLocation.trim();
    }

    return createScheduledLeagueLocationValue(leagueLocation, selectedCourt, accessPin);
  }, [accessPin, customLocation, normalizedAvailableLocations, selectedCourt, selectedLocation]);

  const cleanNewLocationAddress = newLocationAddress.trim();
  const newLocationMapsUrl = normalizeMapsUrl(cleanNewLocationAddress);
  const newLocationDraft = useMemo(
    () =>
      createLeagueLocation({
        name: newLocationName,
        town: newLocationTown,
        address: newLocationMapsUrl ? null : cleanNewLocationAddress,
        courtCount: newLocationCourtCount
          ? Number.parseInt(newLocationCourtCount, 10)
          : null,
        selectedCourt: null,
        googlePlaceId: null,
        googlePlaceName: null,
        googleMapsUrl: newLocationMapsUrl,
        latitude: null,
        longitude: null,
        requiresAccessPin: newLocationRequiresPin,
      }),
    [
      newLocationRequiresPin,
      cleanNewLocationAddress,
      newLocationCourtCount,
      newLocationMapsUrl,
      newLocationName,
      newLocationTown,
    ],
  );

  const canSave =
    canManage &&
    !isSaving &&
    scheduledAtValue.trim().length > 0 &&
    finalLocation.length > 0 &&
    (!shouldSelectCourt || selectedCourt.trim().length > 0);
  const canPostpone =
    allowPostpone &&
    canManage &&
    !isSaving &&
    !isFinished &&
    !isPostponed &&
    hasSchedule;
  const canClearCurrentSchedule =
    canClearSchedule && !isSaving && hasSchedule && !isFinished;
  const canExpandScheduleActions =
    !actionsInMenu && canManage && hasSchedule && !isPostponed;

  const isOutsideRoundWindow =
    scheduledAtValue.trim().length > 0 &&
    !isDateTimeInsideRoundWindow({
      dateTimeValue: scheduledAtValue,
      startsAt: roundStartsAt,
      endsAt: roundEndsAt,
    });

  const displayedLocationText = scheduledLeagueLocation
    ? getLeagueLocationCompactText(scheduledLeagueLocation)
    : getScheduleLocationFallbackText(location);
  const directionsUrl = scheduledLeagueLocation
    ? getLeagueLocationMapsUrl(scheduledLeagueLocation)
    : getScheduleLocationMapsUrl(location);
  const customLocationCheckUrl =
    !hasAvailableLocations && selectedLocation === otherLocationValue
      ? getScheduleLocationMapsUrl(customLocation)
      : null;

  function closeLocationPicker() {
    setIsLocationPickerOpen(false);
    setLocationSearch("");
    setIsAddingLeagueLocation(false);
  }

  function handleLocationChange(value: string) {
    setSelectedLocation(value);
    setActionError(null);
    closeLocationPicker();

    const nextLocation = normalizedAvailableLocations.find(
      (availableLocation) => availableLocation.id === value,
    );
    const nextCourts = nextLocation ? getLeagueLocationCourts(nextLocation) : [];

    setSelectedCourt(nextCourts.length === 1 ? nextCourts[0] : "");
    setAccessPin(nextLocation?.id === scheduledLeagueLocation?.id ? (scheduledLeagueLocation?.accessPin ?? "") : "");
  }

  async function handleCreateLeagueLocation() {
    if (!newLocationDraft || isSavingLocation || isSaving) {
      return;
    }

    const duplicated = normalizedAvailableLocations.some(
      (availableLocation) =>
        getLeagueLocationIdentityKey(availableLocation) ===
        getLeagueLocationIdentityKey(newLocationDraft),
    );

    if (duplicated) {
      setActionError("Esa ubicación ya existe en la app. Búscala y selecciónala.");
      return;
    }

    setIsSavingLocation(true);
    setActionError(null);

    try {
      const response = await fetch("/api/locations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ location: newLocationDraft }),
      });
      const payload = (await response.json().catch(() => null)) as {
        location?: LeagueLocation;
        error?: string;
      } | null;

      if (!response.ok || !payload?.location) {
        throw new Error(payload?.error ?? "global_location_save_failed");
      }

      const savedLocation = { ...payload.location, selectedCourt: null };

      setAddedLeagueLocations((current) =>
        normalizeLeagueLocations([...current, savedLocation]),
      );
      setSelectedLocation(savedLocation.id);
      const courts = getLeagueLocationCourts(savedLocation);
      setSelectedCourt(courts.length === 1 ? courts[0] : "");
      setAccessPin("");
      setLocationSearch("");
      setNewLocationRequiresPin(false);
      setNewLocationName("");
      setNewLocationTown("");
      setNewLocationAddress("");
      setNewLocationCourtCount("");
      setIsAddingLeagueLocation(false);
      setIsLocationPickerOpen(false);
    } catch {
      setActionError(
        "No se ha podido guardar la nueva ubicación. Revisa los datos e inténtalo de nuevo.",
      );
    } finally {
      setIsSavingLocation(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!canManage || !canSave) {
      return;
    }

    setIsSaving(true);
    setActionError(null);

    const scheduleInput = {
      scheduledAt: dateTimeLocalToUtcIso(scheduledAtValue),
      location: finalLocation,
    };
    const saved = actions?.update
      ? await actions.update(scheduleInput)
      : await updateMatchSchedule(matchId, scheduleInput);

    setIsSaving(false);

    if (!saved) {
      setActionError(
        "No se ha podido guardar el horario en la base de datos. Revisa Supabase o el valor smash-lob-last-supabase-error.",
      );
      return;
    }

    setIsEditing(false);
    setIsPanelOpen(false);
  }

  function handleCancel() {
    if (!canManage || isSaving) {
      return;
    }

    setScheduledAtValue(
      hasSchedule ? formatScheduleForDateTimeInput(scheduledAt) : "",
    );
    setSelectedLocation(initialLocationValue);
    setSelectedCourt(scheduledLeagueLocation?.selectedCourt ?? "");
    setAccessPin(scheduledLeagueLocation?.accessPin ?? "");
    setCustomLocation(
      hasSchedule && location && !scheduledLeagueLocation
        ? (getScheduleLocationFallbackText(location) ?? "")
        : "",
    );
    setActionError(null);
    autoScheduledAtValueRef.current = null;
    hasUserChangedScheduledAtRef.current = false;
    setIsEditing(false);

    if (!hasSchedule && !isPostponed) {
      setIsPanelOpen(true);
    }
  }

  async function handlePostpone() {
    if (!canManage || isSaving) {
      return;
    }

    if (!window.confirm(t.matchDetail.postponeConfirm)) {
      return;
    }

    setIsSaving(true);
    setActionError(null);

    const saved = actions?.postpone
      ? await actions.postpone()
      : await postponeMatch(matchId);

    setIsSaving(false);

    if (!saved) {
      setActionError(
        "No se ha podido aplazar el partido en la base de datos. Revisa Supabase o el valor smash-lob-last-supabase-error.",
      );
      return;
    }

    setScheduledAtValue("");
    setSelectedLocation("");
    setSelectedCourt("");
    setCustomLocation("");
    autoScheduledAtValueRef.current = null;
    hasUserChangedScheduledAtRef.current = false;
    setIsEditing(false);
  }

  async function handleClearSchedule() {
    if (!canClearCurrentSchedule) {
      return;
    }

    const confirmed = window.confirm(t.matchDetail.clearScheduleConfirm);

    if (!confirmed) {
      return;
    }

    setIsSaving(true);
    setActionError(null);

    const saved = actions?.clear
      ? await actions.clear()
      : await clearMatchSchedule(matchId);

    setIsSaving(false);

    if (!saved) {
      setActionError(t.matchDetail.clearScheduleError);
      return;
    }

    setScheduledAtValue("");
    setSelectedLocation("");
    setSelectedCourt("");
    setCustomLocation("");
    autoScheduledAtValueRef.current = null;
    hasUserChangedScheduledAtRef.current = false;
    setIsEditing(canManage);
    setIsPanelOpen(true);
  }

  function togglePanel() {
    if (!canExpandScheduleActions || isSaving) {
      return;
    }

    if (isPanelOpen) {
      if (isEditing) {
        handleCancel();
      }
      setIsPanelOpen(false);
      return;
    }

    setIsPanelOpen(true);
  }

  function getTitle() {
    if (isPostponed) {
      return t.matchDetail.postponedTitle;
    }

    if (hasSchedule) {
      return t.matchDetail.schedule;
    }

    return canManage
      ? t.matchDetail.addScheduleTitle
      : t.matchDetail.pendingSchedule;
  }

  function renderLocationOption(availableLocation: LeagueLocation) {
    const selected = selectedLocation === availableLocation.id;
    return (
      <button
        key={availableLocation.id}
        type="button"
        onClick={() => handleLocationChange(availableLocation.id)}
        disabled={isSaving || isSavingLocation}
        className={`w-full rounded-lg border px-2.5 py-2 text-left transition ${
          selected
            ? "border-neutral-950 bg-neutral-950 text-white"
            : "border-neutral-200 bg-white text-neutral-900 active:bg-neutral-50"
        }`}
      >
        <span className="block truncate text-xs font-black">
          {getLeagueLocationTownNameLabel(availableLocation)}
        </span>
        <span
          className={`mt-0.5 block truncate type-caption font-semibold ${
            selected ? "text-neutral-300" : "text-neutral-500"
          }`}
        >
          {getLeagueLocationSubtitle(availableLocation)}
        </span>
      </button>
    );
  }


  const content = (
    <>
      {embedded ? null : canExpandScheduleActions ? (
        <button
          type="button"
          onClick={togglePanel}
          disabled={isSaving}
          aria-expanded={isPanelOpen}
          className="flex w-full items-center justify-between gap-3 px-3 pt-3 text-left transition disabled:text-neutral-400"
        >
          <div className="w-full"><SectionHeader headingTag="span" title={getTitle()} action={<span className={matchToggleClass}>
            <svg
              aria-hidden="true"
              viewBox="0 0 20 20"
              fill="none"
              className={`h-4 w-4 transition-transform ${isPanelOpen ? "rotate-180" : ""}`}
            >
              <path
                d="m6 8 4 4 4-4"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>} /></div>
        </button>
      ) : (
        <div className="flex w-full items-center px-3 pt-3">
          <div className="w-full"><SectionHeader title={getTitle()} /></div>
        </div>
      )}

      {(!embedded || manage) && (hasSchedule || displayedLocationText) ? (
        <div className="px-3 pb-3">
          <div className="rounded-lg bg-neutral-100 px-2.5 py-2 text-sm">
            <p className="text-xs font-semibold leading-5 text-neutral-600">
              {hasSchedule ? formatMatchScheduleLongLabel(scheduledAt, locale) ?? capitalizeFirstLetter(dateLabel, locale) ?? t.matches.pendingDate : isPostponed ? t.matches.pendingReschedule : t.matches.pendingDate}
            </p>
            <p className="mt-1 flex items-start gap-1.5 text-sm font-bold leading-5 text-neutral-950">
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="mt-0.5 h-4 w-4 shrink-0"><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" /><circle cx="12" cy="10" r="2" /></svg>
              <span>{displayedLocationText ?? tx("Lugar pendiente")}</span>
            </p>
            {hasSchedule && scheduledLeagueLocation?.requiresAccessPin && scheduledLeagueLocation.accessPin ? (
              <p data-access-pin className="mt-1 text-sm font-bold leading-5 text-neutral-950">{tx("PIN de acceso")}: <span className="font-black tracking-widest">{scheduledLeagueLocation.accessPin}</span></p>
            ) : null}

            {!isFinished && hasSchedule && (directionsUrl || calendarAction) ? (
              <div className={`mt-2 grid gap-2 [&>*]:min-w-0 ${directionsUrl && calendarAction ? "grid-cols-2" : "grid-cols-1"}`}>
                {directionsUrl ? (
                  <DirectionsPicker
                    mapsUrl={directionsUrl}
                    locationLabel={displayedLocationText ?? tx("Lugar pendiente")}
                    className={`${matchPrimaryButton} flex-1`}
                  />
                ) : null}

                {calendarAction ? calendarAction : null}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {isPanelOpen ? (
        <div
          className={embedded ? "pb-3" : "px-3 pb-3"}
        >
          {canManage && !isEditing ? (
            <div className="flex flex-wrap justify-end gap-1.5">
              {isPostponed ? (
                <button
                  type="button"
                  onClick={() => { setManualScheduleRequested(true); setIsEditing(true) }}
                  disabled={isSaving}
                  className={matchPrimaryButton}
                >
                  {t.matchDetail.rescheduleButton}
                </button>
              ) : hasSchedule ? (
                <>
                  <button
                    type="button"
                    onClick={() => { setManualScheduleRequested(true); setIsEditing(true) }}
                    disabled={isSaving}
                    className={matchSecondaryButton}
                  >
                    {t.matchDetail.editScheduleButton}
                  </button>
                  {!isFinished ? (
                    <button
                      type="button"
                      onClick={handlePostpone}
                      disabled={!canPostpone}
                      className={matchSecondaryButton}
                    >
                      {isSaving
                        ? t.matchDetail.saving
                        : t.matchDetail.postponeButton}
                    </button>
                  ) : null}
                  {canClearCurrentSchedule ? (
                    <button
                      type="button"
                      onClick={handleClearSchedule}
                      disabled={!canClearCurrentSchedule}
                      className={matchDestructiveButton}
                    >
                      {isSaving
                        ? t.matchDetail.clearingSchedule
                        : t.matchDetail.clearScheduleButton}
                    </button>
                  ) : null}
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => { setManualScheduleRequested(true); setIsEditing(true) }}
                  disabled={isSaving}
                  className={coordinationAction ? matchSecondaryButton : matchPrimaryButton}
                >
                  {coordinationAction ? tx("Programar manualmente") : t.matchDetail.addScheduleButton}
                </button>
              )}
            </div>
          ) : null}

          {!hasSchedule && !isEditing && !displayedLocationText ? (
            <div className="rounded-lg bg-neutral-100 px-2.5 py-2 text-sm">
              <p className="font-black text-neutral-950">
                {isPostponed
                  ? t.matches.pendingReschedule
                  : t.matches.pendingDate}
              </p>
              <p className="mt-0.5 text-xs font-semibold text-neutral-600">
                {isPostponed
                  ? t.matches.needsReschedule
                  : t.matchDetail.noScheduleDescription}
              </p>
              {coordinationAction ? <div className="mt-2">{coordinationAction}</div> : null}
            </div>
          ) : null}

          {actionError ? (
            <p className="mt-2 rounded-lg bg-red-50 p-2 text-xs font-semibold text-red-700">
              {tx(actionError)}
            </p>
          ) : null}

          {canManage && isEditing ? (
            <form onSubmit={handleSubmit} className="mt-1.5 space-y-2.5">
              {!isFinished && availabilityRecommendationsEnabled ? (
                <MatchAvailabilitySuggestions
                  matchId={matchId}
                  leagueId={leagueId}
                  seasonId={seasonId}
                  playerIds={playerIds}
                  players={players}
                  roundStartsAt={roundStartsAt}
                  roundEndsAt={roundEndsAt}
                  onUseSuggestion={(dateTimeLocalValue) => {
                    hasUserChangedScheduledAtRef.current = true;
                    autoScheduledAtValueRef.current = null;
                    setScheduledAtValue(dateTimeLocalValue);
                    setActionError(null);

                    window.requestAnimationFrame(() => {
                      window.scrollTo({
                        top: 0,
                        behavior: "smooth",
                      });
                    });
                  }}
                  onDefaultSuggestionReady={applyAutomaticScheduledAtValue}
                />
              ) : null}

              <div className="grid gap-2.5 sm:grid-cols-2">
                <label className="block">
                  <span className="text-xs font-black uppercase tracking-wide text-neutral-600">
                    {t.matchDetail.scheduleDateLabel}
                  </span>

                  <input
                    type="datetime-local"
                    value={scheduledAtValue}
                    onChange={(event) => {
                      hasUserChangedScheduledAtRef.current = true;
                      autoScheduledAtValueRef.current = null;
                      setScheduledAtValue(event.target.value);
                    }}
                    disabled={isSaving}
                    className="mt-1 w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-sm font-semibold text-neutral-900 shadow-sm outline-none focus:border-neutral-400 disabled:bg-neutral-100"
                  />
                </label>

                <div className="min-w-0">
                  <span className="text-xs font-black uppercase tracking-wide text-neutral-600">{t.matchDetail.scheduleLocation}</span>
                  <button type="button" aria-haspopup="dialog" aria-expanded={isLocationPickerOpen} onClick={() => setIsLocationPickerOpen(true)} disabled={isSaving || isSavingLocation} className="mt-1 flex w-full min-w-0 items-center gap-2 rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-left text-sm font-semibold text-neutral-900 shadow-sm transition active:bg-neutral-50 disabled:bg-neutral-100">
                    <span className={`min-w-0 flex-1 truncate ${selectedLocation ? "text-neutral-900" : "text-neutral-400"}`}>{selectedLocationLabel}</span>
                    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-neutral-400" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
                  </button>
                  <FloatingDialog open={isLocationPickerOpen} onClose={closeLocationPicker} title={tx("Buscar ubicación")} variant="search" busy={isSavingLocation}>
<div className="shrink-0 border-b border-neutral-100 px-3 pb-2.5 pt-3">
                        <div className="flex items-center justify-between gap-3"><div><h2>{tx("Seleccionar ubicación")}</h2><p className="type-caption font-semibold text-neutral-400">{tx(`${normalizedAvailableLocations.length} disponibles`)}</p></div><DialogCloseButton onClick={closeLocationPicker} disabled={isSavingLocation} /></div>
                        <div className="mt-2 flex items-center gap-2 rounded-xl border border-neutral-200 bg-neutral-50 px-2.5 focus-within:border-neutral-400 focus-within:bg-white">
                          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-neutral-400" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
                          <input ref={locationSearchInputRef} type="search" value={locationSearch} onChange={(event) => setLocationSearch(event.target.value)} onKeyDown={(event) => { if (event.key === "Escape") closeLocationPicker(); if (event.key === "Enter") event.preventDefault() }} disabled={isSaving || isSavingLocation} placeholder={loadingGlobalLocations ? tx("Cargando ubicaciones...") : tx("Buscar por localidad o nombre...")} className="min-w-0 flex-1 border-0 bg-transparent px-0 py-2.5 text-sm font-semibold outline-none" />
                          {locationSearch ? <button type="button" onClick={() => setLocationSearch("")} aria-label={tx("Borrar búsqueda")} className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-neutral-200 text-center text-xs font-black text-neutral-600">×</button> : null}
                        </div>
                      </div>
                      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
                        {isAddingLeagueLocation ? <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-2.5"><p className="text-sm font-black text-neutral-900">{tx("Nueva ubicación")}</p><p className="mt-0.5 type-caption font-semibold text-neutral-500">{tx("Se guardará en el catálogo global de Smash & Lob.")}</p>
                          <div className="mt-2 grid gap-2 sm:grid-cols-2">
                            <input value={newLocationName} onChange={(event) => setNewLocationName(event.target.value)} placeholder={tx("Nombre del club")} disabled={isSavingLocation} className="rounded-lg border border-neutral-200 bg-white px-2.5 py-2 text-sm font-semibold outline-none focus:border-neutral-400" />
                            <input value={newLocationTown} onChange={(event) => setNewLocationTown(event.target.value)} placeholder={tx("Localidad")} disabled={isSavingLocation} className="rounded-lg border border-neutral-200 bg-white px-2.5 py-2 text-sm font-semibold outline-none focus:border-neutral-400" />
                            <input value={newLocationAddress} onChange={(event) => setNewLocationAddress(event.target.value)} placeholder={tx("Dirección o enlace de Google Maps")} disabled={isSavingLocation} className="rounded-lg border border-neutral-200 bg-white px-2.5 py-2 text-sm font-semibold outline-none focus:border-neutral-400 sm:col-span-2" />
                            <input value={newLocationCourtCount} onChange={(event) => setNewLocationCourtCount(event.target.value.replace(/[^0-9]/g, "").slice(0, 2))} inputMode="numeric" placeholder={tx("Número de pistas (opcional)")} disabled={isSavingLocation} className="rounded-lg border border-neutral-200 bg-white px-2.5 py-2 text-sm font-semibold outline-none focus:border-neutral-400" />
                            <label className="flex min-h-10 items-center gap-2 rounded-lg border border-neutral-200 bg-white px-2.5 py-2 text-sm font-black text-neutral-900 sm:col-span-2"><input type="checkbox" data-location-pin-toggle checked={newLocationRequiresPin} onChange={(event) => setNewLocationRequiresPin(event.target.checked)} disabled={isSavingLocation} className="h-4 w-4 shrink-0" style={{ accentColor: "var(--app-accent, #0a0a0a)" }} />{tx("PIN de acceso")}</label>
                            <button type="button" onClick={handleCreateLeagueLocation} disabled={!newLocationDraft || isSavingLocation} className="inline-flex items-center justify-center rounded-lg bg-neutral-950 px-3 py-2 text-center text-sm font-black text-white disabled:bg-neutral-300">{isSavingLocation ? "Guardando..." : tx("Guardar y seleccionar")}</button>
                          </div>
                        </div> : <>
                          {recommendedLocations.length > 0 && recommendedFilteredLocations.length > 0 ? <div className="mb-2 overflow-hidden rounded-xl border border-neutral-200"><p className="border-b border-neutral-100 bg-neutral-50 px-2.5 py-1.5 type-caption font-black uppercase tracking-wide text-neutral-500">{tx("Recomendadas por la liga")}</p><div className="space-y-1 p-1">{recommendedFilteredLocations.map(renderLocationOption)}</div></div> : null}
                          {!loadingGlobalLocations && recommendedLocations.length > 0 && otherFilteredLocations.length > 0 ? <div className="mb-2 overflow-hidden rounded-xl border border-neutral-200"><p className="border-b border-neutral-100 bg-neutral-50 px-2.5 py-1.5 type-caption font-black uppercase tracking-wide text-neutral-500">{tx("Todas las ubicaciones")}</p><div className="space-y-1 p-1">{otherFilteredLocations.map(renderLocationOption)}</div></div> : null}
                          {!loadingGlobalLocations && recommendedLocations.length === 0 ? <div className="space-y-1">{filteredAvailableLocations.map(renderLocationOption)}</div> : null}
                          {loadingGlobalLocations ? <p className="px-2 py-4 text-center type-caption font-semibold text-neutral-500">{tx("Cargando el catálogo global...")}</p> : null}
                          {!loadingGlobalLocations && filteredAvailableLocations.length === 0 ? <p className="px-2 py-4 text-center type-caption font-semibold text-neutral-500">{tx("No hay ubicaciones que coincidan con la búsqueda.")}</p> : null}
                        </>}
                      </div>
                      <div className="shrink-0 border-t border-neutral-100 bg-white p-2">
                        <button type="button" onClick={() => setIsAddingLeagueLocation((current) => !current)} disabled={isSaving || isSavingLocation} className="flex w-full items-center justify-center rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2.5 text-center text-sm font-black text-neutral-800 disabled:text-neutral-400">{isAddingLeagueLocation ? tx("Cancelar nueva ubicación") : tx("+ Añadir nueva ubicación")}</button>
                      </div>
                    </FloatingDialog>
                </div>
              </div>

              {shouldSelectCourt ? (
                <label className="block">
                  <span className="text-xs font-black uppercase tracking-wide text-neutral-600">
                    {t.matchDetail.scheduleCourt}
                  </span>

                  <select
                    value={selectedCourt}
                    onChange={(event) => setSelectedCourt(event.target.value)}
                    disabled={isSaving}
                    className="mt-1 w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-sm font-semibold text-neutral-900 shadow-sm outline-none focus:border-neutral-400 disabled:bg-neutral-100"
                  >
                    <option value="">
                      {t.matchDetail.scheduleCourtPlaceholder}
                    </option>
                    {selectedLocationCourts.map((court) => (
                      <option key={court} value={court}>
                        {court}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}

              {selectedLeagueLocation?.requiresAccessPin ? (
                <label className="block">
                  <span className="text-xs font-black uppercase tracking-wide text-neutral-600">{tx("PIN de acceso")}</span>
                  <input
                    data-schedule-access-pin
                    value={accessPin}
                    onChange={(event) => setAccessPin(cleanAccessPin(event.target.value) ?? "")}
                    maxLength={ACCESS_PIN_MAX_LENGTH}
                    autoCapitalize="characters"
                    autoComplete="off"
                    disabled={isSaving}
                    placeholder={tx("Hasta 8 caracteres (opcional)")}
                    className="mt-1 w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-sm font-semibold tracking-widest text-neutral-900 shadow-sm outline-none focus:border-neutral-400 disabled:bg-neutral-100"
                  />
                </label>
              ) : null}

              {selectedLocation === otherLocationValue ? (
                <div className="space-y-2">
                  <label className="block">
                    <span className="text-xs font-black uppercase tracking-wide text-neutral-600">
                      {t.matchDetail.customLocation}
                    </span>

                    <input
                      value={customLocation}
                      onChange={(event) => {
                        setCustomLocation(event.target.value);
                        setActionError(null);
                      }}
                      disabled={isSaving}
                      placeholder={t.matchDetail.customLocationPlaceholder}
                      className="mt-1 w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-sm font-semibold text-neutral-900 shadow-sm outline-none focus:border-neutral-400 disabled:bg-neutral-100"
                    />
                  </label>

                  {!hasAvailableLocations ? (
                    customLocationCheckUrl ? (
                      <DirectionsPicker
                        mapsUrl={customLocationCheckUrl}
                        locationLabel={customLocation}
                        triggerLabel={t.matchDetail.checkAddressButton}
                        className="block w-full rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 py-1.5 text-center text-xs font-black text-neutral-800 shadow-sm"
                      />
                    ) : (
                      <button type="button" disabled className="flex w-full items-center justify-center rounded-lg border border-neutral-200 bg-neutral-100 px-2.5 py-1.5 text-center text-xs font-black text-neutral-400">{t.matchDetail.checkAddressButton}</button>
                    )
                  ) : null}
                </div>
              ) : null}

              {isOutsideRoundWindow ? (
                <div className="rounded-lg bg-orange-100 p-2 text-xs text-orange-900">
                  <p className="font-black">{t.rounds.outsideWindowTitle}</p>
                  <p className="mt-0.5 font-semibold">
                    {t.rounds.outsideWindowDescription}
                  </p>
                </div>
              ) : null}

              <div className="flex gap-2">
                {!isFinished && (hasSchedule || isPostponed) ? (
                  <button
                    type="button"
                    onClick={handleCancel}
                    disabled={isSaving}
                    className={`${matchSecondaryButton} flex-1`}
                  >
                    {t.matchDetail.cancelScheduleEdit}
                  </button>
                ) : null}

                <button
                  type="submit"
                  disabled={!canSave}
                  className={`${matchPrimaryButton} flex-1`}
                >
                  {isSaving
                    ? t.matchDetail.saving
                    : hasSchedule || isPostponed
                      ? t.matchDetail.saveScheduleChanges
                      : t.matchDetail.saveSchedule}
                </button>
              </div>
            </form>
          ) : null}
        </div>
      ) : null}
    </>
  );

  return embedded ? <div data-schedule-sheet-form>{content}</div> : <AppCard accentStrip className="app-schedule-card overflow-hidden !p-0">{content}</AppCard>;
}
