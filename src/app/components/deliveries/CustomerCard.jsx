"use client";

import { useMemo, useState } from "react";

import { useRemembered } from "@/utils/pageMemory";
import {
  ChevronDownIcon,
  CornerUpLeftIcon,
  EyeIcon,
  FileTextIcon,
  MapPinIcon,
  MoreVerticalIcon,
  Trash2Icon,
  UserIcon,
} from "@/app/components/ui/icons";
import { SiWhatsapp } from "react-icons/si";

import { formatCurrency, formatDate, formatTime, isToday, plural } from "@/utils/format";
import {
  getDueAmount,
  getOrderItemsLabel,
  getOrderStatus,
  isOrderOpen,
} from "@/utils/orderStatus";
import { ActionSheet, Avatar, Button, Card, Checkbox, IconButton, cn } from "../ui/kit";
import StatusBadge from "../ui/StatusBadge";

const orderDate = (order) => order.deliveryDate || order.createdAt;
const byNewest = (a, b) => new Date(orderDate(b)) - new Date(orderDate(a));
const sumDue = (orders) => orders.reduce((sum, order) => sum + getDueAmount(order), 0);
const sumChange = (orders) => orders.reduce((sum, order) => sum + Number(order.customerCredit || 0), 0);

const SectionLabel = ({ children, amount, tone = "text-subtle" }) => (
  <div className="flex items-baseline justify-between gap-3 bg-surface-2 px-4 py-2">
    <p className="text-xs font-bold uppercase tracking-wide text-subtle">{children}</p>
    {amount != null && <p className={cn("tabular text-sm font-bold", tone)}>{formatCurrency(amount)}</p>}
  </div>
);

// One customer, one day. Collapsed: how much, is it paid, and anything older
// still open. Expanded, person-wise:
//   - this day's orders (each with Pay / Give back)
//   - earlier unpaid orders (Pay each)
//   - earlier change still to give back (Give back each)
//   - Pay all / Give back all when more than one is open
//
// `earlier` is passed only on the customer's newest card, so older dues are
// listed once, not under every day.
//
// Mass payment: tapping the avatar selects this card's unpaid orders and
// turns every card into selection mode (avatar -> checkbox, per-order boxes).
export default function CustomerCard({
  customer,
  orders = [],
  dateKey,
  earlier = { open: [], change: [] },
  onView,
  onViewCustomer,
  onDelete,
  onDeleteCustomer,
  onChangePlace,
  onPayment,
  onSettleCustomerCredit,
  onPayAll,
  onGiveBackAll,
  onWhatsapp,
  onSharePdf,
  selecting = false,
  selectedIds,
  onToggleOrders,
  memoryKey,
}) {
  // Remembered (when the list gives a key) so going back keeps cards open.
  const [expanded, setExpanded] = useRemembered(memoryKey || `card:${customer?._id}`, false);
  const [menu, setMenu] = useState(null);

  const sortedOrders = useMemo(() => [...orders].sort(byNewest), [orders]);
  const earlierOpen = useMemo(() => [...earlier.open].sort(byNewest), [earlier.open]);
  const earlierChange = useMemo(() => [...earlier.change].sort(byNewest), [earlier.change]);

  const dayOpen = sortedOrders.filter(isOrderOpen);
  const dayChangeOrders = sortedOrders.filter((order) => Number(order.customerCredit || 0) > 0);

  const allOpen = [...dayOpen, ...earlierOpen];
  const allChange = [...dayChangeOrders, ...earlierChange];

  const dayTotal = sortedOrders.reduce((sum, order) => sum + Number(order.totalAmount || 0), 0);
  const dayDue = sumDue(dayOpen);
  const earlierDue = sumDue(earlierOpen);
  const allDue = dayDue + earlierDue;
  const allChangeAmount = sumChange(allChange);

  const groupStatus =
    dayOpen.length === 0
      ? { label: "Paid", tone: "success" }
      : orders.length === 1
        ? getOrderStatus(orders[0])
        : { label: `${dayOpen.length} unpaid`, tone: "warning" };

  const isSelected = (order) => Boolean(selectedIds?.has(order._id));
  const selectedCount = dayOpen.filter(isSelected).length;
  const cardChecked =
    dayOpen.length > 0 && selectedCount === dayOpen.length ? true : selectedCount > 0 ? "mixed" : false;
  const toggleCard = (checked) => onToggleOrders?.(dayOpen, checked ?? cardChecked !== true);

  const latest = sortedOrders[0];
  const hasPhone = Boolean(String(customer?.phone || "").replace(/\D/g, ""));
  const dayHeading = isToday(dateKey ? `${dateKey}T12:00:00` : orderDate(latest || {}))
    ? "Today's orders"
    : "Orders this day";

  return (
    <Card className={cn("overflow-hidden transition", cardChecked && "ring-2 ring-brand")}>
      <div className="flex items-center transition hover:bg-surface-2">
      {/* Avatar doubles as the selection handle for mass payment. */}
      <div className="grid w-[4.25rem] shrink-0 place-items-center self-stretch pl-1">
        {selecting && dayOpen.length > 0 ? (
          <Checkbox
            checked={cardChecked}
            onChange={toggleCard}
            label={`Select unpaid orders of ${customer?.name || "customer"}`}
          />
        ) : dayOpen.length > 0 ? (
          <button
            type="button"
            onClick={() => toggleCard(true)}
            aria-label={`Select unpaid orders of ${customer?.name || "customer"}`}
            className="rounded-full transition active:scale-90"
          >
            <Avatar name={customer?.name} tone={allDue > 0 ? groupStatus.tone : "success"} />
          </button>
        ) : (
          <Avatar
            name={customer?.name}
            tone="success"
            className={cn(selecting && "opacity-40")}
          />
        )}
      </div>
      <button
        type="button"
        onClick={() => setExpanded((value) => !value)}
        aria-expanded={expanded}
        className="flex min-w-0 flex-1 items-center gap-3 py-4 pr-4 text-left"
      >

        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-semibold text-ink">
            {customer?.name || "Unknown customer"}
          </p>
          <p className="mt-1 truncate text-sm text-muted">
            {[latest?.place, `${orders.length} order${orders.length === 1 ? "" : "s"}`, formatTime(orderDate(latest || {}))]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {earlierDue > 0 && (
            <p className="tabular mt-1 truncate text-sm font-semibold text-danger">
              + Earlier due {formatCurrency(earlierDue)}
            </p>
          )}
          {allChangeAmount > 0 && (
            <p className="tabular mt-1 truncate text-sm font-semibold text-accent">
              Give back {formatCurrency(allChangeAmount)}
            </p>
          )}
        </div>

        {/* Fixed-width money column so every card lines up the same. */}
        <div className="flex min-w-20 shrink-0 flex-col items-end gap-1 text-right">
          <p className="tabular text-base font-bold text-ink">{formatCurrency(dayTotal)}</p>
          <StatusBadge status={groupStatus} />
          {dayDue > 0 && dayDue < dayTotal && (
            <span className="tabular text-sm font-semibold text-warning">Due {formatCurrency(dayDue)}</span>
          )}
        </div>

        <ChevronDownIcon
          size={20}
          className={cn("shrink-0 text-subtle transition-transform", expanded && "rotate-180")}
        />
      </button>
      </div>

      {expanded && (
        <div className="animate-fade border-t border-line">
          {/* 1. This day's orders */}
          <SectionLabel amount={dayTotal}>{dayHeading}</SectionLabel>
          <ul className="divide-y divide-line">
            {sortedOrders.map((order) => {
              const status = getOrderStatus(order);
              const due = getDueAmount(order);
              const open = isOrderOpen(order);
              const change = Number(order.customerCredit || 0);

              return (
                <li key={order._id} className={cn("px-4 py-3 transition", isSelected(order) && "bg-brand-soft")}>
                  <div className="flex items-start justify-between gap-3">
                    {selecting && open && (
                      <Checkbox
                        checked={isSelected(order)}
                        onChange={(checked) => onToggleOrders?.([order], checked)}
                        label={`Select ${order.invoiceNumber || "order"}`}
                        className="mt-0.5"
                      />
                    )}
                    <button type="button" onClick={() => onView?.(order)} className="min-w-0 flex-1 text-left">
                      <p className="flex items-center gap-2 text-[15px] font-semibold text-ink">
                        <span className="truncate">{order.invoiceNumber || "Order"}</span>
                        <StatusBadge status={status} />
                      </p>
                      <p className="mt-0.5 truncate text-sm text-muted">
                        {formatTime(orderDate(order))} · {getOrderItemsLabel(order)}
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
                        Pay {formatCurrency(due || order.totalAmount)}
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
                      <Button size="sm" variant="secondary" icon={EyeIcon} onClick={() => onView?.(order)} className="flex-1">
                        View order
                      </Button>
                    )}
                    <IconButton
                      icon={MoreVerticalIcon}
                      label={`More actions for ${order.invoiceNumber || "order"}`}
                      size="sm"
                      onClick={() => setMenu({ type: "order", order })}
                    />
                  </div>
                </li>
              );
            })}
          </ul>

          {/* 2. Earlier unpaid orders */}
          {earlierOpen.length > 0 && (
            <>
              <SectionLabel amount={earlierDue} tone="text-danger">Earlier unpaid</SectionLabel>
              <ul className="divide-y divide-line">
                {earlierOpen.map((order) => {
                  const status = getOrderStatus(order);

                  return (
                    <li key={order._id} className="flex items-center gap-3 px-4 py-2.5">
                      <button type="button" onClick={() => onView?.(order)} className="min-w-0 flex-1 text-left">
                        <p className="flex items-center gap-2 text-[15px] font-semibold text-ink">
                          <span className="truncate">{formatDate(orderDate(order))}</span>
                          <StatusBadge status={status} />
                        </p>
                        <p className="truncate text-sm text-muted">{order.invoiceNumber}</p>
                      </button>
                      <Button size="sm" variant="secondary" onClick={() => onPayment?.(order)}>
                        Pay {formatCurrency(getDueAmount(order))}
                      </Button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          {/* 3. Earlier change still to give back */}
          {earlierChange.length > 0 && (
            <>
              <SectionLabel amount={sumChange(earlierChange)} tone="text-accent">Change still to give from earlier</SectionLabel>
              <ul className="divide-y divide-line">
                {earlierChange.map((order) => (
                  <li key={order._id} className="flex items-center gap-3 px-4 py-2.5">
                    <button type="button" onClick={() => onView?.(order)} className="min-w-0 flex-1 text-left">
                      <p className="truncate text-[15px] font-semibold text-ink">{formatDate(orderDate(order))}</p>
                      <p className="truncate text-sm text-muted">{order.invoiceNumber}</p>
                    </button>
                    <Button
                      size="sm"
                      variant="accent-soft"
                      onClick={() => onSettleCustomerCredit?.(customer, order)}
                    >
                      Give back {formatCurrency(order.customerCredit)}
                    </Button>
                  </li>
                ))}
              </ul>
            </>
          )}

          {/* 4. Settle everything at once */}
          {(allOpen.length > 1 || allChange.length > 1) && (
            <div className="space-y-2 border-t border-line p-4">
              {allOpen.length > 1 && (
                <Button block size="lg" onClick={() => onPayAll?.(customer, allOpen)}>
                  Pay all {formatCurrency(allDue)}
                  <span className="font-medium opacity-80"> · {plural(allOpen.length, "order")}</span>
                </Button>
              )}
              {allChange.length > 1 && (
                <Button
                  block
                  variant="accent-soft"
                  icon={CornerUpLeftIcon}
                  onClick={() => onGiveBackAll?.(customer, allChange)}
                >
                  Give back all {formatCurrency(allChangeAmount)}
                </Button>
              )}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 border-t border-line bg-surface-2 px-4 py-2.5">
            <Button size="sm" variant="ghost" icon={UserIcon} onClick={() => onViewCustomer?.(customer, sortedOrders)}>
              All orders of this customer
            </Button>
            <IconButton
              icon={MoreVerticalIcon}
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
          { label: "View order details", icon: EyeIcon, onClick: () => onView?.(menu.order) },
          {
            label: "Send bill on WhatsApp",
            icon: SiWhatsapp,
            hint: hasPhone ? undefined : "No phone number saved",
            onClick: () => onWhatsapp?.(menu.order),
          },
          { label: "Share bill as PDF", icon: FileTextIcon, onClick: () => onSharePdf?.(menu.order) },
          { label: "Delete this order", icon: Trash2Icon, tone: "danger", onClick: () => onDelete?.(menu.order) },
        ]}
      />

      <ActionSheet
        open={menu?.type === "customer"}
        onClose={() => setMenu(null)}
        title={customer?.name || "Unknown customer"}
        subtitle={customer?.phone || customer?.place}
        items={[
          { label: "View all orders", icon: UserIcon, onClick: () => onViewCustomer?.(customer, sortedOrders) },
          ...(onChangePlace
            ? [{ label: customer?.place ? `Change place (now ${customer.place})` : "Set place", icon: MapPinIcon, onClick: () => onChangePlace(customer) }]
            : []),
          {
            label: "Delete customer and all their orders",
            icon: Trash2Icon,
            tone: "danger",
            onClick: () => onDeleteCustomer?.(customer, sortedOrders),
          },
        ]}
      />
    </Card>
  );
}
