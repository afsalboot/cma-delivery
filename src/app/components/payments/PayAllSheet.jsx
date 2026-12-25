"use client";

import UpiQr from "./UpiQr";
import { useState } from "react";
import { AlertCircleIcon, CornerUpLeftIcon, RupeeIcon, ShuffleIcon, SmartphoneIcon } from "@/app/components/ui/icons";

import { formatCurrency, formatDate, plural } from "@/utils/format";
import { getDueAmount } from "@/utils/orderStatus";

import { Button, Field, Input, Segmented, Sheet } from "../ui/kit";

const moneyProps = { type: "text", inputMode: "decimal", autoComplete: "off" };
const isMoney = (value) => /^\d*\.?\d*$/.test(value);

const orderTime = (order) => new Date(order.deliveryDate || order.createdAt || 0).getTime();

/**
 * One payment for all of a customer's open orders (today + earlier).
 * The server fills orders oldest first.
 *
 * @param {{ open, customer, orders, loading, onClose, onSubmit }} props
 *   onSubmit({ customerId, deliveryIds, method, amount, cashAmount, gpayAmount })
 */
export default function PayAllSheet({ open, customer, orders = [], loading, onClose, onSubmit }) {
  const sorted = [...orders].sort((a, b) => orderTime(a) - orderTime(b));
  const total = sorted.reduce((sum, order) => sum + getDueAmount(order), 0);

  const [method, setMethod] = useState("CASH");
  const [amount, setAmount] = useState(String(total || ""));
  const [cash, setCash] = useState("");
  const [gpay, setGpay] = useState("");

  const received = method === "MIXED" ? Number(cash || 0) + Number(gpay || 0) : Number(amount || 0);
  const short = Math.max(0, total - received);
  const change = Math.max(0, received - total);

  const submit = () =>
    onSubmit({
      customerId: customer?._id,
      deliveryIds: sorted.map((order) => order._id),
      method,
      amount: received,
      cashAmount: method === "MIXED" ? Number(cash || 0) : 0,
      gpayAmount: method === "MIXED" ? Number(gpay || 0) : 0,
    });

  return (
    <Sheet
      open={open}
      onClose={onClose}
      dismissable={!loading}
      title={`Pay all · ${customer?.name || "Customer"}`}
      subtitle={`${plural(sorted.length, "order")} · ${formatCurrency(total)} due`}
      footer={
        <Button
          block
          size="lg"
          onClick={submit}
          loading={loading}
          loadingText={`Receiving ${formatCurrency(received)}`}
          busyAnimation="receive"
          disabled={received <= 0}
        >
          {received > 0 ? `Receive ${formatCurrency(received)}` : "Enter amount"}
        </Button>
      }
    >
      <div className="space-y-4">
        <ul className="divide-y divide-line rounded-xl bg-surface-2 px-4 py-1 text-[15px]">
          {sorted.map((order) => (
            <li key={order._id} className="flex items-center justify-between gap-3 py-2.5">
              <span className="min-w-0">
                <span className="block truncate font-semibold text-ink">{order.invoiceNumber || "Order"}</span>
                <span className="block text-sm text-muted">{formatDate(order.deliveryDate || order.createdAt)}</span>
              </span>
              <span className="tabular shrink-0 font-bold text-ink">{formatCurrency(getDueAmount(order))}</span>
            </li>
          ))}
          <li className="flex items-center justify-between gap-3 py-2.5">
            <span className="font-bold text-ink">Total due</span>
            <span className="tabular text-lg font-bold text-ink">{formatCurrency(total)}</span>
          </li>
        </ul>

        <Segmented
          value={method}
          onChange={setMethod}
          options={[
            { value: "CASH", label: "Cash", icon: RupeeIcon },
            { value: "GPAY", label: "GPay", icon: SmartphoneIcon },
            { value: "MIXED", label: "Split", icon: ShuffleIcon },
          ]}
        />

        {method === "MIXED" ? (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Cash">
              <Input {...moneyProps} value={cash} onChange={(e) => isMoney(e.target.value) && setCash(e.target.value)} placeholder="0" className="tabular" />
            </Field>
            <Field label="GPay">
              <Input {...moneyProps} value={gpay} onChange={(e) => isMoney(e.target.value) && setGpay(e.target.value)} placeholder="0" className="tabular" />
            </Field>
          </div>
        ) : (
          <Field label="Amount received">
            <span className="relative block">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lg font-semibold text-subtle">₹</span>
              <Input
                {...moneyProps}
                value={amount}
                onChange={(e) => isMoney(e.target.value) && setAmount(e.target.value)}
                placeholder="0"
                className="tabular h-14 pl-8 text-2xl font-bold"
              />
            </span>
          </Field>
        )}

        {method === "GPAY" && <UpiQr amount={amount} note={plural(sorted.length, "bill")} label={`${customer?.name || "Customer"} · ${plural(sorted.length, "order")}`} onPaid={submit} paidBy={customer?.name} />}
        {method === "MIXED" && <UpiQr amount={gpay} note={plural(sorted.length, "bill")} label={`${customer?.name || "Customer"} · ${plural(sorted.length, "order")}`} onPaid={submit} paidBy={customer?.name} />}

        {short > 0 && received > 0 && (
          <p className="flex items-start gap-2.5 rounded-xl bg-warning-soft px-3 py-2.5 text-sm text-warning">
            <AlertCircleIcon size={16} className="mt-0.5 shrink-0" />
            <span>
              Oldest orders are paid first. <b className="tabular">{formatCurrency(short)}</b> will stay due.
            </span>
          </p>
        )}
        {change > 0 && (
          <p className="flex items-start gap-2.5 rounded-xl bg-accent-soft px-3 py-2.5 text-sm text-accent">
            <CornerUpLeftIcon size={16} className="mt-0.5 shrink-0" />
            <span>
              Give <b className="tabular">{formatCurrency(change)}</b> change back to the customer.
            </span>
          </p>
        )}
      </div>
    </Sheet>
  );
}
