"use client";

import { useState } from "react";
import { MinusIcon, PlusIcon } from "@/app/components/ui/icons";

import { formatCurrency, plural } from "@/utils/format";

import { Button, ChipGroup, Input, Sheet, cn } from "../ui/kit";

/**
 * Delivery boy payout, full or partial. Partial pays the oldest unpaid orders
 * first, whole orders only. Each order has its own pay (the rate when it was
 * made), so amounts are added up order by order.
 *
 * @param {{ open, pendingAmounts: number[], perOrder, loading, onClose, onSubmit }} props
 *   pendingAmounts: pay of each unpaid order, oldest first
 *   onSubmit(amount | undefined)  undefined = pay everything
 */
export default function PayoutSheet({ open, pendingAmounts = [], perOrder = 10, loading, onClose, onSubmit }) {
  // Running totals: steps[n] = pay for the n oldest orders.
  const steps = pendingAmounts.reduce((list, pay) => [...list, list[list.length - 1] + Number(pay || 0)], [0]);
  const pendingOrders = pendingAmounts.length;
  const pending = steps[pendingOrders];
  const [value, setValue] = useState(String(pending || ""));

  const typed = Number(value || 0);
  // Whole orders that fit in the typed amount.
  let orders = 0;
  while (orders < pendingOrders && steps[orders + 1] <= typed + 0.001) orders += 1;
  const payAmount = steps[orders];
  const remaining = pending - payAmount;
  const isFull = orders === pendingOrders && pendingOrders > 0;
  const roundedDown = typed > 0 && typed !== payAmount && typed <= pending;
  const sameRate = pendingAmounts.every((pay) => pay === pendingAmounts[0]);
  const rateText = pendingOrders === 0 ? formatCurrency(perOrder) : sameRate ? formatCurrency(pendingAmounts[0]) : "mixed rates";

  const setAmount = (amount) => setValue(String(Math.max(0, Math.min(pending, amount))));
  const half = steps[Math.floor(pendingOrders / 2)];

  const presets = [
    { value: "50", amount: 50, label: "₹50" },
    { value: "100", amount: 100, label: "₹100" },
    { value: "half", amount: half, label: `Half · ${formatCurrency(half)}` },
    { value: "full", amount: pending, label: "Full" },
  ].filter((preset) => preset.amount > 0 && preset.amount <= pending);

  const activePreset = presets.find((preset) => preset.amount === payAmount && typed === payAmount)?.value || "";

  return (
    <Sheet
      open={open}
      onClose={onClose}
      dismissable={!loading}
      title="Pay delivery boy"
      subtitle={`${formatCurrency(pending)} pending · ${plural(pendingOrders, "order")} · ${rateText}${sameRate ? " each" : ""}`}
      footer={
        <Button
          block
          size="lg"
          onClick={() => onSubmit(isFull ? undefined : payAmount)}
          loading={loading}
          loadingText={`Paying ${formatCurrency(payAmount)}`}
          busyAnimation="giveBack"
          disabled={orders <= 0}
        >
          {orders > 0 ? `Pay ${formatCurrency(payAmount)}` : `Enter at least ${formatCurrency(steps[1] || perOrder)}`}
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAmount(steps[Math.max(0, orders - 1)])}
            disabled={payAmount <= 0}
            aria-label="Pay for one order less"
            className="grid size-14 shrink-0 place-items-center rounded-xl border border-line bg-surface text-ink transition active:scale-95 disabled:opacity-40"
          >
            <MinusIcon size={20} />
          </button>
          <span className="relative block flex-1">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lg font-semibold text-subtle">₹</span>
            <Input
              type="text"
              inputMode="numeric"
              autoComplete="off"
              aria-label="Payout amount"
              value={value}
              onChange={(event) => /^\d*$/.test(event.target.value) && setValue(event.target.value)}
              className="tabular h-14 pl-8 text-center text-2xl font-bold"
            />
          </span>
          <button
            type="button"
            onClick={() => setAmount(steps[Math.min(pendingOrders, orders + 1)])}
            disabled={payAmount >= pending}
            aria-label="Pay for one order more"
            className="grid size-14 shrink-0 place-items-center rounded-xl border border-line bg-surface text-ink transition active:scale-95 disabled:opacity-40"
          >
            <PlusIcon size={20} />
          </button>
        </div>

        {presets.length > 1 && (
          <ChipGroup
            value={activePreset}
            onChange={(key) => setAmount(presets.find((preset) => preset.value === key)?.amount || 0)}
            options={presets.map(({ value: key, label }) => ({ value: key, label }))}
          />
        )}

        <div className="divide-y divide-line rounded-xl bg-surface-2 px-4 py-1 text-[15px]">
          <div className="flex items-center justify-between py-2.5">
            <span className="text-muted">Pays</span>
            <span className="font-semibold text-ink">
              {orders} oldest order{orders === 1 ? "" : "s"}
            </span>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <span className="text-muted">Still to pay after this</span>
            <span className={cn("tabular font-bold", remaining > 0 ? "text-warning" : "text-success")}>
              {formatCurrency(remaining)}
            </span>
          </div>
        </div>

        {typed > pending && (
          <p className="text-sm text-warning">Only {formatCurrency(pending)} is pending. Paying the full amount.</p>
        )}
        {roundedDown && (
          <p className="text-sm text-subtle">
            Payout is per order, so this pays {formatCurrency(payAmount)} ({orders} whole order{orders === 1 ? "" : "s"}).
          </p>
        )}
        <p className="text-sm text-subtle">Only confirm after you have handed over the money.</p>
      </div>
    </Sheet>
  );
}
