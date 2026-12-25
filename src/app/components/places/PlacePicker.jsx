"use client";

import { useId, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { CheckIcon, ChevronDownIcon, MapPinIcon, PlusIcon, SearchIcon } from "@/app/components/ui/icons";

import { createPlace, getPlaces } from "@/service/placeApi";
import { findPlace, placeKey, searchPlaces, tidyPlaceName } from "@/lib/places";
import { getErrorMessage } from "@/utils/errorMessage";
import { invalidateQueries, setQueryData, useQuery } from "@/utils/queryCache";
import { Button, Input, Sheet, cn, inputClass } from "../ui/kit";

export const PLACES_KEY = "places";

/** { places, unsorted, noPlace, setupNeeded } from the server, cached. */
export const usePlaces = () => useQuery(PLACES_KEY, getPlaces, { staleTime: 60000 });

/** Places changed (customers moved etc.): lists that show places are stale. */
export const markPlacesChanged = () => invalidateQueries(PLACES_KEY, "customers", "customer:", "deliveries", "delivery:", "dues", "dashboard");

/**
 * Place field: a button showing the chosen place; tapping it opens a list
 * with search (full names and short forms like "mkm") and "Add" for a place
 * that isn't in the list yet.
 */
export default function PlacePicker({ value, onChange, label = "Place", hint, optional = false, disabled = false }) {
  const id = useId();
  const searchRef = useRef(null);
  const { data } = usePlaces();
  const places = useMemo(() => data?.places || [], [data]);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);

  const matches = useMemo(() => searchPlaces(places, search), [places, search]);
  const exact = findPlace(places, search);
  const newName = tidyPlaceName(search);
  const current = findPlace(places, value);
  // Text saved before places existed (e.g. "Knprm") that isn't a place name.
  const unlisted = Boolean(value) && (!current || placeKey(current.name) !== placeKey(value));

  const close = () => {
    setOpen(false);
    setSearch("");
  };

  const choose = (name) => {
    onChange(name);
    close();
  };

  const addPlace = async () => {
    if (!newName) {
      searchRef.current?.focus();
      return;
    }

    try {
      setAdding(true);
      const created = await createPlace({ name: newName });
      setQueryData(PLACES_KEY, (currentData) =>
        currentData ? { ...currentData, places: [...currentData.places, { ...created, customers: 0 }] } : currentData,
      );
      toast.success(`Added ${created.name}`);
      choose(created.name);
    } catch (error) {
      if (!error?.response) {
        // Offline: use the name now; it can be added to the list later.
        choose(newName);
        toast("No internet: place used for this order. Add it in Places later.");
      } else {
        toast.error(getErrorMessage(error, "Couldn't add the place. Try again."));
      }
    } finally {
      setAdding(false);
    }
  };

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-ink">
        {label}
        {optional && <span className="ml-1 font-normal text-subtle">(optional)</span>}
      </label>
      <button
        id={id}
        type="button"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className={cn(inputClass, "flex items-center gap-2 text-left")}
      >
        <MapPinIcon size={16} className="shrink-0 text-subtle" />
        <span className={cn("min-w-0 flex-1 truncate", !value && "text-subtle")}>{value || "Choose place"}</span>
        <ChevronDownIcon size={16} className="shrink-0 text-subtle" />
      </button>
      {unlisted ? (
        <p className="mt-1.5 text-sm text-warning">
          {current ? `Old spelling of ${current.name}. ` : "Not in the places list. "}
          <button type="button" className="font-semibold underline" onClick={() => (current ? onChange(current.name) : setOpen(true))}>
            {current ? `Use ${current.name}` : "Choose a place"}
          </button>
        </p>
      ) : (
        hint && <p className="mt-1.5 text-sm text-subtle">{hint}</p>
      )}

      <Sheet open={open} onClose={close} title="Choose place" subtitle="Search by name or short form (mkm, ppm…)">
        <div className="space-y-3">
          <span className="relative block">
            <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-subtle" size={18} />
            <Input
              ref={searchRef}
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  if (matches[0]) choose(matches[0].name);
                  else addPlace();
                }
              }}
              placeholder="Search place"
              aria-label="Search place"
              autoComplete="off"
              className="pl-10"
            />
          </span>

          {newName && !exact && (
            <Button block variant="soft" icon={PlusIcon} loading={adding} loadingText="Adding place" onClick={addPlace}>
              Add “{newName}” as a new place
            </Button>
          )}

          <ul className="-mx-2 max-h-[50dvh] overflow-y-auto">
            {matches.map((place) => {
              const selected = placeKey(place.name) === placeKey(value);

              return (
                <li key={place._id}>
                  <button
                    type="button"
                    onClick={() => choose(place.name)}
                    className={cn(
                      "flex min-h-13 w-full items-center gap-3 rounded-xl px-3 text-left transition hover:bg-surface-2",
                      selected && "bg-brand-soft",
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-ink">{place.name}</span>
                      {place.shortNames?.length > 0 && (
                        <span className="block truncate text-sm text-subtle">{place.shortNames.join(", ")}</span>
                      )}
                    </span>
                    {selected && <CheckIcon className="shrink-0 text-brand-text" size={18} />}
                  </button>
                </li>
              );
            })}
          </ul>

          {matches.length === 0 && !newName && <p className="py-6 text-center text-sm text-muted">No places yet.</p>}

          {!search && (
            <Button block variant="secondary" icon={PlusIcon} onClick={() => searchRef.current?.focus()}>
              Add a new place
            </Button>
          )}
        </div>
      </Sheet>
    </div>
  );
}
