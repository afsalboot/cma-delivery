"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FiAlertCircle, FiCoffee, FiPlus, FiSearch } from "react-icons/fi";

import { getHotels } from "@/service/hotelApi";
import { getErrorMessage } from "@/utils/errorMessage";
import { formatCurrency } from "@/utils/format";
import { pendingLabel } from "@/utils/hotels";

import HotelFormSheet from "../components/hotels/HotelFormSheet";
import { AnimatedNumber } from "../components/ui/motion";
import { Badge, Button, Card, ChipGroup, EmptyState, Input, ListSkeleton, Page, PageHeader, cn } from "../components/ui/kit";

const FILTERS = [
  { value: "all", label: "All" },
  { value: "credit", label: "Credit" },
  { value: "daily", label: "Daily with dues" },
  { value: "overdue", label: "Overdue > 15 days" },
];

export default function HotelsPage() {
  const router = useRouter();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [showSettled, setShowSettled] = useState(false);
  const [formOpen, setFormOpen] = useState(false);

  useEffect(() => {
    let active = true;

    getHotels()
      .then((result) => active && setData(result))
      .catch((err) => active && setError(getErrorMessage(err, "Couldn't load hotels")));

    return () => {
      active = false;
    };
  }, []);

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
        subtitle="Daily and credit accounts"
        actions={
          <Button size="sm" icon={FiPlus} onClick={() => setFormOpen(true)}>
            Hotel
          </Button>
        }
      />

      <Card className="animate-rise overflow-hidden">
        <div className="bg-brand-soft p-4">
          <p className="text-sm font-semibold text-brand-text">Pending from hotels</p>
          <p className="tabular mt-1 text-3xl font-bold text-ink">
            {totals ? <AnimatedNumber value={totals.pending} /> : "—"}
          </p>
          <p className="mt-1 text-sm text-muted">
            {totals
              ? `${totals.hotelsWithDues} hotel${totals.hotelsWithDues === 1 ? "" : "s"} with dues${totals.overdue15 > 0 ? ` · ${totals.overdue15} overdue > 15 days` : ""}`
              : "Loading…"}
          </p>
        </div>
      </Card>

      <span className="relative block">
        <FiSearch className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-subtle" size={18} />
        <Input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search hotels" aria-label="Search hotels" className="pl-10" />
      </span>

      <ChipGroup value={filter} onChange={setFilter} options={FILTERS} />

      {error ? (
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
                  <Badge tone={hotel.paymentMode === "credit" ? "accent" : "info"}>{hotel.paymentMode === "credit" ? "Credit" : "Daily"}</Badge>
                </span>
                <span className="block truncate text-sm text-muted">
                  {[
                    hotel.place,
                    hotel.oldestDueDays !== null ? `oldest due ${hotel.oldestDueDays} day${hotel.oldestDueDays === 1 ? "" : "s"}` : "no dues",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              <span
                className={cn(
                  "tabular shrink-0 text-right font-bold",
                  hotel.pending < 0 ? "text-success" : hotel.pending > 0 ? "text-danger" : "text-subtle",
                  (hotel.oldestDueDays ?? 0) > 15 && "underline decoration-2 underline-offset-4",
                )}
              >
                {pendingLabel(hotel.pending)}
              </span>
            </Link>
          ))}
        </Card>
      )}

      {data && filter === "all" && !search && settledDaily.length > 0 && (
        <button type="button" onClick={() => setShowSettled((value) => !value)} className="w-full text-center text-sm font-semibold text-brand-text">
          {showSettled ? "Hide settled daily hotels" : `Show ${settledDaily.length} settled daily hotel${settledDaily.length === 1 ? "" : "s"}`}
        </button>
      )}

      {totals?.advance > 0 && <p className="text-center text-sm text-subtle">Advances held: {formatCurrency(totals.advance)}</p>}

      <HotelFormSheet
        key={formOpen ? "open" : "closed"}
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSaved={(hotel) => {
          setFormOpen(false);
          router.push(`/hotels/${hotel._id}`);
        }}
      />
    </Page>
  );
}
