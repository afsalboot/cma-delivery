"use client";

import { useMemo, useState } from "react";

import { useRemembered } from "@/utils/pageMemory";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FiAlertCircle, FiChevronRight, FiCoffee, FiPlus, FiSearch } from "react-icons/fi";

import { invalidateHotels, useHotelsList } from "@/utils/hotelQueries";
import { getErrorMessage } from "@/utils/errorMessage";
import { formatCurrency } from "@/utils/format";
import { LATE_DAYS, hotelState, initials, payModeLabel } from "@/utils/hotels";

import HotelFormSheet from "../components/hotels/HotelFormSheet";
import { AnimatedNumber } from "../components/ui/motion";
import { Button, Card, ChipGroup, EmptyState, Input, ListSkeleton, Page, PageHeader, cn } from "../components/ui/kit";

const FILTER_VALUES = ["all", "owing", "late"];

// One hotel as a card: who, how much, how long it's been waiting.
function HotelCard({ hotel }) {
  const state = hotelState(hotel);

  return (
    <Link
      href={`/hotels/${hotel._id}`}
      className={cn(
        "animate-rise block overflow-hidden rounded-2xl border border-line border-l-4 bg-surface shadow-card transition hover:bg-surface-2 active:scale-[0.99]",
        state.border,
      )}
    >
      <span className="flex items-center gap-3 p-4">
        <span className={cn("grid size-12 shrink-0 place-items-center rounded-full text-base font-bold", state.avatar)}>
          {initials(hotel.name)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-semibold text-ink">{hotel.name}</span>
          <span className="block truncate text-sm text-muted">
            {[hotel.place, payModeLabel(hotel.paymentMode)].filter(Boolean).join(" · ")}
          </span>
        </span>
        <FiChevronRight className="shrink-0 text-subtle" size={20} />
      </span>

      <span className="flex items-center justify-between gap-3 border-t border-line bg-surface-2/60 px-4 py-2.5">
        <span className="min-w-0">
          <span className={cn("tabular block text-xl font-bold leading-tight", state.amountTone)}>
            {hotel.pending === 0 ? "₹0" : formatCurrency(Math.abs(hotel.pending))}
          </span>
          <span className="block text-xs text-subtle">{state.amountLabel}</span>
        </span>
        <span className={cn("shrink-0 rounded-full px-3 py-1 text-xs font-semibold", state.pill)}>{state.pillText}</span>
      </span>
    </Link>
  );
}

export default function HotelsPage() {
  const router = useRouter();
  const { data, error: loadError } = useHotelsList();
  const error = loadError ? getErrorMessage(loadError, "Couldn't load hotels") : "";
  const [savedFilter, setFilter] = useRemembered("hotels:filter", "all");
  const [search, setSearch] = useRemembered("hotels:search", "");
  const [formOpen, setFormOpen] = useState(false);

  // Older app versions remembered other filter names; fall back to "all".
  const filter = FILTER_VALUES.includes(savedFilter) ? savedFilter : "all";
  const hotels = useMemo(() => data?.hotels || [], [data]);
  const totals = data?.totals;

  const lateCount = hotels.filter((hotel) => hotel.pending > 0 && (hotel.oldestDueDays ?? 0) > LATE_DAYS).length;
  const owingCount = hotels.filter((hotel) => hotel.pending > 0).length;

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();

    return hotels.filter((hotel) => {
      if (term && !`${hotel.name} ${hotel.place || ""}`.toLowerCase().includes(term)) return false;
      if (filter === "owing") return hotel.pending > 0;
      if (filter === "late") return hotel.pending > 0 && (hotel.oldestDueDays ?? 0) > LATE_DAYS;
      return true;
    });
  }, [hotels, filter, search]);

  return (
    <Page>
      <PageHeader
        title="Hotels"
        subtitle="Hotels you supply chicken to"
        back
        actions={
          <Button size="sm" icon={FiPlus} onClick={() => setFormOpen(true)}>
            Add
          </Button>
        }
      />

      <Card className="animate-rise overflow-hidden">
        <div className="p-5 text-center">
          <p className="text-sm font-medium text-muted">All hotels owe you</p>
          <p className={cn("tabular mt-1 text-4xl font-bold", totals?.pending > 0 ? "text-danger" : "text-success")}>
            {totals ? <AnimatedNumber value={totals.pending} /> : "—"}
          </p>
        </div>
        <div className="grid grid-cols-3 divide-x divide-line border-t border-line text-center">
          <div className="px-2 py-3">
            <p className="tabular text-lg font-bold text-ink"><AnimatedNumber value={hotels.length} format={Math.round} /></p>
            <p className="text-xs text-subtle">{hotels.length === 1 ? "Hotel" : "Hotels"}</p>
          </div>
          <div className="px-2 py-3">
            <p className="tabular text-lg font-bold text-danger"><AnimatedNumber value={owingCount} format={Math.round} /></p>
            <p className="text-xs text-subtle">Owe you</p>
          </div>
          <div className="px-2 py-3">
            <p className={cn("tabular text-lg font-bold", lateCount > 0 ? "text-warning" : "text-ink")}><AnimatedNumber value={lateCount} format={Math.round} /></p>
            <p className="text-xs text-subtle">Late ({LATE_DAYS}+ days)</p>
          </div>
        </div>
      </Card>

      {hotels.length > 3 && (
        <span className="relative block">
          <FiSearch className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-subtle" size={18} />
          <Input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search hotels" aria-label="Search hotels" className="pl-10" />
        </span>
      )}

      {hotels.length > 0 && (
        <ChipGroup
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "All", count: hotels.length },
            { value: "owing", label: "Owe you", count: owingCount },
            { value: "late", label: "Late", count: lateCount },
          ]}
        />
      )}

      {error && !data ? (
        <Card>
          <EmptyState icon={FiAlertCircle} title="Couldn't load hotels" text={error} />
        </Card>
      ) : !data ? (
        <ListSkeleton />
      ) : visible.length === 0 ? (
        <Card>
          <EmptyState
            icon={FiCoffee}
            title={hotels.length === 0 ? "No hotels yet" : filter === "late" ? "No late hotels" : "Nothing here"}
            text={
              hotels.length === 0
                ? "Add the hotels and restaurants you supply."
                : filter === "late"
                  ? `No hotel has a bill unpaid for more than ${LATE_DAYS} days.`
                  : "No hotel matches this."
            }
            action={
              hotels.length === 0 && (
                <Button icon={FiPlus} onClick={() => setFormOpen(true)}>
                  Add hotel
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {visible.map((hotel) => (
            <HotelCard key={hotel._id} hotel={hotel} />
          ))}
        </div>
      )}

      {totals?.advance > 0 && <p className="text-center text-sm text-subtle">Advance paid by hotels: {formatCurrency(totals.advance)}</p>}

      <HotelFormSheet
        key={formOpen ? "open" : "closed"}
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSaved={(hotel) => {
          setFormOpen(false);
          invalidateHotels();
          router.push(`/hotels/${hotel._id}`);
        }}
      />
    </Page>
  );
}
