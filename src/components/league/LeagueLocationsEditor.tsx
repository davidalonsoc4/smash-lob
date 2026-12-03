"use client";

import { type ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  createLeagueLocation,
  getLeagueLocationIdentityKey,
  getLeagueLocationMapsUrl,
  getLeagueLocationOptionLabel,
  getLeagueLocationSubtitle,
  normalizeMapsUrl,
  sortLeagueLocationsByOptionLabel,
  type LeagueLocation,
} from "@/lib/leagueLocations";
import { useI18n } from "@/i18n/I18nProvider"
import { DirectionsPicker } from "@/components/ui/DirectionsPicker"

type LeagueLocationsEditorProps = {
  locations: LeagueLocation[];
  onChange: (locations: LeagueLocation[]) => void;
  disabled?: boolean;
  copy: {
    emptyLocations: string;
    addLocationTitle: string;
    locationName: string;
    locationPlaceholder: string;
    town: string;
    townPlaceholder: string;
    googleLocation: string;
    googleLocationPlaceholder: string;
    courts: string;
    courtsPlaceholder: string;
    duplicatedLocation: string;
    addLocation: string;
    editLocation: string;
    saveLocation: string;
    cancelLocationEdit: string;
    removeLocation: string;
    openMaps: string;
    searchMaps: string;
    googleApiMissing: string;
  };
};

type SelectedGooglePlace = {
  googlePlaceId: string | null;
  googlePlaceName: string | null;
  address: string | null;
  googleMapsUrl: string | null;
  latitude: number | null;
  longitude: number | null;
};

type GoogleLatLngLike = {
  lat: () => number;
  lng: () => number;
};

type GooglePlaceResultLike = {
  place_id?: string;
  name?: string;
  formatted_address?: string;
  url?: string;
  geometry?: {
    location?: GoogleLatLngLike;
  };
};

type GoogleAutocompleteLike = {
  getPlace: () => GooglePlaceResultLike;
  setFields?: (fields: string[]) => void;
  addListener: (eventName: string, callback: () => void) => void;
};

type GooglePlacesLike = {
  Autocomplete: new (
    input: HTMLInputElement,
    options?: Record<string, unknown>,
  ) => GoogleAutocompleteLike;
};

type GoogleMapsLike = {
  maps?: {
    places?: GooglePlacesLike;
  };
};

declare global {
  interface Window {
    google?: GoogleMapsLike;
    __smashLobGoogleMapsPromise?: Promise<void>;
  }
}

const googleMapsApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
const googleMapsScriptId = "smash-lob-google-maps-places";

function loadGoogleMapsPlaces() {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Window is not available"));
  }

  if (window.google?.maps?.places) {
    return Promise.resolve();
  }

  if (window.__smashLobGoogleMapsPromise) {
    return window.__smashLobGoogleMapsPromise;
  }

  if (!googleMapsApiKey) {
    return Promise.reject(new Error("Missing Google Maps API key"));
  }

  window.__smashLobGoogleMapsPromise = new Promise<void>((resolve, reject) => {
    const existingScript = document.getElementById(googleMapsScriptId);

    if (existingScript) {
      existingScript.addEventListener("load", () => resolve(), { once: true });
      existingScript.addEventListener("error", () => reject(), { once: true });
      return;
    }

    const script = document.createElement("script");
    script.id = googleMapsScriptId;
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
      googleMapsApiKey,
    )}&libraries=places&v=weekly`;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Could not load Google Maps"));

    document.head.appendChild(script);
  });

  return window.__smashLobGoogleMapsPromise;
}

function hasSameLocation(
  locations: LeagueLocation[],
  location: LeagueLocation,
  ignoredLocationId?: string | null,
) {
  const newPlaceId = location.googlePlaceId?.toLowerCase();
  const newName = location.name.trim().toLowerCase();
  const newTown = location.town?.trim().toLowerCase() ?? "";
  const newAddress = location.address?.trim().toLowerCase() ?? "";
  const newMapsUrl = location.googleMapsUrl?.trim().toLowerCase() ?? "";

  return locations.some((item) => {
    if (ignoredLocationId && item.id === ignoredLocationId) {
      return false;
    }

    if (newPlaceId && item.googlePlaceId?.toLowerCase() === newPlaceId) {
      return true;
    }

    if (newMapsUrl && item.googleMapsUrl?.trim().toLowerCase() === newMapsUrl) {
      return true;
    }

    return (
      item.name.trim().toLowerCase() === newName &&
      (item.town?.trim().toLowerCase() ?? "") === newTown &&
      (item.address?.trim().toLowerCase() ?? "") === newAddress
    );
  });
}

function getPlaceLocation(place: GooglePlaceResultLike): SelectedGooglePlace {
  const location = place.geometry?.location;

  return {
    googlePlaceId: place.place_id ?? null,
    googlePlaceName: place.name ?? null,
    address: place.formatted_address ?? place.name ?? null,
    googleMapsUrl: place.url ?? null,
    latitude: location ? location.lat() : null,
    longitude: location ? location.lng() : null,
  };
}

function getCourtCountInputValue(location: LeagueLocation) {
  return location.courtCount && location.courtCount > 0
    ? String(location.courtCount)
    : "";
}

export function LeagueLocationsEditor({
  locations,
  onChange,
  disabled = false,
  copy,
}: LeagueLocationsEditorProps) {
  const { tx } = useI18n()
  const googleInputRef = useRef<HTMLInputElement | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [editingLocationId, setEditingLocationId] = useState<string | null>(
    null,
  );
  const [name, setName] = useState("");
  const [townInput, setTownInput] = useState("");
  const [googleInput, setGoogleInput] = useState("");
  const [courtCountInput, setCourtCountInput] = useState("");
  const [requiresAccessPin, setRequiresAccessPin] = useState(false);
  const [selectedGooglePlace, setSelectedGooglePlace] =
    useState<SelectedGooglePlace | null>(null);
  const [autocompleteReady, setAutocompleteReady] = useState(false);
  const [hasTriedLoadingAutocomplete, setHasTriedLoadingAutocomplete] =
    useState(false);
  const [duplicated, setDuplicated] = useState(false);
  const [catalogLocations, setCatalogLocations] = useState<LeagueLocation[]>([]);
  const [catalogSearch, setCatalogSearch] = useState("");
  const [catalogLoading, setCatalogLoading] = useState(true);

  const isFormOpen = isAdding || Boolean(editingLocationId);

  useEffect(() => {
    let cancelled = false;

    fetch("/api/locations", { cache: "no-store" })
      .then(async (response) => {
        const payload = (await response.json()) as { locations?: LeagueLocation[] };
        if (!response.ok) throw new Error("global_locations_lookup_failed");
        return sortLeagueLocationsByOptionLabel(payload.locations ?? []);
      })
      .then((nextLocations) => {
        if (!cancelled) setCatalogLocations(nextLocations);
      })
      .catch(() => {
        if (!cancelled) setCatalogLocations([]);
      })
      .finally(() => {
        if (!cancelled) setCatalogLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!googleMapsApiKey || !googleInputRef.current || !isFormOpen) {
      return;
    }

    let isMounted = true;

    loadGoogleMapsPlaces()
      .then(() => {
        if (
          !isMounted ||
          !googleInputRef.current ||
          !window.google?.maps?.places
        ) {
          return;
        }

        const autocomplete = new window.google.maps.places.Autocomplete(
          googleInputRef.current,
          {
            fields: [
              "place_id",
              "name",
              "formatted_address",
              "geometry",
              "url",
            ],
          },
        );

        autocomplete.setFields?.([
          "place_id",
          "name",
          "formatted_address",
          "geometry",
          "url",
        ]);

        autocomplete.addListener("place_changed", () => {
          const place = autocomplete.getPlace();
          const nextGooglePlace = getPlaceLocation(place);

          setSelectedGooglePlace(nextGooglePlace);
          setGoogleInput(
            nextGooglePlace.googlePlaceName ?? nextGooglePlace.address ?? "",
          );
          setName((currentName) =>
            currentName.trim() || nextGooglePlace.googlePlaceName
              ? currentName.trim() || nextGooglePlace.googlePlaceName || ""
              : currentName,
          );
          setDuplicated(false);
        });

        setAutocompleteReady(true);
      })
      .catch(() => {
        setAutocompleteReady(false);
      })
      .finally(() => {
        if (isMounted) {
          setHasTriedLoadingAutocomplete(true);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [isFormOpen]);

  const sortedLocations = useMemo(
    () => sortLeagueLocationsByOptionLabel(locations),
    [locations],
  );
  const selectedLocationKeys = useMemo(
    () => new Set(locations.map(getLeagueLocationIdentityKey)),
    [locations],
  );
  const availableCatalogLocations = useMemo(
    () =>
      catalogLocations.filter(
        (location) => !selectedLocationKeys.has(getLeagueLocationIdentityKey(location)),
      ),
    [catalogLocations, selectedLocationKeys],
  );
  const filteredCatalogLocations = useMemo(() => {
    const query = catalogSearch.trim().toLocaleLowerCase("es-ES");

    if (!query) return availableCatalogLocations;

    return availableCatalogLocations.filter((location) =>
      [
        getLeagueLocationOptionLabel(location),
        getLeagueLocationSubtitle(location),
        location.address,
        location.town,
      ]
        .filter((value): value is string => Boolean(value))
        .some((value) => value.toLocaleLowerCase("es-ES").includes(query)),
    );
  }, [availableCatalogLocations, catalogSearch]);
  const visibleCatalogLocations = filteredCatalogLocations.slice(0, 8);
  const cleanName = name.trim();
  const cleanTown = townInput.trim();
  const cleanCourtCount = courtCountInput.trim();
  const cleanSearchText = googleInput.trim();
  const typedMapsUrl = normalizeMapsUrl(cleanSearchText);
  const isTypedMapsUrl = Boolean(typedMapsUrl);
  const resolvedName =
    cleanName ||
    selectedGooglePlace?.googlePlaceName ||
    (!isTypedMapsUrl ? cleanSearchText : "");
  const resolvedAddress =
    selectedGooglePlace?.address ?? (!isTypedMapsUrl ? cleanSearchText : null);
  const resolvedMapsUrl = selectedGooglePlace?.googleMapsUrl ?? typedMapsUrl;

  const draftLocation = useMemo(
    () =>
      createLeagueLocation({
        name: resolvedName,
        town: cleanTown,
        address: resolvedAddress,
        courtCount: cleanCourtCount ? Number.parseInt(cleanCourtCount, 10) : null,
        selectedCourt: null,
        googlePlaceId: selectedGooglePlace?.googlePlaceId ?? null,
        googlePlaceName: selectedGooglePlace?.googlePlaceName ?? null,
        googleMapsUrl: resolvedMapsUrl,
        latitude: selectedGooglePlace?.latitude ?? null,
        longitude: selectedGooglePlace?.longitude ?? null,
        requiresAccessPin,
      }),
    [
      cleanCourtCount,
      requiresAccessPin,
      cleanTown,
      resolvedAddress,
      resolvedMapsUrl,
      resolvedName,
      selectedGooglePlace,
    ],
  );

  const canSaveDraft = Boolean(draftLocation) && !disabled;

  function resetForm() {
    setName("");
    setTownInput("");
    setGoogleInput("");
    setCourtCountInput("");
    setRequiresAccessPin(false);
    setSelectedGooglePlace(null);
    setEditingLocationId(null);
    setDuplicated(false);
  }

  function startAdding() {
    resetForm();
    setIsAdding(true);
  }

  function startEditing(location: LeagueLocation) {
    setIsAdding(false);
    setEditingLocationId(location.id);
    setName(location.name);
    setTownInput(location.town ?? "");
    setGoogleInput(location.address ?? location.googlePlaceName ?? location.googleMapsUrl ?? "");
    setCourtCountInput(getCourtCountInputValue(location));
    setRequiresAccessPin(location.requiresAccessPin === true);
    setSelectedGooglePlace({
      googlePlaceId: location.googlePlaceId ?? null,
      googlePlaceName: location.googlePlaceName ?? null,
      address: location.address ?? null,
      googleMapsUrl: location.googleMapsUrl ?? null,
      latitude: location.latitude ?? null,
      longitude: location.longitude ?? null,
    });
    setDuplicated(false);
  }

  function closeForm() {
    resetForm();
    setIsAdding(false);
  }

  function handleGoogleInputChange(event: ChangeEvent<HTMLInputElement>) {
    const nextValue = event.target.value;

    setGoogleInput(nextValue);
    setSelectedGooglePlace(null);
    setDuplicated(false);

    if (!name.trim() && !normalizeMapsUrl(nextValue)) {
      setName(nextValue);
    }
  }

  function handleCourtCountChange(event: ChangeEvent<HTMLInputElement>) {
    const digitsOnly = event.target.value.replace(/[^0-9]/g, "").slice(0, 2);

    setCourtCountInput(digitsOnly);
    setDuplicated(false);
  }

  function handleSaveLocation() {
    if (!draftLocation) {
      return;
    }

    const locationToSave = editingLocationId
      ? { ...draftLocation, id: editingLocationId }
      : draftLocation;

    if (hasSameLocation(locations, locationToSave, editingLocationId)) {
      setDuplicated(true);
      return;
    }

    if (editingLocationId) {
      onChange(
        locations.map((location) =>
          location.id === editingLocationId ? locationToSave : location,
        ),
      );
    } else {
      onChange([...locations, locationToSave]);
    }

    closeForm();
  }

  function handleRemoveLocation(locationId: string) {
    onChange(locations.filter((location) => location.id !== locationId));
    if (editingLocationId === locationId) {
      closeForm();
    }
    setDuplicated(false);
  }

  function handleAddCatalogLocation(selectedLocation: LeagueLocation) {
    if (selectedLocationKeys.has(getLeagueLocationIdentityKey(selectedLocation))) {
      return;
    }

    onChange([...locations, { ...selectedLocation, selectedCourt: null }]);
    setCatalogSearch("");
  }

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-black text-neutral-950">{tx("Ubicaciones de la app")}</p>
            <p className="mt-0.5 type-caption font-semibold leading-4 text-neutral-500">
              {tx("Añade a la liga cualquier club ya guardado por otros jugadores.")}{" "}</p>
          </div>
          <span className="shrink-0 rounded-full bg-white px-2 py-1 type-caption font-black text-neutral-500 shadow-sm">
            {catalogLocations.length}
          </span>
        </div>

        {catalogLoading ? (
          <p className="mt-3 text-xs font-semibold text-neutral-400">{tx("Cargando ubicaciones...")}</p>
        ) : availableCatalogLocations.length > 0 ? (
          <div className="mt-3 space-y-2">
            <label className="block">
              <span className="sr-only">{tx("Buscar ubicación guardada")}</span>
              <input
                value={catalogSearch}
                onChange={(event) => setCatalogSearch(event.target.value)}
                disabled={disabled}
                placeholder={tx("Buscar por nombre, localidad o dirección...")}
                className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs font-bold text-neutral-900 outline-none focus:border-neutral-400 disabled:bg-neutral-100"
              />
            </label>

            {visibleCatalogLocations.length > 0 ? (
              <div className="max-h-64 space-y-1.5 overflow-y-auto">
                {visibleCatalogLocations.map((location) => (
                  <button
                    key={location.id}
                    type="button"
                    onClick={() => handleAddCatalogLocation(location)}
                    disabled={disabled}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-white px-3 py-2 text-left transition active:bg-neutral-50 disabled:text-neutral-400"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-black text-neutral-900">
                        {getLeagueLocationOptionLabel(location)}
                      </span>
                      <span className="mt-0.5 block truncate type-caption font-semibold text-neutral-500">
                        {getLeagueLocationSubtitle(location)}
                      </span>
                    </span>
                    <span className="shrink-0 rounded-full bg-neutral-100 px-2 py-1 type-caption font-black text-neutral-700">
                      {tx("Añadir")}{" "}</span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="rounded-xl border border-dashed border-neutral-200 px-3 py-2 text-xs font-semibold text-neutral-400">
                {tx("No hay ubicaciones que coincidan con la búsqueda.")}{" "}</p>
            )}
          </div>
        ) : (
          <p className="mt-3 text-xs font-semibold text-neutral-400">
            {tx("No quedan ubicaciones del catálogo por añadir a esta liga.")}{" "}</p>
        )}
      </div>

      {sortedLocations.length > 0 ? (
        <div className="space-y-2">
          {sortedLocations.map((location) => (
            <div
              key={location.id}
              className="rounded-xl border border-neutral-200 bg-white p-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-black text-neutral-950">
                    {getLeagueLocationOptionLabel(location)}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-xs font-semibold leading-5 text-neutral-500">
                    {getLeagueLocationSubtitle(location)}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1 rounded-full bg-neutral-100 p-0.5">
                  <button
                    type="button"
                    onClick={() => startEditing(location)}
                    disabled={disabled}
                    className="inline-flex rounded-full bg-white px-2.5 py-1.5 type-caption font-black text-neutral-800 shadow-sm disabled:text-neutral-400 items-center justify-center text-center"
                  >
                    {copy.editLocation}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveLocation(location.id)}
                    disabled={disabled}
                    className="rounded-full px-2.5 py-1.5 type-caption font-black text-neutral-700 disabled:text-neutral-400"
                  >
                    {copy.removeLocation}
                  </button>
                </div>
              </div>

              <DirectionsPicker
                mapsUrl={getLeagueLocationMapsUrl(location)}
                locationLabel={`${getLeagueLocationOptionLabel(location)}${getLeagueLocationSubtitle(location) ? ` · ${getLeagueLocationSubtitle(location)}` : ""}`}
                triggerLabel={copy.openMaps}
                className="mt-2 flex w-full rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 py-2 text-center type-caption font-black text-neutral-800"
              />
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-neutral-300 p-3">
          <p className="text-sm font-semibold text-neutral-500">
            {copy.emptyLocations}
          </p>
        </div>
      )}

      {!isFormOpen ? (
        <button
          type="button"
          onClick={startAdding}
          disabled={disabled}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-neutral-950 px-3 py-2 text-sm font-black text-white shadow-sm transition active:scale-[0.99] disabled:bg-neutral-200 disabled:text-neutral-400"
        >
          <span>+</span>
          <span>{copy.addLocationTitle}</span>
        </button>
      ) : null}

      {isFormOpen ? (
        <div className="rounded-xl bg-neutral-100 p-3">
          <div className="mb-3 flex items-center justify-between gap-3">
            <p className="text-sm font-black text-neutral-950">
              {editingLocationId ? copy.editLocation : copy.addLocationTitle}
            </p>
            <button
              type="button"
              onClick={closeForm}
              disabled={disabled}
              className="inline-flex rounded-full bg-white px-2.5 py-1.5 type-caption font-black text-neutral-700 shadow-sm disabled:text-neutral-400 items-center justify-center text-center"
            >
              {copy.cancelLocationEdit}
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-black uppercase tracking-wide text-neutral-600">
                {copy.locationName}
              </span>
              <input
                value={name}
                disabled={disabled}
                onChange={(event) => {
                  setName(event.target.value);
                  setDuplicated(false);
                }}
                placeholder={copy.locationPlaceholder}
                className="mt-1.5 w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm font-semibold text-neutral-900 shadow-sm outline-none focus:border-neutral-400 disabled:bg-neutral-100"
              />
            </label>

            <label className="block">
              <span className="text-xs font-black uppercase tracking-wide text-neutral-600">
                {copy.town}
              </span>
              <input
                value={townInput}
                disabled={disabled}
                onChange={(event) => {
                  setTownInput(event.target.value);
                  setDuplicated(false);
                }}
                placeholder={copy.townPlaceholder}
                className="mt-1.5 w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm font-semibold text-neutral-900 shadow-sm outline-none focus:border-neutral-400 disabled:bg-neutral-100"
              />
            </label>
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_120px]">
            <label className="block">
              <span className="text-xs font-black uppercase tracking-wide text-neutral-600">
                {copy.googleLocation}
              </span>
              <input
                ref={googleInputRef}
                value={googleInput}
                disabled={disabled}
                onChange={handleGoogleInputChange}
                placeholder={copy.googleLocationPlaceholder}
                className="mt-1.5 w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm font-semibold text-neutral-900 shadow-sm outline-none focus:border-neutral-400 disabled:bg-neutral-100"
              />
            </label>

            <label className="block">
              <span className="text-xs font-black uppercase tracking-wide text-neutral-600">
                {copy.courts}
              </span>
              <input
                value={courtCountInput}
                disabled={disabled}
                onChange={handleCourtCountChange}
                inputMode="numeric"
                placeholder={copy.courtsPlaceholder}
                className="mt-1.5 w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm font-semibold text-neutral-900 shadow-sm outline-none focus:border-neutral-400 disabled:bg-neutral-100"
              />
            </label>
          </div>

          <label className="mt-3 flex min-h-11 items-center gap-2.5 rounded-xl border border-neutral-200 bg-white px-3 py-2">
            <input
              type="checkbox"
              data-location-pin-toggle
              checked={requiresAccessPin}
              disabled={disabled}
              onChange={(event) => { setRequiresAccessPin(event.target.checked); setDuplicated(false); }}
              className="h-4 w-4 shrink-0"
              style={{ accentColor: "var(--app-accent, #0a0a0a)" }}
            />
            <span className="min-w-0 text-sm font-black text-neutral-900">{tx("PIN de acceso")}<span className="block type-caption font-semibold text-neutral-500">{tx("La pista pide un PIN para entrar. Al programar un partido aquí podrás anotarlo.")}</span></span>
          </label>

          {!googleMapsApiKey && !autocompleteReady ? (
            <p className="mt-2 type-caption font-semibold leading-4 text-neutral-500">
              {copy.googleApiMissing}
            </p>
          ) : hasTriedLoadingAutocomplete && !autocompleteReady ? (
            <p className="mt-2 type-caption font-semibold leading-4 text-neutral-500">
              {copy.googleApiMissing}
            </p>
          ) : null}

          {duplicated ? (
            <p className="mt-2 text-xs font-semibold text-red-600">
              {copy.duplicatedLocation}
            </p>
          ) : null}

          <div className="mt-3 grid grid-cols-2 gap-2">
            {draftLocation ? (
              <DirectionsPicker
                mapsUrl={getLeagueLocationMapsUrl(draftLocation)}
                locationLabel={`${getLeagueLocationOptionLabel(draftLocation)}${getLeagueLocationSubtitle(draftLocation) ? ` · ${getLeagueLocationSubtitle(draftLocation)}` : ""}`}
                triggerLabel={copy.searchMaps}
                className="rounded-xl border border-neutral-200 bg-white px-3 py-2 text-center text-sm font-black text-neutral-800 shadow-sm"
              />
            ) : (
              <button type="button" disabled className="flex items-center justify-center rounded-xl border border-neutral-200 bg-neutral-200 px-3 py-2 text-center text-sm font-black text-neutral-400">{copy.searchMaps}</button>
            )}

            <button
              type="button"
              onClick={handleSaveLocation}
              disabled={!canSaveDraft}
              className="inline-flex rounded-xl bg-neutral-950 px-3 py-2 text-sm font-black text-white shadow-sm disabled:bg-neutral-200 disabled:text-neutral-400 items-center justify-center text-center"
            >
              {editingLocationId ? copy.saveLocation : copy.addLocation}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
