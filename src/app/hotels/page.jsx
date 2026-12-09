"use client";

import { useMemo, useState } from "react";

import { useRemembered } from "@/utils/pageMemory";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FiAlertCircle, FiCoffee, FiPlus, FiSearch } from "react-icons/fi";

import { invalidateHotels, useHotelsList } from "@/utils/hotelQueries";
import { getErrorMessage } from "@/utils/errorMessage";
import { formatCurrency, plural } from "@/utils/format";
import { payModeLabel } from "@/utils/hotels";

import HotelFormSheet from "../components/hotels/HotelFormSheet";
import { AnimatedNumber } from "../components/ui/motion";
import { Badge, Button, Card, ChipGroup, EmptyState, Input, ListSkeleton, Page, PageHeader, cn } from "../components/ui/kit";

const FILTERS = [
  { value: "all", label: "All" },
  { value: "credit", label: "Pays later" },
  { value: "daily", label: "Pays daily, owing" },
  { value: "overdue", label: "Late (15+ days)" },
];

export default function HotelsPage() {
  const router = useRouter();
  const { data, error: loadError } = useHotelsList();
  const error = loadError ? getErrorMessage(loadError, "Couldn't load hotels") : "";
  const [filter, setFilter] = useRemembered("hotels:filter", "all");
  const [search, setSearch] = useRemembered("hotels:search", "");
  const [showSettled, setShowSettled] = useRemembered("hotels:settled", false);
  const [formOpen, setFormOpen] = useState(false);

  const { visible, settledDaily } = useMemo(() => {
    const term = search.trim().toLowerCase();
    const list = (data?.hotels || []).filter((hotel) => !term || `${hotel.name} ${hotel.place}`.toLowerCase().includes(term));

    // Daily hotels only show while they owe something (so a "pay tomorrow"
    // balance is never forgotten); settled ones are one tap away.
    const settled = list.filter((hotel) => hotel.paymentMode === "daily" && hotel.pending <= 0);

    const matches = list.filter((hotel) => {
      if (filter === "credit") return hotel.paymentMode === "credit";
      if (filter === "daily") return hotel.paymentMode === "daily" && hotel.pending > 0;
      if (filter === "overdue") return (hotel.oldestDueDays ?? 0) > 15;
      return hotel.paymentMode === "credit" || hotel.pending > 0 || (showSettled && !term) || Boolean(term);
    });

    return { visible: matches, settledDaily: settled };
  }, [data, filter, search, showSettled]);

  const totals = data?.totals;

  return (
    <Page>
      <PageHeader
        title="Hotels"
        subtitle="Hotels you supply chicken to"
        back
        actions={
          <Button size="sm" icon={FiPlus} onClick={() => setFormOpen(true)}>
            Hotel
          </Button>
        }
      />

      <Card className="animate-rise overflow-hidden">
        <div className="bg-brand-soft p-4">
          <p className="text-sm font-semibold text-brand-text">Hotels owe you</p>
          <p className="tabular mt-1 text-3xl font-bold text-ink">
            {totals ? <AnimatedNumber value={totals.pending} /> : "—"}
          </p>
          <p className="mt-1 text-sm text-muted">
            {totals
              ? totals.hotelsWithDues > 0
                ? `${plural(totals.hotelsWithDues, "hotel")} to collect from${totals.overdue15 > 0 ? ` · ${totals.overdue15} late (15+ days)` : ""}`
                : "Nothing to collect"
              : "Loading…"}
          </p>
        </div>
      </Card>

      <span className="relative block">
        <FiSearch className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-subtle" size={18} />
        <Input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search hotels" aria-label="Search hotels" className="pl-10" />
      </span>

      <ChipGroup value={filter} onChange={setFilter} options={FILTERS} />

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
            title={data.hotels.length === 0 ? "No hotels yet" : "Nothing here"}
            text={data.hotels.length === 0 ? "Add the hotels and restaurants you supply." : "No hotel matches this filter."}
            action={
              data.hotels.length === 0 && (
                <Button icon={FiPlus} onClick={() => setFormOpen(true)}>
                  Add hotel
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <Card className="divide-y divide-line overflow-hidden">
          {visible.map((hotel) => (
            <Link key={hotel._id} href={`/hotels/${hotel._id}`} className="flex items-center gap-3 px-4 py-3.5 transition hover:bg-surface-2">
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="truncate font-semibold text-ink">{hotel.name}</span>
                  <Badge tone={hotel.paymentMode === "credit" ? "accent" : "info"}>{payModeLabel(hotel.paymentMode)}</Badge>
                </span>
                <span className="block truncate text-sm text-muted">
                  {[hotel.place, hotel.oldestDueDays !== null ? `unpaid for ${plural(hotel.oldestDueDays, "day")}` : "all paid"]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block text-xs text-subtle">{hotel.pending > 0 ? "Owes you" : hotel.pending < 0 ? "Advance" : ""}</span>
                <span
                  className={cn(
                    "tabular block font-bold",
                    hotel.pending < 0 ? "text-success" : hotel.pending > 0 ? "text-danger" : "text-subtle",
                  )}
                >
                  {hotel.pending === 0 ? "Paid" : formatCurrency(Math.abs(hotel.pending))}
                </span>
                {(hotel.oldestDueDays ?? 0) > 15 && <Badge tone="danger" className="mt-0.5">Late</Badge>}
              </span>
            </Link>
          ))}
        </Card>
      )}

      {data && filter === "all" && !search && settledDaily.length > 0 && (
        <button type="button" onClick={() => setShowSettled((value) => !value)} className="w-full text-center text-sm font-semibold text-brand-text">
          {showSettled ? "Hide hotels that have paid" : `Show ${plural(settledDaily.length, "hotel")} that ${settledDaily.length === 1 ? "has" : "have"} paid`}
        </button>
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
