"use client";

import { useMemo, useState } from "react";

import { useRemembered } from "@/utils/pageMemory";
import Link from "next/link";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { AlertCircleIcon, ArrowDownLeftIcon, BarChart2Icon, ClockIcon, CoffeeIcon, FilePlusIcon, MessageCircleIcon, PhoneIcon, PlusIcon, SearchIcon, TypeIcon } from "@/app/components/ui/icons";

import { invalidateHotels, useHotelsList } from "@/utils/hotelQueries";
import { sendDueReminder } from "@/utils/dueReminder";
import { getErrorMessage } from "@/utils/errorMessage";
import { formatCurrency, plural } from "@/utils/format";
import { LATE_DAYS, ageBar, hotelReminder, hotelState, initials, relativeDay } from "@/utils/hotels";

import EntrySheet from "../components/hotels/EntrySheet";
import HotelBillSheet from "../components/hotels/HotelBillSheet";
import HotelFormSheet from "../components/hotels/HotelFormSheet";
import { AnimatedNumber } from "../components/ui/motion";
import { ActionSheet, Button, Card, ChipGroup, EmptyState, IconButton, Input, ListSkeleton, Page, PageHeader, cn } from "../components/ui/kit";

const FILTER_VALUES = ["all", "owing", "late"];
const SORTS = {
  due: { label: "Highest due first", icon: BarChart2Icon },
  oldest: { label: "Oldest unpaid first", icon: ClockIcon },
  name: { label: "Name (A–Z)", icon: TypeIcon },
};

const unpaidAge = (hotel) => (hotel.pending > 0 ? hotel.oldestDueDays ?? 0 : -1);
const sorters = {
  due: (a, b) => b.pending - a.pending || a.name.localeCompare(b.name),
  oldest: (a, b) => unpaidAge(b) - unpaidAge(a) || b.pending - a.pending,
  name: (a, b) => a.name.localeCompare(b.name),
};

const isLate = (hotel) => hotel.pending > 0 && (hotel.oldestDueDays ?? 0) > LATE_DAYS;

const quickButton =
  "inline-flex h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl px-2 text-sm font-semibold transition active:scale-[0.98]";
const iconButton = "w-11 shrink-0 border border-line bg-surface text-ink hover:bg-surface-2";

// One hotel: who, how much, how long it's been waiting, and quick actions.
function HotelCard({ hotel, onAddBill, onReceived }) {
  const state = hotelState(hotel);
  const owing = hotel.pending > 0;
  const days = hotel.oldestDueDays ?? 0;
  const bar = ageBar(days);
  const lastBill = hotel.lastBill
    ? `Last bill ${relativeDay(hotel.lastBill.date)} · ${formatCurrency(hotel.lastBill.amount)}`
    : "No bills yet";

  const remind = () => {
    try {
      sendDueReminder(hotelReminder(hotel, hotel.pending));
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't open WhatsApp"));
    }
  };

  return (
    <div className="animate-rise overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
      <Link href={`/hotels/${hotel._id}`} className="flex items-center gap-3 p-4 transition hover:bg-surface-2 active:bg-surface-2">
        <span className={cn("grid size-11 shrink-0 place-items-center rounded-xl text-sm font-bold", state.avatar)}>
          {initials(hotel.name)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-semibold text-ink">{hotel.name}</span>
          <span className="block text-sm leading-snug text-muted">{lastBill}</span>
        </span>
        <span className="shrink-0 text-right">
          <span className={cn("tabular block text-lg font-bold leading-tight", owing ? "text-danger" : state.amountTone)}>
            {formatCurrency(Math.abs(hotel.pending))}
          </span>
          <span className={cn("mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-semibold", state.pill)}>
            {owing ? (days > 0 ? plural(days, "day") : "Today") : state.pillText}
          </span>
        </span>
      </Link>

      {owing && (
        <span className="block h-1 bg-surface-3" aria-hidden="true">
          <span className={cn("block h-full rounded-r-full", bar.tone)} style={{ width: bar.width }} />
        </span>
      )}

      <div className="flex gap-2 border-t border-line p-2.5">
        {hotel.phone && (
          <a href={`tel:${hotel.phone}`} aria-label={`Call ${hotel.name}`} title="Call" className={cn(quickButton, iconButton)}>
            <PhoneIcon size={17} />
          </a>
        )}
        {hotel.phone && owing && (
          <button type="button" onClick={remind} aria-label={`Remind ${hotel.name} on WhatsApp`} title="Remind" className={cn(quickButton, iconButton)}>
            <MessageCircleIcon size={17} />
          </button>
        )}
        <button type="button" onClick={() => onAddBill(hotel)} className={cn(quickButton, "flex-1 bg-brand text-on-brand shadow-card hover:bg-brand-hover")}>
          <FilePlusIcon size={16} className="shrink-0" /> <span className="truncate">Bill</span>
        </button>
        <button type="button" onClick={() => onReceived(hotel)} className={cn(quickButton, "flex-1 bg-success text-surface shadow-card hover:brightness-110")}>
          <ArrowDownLeftIcon size={17} className="shrink-0" /> <span className="truncate">Received</span>
        </button>
      </div>
    </div>
  );
}

export default function HotelsPage() {
  const router = useRouter();
  const { data, error: loadError } = useHotelsList();
  const error = loadError ? getErrorMessage(loadError, "Couldn't load hotels") : "";
  const [savedFilter, setFilter] = useRemembered("hotels:filter", "all");
  const [search, setSearch] = useRemembered("hotels:search", "");
  const [savedSort, setSort] = useRemembered("hotels:sort", "due");
  const [sortOpen, setSortOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [billFor, setBillFor] = useState(null); // hotel
  const [receivedFor, setReceivedFor] = useState(null); // hotel

  // Older app versions remembered other filter names; fall back to "all".
  const filter = FILTER_VALUES.includes(savedFilter) ? savedFilter : "all";
  const sort = SORTS[savedSort] ? savedSort : "due";
  const hotels = useMemo(() => data?.hotels || [], [data]);
  const totals = data?.totals;

  const lateCount = hotels.filter(isLate).length;
  const owingCount = hotels.filter((hotel) => hotel.pending > 0).length;
  const oldestDays = hotels.reduce((max, hotel) => (hotel.pending > 0 ? Math.max(max, hotel.oldestDueDays ?? 0) : max), 0);

  // Filtered, sorted, then grouped by area in that order.
  const groups = useMemo(() => {
    const term = search.trim().toLowerCase();
    const rows = hotels
      .filter((hotel) => {
        if (term && !`${hotel.name} ${hotel.place || ""}`.toLowerCase().includes(term)) return false;
        if (filter === "owing") return hotel.pending > 0;
        if (filter === "late") return isLate(hotel);
        return true;
      })
      .sort(sorters[sort]);

    const byArea = new Map();
    rows.forEach((hotel) => {
      const area = hotel.place?.trim() || "Other";
      if (!byArea.has(area)) byArea.set(area, []);
      byArea.get(area).push(hotel);
    });
    return [...byArea.entries()].map(([area, list]) => ({ area, list }));
  }, [hotels, filter, search, sort]);

  return (
    <Page>
      <PageHeader
        title="Hotels"
        subtitle={data ? `${plural(hotels.length, "hotel")} · Pay-later accounts` : "Hotels you supply chicken to"}
        back
        actions={
          <Button icon={PlusIcon} onClick={() => setFormOpen(true)}>
            Hotel
          </Button>
        }
      />

      <Card className="animate-rise flex items-center justify-between gap-3 p-4">
        <div className="min-w-0">
          <p className="text-sm font-medium text-muted">To collect from hotels</p>
          <p className={cn("tabular mt-0.5 text-3xl font-bold", totals?.pending > 0 ? "text-danger" : "text-success")}>
            {totals ? <AnimatedNumber value={totals.pending} /> : "—"}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <span className={cn("inline-block rounded-full px-2.5 py-1 text-xs font-semibold", lateCount > 0 ? "bg-danger-soft text-danger" : "bg-surface-2 text-muted")}>
            {lateCount} late ({LATE_DAYS}+ days)
          </span>
          <p className="mt-1.5 text-xs text-subtle">
            {oldestDays > 0 ? `Oldest unpaid: ${plural(oldestDays, "day")}` : owingCount > 0 ? "Oldest unpaid: today" : "Nothing unpaid"}
          </p>
        </div>
      </Card>

      {totals?.advance > 0 && <p className="-mt-2 px-1 text-sm text-subtle">Advance paid by hotels: {formatCurrency(totals.advance)}</p>}

      <span className="relative block">
        <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-subtle" size={18} />
        <Input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search hotel or area" aria-label="Search hotel or area" className="pl-10" />
      </span>

      {hotels.length > 0 && (
        <div className="flex items-start gap-2">
          <ChipGroup
            className="min-w-0 flex-1"
            size="lg"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: "All", count: hotels.length },
              { value: "owing", label: "Owe you", count: owingCount },
              { value: "late", label: "Late", count: lateCount },
            ]}
          />
          <IconButton icon={SORTS[sort].icon} label={`Sort: ${SORTS[sort].label}`} variant="secondary" onClick={() => setSortOpen(true)} />
        </div>
      )}

      {error && !data ? (
        <Card>
          <EmptyState icon={AlertCircleIcon} title="Couldn't load hotels" text={error} />
        </Card>
      ) : !data ? (
        <ListSkeleton />
      ) : groups.length === 0 ? (
        <Card>
          <EmptyState
            icon={CoffeeIcon}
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
                <Button icon={PlusIcon} onClick={() => setFormOpen(true)}>
                  Add hotel
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <div className="space-y-5">
          {groups.map((group) => (
            <section key={group.area} className="space-y-2.5">
              <h2 className="px-1 text-xs font-semibold uppercase tracking-wide text-subtle">
                {group.area} · {group.list.length}
              </h2>
              {group.list.map((hotel) => (
                <HotelCard key={hotel._id} hotel={hotel} onAddBill={setBillFor} onReceived={setReceivedFor} />
              ))}
            </section>
          ))}
        </div>
      )}

      {hotels.length > 0 && (
        <button
          type="button"
          onClick={() => setFormOpen(true)}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line-strong text-sm font-semibold text-muted transition hover:bg-surface-2 hover:text-ink"
        >
          <PlusIcon size={16} /> Add another hotel
        </button>
      )}

      <ActionSheet
        open={sortOpen}
        onClose={() => setSortOpen(false)}
        title="Sort hotels"
        items={Object.entries(SORTS).map(([value, option]) => ({
          label: option.label,
          icon: option.icon,
          hint: value === sort ? "Selected" : undefined,
          onClick: () => setSort(value),
        }))}
      />

      {billFor && (
        <HotelBillSheet
          open
          hotel={billFor}
          pending={billFor.pending}
          onClose={() => setBillFor(null)}
          onSaved={() => {
            setBillFor(null);
            invalidateHotels();
          }}
        />
      )}

      {receivedFor && (
        <EntrySheet
          open
          hotel={receivedFor}
          type="payment"
          pending={receivedFor.pending}
          onClose={() => setReceivedFor(null)}
          onSaved={() => {
            setReceivedFor(null);
            invalidateHotels();
          }}
        />
      )}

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
