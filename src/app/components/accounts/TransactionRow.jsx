"use client";

import Link from "next/link";
import {
  AlertCircleIcon,
  ArrowDownLeftIcon,
  CornerUpLeftIcon,
  GiftIcon,
  Trash2Icon,
} from "@/app/components/ui/icons";

import { formatPaymentMethod } from "@/utils/paymentLabels";
import { formatCurrency, formatTime } from "@/utils/format";
import { transactionTypeMeta } from "@/utils/orderStatus";
import { IconButton, cn } from "../ui/kit";

const typeIcons = {
  PAYMENT: ArrowDownLeftIcon,
  PAYMENT_RECEIVED: ArrowDownLeftIcon,
  CREDIT: AlertCircleIcon,
  CUSTOMER_CREDIT: GiftIcon,
  CHANGE_GIVEN: CornerUpLeftIcon,
};

const toneIcon = {
  success: "bg-success-soft text-success",
  danger: "bg-danger-soft text-danger",
  accent: "bg-accent-soft text-accent",
  warning: "bg-warning-soft text-warning",
  neutral: "bg-surface-2 text-muted",
};

const toneText = {
  success: "text-success",
  danger: "text-danger",
  accent: "text-accent",
  warning: "text-warning",
  neutral: "text-ink",
};

// One ledger line: what happened, for which order, how much.
// onDelete: shows a delete button on received payments (to remove one saved
// by mistake, e.g. the same money twice).
export default function TransactionRow({ transaction, showCustomer = false, onDelete }) {
  const meta = transactionTypeMeta[transaction.type] || { label: transaction.type, tone: "neutral" };
  const Icon = typeIcons[transaction.type] || ArrowDownLeftIcon;
  const deliveryId = transaction.delivery?._id || transaction.delivery;
  const createdCredit = Number(transaction.customerCreditCreated || 0);
  const isDueEntry = String(transaction._id || "").startsWith("due-");

  const details = [
    transaction.delivery?.invoiceNumber,
    transaction.method && transaction.type !== "CREDIT" ? formatPaymentMethod(transaction.method) : null,
    formatTime(transaction.createdAt),
  ].filter(Boolean);

  const content = (
    <>
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-full", toneIcon[meta.tone])}>
        <Icon size={18} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold text-ink">
          {showCustomer ? transaction.customer?.name || "Unknown customer" : meta.label}
        </p>
        <p className="truncate text-sm text-muted">
          {showCustomer ? [meta.label, ...details].join(" · ") : details.join(" · ")}
        </p>
        {createdCredit > 0 && (
          <p className="truncate text-sm font-medium text-accent">
            +{formatCurrency(createdCredit)} kept as advance
          </p>
        )}
        {isDueEntry && <p className="text-sm text-subtle">Still unpaid</p>}
      </div>
      <p className={cn("tabular min-w-22 shrink-0 text-right font-bold", toneText[meta.tone])}>
        {formatCurrency(transaction.amount)}
      </p>
    </>
  );

  const className = "flex items-center gap-3 px-4 py-3 transition";
  const canDelete = Boolean(onDelete) && ["PAYMENT", "PAYMENT_RECEIVED"].includes(transaction.type) && !isDueEntry;

  const row = deliveryId ? (
    <Link href={`/deliveries/${deliveryId}`} className={cn(className, "min-w-0 flex-1 hover:bg-surface-2")}>
      {content}
    </Link>
  ) : (
    <div className={cn(className, "min-w-0 flex-1")}>{content}</div>
  );

  if (!canDelete) {
    return row;
  }

  return (
    <div className="flex items-center">
      {row}
      <IconButton
        icon={Trash2Icon}
        size="sm"
        variant="ghost-danger"
        label="Delete this payment"
        onClick={() => onDelete(transaction)}
        className="mr-2"
      />
    </div>
  );
}
