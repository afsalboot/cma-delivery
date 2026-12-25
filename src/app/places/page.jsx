"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { AlertTriangleIcon, ArrowRightIcon, ChevronRightIcon, MapPinIcon, PlusIcon, SearchIcon, Trash2Icon } from "@/app/components/ui/icons";

import { assignPlaceText, createPlace, deletePlace, updatePlace } from "@/service/placeApi";
import { getCustomers } from "@/service/customerApi";
import { placeKey, searchPlaces } from "@/lib/places";
import { getErrorMessage } from "@/utils/errorMessage";
import { plural } from "@/utils/format";
import { useQuery } from "@/utils/queryCache";

import PageLoader from "../components/ui/Loader";
import PlacePicker, { markPlacesChanged, usePlaces } from "../components/places/PlacePicker";
import { Badge, Button, Card, EmptyState, Field, Input, Page, PageHeader, Sheet } from "../components/ui/kit";

const emptyForm = { name: "", shortNames: "" };

// All delivery places: add, rename (customers and orders follow), short forms
// for quick search, and sorting out place names typed differently before.
export default function PlacesPage() {
  const { data, loading, error } = usePlaces();
  const { data: customerData } = useQuery("customers", async () => (await getCustomers()) || [], { staleTime: 15000 });
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState(null); // place, or "new"
  const [form, setForm] = useState(emptyForm);
  const [moveTo, setMoveTo] = useState("");
  const [saving, setSaving] = useState(false);
  const [sorting, setSorting] = useState(null); // { text, customers, suggested }
  const [sortTo, setSortTo] = useState("");

  const places = useMemo(() => data?.places || [], [data]);
  const unsorted = data?.unsorted || [];
  const shown = useMemo(() => searchPlaces(places, search), [places, search]);
  const totalCustomers = places.reduce((sum, place) => sum + place.customers, 0);

  const customersOf = (name) =>
    (customerData || [])
      .filter((customer) => placeKey(customer.place) === placeKey(name))
      .sort((a, b) => String(a.name).localeCompare(String(b.name)));

  const openEdit = (place) => {
    setEditing(place);
    setMoveTo("");
    setForm(place === "new" ? emptyForm : { name: place.name, shortNames: (place.shortNames || []).join(", ") });
  };

  const closeEdit = () => {
    if (!saving) setEditing(null);
  };

  const run = async (action, success) => {
    try {
      setSaving(true);
      const result = await action();
      markPlacesChanged();
      toast.success(typeof success === "function" ? success(result) : success);
      return true;
    } catch (actionError) {
      toast.error(getErrorMessage(actionError, "Couldn't save. Try again."));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const save = async (event) => {
    event?.preventDefault();

    if (!form.name.trim()) {
      toast.error("Enter the place name.");
      return;
    }

    const payload = { name: form.name, shortNames: form.shortNames };
    const done =
      editing === "new"
        ? await run(() => createPlace(payload), (place) => `Added ${place.name}`)
        : await run(
            () => updatePlace(editing._id, payload),
            (place) =>
              place.name !== editing.name && editing.customers > 0
                ? `Renamed. ${plural(editing.customers, "customer")} moved to ${place.name}`
                : "Place saved",
          );

    if (done) setEditing(null);
  };

  const remove = async () => {
    if (editing.customers > 0 && !moveTo) {
      toast.error("Choose where to move the customers first");
      return;
    }

    const done = await run(
      () => deletePlace(editing._id, editing.customers > 0 ? moveTo : undefined),
      editing.customers > 0 ? `Deleted. Customers moved to ${moveTo}` : "Place deleted",
    );

    if (done) setEditing(null);
  };

  const sortOut = async (row, to) => {
    if (!to) {
      toast.error("Choose a place");
      return;
    }

    const done = await run(() => assignPlaceText(row.text, to), (result) => `${plural(result.moved, "customer")} moved to ${result.place}`);

    if (done) setSorting(null);
  };

  if (loading) {
    return <PageLoader variant="list" label="Loading places" />;
  }

  return (
    <Page>
      <PageHeader
        title="Places"
        subtitle={`${plural(places.length, "place")} · ${plural(totalCustomers, "customer")}`}
        back
        actions={
          <Button size="sm" icon={PlusIcon} onClick={() => openEdit("new")} disabled={data?.setupNeeded}>
            Add
          </Button>
        }
      />

      {error && !data && (
        <Card>
          <EmptyState title="Couldn't load places" text={getErrorMessage(error, "Check your internet and try again.")} />
        </Card>
      )}

      {data?.setupNeeded && (
        <Card className="flex gap-3 border-warning bg-warning-soft p-4 text-warning">
          <AlertTriangleIcon size={18} className="mt-0.5 shrink-0" />
          <p className="text-sm">
            The places list isn&apos;t set up on the server yet, so you see the built-in list and can&apos;t change it. Ask the app maker to finish setup.
          </p>
        </Card>
      )}

      {unsorted.length > 0 && !data?.setupNeeded && (
        <Card className="overflow-hidden">
          <div className="border-b border-line bg-warning-soft px-4 py-3">
            <p className="font-semibold text-warning">Spellings to fix</p>
            <p className="text-sm text-warning">These place names were typed differently. Move each one to the correct place.</p>
          </div>
          <ul className="divide-y divide-line">
            {unsorted.map((row) => (
              <li key={row.text} className="flex items-center gap-2 px-4 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-ink">“{row.text}”</span>
                  <span className="block text-sm text-muted">{plural(row.customers, "customer")}</span>
                </span>
                {row.suggested && (
                  <Button size="sm" variant="soft" loading={saving && sorting === null} onClick={() => sortOut(row, row.suggested)}>
                    {row.suggested}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="secondary"
                  icon={ArrowRightIcon}
                  onClick={() => {
                    setSorting(row);
                    setSortTo("");
                  }}
                >
                  Move
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <span className="relative block">
        <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-subtle" size={18} />
        <Input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search name or short form"
          aria-label="Search places"
          className="pl-10"
        />
      </span>

      {shown.length === 0 ? (
        <Card>
          <EmptyState
            icon={MapPinIcon}
            title={search ? "No match" : "No places yet"}
            action={
              !data?.setupNeeded && (
                <Button
                  icon={PlusIcon}
                  onClick={() => {
                    openEdit("new");
                    setForm({ name: search, shortNames: "" });
                  }}
                >
                  {search ? `Add “${search.trim()}”` : "Add place"}
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <Card className="divide-y divide-line overflow-hidden">
          {shown.map((place) => (
            <button
              key={place._id}
              type="button"
              disabled={data?.setupNeeded}
              onClick={() => openEdit(place)}
              className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-surface-2"
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-text">
                <MapPinIcon size={16} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-ink">{place.name}</span>
                <span className="block truncate text-sm text-subtle">
                  {place.shortNames?.length ? place.shortNames.join(", ") : "No short form"}
                </span>
              </span>
              <Badge tone={place.customers > 0 ? "brand" : "neutral"}>{place.customers}</Badge>
              <ChevronRightIcon className="shrink-0 text-subtle" />
            </button>
          ))}
        </Card>
      )}

      {/* Add / edit a place */}
      <Sheet
        open={Boolean(editing)}
        onClose={closeEdit}
        dismissable={!saving}
        title={editing === "new" ? "Add place" : "Edit place"}
        footer={
          <div className="grid grid-cols-2 gap-3">
            <Button variant="secondary" size="lg" onClick={closeEdit} disabled={saving}>
              Cancel
            </Button>
            <Button size="lg" onClick={save} loading={saving} loadingText="Saving">
              Save
            </Button>
          </div>
        }
      >
        {editing && (
          <form onSubmit={save} className="space-y-4">
            <Field
              label="Place name"
              hint={editing !== "new" && editing.customers > 0 ? `Renaming changes it for all ${plural(editing.customers, "customer")} and their orders` : undefined}
            >
              <Input
                value={form.name}
                onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                placeholder="e.g. Mankulam"
                autoComplete="off"
                required
              />
            </Field>
            <Field label="Short forms" optional hint="Comma separated, e.g. mkm, mnklm. Typing these finds the place.">
              <Input
                value={form.shortNames}
                onChange={(event) => setForm((current) => ({ ...current, shortNames: event.target.value }))}
                placeholder="mkm"
                autoComplete="off"
                autoCapitalize="none"
              />
            </Field>
            <button type="submit" hidden />

            {editing !== "new" && (
              <>
                {editing.customers > 0 && (
                  <div>
                    <p className="mb-1.5 text-sm font-semibold text-ink">Customers here ({editing.customers})</p>
                    <ul className="max-h-48 divide-y divide-line overflow-y-auto rounded-xl border border-line">
                      {customersOf(editing.name).map((customer) => (
                        <li key={customer._id}>
                          <Link href={`/deliveries/customer/${customer._id}`} className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-surface-2">
                            <span className="min-w-0 flex-1 truncate text-ink">{customer.name}</span>
                            <ChevronRightIcon className="shrink-0 text-subtle" />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="space-y-3 rounded-xl border border-line p-3">
                  <p className="text-sm font-semibold text-ink">Delete this place</p>
                  {editing.customers > 0 && (
                    <PlacePicker label="Move its customers to" value={moveTo} onChange={setMoveTo} />
                  )}
                  <Button variant="danger" block icon={Trash2Icon} onClick={remove} disabled={saving}>
                    {editing.customers > 0 ? "Move customers and delete" : "Delete place"}
                  </Button>
                </div>
              </>
            )}
          </form>
        )}
      </Sheet>

      {/* Sort out an old spelling */}
      <Sheet
        open={Boolean(sorting)}
        onClose={() => !saving && setSorting(null)}
        dismissable={!saving}
        title={sorting ? `Move “${sorting.text}”` : ""}
        subtitle={sorting ? `${plural(sorting.customers, "customer")} and their orders` : ""}
        footer={
          <Button block size="lg" loading={saving} loadingText="Moving" onClick={() => sortOut(sorting, sortTo)}>
            Move{sortTo ? ` to ${sortTo}` : ""}
          </Button>
        }
      >
        <p className="mb-3 text-sm text-muted">
          “{sorting?.text}” will also be saved as a short form, so typing it finds the place.
        </p>
        <PlacePicker label="Move to" value={sortTo} onChange={setSortTo} />
      </Sheet>
    </Page>
  );
}
