"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import { FiArrowLeft, FiRefreshCcw } from "react-icons/fi";

import { useDeliveries } from "@/context/DeliveryContext";
import { formatPaymentMethod } from "@/utils/paymentLabels";
import { roundCashAmount } from "@/utils/paymentMath";
import PageLoader, { ButtonLoader } from "../../../components/ui/Loader";

const paymentMethodOptions = [
  "",
  "CASH",
  "GPAY",
  "MIXED",
  "SHOP_CREDIT",
  "CUSTOMER_CREDIT",
];

export default function UpdateDelivery() {
  const router = useRouter();
  const { id } = useParams();
  const { deliveries, editDelivery } = useDeliveries();
  const initialized = useRef(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    place: "",
    totalAmount: "",
    paymentMethod: "",
    changeGiven: "",
    customerCredit: "",
  });

  const delivery = deliveries.find((item) => item._id === id);
  const roundedTotalAmount = roundCashAmount(form.totalAmount);
  const canRoundTotal =
    Number(form.totalAmount || 0) > 0 &&
    roundedTotalAmount !== Number(form.totalAmount || 0);

  useEffect(() => {
    if (!delivery || initialized.current) {
      return;
    }

    initialized.current = true;

    setForm({
      place: delivery.place || "",
      totalAmount: String(delivery.totalAmount || ""),
      paymentMethod: delivery.paymentMethod || "",
      changeGiven: String(delivery.changeGiven || ""),
      customerCredit: String(delivery.customerCredit || ""),
    });
  }, [delivery]);

  const handleChange = (event) => {
    setForm((current) => ({
      ...current,
      [event.target.name]: event.target.value,
    }));
  };

  const handleMoneyChange = (event) => {
    const nextValue = event.target.value;

    if (/^\d*\.?\d*$/.test(nextValue)) {
      handleChange(event);
    }
  };

  const handleRoundTotal = () => {
    setForm((current) => ({
      ...current,
      totalAmount: String(roundedTotalAmount),
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    try {
      setSaving(true);

      await editDelivery(id, {
        place: form.place,
        totalAmount: Number(form.totalAmount),
        paymentMethod: form.paymentMethod,
        changeGiven: Number(form.changeGiven || 0),
        customerCredit: Number(form.customerCredit || 0),
      });

      router.push(`/deliveries/${id}`);
    } catch (error) {
      console.error(error);
    } finally {
      setSaving(false);
    }
  };

  if (!delivery) {
    return <PageLoader label="Loading delivery" />;
  }

  return (
    <main className="mx-auto w-full max-w-3xl space-y-5">
      <button
        type="button"
        onClick={() => router.back()}
        className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium text-zinc-300 transition hover:bg-white/10 hover:text-white"
      >
        <FiArrowLeft />
        Back
      </button>

      <header>
        <h1 className="text-3xl font-bold text-white">Update Delivery</h1>
        <p className="mt-1 text-sm text-zinc-500">
          Edit amount, payment method, change, and customer credit.
        </p>
      </header>

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-2xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur-xl sm:p-5"
      >
        <section className="grid gap-4 sm:grid-cols-2">
          <label className="block sm:col-span-2">
            <span className="mb-2 block text-sm font-medium text-zinc-400">
              Place
            </span>
            <input
              name="place"
              value={form.place}
              onChange={handleChange}
              required
              className="h-12 w-full rounded-xl border border-white/10 bg-zinc-950 px-3 text-sm text-white outline-none transition focus:border-emerald-400"
            />
          </label>

          <label className="block">
            <span className="mb-2 block text-sm font-medium text-zinc-400">
              Total Amount
            </span>
            <input
              name="totalAmount"
              inputMode="decimal"
              value={form.totalAmount}
              onChange={handleMoneyChange}
              required
              className="h-12 w-full rounded-xl border border-white/10 bg-zinc-950 px-3 text-sm font-bold text-white outline-none transition focus:border-emerald-400"
            />
          </label>

          <div className="flex items-end">
            <button
              type="button"
              onClick={handleRoundTotal}
              disabled={!canRoundTotal}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-white/10 px-3 text-sm font-semibold text-zinc-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <FiRefreshCcw />
              {canRoundTotal ? `Round to ${roundedTotalAmount}` : "Rounded"}
            </button>
          </div>
        </section>

        <section className="grid gap-4 sm:grid-cols-3">
          <label className="block sm:col-span-3">
            <span className="mb-2 block text-sm font-medium text-zinc-400">
              Payment Method
            </span>
            <select
              name="paymentMethod"
              value={form.paymentMethod}
              onChange={handleChange}
              className="h-12 w-full rounded-xl border border-white/10 bg-zinc-950 px-3 text-sm text-white outline-none transition focus:border-emerald-400"
            >
              {paymentMethodOptions.map((method) => (
                <option key={method || "NONE"} value={method}>
                  {method ? formatPaymentMethod(method) : "Not paid"}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-2 block text-sm font-medium text-zinc-400">
              Paid Amount
            </span>
            <input
              value={delivery.paidAmount || 0}
              disabled
              className="h-12 w-full rounded-xl border border-white/10 bg-black/30 px-3 text-sm text-zinc-500 outline-none"
            />
          </label>

          <label className="block">
            <span className="mb-2 block text-sm font-medium text-zinc-400">
              Change Given
            </span>
            <input
              name="changeGiven"
              inputMode="decimal"
              value={form.changeGiven}
              onChange={handleMoneyChange}
              className="h-12 w-full rounded-xl border border-white/10 bg-zinc-950 px-3 text-sm text-white outline-none transition focus:border-emerald-400"
              placeholder="0"
            />
          </label>

          <label className="block">
            <span className="mb-2 block text-sm font-medium text-zinc-400">
              Customer Credit
            </span>
            <input
              name="customerCredit"
              inputMode="decimal"
              value={form.customerCredit}
              onChange={handleMoneyChange}
              className="h-12 w-full rounded-xl border border-white/10 bg-zinc-950 px-3 text-sm text-white outline-none transition focus:border-emerald-400"
              placeholder="0"
            />
          </label>
        </section>

        <div className="rounded-xl border border-white/10 bg-zinc-950 p-3 text-xs text-zinc-500">
          Round rule: 591-594 to 590, 595 stays 595, 596-599 to 600.
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => router.back()}
            disabled={saving}
            className="h-12 rounded-xl border border-white/10 text-sm font-semibold text-zinc-300 transition hover:bg-white/10 disabled:opacity-50"
          >
            Cancel
          </button>

          <button
            type="submit"
            disabled={saving}
            className="h-12 rounded-xl bg-emerald-400 text-sm font-bold text-zinc-950 transition hover:bg-emerald-300 disabled:opacity-70"
          >
            {saving ? <ButtonLoader label="Updating" /> : "Update Delivery"}
          </button>
        </div>
      </form>
    </main>
  );
}
