"use client";

import { useMemo, useState } from "react";
import {
  FiChevronDown,
  FiEye,
  FiMoreVertical,
  FiTrash2,
  FiUser,
} from "react-icons/fi";
import { SiWhatsapp } from "react-icons/si";

import { formatCurrency, formatTime } from "@/utils/format";
import {
  getDueAmount,
  getOrderItemsLabel,
  getOrderStatus,
  isOrderOpen,
} from "@/utils/orderStatus";
import { ActionSheet, Avatar, Badge, Button, Card, IconButton, cn } from "../ui/kit";

// One customer's orders for one day. Collapsed it answers "how much, and is it
// paid?"; expanded it lists each order with a single main action.
export default function CustomerCard({
  customer,
  orders = [],
  onView,
  onViewCustomer,
  onDelete,
  onDeleteCustomer,
  onPayment,
  onSettleCustomerCredit,
  onWhatsapp,
}) {
  const [expanded, setExpanded] = useState(false);
  const [menu, setMenu] = useState(null);

  const sortedOrders = useMemo(
    () =>
      [...orders].sort(
        (a, b) =>
          new Date(b.deliveryDate || b.createdAt) - new Date(a.deliveryDate || a.createdAt),
      ),
    [orders],
  );

  const summary = useMemo(
    () =>
      orders.reduce(
        (acc, order) => {
          acc.total += Number(order.totalAmount || 0);
          acc.due += isOrderOpen(order) ? getDueAmount(order) : 0;
          acc.change += Number(order.customerCredit || 0);
          acc.open += isOrderOpen(order) ? 1 : 0;
          return acc;
        },
        { total: 0, due: 0, change: 0, open: 0 },
      ),
    [orders],
  );

  const groupStatus =
    summary.open === 0
      ? { label: "Paid", tone: "success" }
      : orders.length === 1
        ? getOrderStatus(orders[0])
        : { label: `${summary.open} unpaid`, tone: "warning" };

  const latest = sortedOrders[0];
  const hasPhone = Boolean(String(customer?.phone || "").replace(/\D/g, ""));

  return (
    <Card className="overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((value) => !value)}
        aria-expanded={expanded}
        className="flex w-full items-center gap-3 p-4 text-left transition hover:bg-surface-2"
      >
        <Avatar name={customer?.name} tone={groupStatus.tone} />

        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-semibold text-ink">
            {customer?.name || "Unknown customer"}
          </p>
          <p className="mt-1 truncate text-sm text-muted">
            {[latest?.place, `${orders.length} order${orders.length === 1 ? "" : "s"}`, formatTime(latest?.deliveryDate || latest?.createdAt)]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {summary.change > 0 && (
            <p className="tabular mt-1 truncate text-sm font-semibold text-accent">
              Give back {formatCurrency(summary.change)}
            </p>
          )}
        </div>

        {/* Fixed-width money column so every card lines up the same. */}
        <div className="flex min-w-20 shrink-0 flex-col items-end gap-1 text-right">
          <p className="tabular text-base font-bold text-ink">{formatCurrency(summary.total)}</p>
          <Badge tone={groupStatus.tone}>{groupStatus.label}</Badge>
          {summary.due > 0 && summary.due < summary.total && (
            <span className="tabular text-sm font-semibold text-warning">Due {formatCurrency(summary.due)}</span>
          )}
        </div>

        <FiChevronDown
          size={20}
          className={cn("shrink-0 text-subtle transition-transform", expanded && "rotate-180")}
        />
      </button>

      {expanded && (
        <div className="animate-fade border-t border-line">
          <ul className="divide-y divide-line">
            {sortedOrders.map((order) => {
              const status = getOrderStatus(order);
              const due = getDueAmount(order);
              const open = isOrderOpen(order);
              const change = Number(order.customerCredit || 0);

              return (
                <li key={order._id} className="px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onView?.(order)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="flex items-center gap-2 text-[15px] font-semibold text-ink">
                        <span className="truncate">{order.invoiceNumber || "Order"}</span>
                        <Badge tone={status.tone}>{status.label}</Badge>
                      </p>
                      <p className="mt-0.5 truncate text-sm text-muted">
                        {formatTime(order.deliveryDate || order.createdAt)} · {getOrderItemsLabel(order)}
                      </p>
                    </button>
                    <div className="min-w-20 shrink-0 text-right">
                      <p className="tabular font-bold text-ink">{formatCurrency(order.totalAmount)}</p>
                      {open && due > 0 && due < Number(order.totalAmount || 0) && (
                        <p className="tabular text-sm font-semibold text-warning">Due {formatCurrency(due)}</p>
                      )}
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-center gap-2">
                    {open && (
                      <Button size="sm" onClick={() => onPayment?.(order)} className="flex-1">
                        Collect {formatCurrency(due || order.totalAmount)}
                      </Button>
                    )}
                    {change > 0 && (
                      <Button
                        size="sm"
                        variant="accent-soft"
                        onClick={() => onSettleCustomerCredit?.(customer, order)}
                        className="flex-1"
                      >
                        Give back {formatCurrency(change)}
                      </Button>
                    )}
                    {!open && change <= 0 && (
                      <Button size="sm" variant="secondary" icon={FiEye} onClick={() => onView?.(order)} className="flex-1">
                        View order
                      </Button>
                    )}
                    <IconButton
                      icon={FiMoreVertical}
                      label={`More actions for ${order.invoiceNumber || "order"}`}
                      size="sm"
                      onClick={() => setMenu({ type: "order", order })}
                    />
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="flex items-center justify-between gap-2 border-t border-line bg-surface-2 px-4 py-2.5">
            <Button
              size="sm"
              variant="ghost"
              icon={FiUser}
              onClick={() => onViewCustomer?.(customer, sortedOrders)}
            >
              All orders of this customer
            </Button>
            <IconButton
              icon={FiMoreVertical}
              label={`More actions for ${customer?.name || "customer"}`}
              size="sm"
              variant="ghost"
              onClick={() => setMenu({ type: "customer" })}
            />
          </div>
        </div>
      )}

      <ActionSheet
        open={menu?.type === "order"}
        onClose={() => setMenu(null)}
        title={menu?.order?.invoiceNumber}
        subtitle={`${customer?.name || "Unknown customer"} · ${formatCurrency(menu?.order?.totalAmount)}`}
        items={[
          { label: "View order details", icon: FiEye, onClick: () => onView?.(menu.order) },
          {
            label: "Send bill on WhatsApp",
            icon: SiWhatsapp,
            hint: hasPhone ? undefined : "No phone number saved",
            onClick: () => onWhatsapp?.(menu.order),
          },
          { label: "Delete this order", icon: FiTrash2, tone: "danger", onClick: () => onDelete?.(menu.order) },
        ]}
      />

      <ActionSheet
        open={menu?.type === "customer"}
        onClose={() => setMenu(null)}
        title={customer?.name || "Unknown customer"}
        subtitle={customer?.phone || customer?.place}
        items={[
          {
            label: "View all orders",
            icon: FiUser,
            onClick: () => onViewCustomer?.(customer, sortedOrders),
          },
          {
            label: "Delete customer and all their orders",
            icon: FiTrash2,
            tone: "danger",
            onClick: () => onDeleteCustomer?.(customer, sortedOrders),
          },
        ]}
      />
    </Card>
  );
}
