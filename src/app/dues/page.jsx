"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { CheckIcon, ChevronDownIcon, MapPinIcon, PhoneIcon, SearchIcon, SendIcon } from "@/app/components/ui/icons";
import { SiWhatsapp } from "react-icons/si";

import { getDues } from "@/service/cashApi";
import { groupDuesByArea } from "@/utils/dues";
import { useQuery } from "@/utils/queryCache";
import { formatCurrency, formatDate, plural } from "@/utils/format";
import { remindedToday, sendDueReminder, useReminded } from "@/utils/dueReminder";
import { getErrorMessage } from "@/utils/errorMessage";

import PageLoader from "../components/ui/Loader";
import { Badge, Button, Card, EmptyState, Input, Page, PageHeader, Segmented, Sheet, cn } from "../components/ui/kit";

const remind = (row) => {
  try {
    sendDueReminder(row);
  } catch (error) {
    toast.error(getErrorMessage(error, "Couldn't open WhatsApp. Is it installed?"));
  }
};

// Unpaid for this many days: orange, then red.
const LATE_DAYS = 7;
const OLD_DAYS = 30;

const DAY = 24 * 60 * 60 * 1000;

const daysSince = (when) => {
  if (!when) return 0;
  const start = new Date(when);
  start.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.max(0, Math.round((today - start) / DAY));
};

const ageLevel = (days) => (days > OLD_DAYS ? "old" : days > LATE_DAYS ? "late" : "fresh");

const ageText = (days) => (days === 0 ? "today" : days === 1 ? "1 day" : `${days} days`);

function DueRow({ row, reminded, showPlace = false }) {
  const days = daysSince(row.oldest);
  const level = ageLevel(days);
  const done = remindedToday(reminded, row.id);

  return (
    <li
      className={cn(
        "flex items-center gap-2 border-l-4 py-1 pl-3 pr-2",
        level === "old" ? "border-l-danger" : level === "late" ? "border-l-warning" : "border-l-transparent",
      )}
    >
      <Link href={`/deliveries/customer/${row.id}`} className="min-w-0 flex-1 py-2">
        <span className="block truncate font-semibold text-ink">{row.name}</span>
        <span className="block truncate text-sm text-muted">
          {showPlace && row.place ? `${row.place} · ` : ""}
          {plural(row.orders, "order")} · since {formatDate(row.oldest)}
        </span>
        <span
          className={cn(
            "mt-0.5 block text-xs font-semibold",
            level === "old" ? "text-danger" : level === "late" ? "text-warning" : "text-subtle",
          )}
        >
          {days === 0 ? "Unpaid since today" : `Unpaid ${ageText(days)}`}
        </span>
      </Link>
      <span className="tabular shrink-0 font-bold text-ink">{formatCurrency(row.due)}</span>
      {row.phone && (
        <button
          type="button"
          onClick={() => remind(row)}
          aria-label={`Send ${row.name} a WhatsApp reminder`}
          className={cn(
            "relative grid size-10 shrink-0 place-items-center rounded-xl transition active:scale-95",
            done ? "bg-success-soft text-success" : "text-[#25D366] hover:bg-success-soft",
          )}
        >
          <SiWhatsapp size={18} />
          {done && <CheckIcon size={11} strokeWidth={3} className="absolute bottom-1 right-1 rounded-full bg-success text-white" />}
        </button>
      )}
      {row.phone ? (
        <a
          href={`tel:${row.phone}`}
          aria-label={`Call ${row.name}`}
          className="grid size-10 shrink-0 place-items-center rounded-xl text-success transition hover:bg-success-soft active:scale-95"
        >
          <PhoneIcon size={18} />
        </a>
      ) : (
        <span className="size-10 shrink-0" />
      )}
    </li>
  );
}

// Steps through everyone with a phone number: send, and the next one is ready
// when you come back from WhatsApp.
function RemindAllSheet({ open, onClose, rows, reminded }) {
  const [index, setIndex] = useState(0);
  const row = rows[index];
  const done = index >= rows.length;

  const next = () => setIndex((current) => current + 1);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Remind everyone"
      subtitle={done ? "All done" : `${index + 1} of ${rows.length} · on WhatsApp`}
      footer={
        done ? (
          <Button block size="lg" onClick={onClose}>
            Done
          </Button>
        ) : (
          <div className="grid grid-cols-[1fr_2fr] gap-3">
            <Button variant="secondary" size="lg" onClick={next}>
              Skip
            </Button>
            <Button
              size="lg"
              icon={SiWhatsapp}
              onClick={() => {
                remind(row);
                next();
              }}
            >
              Send
            </Button>
          </div>
        )
      }
    >
      {done ? (
        <EmptyState icon={CheckIcon} title="Everyone is done" text={`${plural(rows.length, "customer")} went through.`} />
      ) : (
        <div className="space-y-3">
          <div className="rounded-xl bg-surface-2 p-4">
            <p className="text-lg font-bold text-ink">{row.name}</p>
            <p className="text-sm text-muted">
              {[row.place, row.phone].filter(Boolean).join(" · ")}
            </p>
            <p className="tabular mt-3 text-2xl font-bold text-danger">{formatCurrency(row.due)}</p>
            <p className="text-sm text-muted">
              {plural(row.orders, "order")} · since {formatDate(row.oldest)}
            </p>
            {remindedToday(reminded, row.id) && (
              <p className="mt-2 flex items-center gap-1 text-sm font-medium text-success">
                <CheckIcon size={14} /> Already reminded today
              </p>
            )}
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-surface-3">
            <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${(index / rows.length) * 100}%` }} />
          </div>
        </div>
      )}
    </Sheet>
  );
}

// Customers who owe money, grouped by place, so on the route you can see who to
// collect from on each street.
export default function DuesByAreaPage() {
  // Worked out on the server from open orders only (shared rule, src/lib/dues.js).
  const { data, loading } = useQuery("dues", () => getDues(), { staleTime: 15000, refetchInterval: 30000 });
  const [search, setSearch] = useState("");
  const [closed, setClosed] = useState(() => new Set());
  const [remindAll, setRemindAll] = useState(false);
  const [view, setView] = useState("area");
  const reminded = useReminded();

  const dues = useMemo(() => data?.rows || [], [data]);

  const areas = useMemo(() => {
    const term = search.trim().toLowerCase();
    const matching = term
      ? dues.filter((row) => `${row.name} ${row.place} ${row.phone}`.toLowerCase().includes(term))
      : dues;

    return groupDuesByArea(matching);
  }, [dues, search]);

  const oldestFirst = useMemo(
    () =>
      areas
        .flatMap((area) => area.people)
        .sort((a, b) => new Date(a.oldest || 0) - new Date(b.oldest || 0)),
    [areas],
  );

  // Counted over everyone who owes, not just the search result.
  const oldCount = useMemo(() => {
    const count = { old: 0, oldTotal: 0, late: 0, lateTotal: 0 };
    for (const row of dues) {
      const level = ageLevel(daysSince(row.oldest));
      if (level === "old") {
        count.old += 1;
        count.oldTotal += row.due;
      } else if (level === "late") {
        count.late += 1;
        count.lateTotal += row.due;
      }
    }
    return count;
  }, [dues]);

  const total = data?.total || 0;
  // Everyone with a phone, in the order shown (area by area).
  const withPhone = useMemo(() => areas.flatMap((area) => area.people).filter((row) => row.phone), [areas]);

  const toggle = (key) =>
    setClosed((current) => {
      const next = new Set(current);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });

  if (loading) {
    return <PageLoader variant="list" label="Loading dues" />;
  }

  return (
    <Page>
      <PageHeader
        title="Dues by area"
        subtitle={dues.length > 0 ? `${formatCurrency(total)} from ${plural(dues.length, "customer")}` : "Nobody owes money"}
        back
        actions={
          withPhone.length > 0 && (
            <Button size="sm" variant="soft" icon={SendIcon} onClick={() => setRemindAll(true)}>
              Remind all
            </Button>
          )
        }
      />

      {dues.length > 0 && (
        <span className="relative block">
          <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-subtle" size={18} />
          <Input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search name, place or phone"
            aria-label="Search dues"
            className="pl-10"
          />
        </span>
      )}

      {dues.length > 0 && (
        <Segmented
          label="How to show dues"
          size="sm"
          value={view}
          onChange={setView}
          options={[
            { value: "area", label: "By area" },
            { value: "oldest", label: "Oldest first" },
          ]}
        />
      )}

      {dues.length > 0 && (oldCount.late > 0 || oldCount.old > 0) && (
        <p className="flex flex-wrap gap-2 text-sm">
          {oldCount.old > 0 && (
            <Badge tone="danger">
              {plural(oldCount.old, "customer")} over {OLD_DAYS} days · {formatCurrency(oldCount.oldTotal)}
            </Badge>
          )}
          {oldCount.late > 0 && (
            <Badge tone="warning">
              {plural(oldCount.late, "customer")} over {LATE_DAYS} days · {formatCurrency(oldCount.lateTotal)}
            </Badge>
          )}
        </p>
      )}

      {view === "oldest" && areas.length > 0 ? (
        <Card className="animate-rise overflow-hidden">
          <ul className="divide-y divide-line">
            {oldestFirst.map((row) => (
              <DueRow key={row.id} row={row} reminded={reminded} showPlace />
            ))}
          </ul>
        </Card>
      ) : areas.length === 0 ? (
        <Card>
          <EmptyState
            icon={MapPinIcon}
            title={dues.length === 0 ? "No pending dues" : "No match"}
            text={dues.length === 0 ? "Everyone has paid." : "Try another name or place."}
          />
        </Card>
      ) : (
        areas.map((area) => {
          const open = !closed.has(area.key);

          return (
            <Card key={area.key || "none"} className="animate-rise overflow-hidden">
              <button
                type="button"
                onClick={() => toggle(area.key)}
                aria-expanded={open}
                className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-surface-2"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-text">
                  <MapPinIcon size={17} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn("block truncate font-semibold", area.key ? "text-ink" : "text-muted")}>{area.name}</span>
                  <span className="block text-sm text-muted">
                    {area.people.length} customer{area.people.length === 1 ? "" : "s"}
                  </span>
                </span>
                <span className="tabular shrink-0 font-bold text-danger">{formatCurrency(area.total)}</span>
                <ChevronDownIcon className={cn("shrink-0 text-subtle transition", open && "rotate-180")} />
              </button>

              {open && (
                <ul className="divide-y divide-line border-t border-line">
                  {area.people.map((row) => (
                    <DueRow key={row.id} row={row} reminded={reminded} />
                  ))}
                </ul>
              )}
            </Card>
          );
        })
      )}

      {/* Keyed so each opening starts from the first customer. */}
      <RemindAllSheet key={remindAll ? "open" : "closed"} open={remindAll} onClose={() => setRemindAll(false)} rows={withPhone} reminded={reminded} />
    </Page>
  );
}
