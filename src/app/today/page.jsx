"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { ArrowDownIcon, ArrowUpIcon, ChevronDownIcon, MapPinIcon, NavigationIcon, PhoneIcon, PlusIcon } from "@/app/components/ui/icons";
import { SiWhatsapp } from "react-icons/si";

import { useDeliveries } from "@/context/DeliveryContext";
import { getDues } from "@/service/cashApi";
import { findPlace, placeKey } from "@/lib/places";
import { remindedToday, sendDueReminder, useReminded } from "@/utils/dueReminder";
import { getErrorMessage } from "@/utils/errorMessage";
import { formatCurrency, isToday, plural } from "@/utils/format";
import { getOrderStatus } from "@/utils/orderStatus";
import { useRemembered } from "@/utils/pageMemory";
import { useQuery } from "@/utils/queryCache";

import PageLoader from "../components/ui/Loader";
import { usePlaces } from "../components/places/PlacePicker";
import { Button, Card, ChipGroup, EmptyState, Page, PageHeader, cn } from "../components/ui/kit";
import StatusBadge from "../components/ui/StatusBadge";

// The order places are visited in, kept on the phone (place keys).
const ROUTE_KEY = "cma.routeOrder";

const readRoute = () => {
  try {
    const list = JSON.parse(localStorage.getItem(ROUTE_KEY) || "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};

const saveRoute = (list) => {
  try {
    localStorage.setItem(ROUTE_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
};

const orderTime = (order) => new Date(order.deliveryDate || order.createdAt || 0).getTime();

// Today's deliveries and everyone who owes money, place by place, in route order.
export default function TodayRoutePage() {
  const { deliveries, loading } = useDeliveries();
  const { data: duesData } = useQuery("dues", () => getDues(), { staleTime: 15000, refetchInterval: 30000 });
  const { data: placeData } = usePlaces();
  const reminded = useReminded();
  const [filter, setFilter] = useRemembered("today:filter", "all");
  const [closed, setClosed] = useRemembered("today:closed", []);
  const [route, setRoute] = useState(readRoute);
  const [arranging, setArranging] = useState(false);

  const places = useMemo(() => placeData?.places || [], [placeData]);

  const { groups, totals } = useMemo(() => {
    const people = new Map();

    const personFor = (id, base) => {
      if (!people.has(id)) {
        people.set(id, { id, name: base.name, phone: base.phone, place: base.place, orders: [], due: 0, dueOrders: 0, oldest: null });
      }
      return people.get(id);
    };

    deliveries
      .filter((order) => isToday(order.deliveryDate || order.createdAt))
      .forEach((order) => {
        const customer = order.customer || {};
        const person = personFor(customer._id || `order:${order._id}`, {
          name: customer.name || "Unknown customer",
          phone: customer.phone,
          place: customer.place || order.place,
        });
        person.orders.push(order);
      });

    (duesData?.rows || []).forEach((row) => {
      const person = personFor(row.id, row);
      person.due = row.due;
      person.dueOrders = row.orders;
      person.oldest = row.oldest;
      person.phone = person.phone || row.phone;
    });

    const byPlace = new Map();

    people.forEach((person) => {
      const place = findPlace(places, person.place);
      const key = placeKey(place?.name || person.place);
      if (!byPlace.has(key)) {
        byPlace.set(key, { key, name: place?.name || person.place || "No place saved", people: [], delivered: 0, todayTotal: 0, collect: 0 });
      }
      const group = byPlace.get(key);
      group.people.push(person);
      group.delivered += person.orders.length;
      group.todayTotal += person.orders.reduce((sum, order) => sum + Number(order.totalAmount || 0), 0);
      group.collect += person.due;
    });

    const routeIndex = (key) => {
      const index = route.indexOf(key);
      return index === -1 ? Number.MAX_SAFE_INTEGER : index;
    };

    const list = [...byPlace.values()]
      .map((group) => ({
        ...group,
        // Delivered today first (newest last, as the route went), then owing only.
        people: group.people.sort(
          (a, b) =>
            (b.orders.length > 0) - (a.orders.length > 0) ||
            (a.orders[0] ? orderTime(a.orders[0]) : 0) - (b.orders[0] ? orderTime(b.orders[0]) : 0) ||
            b.due - a.due,
        ),
      }))
      .sort((a, b) => (!a.key) - (!b.key) || routeIndex(a.key) - routeIndex(b.key) || a.name.localeCompare(b.name));

    return {
      groups: list,
      totals: list.reduce(
        (acc, group) => ({
          delivered: acc.delivered + group.delivered,
          todayTotal: acc.todayTotal + group.todayTotal,
          collect: acc.collect + group.collect,
          owing: acc.owing + group.people.filter((person) => person.due > 0).length,
        }),
        { delivered: 0, todayTotal: 0, collect: 0, owing: 0 },
      ),
    };
  }, [deliveries, duesData, places, route]);

  const shownGroups = useMemo(
    () =>
      groups
        .map((group) => ({
          ...group,
          people: group.people.filter((person) =>
            filter === "delivered" ? person.orders.length > 0 : filter === "collect" ? person.due > 0 : true,
          ),
        }))
        .filter((group) => group.people.length > 0),
    [groups, filter],
  );

  const move = (key, step) => {
    // Start from the order on screen, so places not yet arranged keep their spot.
    const current = groups.map((group) => group.key).filter(Boolean);
    const index = current.indexOf(key);
    const target = index + step;

    if (index === -1 || target < 0 || target >= current.length) return;

    [current[index], current[target]] = [current[target], current[index]];
    setRoute(current);
    saveRoute(current);
  };

  const toggle = (key) =>
    setClosed((current) => (current.includes(key) ? current.filter((item) => item !== key) : [...current, key]));

  const remind = (person) => {
    try {
      sendDueReminder({ id: person.id, name: person.name, phone: person.phone, due: person.due, orders: person.dueOrders, oldest: person.oldest });
    } catch (error) {
      toast.error(getErrorMessage(error, "Couldn't open WhatsApp. Is it installed?"));
    }
  };

  // Arranging shows every place; otherwise the filter applies.
  const list = arranging ? groups : shownGroups;

  if (loading) {
    return <PageLoader variant="list" label="Loading today's route" />;
  }

  return (
    <Page>
      <PageHeader
        title="Today's route"
        subtitle={`${plural(totals.delivered, "delivery", "deliveries")} · ${formatCurrency(totals.todayTotal)}`}
        back
        actions={
          groups.length > 1 && (
            <Button size="sm" variant={arranging ? "primary" : "secondary"} icon={NavigationIcon} onClick={() => setArranging((value) => !value)}>
              {arranging ? "Done" : "Route order"}
            </Button>
          )
        }
      />

      <div className="grid grid-cols-2 gap-3">
        <Card className="p-3.5">
          <p className="text-sm text-muted">Delivered today</p>
          <p className="tabular text-xl font-bold text-ink">{formatCurrency(totals.todayTotal)}</p>
          <p className="text-xs text-subtle">{plural(totals.delivered, "order")}</p>
        </Card>
        <Card className="p-3.5">
          <p className="text-sm text-muted">To collect</p>
          <p className={cn("tabular text-xl font-bold", totals.collect > 0 ? "text-danger" : "text-ink")}>{formatCurrency(totals.collect)}</p>
          <p className="text-xs text-subtle">{plural(totals.owing, "customer")}</p>
        </Card>
      </div>

      {arranging ? (
        <p className="rounded-xl bg-info-soft px-3.5 py-2.5 text-sm text-info">Move places up or down in the order you go. It is saved on this phone.</p>
      ) : (
        <ChipGroup
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "All" },
            { value: "delivered", label: "Delivered today", count: totals.delivered },
            { value: "collect", label: "To collect", count: totals.owing },
          ]}
        />
      )}

      {list.length === 0 ? (
        <Card>
          <EmptyState
            icon={MapPinIcon}
            title={filter === "collect" ? "Nothing to collect" : "No deliveries yet today"}
            text={filter === "collect" ? "Nobody owes money." : "Orders you save today show up here, place by place."}
            action={
              filter !== "collect" && (
                <Button href="/deliveries/new" icon={PlusIcon}>
                  New delivery
                </Button>
              )
            }
          />
        </Card>
      ) : (
        list.map((group, groupIndex) => {
          const open = arranging ? false : !closed.includes(group.key);

          return (
            <Card key={group.key || "none"} className="overflow-hidden">
              <div className="flex items-center gap-2 pr-2">
                <button
                  type="button"
                  onClick={() => !arranging && toggle(group.key)}
                  aria-expanded={open}
                  className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3.5 text-left transition hover:bg-surface-2"
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-sm font-bold text-brand-text">
                    {arranging ? groupIndex + 1 : <MapPinIcon size={16} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={cn("block truncate font-semibold", group.key ? "text-ink" : "text-muted")}>{group.name}</span>
                    <span className="block truncate text-sm text-muted">
                      {[group.delivered > 0 && plural(group.delivered, "delivery", "deliveries"), group.collect > 0 && `collect ${formatCurrency(group.collect)}`]
                        .filter(Boolean)
                        .join(" · ") || plural(group.people.length, "customer")}
                    </span>
                  </span>
                  {!arranging && <ChevronDownIcon className={cn("shrink-0 text-subtle transition", open && "rotate-180")} />}
                </button>
                {arranging && group.key && (
                  <>
                    <button
                      type="button"
                      onClick={() => move(group.key, -1)}
                      disabled={groupIndex === 0}
                      aria-label={`Move ${group.name} up`}
                      className="grid size-10 place-items-center rounded-xl text-ink hover:bg-surface-2 disabled:opacity-30"
                    >
                      <ArrowUpIcon size={18} />
                    </button>
                    <button
                      type="button"
                      onClick={() => move(group.key, 1)}
                      disabled={groupIndex === list.filter((item) => item.key).length - 1}
                      aria-label={`Move ${group.name} down`}
                      className="grid size-10 place-items-center rounded-xl text-ink hover:bg-surface-2 disabled:opacity-30"
                    >
                      <ArrowDownIcon size={18} />
                    </button>
                  </>
                )}
              </div>

              {open && (
                <ul className="divide-y divide-line border-t border-line">
                  {group.people.map((person) => {
                    const href =
                      person.orders.length === 1 ? `/deliveries/${person.orders[0]._id}` : person.id.startsWith("order:") ? "/deliveries" : `/deliveries/customer/${person.id}`;

                    return (
                      <li key={person.id} className="flex items-center gap-1.5 py-1 pl-4 pr-2">
                        <Link href={href} className="min-w-0 flex-1 py-2">
                          <span className="block truncate font-semibold text-ink">{person.name}</span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-sm text-muted">
                            {person.orders.length > 0 ? (
                              person.orders.map((order) => {
                                const status = getOrderStatus(order);
                                return (
                                  <StatusBadge key={order._id} status={status}>
                                    {formatCurrency(order.totalAmount)} · {status.label}
                                  </StatusBadge>
                                );
                              })
                            ) : (
                              <span>Not delivered today</span>
                            )}
                          </span>
                        </Link>
                        {person.due > 0 && (
                          <span className="shrink-0 text-right">
                            <span className="tabular block font-bold text-danger">{formatCurrency(person.due)}</span>
                            <span className="block text-xs text-subtle">owes</span>
                          </span>
                        )}
                        {person.phone && person.due > 0 && (
                          <button
                            type="button"
                            onClick={() => remind(person)}
                            aria-label={`Send ${person.name} a WhatsApp reminder`}
                            className={cn(
                              "grid size-10 shrink-0 place-items-center rounded-xl transition active:scale-95",
                              remindedToday(reminded, person.id) ? "bg-success-soft text-success" : "text-[#25D366] hover:bg-success-soft",
                            )}
                          >
                            <SiWhatsapp size={18} />
                          </button>
                        )}
                        {person.phone ? (
                          <a
                            href={`tel:${person.phone}`}
                            aria-label={`Call ${person.name}`}
                            className="grid size-10 shrink-0 place-items-center rounded-xl text-success transition hover:bg-success-soft active:scale-95"
                          >
                            <PhoneIcon size={18} />
                          </a>
                        ) : (
                          <span className="size-10 shrink-0" />
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          );
        })
      )}
    </Page>
  );
}
