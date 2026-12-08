"use client";

import { useState } from "react";

import { formatCurrency } from "@/utils/format";

import { Button, ChipGroup, Field, Input, Sheet } from "../ui/kit";

/**
 * Record cash handed over at the shop. Starts with all the cash in hand.
 *
 * @param {{ open, cashInHand, loading, onClose, onSubmit }} props
 *   onSubmit({ amount, notes })
 */
export default function HandoverSheet({ open, cashInHand = 0, loading, onClose, onSubmit }) {
  const inHand = Math.max(0, Math.round(cashInHand));
  const [value, setValue] = useState(inHand > 0 ? String(inHand) : "");
  const [notes, setNotes] = useState("");
  const amount = Number(value || 0);

  const presets = [
    { value: "all", amount: inHand, label: `All · ${formatCurrency(inHand)}` },
    { value: "500", amount: 500, label: "₹500" },
    { value: "1000", amount: 1000, label: "₹1,000" },
    { value: "2000", amount: 2000, label: "₹2,000" },
  ].filter((preset) => preset.amount > 0 && (preset.value === "all" || preset.amount < inHand));

  return (
    <Sheet
      open={open}
      onClose={onClose}
      dismissable={!loading}
      title="Hand over cash"
      subtitle={`Cash in hand ${formatCurrency(inHand)}`}
      footer={
        <Button
          block
          size="lg"
          onClick={() => onSubmit({ amount, notes: notes.trim() })}
          loading={loading}
          loadingText={`Handing over ${formatCurrency(amount)}`}
          busyAnimation="giveBack"
          disabled={amount <= 0}
        >
          {amount > 0 ? `Handed over ${formatCurrency(amount)}` : "Enter an amount"}
        </Button>
      }
    >
      <div className="space-y-4">
        <span className="relative block">
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lg font-semibold text-subtle">₹</span>
          <Input
            type="text"
            inputMode="decimal"
            autoComplete="off"
            aria-label="Amount handed over"
            value={value}
            onChange={(event) => /^\d*\.?\d{0,2}$/.test(event.target.value) && setValue(event.target.value)}
            className="tabular h-14 pl-8 text-center text-2xl font-bold"
          />
        </span>

        {presets.length > 0 && (
          <ChipGroup
            value={presets.find((preset) => preset.amount === amount)?.value || ""}
            onChange={(key) => setValue(String(presets.find((preset) => preset.value === key)?.amount || ""))}
            options={presets.map(({ value: key, label }) => ({ value: key, label }))}
          />
        )}

        <Field label="Note" optional>
          <Input value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="e.g. Given to owner" autoComplete="off" />
        </Field>

        {amount > inHand && inHand >= 0 && (
          <p className="text-sm text-warning">
            That&apos;s more than the {formatCurrency(inHand)} the app counts in hand. Save it only if it&apos;s right.
          </p>
        )}
      </div>
    </Sheet>
  );
}
