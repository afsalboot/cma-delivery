"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { FiCheck, FiChevronDown, FiMapPin, FiPhone, FiSearch, FiSend } from "react-icons/fi";
import { SiWhatsapp } from "react-icons/si";

import { getDues } from "@/service/cashApi";
import { groupDuesByArea } from "@/utils/dues";
import { useQuery } from "@/utils/queryCache";
import { formatCurrency, formatDate, plural } from "@/utils/format";
import { remindedToday, sendDueReminder, useReminded } from "@/utils/dueReminder";
import { getErrorMessage } from "@/utils/errorMessage";

import PageLoader from "../components/ui/Loader";
import { Button, Card, EmptyState, Input, Page, PageHeader, Sheet, cn } from "../components/ui/kit";

const remind = (row) => {
  try {
    sendDueReminder(row);
  } catch (error) {
    toast.error(getErrorMessage(error, "Could not open WhatsApp"));
  }
};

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
        <EmptyState icon={FiCheck} title="Everyone is done" text={`${plural(rows.length, "customer")} went through.`} />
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
                <FiCheck size={14} /> Already reminded today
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
  const reminded = useReminded();

  const dues = useMemo(() => data?.rows || [], [data]);

  const areas = useMemo(() => {
    const term = search.trim().toLowerCase();
    const matching = term
      ? dues.filter((row) => `${row.name} ${row.place} ${row.phone}`.toLowerCase().includes(term))
      : dues;

    return groupDuesByArea(matching);
  }, [dues, search]);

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
            <Button size="sm" variant="soft" icon={FiSend} onClick={() => setRemindAll(true)}>
              Remind all
            </Button>
          )
        }
      />

      {dues.length > 0 && (
        <span className="relative block">
          <FiSearch className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-subtle" size={18} />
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

      {areas.length === 0 ? (
        <Card>
          <EmptyState
            icon={FiMapPin}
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
                  <FiMapPin size={17} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn("block truncate font-semibold", area.key ? "text-ink" : "text-muted")}>{area.name}</span>
                  <span className="block text-sm text-muted">
                    {area.people.length} customer{area.people.length === 1 ? "" : "s"}
                  </span>
                </span>
                <span className="tabular shrink-0 font-bold text-danger">{formatCurrency(area.total)}</span>
                <FiChevronDown className={cn("shrink-0 text-subtle transition", open && "rotate-180")} />
              </button>

              {open && (
                <ul className="divide-y divide-line border-t border-line">
                  {area.people.map((row) => (
                    <li key={row.id} className="flex items-center gap-2 py-1 pl-4 pr-2">
                      <Link href={`/deliveries/customer/${row.id}`} className="min-w-0 flex-1 py-2">
                        <span className="block truncate font-semibold text-ink">{row.name}</span>
                        <span className="block truncate text-sm text-muted">
                          {row.orders} order{row.orders === 1 ? "" : "s"} · since {formatDate(row.oldest)}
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
                            remindedToday(reminded, row.id) ? "bg-success-soft text-success" : "text-[#25D366] hover:bg-success-soft",
                          )}
                        >
                          <SiWhatsapp size={18} />
                          {remindedToday(reminded, row.id) && (
                            <FiCheck size={11} strokeWidth={3} className="absolute bottom-1 right-1 rounded-full bg-success text-white" />
                          )}
                        </button>
                      )}
                      {row.phone ? (
                        <a
                          href={`tel:${row.phone}`}
                          aria-label={`Call ${row.name}`}
                          className="grid size-10 shrink-0 place-items-center rounded-xl text-success transition hover:bg-success-soft active:scale-95"
                        >
                          <FiPhone size={18} />
                        </a>
                      ) : (
                        <span className="size-10 shrink-0" />
                      )}
                    </li>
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
