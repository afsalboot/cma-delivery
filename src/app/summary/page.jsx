"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import {
  ArrowRightIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CornerUpLeftIcon,
  CreditCardIcon,
  MapPinIcon,
  PackageIcon,
  SendIcon,
  SmartphoneIcon,
  Trash2Icon,
  UserIcon,
} from "@/app/components/ui/icons";

import { addHandover, getCashSummary, removeHandover } from "@/service/cashApi";
import { SHOP } from "@/utils/shop";
import { getErrorMessage } from "@/utils/errorMessage";
import { useQuery } from "@/utils/queryCache";
import { formatCurrency, formatCurrencyShort, formatDate, formatTime, plural } from "@/utils/format";
import { openWhatsappText } from "@/utils/shareBill";
import { useShopSettings } from "@/utils/shopSettings";

import HandoverSheet from "../components/summary/HandoverSheet";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  IconButton,
  Page,
  PageHeader,
  Row,
  StatTile,
  cn,
} from "../components/ui/kit";

const dayRange = (offset) => {
  const from = new Date();
  from.setHours(0, 0, 0, 0);
  from.setDate(from.getDate() + offset);
  const to = new Date(from);
  to.setDate(to.getDate() + 1);
  return { from, to };
};

const dayLabel = (offset, from) =>
  offset === 0 ? "Today" : offset === -1 ? "Yesterday" : formatDate(from);

const DUES_SHOWN = 6;

/** Plain-text summary for the shop owner on WhatsApp. */
const buildShopMessage = ({ label, date, orders, money, cashInHand, dues, oldDue }) => {
  const total = dues.reduce((sum, row) => sum + row.due, 0);
  const lines = [
    `*${SHOP.name} – ${label === "Today" ? `Today, ${formatDate(date)}` : formatDate(date)}*`,
    "",
    `Orders: ${orders.count} (${formatCurrency(orders.total)})`,
    `Cash collected: ${formatCurrency(money?.cash)}`,
    `GPay received: ${formatCurrency(money?.gpay)}`,
  ];

  if (money?.change > 0) {
    lines.push(`Change given back: ${formatCurrency(money.change)}`);
  }

  if (money?.handedOver > 0) {
    lines.push(`Cash handed over: ${formatCurrency(money.handedOver)}`);
  }

  if (cashInHand !== null) {
    lines.push(`Cash in hand now: ${formatCurrency(cashInHand)}`);
  }

  if (oldDue?.total > 0) {
    lines.push("", `*Old pending collected: ${formatCurrency(oldDue.total)}*`);
    oldDue.rows.forEach((row) => {
      lines.push(`• ${row.customer || row.invoiceNumber} – ${formatCurrency(row.amount)}${row.for ? ` (for ${row.for})` : ""}`);
    });
  }

  lines.push("");

  if (dues.length === 0) {
    lines.push("No pending dues.");
  } else {
    lines.push(`*Still to collect: ${formatCurrency(total)} (${dues.length} customer${dues.length === 1 ? "" : "s"})*`);
    dues.forEach((row) => {
      const place = row.place ? ` (${row.place})` : "";
      lines.push(`• ${row.name}${place} – ${formatCurrency(row.due)}${row.newSince ? " · new" : ""}`);
    });
  }

  return lines.join("\n");
};

export default function SummaryPage() {
  const router = useRouter();
  const settings = useShopSettings();

  const [offset, setOffset] = useState(0);
  const [handoverOpen, setHandoverOpen] = useState(false);
  const [handoverSaving, setHandoverSaving] = useState(false);
  const [undoTarget, setUndoTarget] = useState(null);
  const [undoing, setUndoing] = useState(false);
  const [showAllDues, setShowAllDues] = useState(false);

  const { from, to } = useMemo(() => dayRange(offset), [offset]);
  const label = dayLabel(offset, from);

  // Cached per day: going back to a day (or this page) shows at once and
  // refreshes in the background. Saving an order or payment marks "cash" stale.
  const {
    data: cash,
    error: cashLoadError,
    refetch: loadCash,
  } = useQuery(`cash:summary:${from.getTime()}:${to.getTime()}`, () => getCashSummary(from, to), { staleTime: 15000 });
  const cashError = cashLoadError && !cash ? getErrorMessage(cashLoadError, "Couldn't load cash details") : "";

  // Day's orders and who owes come with the cash summary (worked out on the
  // server with the shared dues rule), so this page never loads every order.
  const ordersLoading = !cash;
  const orders = cash?.orders || { count: 0, total: 0, unpaid: 0 };
  const dues = useMemo(() => cash?.dues?.rows || [], [cash]);
  const duesTotal = cash?.dues?.total || 0;
  const money = cash?.day;
  const cashInHand = cash ? cash.cashInHand.amount : null;
  const oldDue = cash?.oldDue;

  const sendToShop = () => {
    if (!settings.shopWhatsapp) {
      toast("Add the shop's WhatsApp number in Settings first");
      router.push("/settings");
      return;
    }

    openWhatsappText(
      settings.shopWhatsapp,
      buildShopMessage({ label, date: from, orders, money, cashInHand: offset === 0 ? cashInHand : null, dues, oldDue }),
    );
  };

  const saveHandover = async (payload) => {
    setHandoverSaving(true);
    try {
      await addHandover(payload);
      toast.success(`Handed over ${formatCurrency(payload.amount)}`);
      setHandoverOpen(false);
      await loadCash();
    } catch (error) {
      toast.error(getErrorMessage(error, "Couldn't save the handover"));
    } finally {
      setHandoverSaving(false);
    }
  };

  const undoHandover = async () => {
    setUndoing(true);
    try {
      await removeHandover(undoTarget._id);
      toast.success("Handover removed");
      setUndoTarget(null);
      await loadCash();
    } catch (error) {
      toast.error(getErrorMessage(error, "Couldn't remove the handover"));
    } finally {
      setUndoing(false);
    }
  };

  const shownDues = showAllDues ? dues : dues.slice(0, DUES_SHOWN);

  return (
    <Page>
      <PageHeader
        title="Tell the shop"
        subtitle="Today's money and who still owes"
        back
      />

      {/* Cash in hand (always "now") */}
      <Card className="animate-rise overflow-hidden">
        <div className="flex items-end justify-between gap-3 bg-success-soft p-4">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-success">Cash in hand</p>
            <p className="tabular mt-1 text-3xl font-bold text-ink">
              {cashInHand === null ? "—" : formatCurrency(cashInHand)}
            </p>
            <p className="mt-1 text-sm text-muted">
              {cash ? `Cash collected, minus change given back and cash handed over, since ${formatDate(cash.cashInHand.since)}` : "Cash you are carrying"}
            </p>
          </div>
          <Button size="sm" icon={CornerUpLeftIcon} onClick={() => setHandoverOpen(true)} disabled={!cash}>
            Hand over
          </Button>
        </div>
        {cashError && <p className="px-4 py-3 text-sm text-danger">{cashError}</p>}
      </Card>

      {/* Day picker */}
      <div className="flex items-center justify-between gap-2">
        <IconButton icon={ChevronLeftIcon} label="Previous day" variant="secondary" onClick={() => setOffset((value) => value - 1)} />
        <p className="font-semibold text-ink">
          {label}
          {offset !== 0 && offset !== -1 ? "" : <span className="ml-1.5 font-normal text-muted">{formatDate(from)}</span>}
        </p>
        <IconButton
          icon={ChevronRightIcon}
          label="Next day"
          variant="secondary"
          onClick={() => setOffset((value) => Math.min(0, value + 1))}
          disabled={offset >= 0}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <StatTile label="Cash" value={money ? formatCurrencyShort(money.cash) : "—"} icon={CreditCardIcon} tone="success" />
        <StatTile label="GPay" value={money ? formatCurrencyShort(money.gpay) : "—"} icon={SmartphoneIcon} tone="info" />
        <StatTile
          label="Orders"
          value={ordersLoading ? "—" : String(orders.count)}
          hint={ordersLoading ? undefined : `${formatCurrencyShort(orders.total)} billed`}
          icon={PackageIcon}
        />
        <StatTile
          label="Unpaid"
          value={ordersLoading ? "—" : formatCurrencyShort(orders.unpaid)}
          icon={CreditCardIcon}
          tone={orders.unpaid > 0 ? "danger" : "neutral"}
        />
      </div>

      {money && (money.change > 0 || money.handedOver > 0 || cash.handovers.length > 0) && (
        <Card className="px-4 py-1">
          {money.change > 0 && <Row label="Change given back" value={formatCurrency(money.change)} />}
          <Row label="Cash handed over" value={formatCurrency(money.handedOver)} tone="success" />
          {cash.handovers.map((item) => (
            <div key={item._id} className="flex items-center justify-between gap-3 border-t border-line py-2">
              <span className="min-w-0 text-sm text-muted">
                {formatTime(item.createdAt)}
                {item.notes ? ` · ${item.notes}` : ""}
              </span>
              <span className="flex items-center gap-1">
                <span className="tabular font-semibold text-ink">{formatCurrency(item.amount)}</span>
                <IconButton icon={Trash2Icon} label="Remove this handover" variant="ghost" size="sm" onClick={() => setUndoTarget(item)} />
              </span>
            </div>
          ))}
        </Card>
      )}

      {/* Old pending collected for someone else: to pass on */}
      {oldDue?.total > 0 && (
        <Card className="overflow-hidden">
          <CardHeader
            title="Old pending collected"
            subtitle={`${formatCurrency(oldDue.total)} to pass on · not in cash in hand`}
            icon={UserIcon}
          />
          <div className="px-4 pb-1">
            {oldDue.byPerson.map((person) => (
              <Row key={person.name} label={`For ${person.name}`} value={formatCurrency(person.amount)} tone="info" strong />
            ))}
          </div>
          <ul className="divide-y divide-line border-t border-line">
            {oldDue.rows.map((row) => (
              <li key={row.id}>
                <Link href={`/deliveries/${row.id}`} className="flex items-center gap-3 px-4 py-2.5 transition hover:bg-surface-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-ink">{row.customer || row.invoiceNumber}</span>
                    <span className="block truncate text-sm text-muted">
                      {[row.invoiceNumber, row.for && `for ${row.for}`, row.at && formatTime(row.at)].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span className="tabular shrink-0 font-semibold text-info">{formatCurrency(row.amount)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* Who still owes */}
      <Card className="overflow-hidden">
        <CardHeader
          title="Still to collect"
          subtitle={dues.length > 0 ? `${formatCurrency(duesTotal)} from ${dues.length} customer${dues.length === 1 ? "" : "s"}` : undefined}
          icon={CreditCardIcon}
          action={
            <Link href="/dues" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-text">
              <MapPinIcon size={14} /> By area
            </Link>
          }
        />
        {dues.length === 0 ? (
          <EmptyState title="No pending dues" text="Everyone has paid." />
        ) : (
          <ul className="divide-y divide-line">
            {shownDues.map((row) => (
              <li key={row.id}>
                <Link
                  href={row.id ? `/deliveries/customer/${row.id}` : "/deliveries"}
                  className="flex items-center gap-3 px-4 py-3 transition hover:bg-surface-2"
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate font-semibold text-ink">{row.name}</span>
                      {row.newSince && offset === 0 && <Badge tone="info">Today</Badge>}
                    </span>
                    <span className="block truncate text-sm text-muted">
                      {[row.place, plural(row.orders, "order"), `since ${formatDate(row.oldest)}`]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <span className="tabular shrink-0 font-bold text-danger">{formatCurrency(row.due)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {dues.length > DUES_SHOWN && (
          <button
            type="button"
            onClick={() => setShowAllDues((value) => !value)}
            className="flex w-full items-center justify-center gap-1 border-t border-line py-3 text-sm font-semibold text-brand-text"
          >
            {showAllDues ? "Show less" : `Show all ${dues.length}`} <ArrowRightIcon size={14} className={cn(showAllDues && "-rotate-90")} />
          </button>
        )}
      </Card>

      <Button size="lg" block icon={SendIcon} onClick={sendToShop} disabled={!cash && !cashError}>
        Send to shop on WhatsApp
      </Button>
      <p className="-mt-2 text-center text-sm text-subtle">
        {settings.shopWhatsapp ? `Sends to ${settings.shopWhatsapp}` : "Set the shop's number in settings"}
      </p>

      <HandoverSheet
        key={handoverOpen ? "open" : "closed"}
        open={handoverOpen}
        cashInHand={cashInHand || 0}
        loading={handoverSaving}
        onClose={() => setHandoverOpen(false)}
        onSubmit={saveHandover}
      />

      <ConfirmDialog
        open={Boolean(undoTarget)}
        title="Remove this handover?"
        description={undoTarget ? `${formatCurrency(undoTarget.amount)} at ${formatTime(undoTarget.createdAt)} will be added back to cash in hand.` : ""}
        confirmLabel="Remove"
        loading={undoing}
        loadingText="Removing"
        busyAnimation="delete"
        onClose={() => setUndoTarget(null)}
        onConfirm={undoHandover}
      />
    </Page>
  );
}
