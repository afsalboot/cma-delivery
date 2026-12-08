"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import {
  FiArrowRight,
  FiChevronLeft,
  FiChevronRight,
  FiCornerUpLeft,
  FiCreditCard,
  FiMapPin,
  FiPackage,
  FiSend,
  FiSettings,
  FiSmartphone,
  FiTrash2,
} from "react-icons/fi";

import { useDeliveries } from "@/context/DeliveryContext";
import { addHandover, getCashSummary, removeHandover } from "@/service/cashApi";
import { SHOP } from "@/utils/billPdf";
import { getCustomerDues } from "@/utils/dues";
import { getErrorMessage } from "@/utils/errorMessage";
import { formatCurrency, formatDate, formatTime } from "@/utils/format";
import { getDueAmount, isOrderOpen } from "@/utils/orderStatus";
import { openWhatsappText } from "@/utils/shareBill";
import { useShopSettings } from "@/utils/shopSettings";

import HandoverSheet from "../components/summary/HandoverSheet";
import ShopSettingsSheet from "../components/summary/ShopSettingsSheet";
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
const buildShopMessage = ({ label, date, orders, money, cashInHand, dues }) => {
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
  const { deliveries, loading: ordersLoading } = useDeliveries();
  const settings = useShopSettings();

  const [offset, setOffset] = useState(0);
  const [cash, setCash] = useState(null);
  const [cashError, setCashError] = useState("");
  const [handoverOpen, setHandoverOpen] = useState(false);
  const [handoverSaving, setHandoverSaving] = useState(false);
  const [undoTarget, setUndoTarget] = useState(null);
  const [undoing, setUndoing] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [showAllDues, setShowAllDues] = useState(false);

  const { from, to } = useMemo(() => dayRange(offset), [offset]);
  const label = dayLabel(offset, from);

  const loadCash = useCallback(async () => {
    try {
      setCash(await getCashSummary(from, to));
      setCashError("");
    } catch (error) {
      setCashError(getErrorMessage(error, "Couldn't load cash details"));
    }
  }, [from, to]);

  useEffect(() => {
    let active = true;
    getCashSummary(from, to)
      .then((data) => {
        if (active) {
          setCash(data);
          setCashError("");
        }
      })
      .catch((error) => active && setCashError(getErrorMessage(error, "Couldn't load cash details")));
    return () => {
      active = false;
    };
  }, [from, to]);

  // Orders delivered that day.
  const orders = useMemo(() => {
    const list = deliveries.filter((order) => {
      const when = new Date(order.deliveryDate || order.createdAt);
      return when >= from && when < to;
    });

    return {
      count: list.length,
      total: list.reduce((sum, order) => sum + Number(order.totalAmount || 0), 0),
      unpaid: list.reduce((sum, order) => sum + (isOrderOpen(order) ? getDueAmount(order) : 0), 0),
    };
  }, [deliveries, from, to]);

  const dues = useMemo(() => getCustomerDues(deliveries, from), [deliveries, from]);
  const duesTotal = dues.reduce((sum, row) => sum + row.due, 0);
  const money = cash?.day;
  const cashInHand = cash ? cash.cashInHand.amount : null;

  const sendToShop = () => {
    if (!settings.shopWhatsapp) {
      setSettingsOpen(true);
      toast("Add the shop's WhatsApp number first");
      return;
    }

    openWhatsappText(
      settings.shopWhatsapp,
      buildShopMessage({ label, date: from, orders, money, cashInHand: offset === 0 ? cashInHand : null, dues }),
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
        actions={<IconButton icon={FiSettings} label="Summary settings" variant="secondary" onClick={() => setSettingsOpen(true)} />}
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
              {cash ? `Cash collected − change − handed over, since ${formatDate(cash.cashInHand.since)}` : "Cash you are carrying"}
            </p>
          </div>
          <Button size="sm" icon={FiCornerUpLeft} onClick={() => setHandoverOpen(true)} disabled={!cash}>
            Hand over
          </Button>
        </div>
        {cashError && <p className="px-4 py-3 text-sm text-danger">{cashError}</p>}
      </Card>

      {/* Day picker */}
      <div className="flex items-center justify-between gap-2">
        <IconButton icon={FiChevronLeft} label="Previous day" variant="secondary" onClick={() => setOffset((value) => value - 1)} />
        <p className="font-semibold text-ink">
          {label}
          {offset !== 0 && offset !== -1 ? "" : <span className="ml-1.5 font-normal text-muted">{formatDate(from)}</span>}
        </p>
        <IconButton
          icon={FiChevronRight}
          label="Next day"
          variant="secondary"
          onClick={() => setOffset((value) => Math.min(0, value + 1))}
          disabled={offset >= 0}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <StatTile label="Cash collected" value={money ? formatCurrency(money.cash) : "—"} icon={FiCreditCard} tone="success" />
        <StatTile label="GPay received" value={money ? formatCurrency(money.gpay) : "—"} icon={FiSmartphone} tone="info" />
        <StatTile
          label="Orders"
          value={ordersLoading ? "—" : String(orders.count)}
          hint={ordersLoading ? undefined : `${formatCurrency(orders.total)} billed`}
          icon={FiPackage}
        />
        <StatTile
          label="Unpaid that day"
          value={ordersLoading ? "—" : formatCurrency(orders.unpaid)}
          icon={FiCreditCard}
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
                <IconButton icon={FiTrash2} label="Remove this handover" variant="ghost" size="sm" onClick={() => setUndoTarget(item)} />
              </span>
            </div>
          ))}
        </Card>
      )}

      {/* Who still owes */}
      <Card className="overflow-hidden">
        <CardHeader
          title="Still to collect"
          subtitle={dues.length > 0 ? `${formatCurrency(duesTotal)} from ${dues.length} customer${dues.length === 1 ? "" : "s"}` : undefined}
          icon={FiCreditCard}
          action={
            <Link href="/dues" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-text">
              <FiMapPin size={14} /> By area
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
                      {[row.place, `${row.orders} order${row.orders === 1 ? "" : "s"}`, `since ${formatDate(row.oldest)}`]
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
            {showAllDues ? "Show less" : `Show all ${dues.length}`} <FiArrowRight size={14} className={cn(showAllDues && "-rotate-90")} />
          </button>
        )}
      </Card>

      <Button size="lg" block icon={FiSend} onClick={sendToShop} disabled={!cash && !cashError}>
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

      <ShopSettingsSheet key={settingsOpen ? "open" : "closed"} open={settingsOpen} onClose={() => setSettingsOpen(false)} />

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
