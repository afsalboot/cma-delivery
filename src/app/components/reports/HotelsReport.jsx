"use client";

import Link from "next/link";
import { ArrowRightIcon, CoffeeIcon } from "@/app/components/ui/icons";

import { formatCurrency, plural } from "@/utils/format";
import { useHotelsReport } from "@/utils/hotelQueries";

import { Card, CardHeader, EmptyState, cn } from "../ui/kit";
import { AnimatedNumber, GrowBar, riseDelay } from "../ui/motion";

const Tile = ({ label, value, hint, tone = "text-ink", bg = "bg-surface-2", index }) => (
  <div className={cn("animate-rise rounded-xl p-3", bg)} style={riseDelay(index)}>
    <p className="text-sm font-medium text-muted">{label}</p>
    <p className={cn("tabular mt-0.5 text-xl font-bold", tone)}>
      <AnimatedNumber value={value} />
    </p>
    {hint && <p className="text-xs text-subtle">{hint}</p>}
  </div>
);

// Hotels in Reports: chicken given, money received and food for the chosen
// period, what hotels owe now, and one line per hotel.
export default function HotelsReport({ range, periodLabel }) {
  const { data, error } = useHotelsReport(range);

  if (!range) return null;

  const header = (
    <CardHeader
      title="Hotels"
      subtitle={periodLabel}
      icon={CoffeeIcon}
      action={
        <Link href="/hotels" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-text">
          Open <ArrowRightIcon size={14} />
        </Link>
      }
    />
  );

  if (!data) {
    return error ? (
      <Card>
        {header}
        <EmptyState title="Couldn't load hotels" text="Try again in a moment." />
      </Card>
    ) : (
      <span className="skeleton block h-64 rounded-2xl" aria-busy="true" />
    );
  }

  const { totals, hotels } = data;
  const nothing = hotels.length === 0;

  // No hotels added at all: keep Reports clean.
  if (nothing && totals.owesNow === 0) {
    return null;
  }

  const paidShare = totals.supplied > 0 ? Math.min(100, Math.round((totals.received / totals.supplied) * 100)) : 0;

  return (
    <Card className="overflow-hidden">
      {header}
      <div className="space-y-3 p-4">
        <div className="grid grid-cols-2 gap-3">
          <Tile index={0} label="Chicken given" value={totals.supplied} hint={plural(totals.bills, "bill")} />
          <Tile
            index={1}
            label="Money received"
            value={totals.received}
            hint={plural(totals.payments, "payment")}
            tone="text-success"
            bg="bg-success-soft"
          />
          <Tile index={2} label="Food taken" value={totals.food} hint="Taken off their dues" tone="text-warning" />
          <Tile
            index={3}
            label="Hotels owe now"
            value={totals.owesNow}
            hint="All dates"
            tone={totals.owesNow > 0 ? "text-danger" : "text-success"}
            bg={totals.owesNow > 0 ? "bg-danger-soft" : "bg-success-soft"}
          />
        </div>

        {totals.supplied > 0 && (
          <div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted">Received against chicken given</span>
              <span className="tabular font-semibold text-ink">
                <AnimatedNumber value={paidShare} format={Math.round} />%
              </span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-3">
              <GrowBar percent={paidShare} className="rounded-full bg-success" />
            </div>
          </div>
        )}
      </div>

      {nothing ? (
        <p className="border-t border-line px-4 py-4 text-center text-sm text-muted">No hotel bills or payments in this period.</p>
      ) : (
        <ul className="divide-y divide-line border-t border-line">
          {hotels.map((hotel, index) => (
            <li key={hotel._id} className="animate-rise" style={riseDelay(index + 4)}>
              <Link href={`/hotels/${hotel._id}`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-surface-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-ink">{hotel.name}</span>
                  <span className="block truncate text-sm text-muted">
                    Given {formatCurrency(hotel.supplied)} · Received {formatCurrency(hotel.received)}
                    {hotel.food > 0 ? ` · Food ${formatCurrency(hotel.food)}` : ""}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-xs text-subtle">{hotel.owesNow > 0 ? "Owes now" : hotel.owesNow < 0 ? "Advance" : ""}</span>
                  <span
                    className={cn(
                      "tabular block font-bold",
                      hotel.owesNow > 0 ? "text-danger" : "text-success",
                    )}
                  >
                    {hotel.owesNow === 0 ? "Paid up" : formatCurrency(Math.abs(hotel.owesNow))}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
