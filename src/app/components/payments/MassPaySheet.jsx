"use client";

import UpiQr from "./UpiQr";
import { useMemo, useState } from "react";
import { RupeeIcon, SmartphoneIcon } from "@/app/components/ui/icons";

import { formatCurrency, plural } from "@/utils/format";
import { getDueAmount } from "@/utils/orderStatus";

import { Avatar, Button, Segmented, Sheet } from "../ui/kit";

/**
 * Mass payment: every selected order is marked fully paid by one method.
 *
 * @param {{ open, orders, loading, onClose, onSubmit }} props
 *   onSubmit({ deliveryIds, method })
 */
export default function MassPaySheet({ open, orders = [], loading, onClose, onSubmit }) {
  const [method, setMethod] = useState("CASH");

  // Group by customer so the list reads person-wise.
  const people = useMemo(() => {
    const map = new Map();

    orders.forEach((order) => {
      const id = order.customer?._id || order._id;

      if (!map.has(id)) {
        map.set(id, { id, name: order.customer?.name || "Unknown customer", count: 0, due: 0 });
      }

      const person = map.get(id);
      person.count += 1;
      person.due += getDueAmount(order);
    });

    return [...map.values()].sort((a, b) => b.due - a.due);
  }, [orders]);

  const total = people.reduce((sum, person) => sum + person.due, 0);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      dismissable={!loading}
      title="Receive payment"
      subtitle={`${orders.length} order${orders.length === 1 ? "" : "s"} · ${people.length} customer${people.length === 1 ? "" : "s"}`}
      footer={
        <Button
          block
          size="lg"
          onClick={() => onSubmit({ deliveryIds: orders.map((order) => order._id), method })}
          loading={loading}
          loadingText={`Receiving ${formatCurrency(total)}`}
          busyAnimation="receive"
          disabled={total <= 0}
        >
          Receive {formatCurrency(total)}
        </Button>
      }
    >
      <div className="space-y-4">
        <ul className="max-h-72 divide-y divide-line overflow-y-auto rounded-xl bg-surface-2 px-4 py-1">
          {people.map((person) => (
            <li key={person.id} className="flex items-center gap-3 py-2.5">
              <Avatar name={person.name} className="size-8 text-xs" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-ink">{person.name}</span>
                <span className="block text-sm text-muted">
                  {person.count} order{person.count === 1 ? "" : "s"}
                </span>
              </span>
              <span className="tabular shrink-0 font-bold text-ink">{formatCurrency(person.due)}</span>
            </li>
          ))}
        </ul>

        <div className="flex items-baseline justify-between px-1">
          <span className="font-semibold text-muted">Total</span>
          <span className="tabular text-2xl font-bold text-ink">{formatCurrency(total)}</span>
        </div>

        <Segmented
          value={method}
          onChange={setMethod}
          options={[
            { value: "CASH", label: "Cash", icon: RupeeIcon },
            { value: "GPAY", label: "GPay", icon: SmartphoneIcon },
          ]}
        />

        {method === "GPAY" && <UpiQr amount={total} note={plural(orders.length, "bill")} label={`${plural(orders.length, "order")} · ${plural(people.length, "customer")}`}
            onPaid={() => onSubmit({ deliveryIds: orders.map((order) => order._id), method: "GPAY" })}
            paidBy={people.length === 1 ? people[0].name : plural(people.length, "customer")}
          />}

        <p className="text-sm text-subtle">
          Every selected order is marked fully paid by {method === "CASH" ? "cash" : "GPay"}.
          For part payments or change, use Pay on the order.
        </p>
      </div>
    </Sheet>
  );
}
