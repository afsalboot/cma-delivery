"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import toast from "react-hot-toast";
import { BellIcon, CheckIcon, CheckCircleIcon, ChevronDownIcon, CopyIcon, SearchIcon, SmartphoneIcon, Trash2Icon, UserXIcon } from "@/app/components/ui/icons";

import { payerLabel, SOURCE_LABELS, sourceOf } from "@/lib/paymentNotice";
import { isKnownGpayName, isSureMatch, planPayment, rankPayers } from "@/lib/paymentMatch";
import { getOpenPayers, payAll } from "@/service/paymentApi";
import { addGpayName } from "@/service/customerApi";
import { usePayments } from "@/hooks/usePayments";
import { formatCurrency, formatDate, formatSmartDateTime, plural } from "@/utils/format";
import { getErrorMessage } from "@/utils/errorMessage";
import { invalidateQueries, useQuery } from "@/utils/queryCache";
import { markOrderTotalsStale, loadDeliveries } from "@/context/DeliveryContext";
import {
  clearRecentNotices,
  getRecentNotices,
  ignorePayment,
  isPaymentWatchAvailable,
  isPaymentWatchEnabled,
  markPaymentDone,
  openPaymentWatchSettings,
  releasePayment,
  syncPayments,
} from "@/utils/incomingPayments";

import { Avatar, Badge, Button, Card, Checkbox, EmptyState, Input, Page, PageHeader, SectionTitle, Sheet, cn } from "../components/ui/kit";

const PAYERS_KEY = "payers";

const noSubscribe = () => () => {};
// null while the page is drawn on the server, so the first render matches.
const useWatchAvailable = () => useSyncExternalStore(noSubscribe, isPaymentWatchAvailable, () => null);

// What a candidate row says under the name.
const orderHint = (payer, amount) => {
  const plan = planPayment(payer, amount);
  if (plan.exactOrder) {
    return `${plan.exactOrder.invoiceNumber || "Order"}${plan.exactOrder.gpayLater ? " · GPay later" : ""} · ${formatCurrency(plan.exactOrder.due)}`;
  }
  return `Owes ${formatCurrency(payer.due)} · ${plural(payer.orders.length, "order")}`;
};

function useNotificationAccess() {
  const [state, setState] = useState({ checked: false, enabled: false });

  useEffect(() => {
    if (!isPaymentWatchAvailable()) return undefined;

    const check = () => isPaymentWatchEnabled().then((enabled) => setState({ checked: true, enabled }));
    check();
    // Back from Android settings.
    const onVisible = () => document.visibilityState === "visible" && check();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  return state;
}

function AccessCard() {
  return (
    <Card className="space-y-3 p-4">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-info-soft text-info">
          <BellIcon size={18} />
        </span>
        <div className="min-w-0">
          <p className="font-semibold text-ink">Let the app see payment notifications</p>
          <p className="mt-0.5 text-sm text-muted">
            Then GPay, GPay for Business and bank SMS payments show up here, and the QR saves by itself when the money
            comes in. Only payment notifications are read.
          </p>
        </div>
      </div>
      <Button block onClick={() => openPaymentWatchSettings()}>
        Allow in phone settings
      </Button>
      <p className="text-xs text-subtle">Turn on &quot;CMA Delivery: GPay payments&quot;, then come back.</p>
    </Card>
  );
}

function PaymentCard({ payment, payers, loading, onPick, onSomeoneElse }) {
  const ranked = useMemo(() => rankPayers(payment, payers), [payment, payers]);
  const sure = isSureMatch(ranked);

  return (
    <Card className="overflow-hidden p-0">
      <div className="flex items-start gap-3 p-4 pb-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-info-soft text-info">
          <SmartphoneIcon size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="tabular text-2xl font-bold text-ink">{formatCurrency(payment.amount)}</p>
          <p className="truncate font-semibold text-ink">from {payerLabel(payment)}</p>
          <p className="text-sm text-muted">
            {SOURCE_LABELS[payment.source] || "Payment"} · {formatSmartDateTime(payment.receivedAt)}
          </p>
        </div>
      </div>

      <div className="border-t border-line px-4 py-3">
        <p className="mb-2 text-sm font-semibold text-ink">{ranked.length > 0 ? "Who paid?" : "Nobody owes this amount."}</p>
        {loading && ranked.length === 0 ? (
          <p className="text-sm text-subtle">Looking at who owes…</p>
        ) : (
          <ul className="space-y-2">
            {ranked.map(({ payer, known, why }, index) => (
              <li key={payer.id}>
                <button
                  type="button"
                  onClick={() => onPick(payment, payer, known)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-xl border-2 px-3 py-2.5 text-left transition active:scale-[0.99]",
                    index === 0 && (sure || ranked.length === 1) ? "border-brand bg-brand-soft" : "border-line bg-surface hover:bg-surface-2",
                  )}
                >
                  <Avatar name={payer.name} className="size-9 text-xs" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-ink">
                      {payer.name}
                      {payer.place ? <span className="font-normal text-muted"> · {payer.place}</span> : null}
                    </span>
                    <span className="block truncate text-sm text-muted">{orderHint(payer, payment.amount)}</span>
                    {why && <span className={cn("block truncate text-xs font-semibold", known ? "text-success" : "text-subtle")}>{why}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Button variant="secondary" icon={SearchIcon} onClick={() => onSomeoneElse(payment)}>
            Someone else
          </Button>
          <Button
            variant="secondary"
            icon={UserXIcon}
            onClick={() => {
              ignorePayment(payment.id);
              toast(
                (t) => (
                  <span className="flex items-center gap-3">
                    <span className="flex-1">Skipped {formatCurrency(payment.amount)}</span>
                    <button
                      type="button"
                      onClick={() => {
                        releasePayment(payment.id);
                        toast.dismiss(t.id);
                      }}
                      className="rounded-lg bg-brand-soft px-3 py-1.5 text-sm font-bold text-brand-text"
                    >
                      Undo
                    </button>
                  </span>
                ),
                { duration: 5000 },
              );
            }}
          >
            Not a customer
          </Button>
        </div>
      </div>
    </Card>
  );
}

/** Pick any customer who owes. */
function SomeoneElseSheet({ payment, payers, onClose, onPick }) {
  const [search, setSearch] = useState("");
  const term = search.trim().toLowerCase();
  const list = payers
    .filter((payer) => !term || [payer.name, payer.place, payer.phone, ...(payer.gpayNames || [])].join(" ").toLowerCase().includes(term))
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, 40);

  return (
    <Sheet open={Boolean(payment)} onClose={onClose} title="Who paid?" subtitle={payment ? `${formatCurrency(payment.amount)} from ${payerLabel(payment)}` : ""}>
      <div className="space-y-3">
        <Input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search customers who owe" autoFocus />
        {list.length === 0 ? (
          <p className="px-1 py-6 text-center text-sm text-muted">No customer who owes matches.</p>
        ) : (
          <ul className="divide-y divide-line rounded-xl bg-surface-2 px-3">
            {list.map((payer) => (
              <li key={payer.id}>
                <button type="button" onClick={() => onPick(payment, payer, isKnownGpayName(payer, payment))} className="flex w-full items-center gap-3 py-2.5 text-left">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-ink">{payer.name}</span>
                    <span className="block truncate text-sm text-muted">{[payer.place, `owes ${formatCurrency(payer.due)}`].filter(Boolean).join(" · ")}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Sheet>
  );
}

/** "Mark ₹480 paid for Rahim?" with Remember the GPay name. */
function ConfirmSheet({ choice, onClose, onDone }) {
  const { payment, payer, known } = choice || {};
  const plan = choice ? planPayment(payer, payment.amount) : null;
  const senderName = payment?.payerName || payment?.payerVpa || "";
  const [remember, setRemember] = useState(true);
  const [saving, setSaving] = useState(false);
  const [lastKey, setLastKey] = useState("");
  const key = choice ? `${payment.id}|${payer.id}` : "";

  if (key && key !== lastKey) {
    setLastKey(key);
    setRemember(true);
  }

  if (!choice) return null;

  const save = async () => {
    setSaving(true);
    try {
      await payAll({ customerId: payer.id, deliveryIds: plan.deliveryIds, method: "GPAY", amount: plan.amount });
      markPaymentDone(payment.id, { customerId: payer.id, customerName: payer.name });

      if (remember && senderName && !known) {
        await addGpayName(payer.id, senderName).catch(() => toast.error("Paid, but couldn't save the GPay name."));
      }

      markOrderTotalsStale();
      loadDeliveries();
      invalidateQueries(PAYERS_KEY);
      toast.success(`${payer.name}: ${formatCurrency(plan.amount)} GPay saved`);
      onDone();
    } catch (error) {
      toast.error(getErrorMessage(error, "Couldn't save. Try again."));
    } finally {
      setSaving(false);
    }
  };

  const ordersText = plan.exactOrder
    ? `${plan.exactOrder.invoiceNumber || "Order"}${plan.exactOrder.gpayLater ? " (GPay later)" : ""} · fully paid`
    : plan.amount >= payer.due
      ? `All ${plural(plan.deliveryIds.length, "order")} · fully paid`
      : `Oldest orders first · ${formatCurrency(Math.max(0, payer.due - plan.amount))} stays due`;

  return (
    <Sheet
      open={Boolean(choice)}
      onClose={onClose}
      dismissable={!saving}
      title={`${payer.name} paid?`}
      subtitle={`${formatCurrency(payment.amount)} from ${payerLabel(payment)}`}
      footer={
        <Button block size="lg" onClick={save} loading={saving} loadingText="Saving" busyAnimation="receive" disabled={plan.amount <= 0}>
          Mark {formatCurrency(plan.amount)} paid
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="rounded-2xl bg-surface-2 p-4">
          <p className="tabular text-3xl font-bold text-ink">{formatCurrency(plan.amount)}</p>
          <p className="mt-1 text-sm text-muted">GPay · {ordersText}</p>
          {payer.orders.length > 0 && !plan.exactOrder && (
            <p className="mt-1 text-xs text-subtle">
              Since {formatDate([...payer.orders].sort((a, b) => new Date(a.date) - new Date(b.date))[0].date)}
            </p>
          )}
        </div>

        {plan.extra > 0 && (
          <p className="rounded-xl bg-warning-soft px-3 py-2.5 text-sm text-warning">
            {payer.name} owes only {formatCurrency(payer.due)}. The extra {formatCurrency(plan.extra)} is not saved: give it back or
            add it on their next order.
          </p>
        )}

        {senderName && !known && (
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line px-3 py-3">
            <Checkbox checked={remember} onChange={setRemember} label="Remember this GPay name" />
            <span className="min-w-0 text-[15px]">
              <span className="block font-semibold text-ink">Remember &quot;{senderName}&quot;</span>
              <span className="block text-sm text-muted">as {payer.name}&apos;s GPay name, so next time it picks them straight away.</span>
            </span>
          </label>
        )}
        {known && (
          <p className="flex items-center gap-2 px-1 text-sm text-success">
            <CheckCircleIcon /> &quot;{senderName}&quot; is {payer.name}&apos;s saved GPay name.
          </p>
        )}
      </div>
    </Sheet>
  );
}

const CLEAR_STAGGER_MS = 55;
const CLEAR_STAGGER_CAP = 8;

/** What GPay and the bank actually send: to copy and send to the app maker. */
function RecentNotices() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  // "idle" → "clearing" (rows sweep out) → "cleared" (tick shows).
  const [phase, setPhase] = useState("idle");

  useEffect(() => {
    if (open) getRecentNotices().then((list) => setItems([...list].reverse()));
  }, [open]);

  const clear = async () => {
    if (phase === "clearing") return;
    try {
      await clearRecentNotices();
    } catch {
      toast.error("Couldn't clear");
      return;
    }
    setPhase("clearing");
    // Wait for the last row's sweep (staggered, capped) before emptying the list.
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const wait = reduce ? 0 : Math.min(items.length - 1, CLEAR_STAGGER_CAP) * CLEAR_STAGGER_MS + 380;
    setTimeout(() => {
      setItems([]);
      setPhase("cleared");
    }, wait);
  };

  const copy = async () => {
    const text = items.map((item) => `[${item.pkg}] ${item.title} | ${item.text}`).join("\n");
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copied");
    } catch {
      toast.error("Couldn't copy");
    }
  };

  return (
    <Card className="p-0">
      <button type="button" onClick={() => setOpen((value) => !value)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left">
        <span>
          <span className="block font-semibold text-ink">Notifications the app saw</span>
          <span className="block text-sm text-muted">If a payment didn&apos;t show up, copy these and send them</span>
        </span>
        <ChevronDownIcon className={cn("shrink-0 text-subtle transition", open && "rotate-180")} />
      </button>
      {open && (
        <div className="space-y-2 border-t border-line px-4 py-3">
          {items.length === 0 ? (
            phase === "cleared" ? (
              <p className="animate-rise flex items-center gap-2 text-sm text-success">
                <span className="notice-cleared-tick grid size-6 place-items-center rounded-full bg-success/15">
                  <CheckIcon />
                </span>
                Cleared. New GPay and bank notifications will show here.
              </p>
            ) : (
              <p className="text-sm text-muted">None yet. They appear after the next GPay or bank notification.</p>
            )
          ) : (
            <>
              <ul>
                {items.map((item, index) => (
                  <li
                    key={item.id}
                    className={cn("notice-row", phase === "clearing" && "is-leaving")}
                    style={{ transitionDelay: `${Math.min(index, CLEAR_STAGGER_CAP) * CLEAR_STAGGER_MS}ms` }}
                  >
                    <div>
                      <div className="mb-2 rounded-lg bg-surface-2 px-3 py-2 text-sm">
                        <span className="block text-xs text-subtle">
                          {SOURCE_LABELS[sourceOf(item.pkg)]} · {formatSmartDateTime(item.postTime)}
                        </span>
                        <span className="block font-semibold text-ink">{item.title}</span>
                        <span className="block text-muted">{item.text}</span>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
              <div className={cn("grid grid-cols-2 gap-2 transition-opacity", phase === "clearing" && "pointer-events-none opacity-40")}>
                <Button variant="secondary" icon={CopyIcon} block onClick={copy}>
                  Copy all
                </Button>
                <Button variant="secondary" icon={Trash2Icon} block onClick={clear} className="text-danger">
                  Clear
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </Card>
  );
}

export default function PaymentsPage() {
  const available = useWatchAvailable();
  const access = useNotificationAccess();
  const payments = usePayments();
  const pending = payments.filter((item) => item.status === "pending");
  const done = payments.filter((item) => item.status === "done").slice(0, 10);
  const { data: payers = [], loading } = useQuery(pending.length > 0 ? PAYERS_KEY : null, getOpenPayers, { staleTime: 10000 });
  const [choice, setChoice] = useState(null);
  const [searching, setSearching] = useState(null);

  useEffect(() => {
    syncPayments();
  }, []);

  if (available === null) {
    return <Page />;
  }

  if (!available) {
    return (
      <Page>
        <PageHeader title="Payments to check" back />
        <EmptyState
          icon={SmartphoneIcon}
          title="Works in the Android app"
          text="GPay payments are read from the phone's notifications. Open this page in the CMA Delivery app (version 1.0.14 or newer)."
        />
      </Page>
    );
  }

  return (
    <Page>
      <PageHeader title="Payments to check" subtitle={pending.length ? `${plural(pending.length, "payment")} to mark` : "GPay money that came in"} back />

      {access.checked && !access.enabled && <AccessCard />}

      {pending.length === 0 ? (
        <EmptyState
          icon={CheckCircleIcon}
          title="Nothing to check"
          text={access.enabled ? "When GPay money comes in, it shows up here to mark who paid." : "Allow notifications above to start."}
        />
      ) : (
        <div className="space-y-3">
          {pending.map((payment) => (
            <PaymentCard
              key={payment.id}
              payment={payment}
              payers={payers}
              loading={loading}
              onPick={(p, payer, known) => {
                setSearching(null);
                setChoice({ payment: p, payer, known });
              }}
              onSomeoneElse={setSearching}
            />
          ))}
        </div>
      )}

      {done.length > 0 && (
        <section className="space-y-2">
          <SectionTitle>Marked</SectionTitle>
          <Card className="p-0">
            <ul className="divide-y divide-line">
              {done.map((item) => (
                <li key={item.id} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-ink">{item.customerName}</span>
                    <span className="block truncate text-sm text-muted">
                      from {payerLabel(item)} · {formatSmartDateTime(item.doneAt || item.receivedAt)}
                    </span>
                  </span>
                  {item.how === "qr" && <Badge tone="info">QR</Badge>}
                  <span className="tabular shrink-0 font-bold text-success">{formatCurrency(item.amount)}</span>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}

      {access.enabled && <RecentNotices />}

      <SomeoneElseSheet payment={searching} payers={payers} onClose={() => setSearching(null)} onPick={(p, payer, known) => {
        setSearching(null);
        setChoice({ payment: p, payer, known });
      }} />
      <ConfirmSheet choice={choice} onClose={() => setChoice(null)} onDone={() => setChoice(null)} />
    </Page>
  );
}
