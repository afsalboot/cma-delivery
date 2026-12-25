"use client";

import Link from "next/link";
import { ChevronRightIcon, MapPinIcon } from "@/app/components/ui/icons";

import { formatCurrency, formatSmartDateTime } from "@/utils/format";
import {
  getDueAmount,
  getOrderItemsLabel,
  getOrderStatus,
  isOrderOpen,
} from "@/utils/orderStatus";
import { Avatar, Button, Card } from "../ui/kit";
import StatusBadge from "../ui/StatusBadge";

const toneText = { accent: "text-accent", warning: "text-warning", info: "text-info", danger: "text-danger" };

// The standard way an order is shown in every list. Tapping the card opens the
// order; the optional button collects payment without leaving the list.
export default function OrderCard({
  order,
  showCustomer = true,
  showPayButton = false,
  onPayment,
  amountLabel,
  amount,
  // Optional { tone, label } in place of the paid/unpaid status (e.g. change to give back).
  statusOverride,
}) {
  const status = statusOverride || getOrderStatus(order);
  const due = getDueAmount(order);
  const open = isOrderOpen(order);
  const displayAmount = amount ?? order.totalAmount;

  return (
    <Card as="article" className="overflow-hidden">
      <Link
        href={`/deliveries/${order._id}`}
        className="flex items-start gap-3 p-4 transition hover:bg-surface-2"
      >
        {showCustomer && <Avatar name={order.customer?.name} tone={status.tone} />}

        {/* Left: who / where / when — always truncates, never widens the card. */}
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-semibold text-ink">
            {showCustomer
              ? order.customer?.name || "Unknown customer"
              : order.invoiceNumber || "Order"}
          </p>
          <p className="mt-1 flex min-w-0 items-center gap-1 text-sm text-muted">
            {showCustomer && <span className="shrink-0">{order.invoiceNumber}</span>}
            {showCustomer && order.place && <span aria-hidden="true">·</span>}
            {order.place && (
              <span className="inline-flex min-w-0 items-center gap-1">
                {!showCustomer && <MapPinIcon size={13} className="shrink-0" />}
                <span className="truncate">{order.place}</span>
              </span>
            )}
          </p>
          <p className="mt-1 truncate text-sm text-subtle">
            {formatSmartDateTime(order.deliveryDate || order.createdAt)} ·{" "}
            {getOrderItemsLabel(order)}
          </p>
          {Number(order.oldDueAmount || 0) > 0 && (
            <p className="mt-1 truncate text-sm font-semibold text-info">
              + {formatCurrency(order.oldDueAmount)} old pending{order.oldDueFor ? ` for ${order.oldDueFor}` : ""}
            </p>
          )}
        </div>

        {/* Right: fixed-width money column, identical in every card. */}
        <div className="flex min-w-20 shrink-0 flex-col items-end gap-1 text-right">
          <p className={`tabular text-base font-bold ${statusOverride ? toneText[statusOverride.tone] || "text-ink" : "text-ink"}`}>
            {formatCurrency(displayAmount)}
          </p>
          <StatusBadge status={status} />
          {amountLabel ? (
            <span className="text-sm text-subtle">{amountLabel}</span>
          ) : (
            open &&
            due > 0 &&
            due < Number(order.totalAmount || 0) && (
              <span className="tabular text-sm font-semibold text-warning">
                Due {formatCurrency(due)}
              </span>
            )
          )}
        </div>

        {!showPayButton && (
          <ChevronRightIcon className="mt-3 shrink-0 text-subtle" size={18} />
        )}
      </Link>

      {showPayButton && open && (
        <div className="border-t border-line px-4 py-3">
          <Button block onClick={() => onPayment?.(order)}>
            Collect {formatCurrency(due || order.totalAmount)}
          </Button>
        </div>
      )}
    </Card>
  );
}
