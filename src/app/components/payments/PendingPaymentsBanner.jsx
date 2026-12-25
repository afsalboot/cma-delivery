"use client";

import Link from "next/link";
import { ChevronRightIcon, SmartphoneIcon } from "@/app/components/ui/icons";

import { usePendingPayments } from "@/hooks/usePayments";
import { formatCurrency, plural } from "@/utils/format";
import { cn } from "../ui/kit";

/** Home: "2 GPay payments to check · ₹780" while any wait. */
export default function PendingPaymentsBanner({ className }) {
  const pending = usePendingPayments();

  if (pending.length === 0) return null;

  const total = pending.reduce((sum, item) => sum + Number(item.amount || 0), 0);

  return (
    <Link
      href="/payments"
      className={cn("animate-rise flex items-center gap-3 rounded-2xl border-2 border-info bg-info-soft px-4 py-3 text-info active:scale-[0.99]", className)}
    >
      <SmartphoneIcon size={20} className="shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block font-bold">
          {plural(pending.length, "GPay payment")} to check
        </span>
        <span className="block text-sm">
          <span className="tabular">{formatCurrency(total)}</span> came in · tap to mark who paid
        </span>
      </span>
      <ChevronRightIcon size={20} className="shrink-0" />
    </Link>
  );
}
