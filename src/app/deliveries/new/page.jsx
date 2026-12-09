"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import {
  FiAlertCircle,
  FiCheck,
  FiEdit3,
  FiGift,
  FiScissors,
  FiUser,
  FiX,
} from "react-icons/fi";

import { useDeliveryActions } from "@/context/DeliveryContext";
import { searchCustomers } from "@/service/customerApi";
import { getErrorMessage } from "@/utils/errorMessage";
import { roundCashAmount } from "@/utils/paymentMath";
import { getTodayRate } from "@/utils/chickenRate";
import { DELIVERY_CHARGE, getCuttingCharge } from "@/utils/chickenBill";
import { formatCurrency, plural } from "@/utils/format";
import {
  Avatar,
  Button,
  Card,
  CardHeader,
  Field,
  Input,
  Page,
  PageHeader,
  Row,
  Segmented,
} from "../../components/ui/kit";
import TodayRateButton from "../../components/deliveries/TodayRateButton";


const numericProps = (integer = false) => ({
  type: "text",
  inputMode: integer ? "numeric" : "decimal",
  pattern: integer ? "[0-9]*" : "[0-9]*[.]?[0-9]*",
  autoComplete: "off",
});

export default function NewDelivery() {
  const router = useRouter();
  const { addDelivery } = useDeliveryActions();

  // Rendered only on the client (after AuthGate), so reading storage here is safe.
  const [todayRate, setTodayRate] = useState(() =>
    typeof window === "undefined" ? null : getTodayRate(),
  );
  const [form, setForm] = useState(() => ({
    customerName: "",
    phone: "",
    place: "",
    totalAmount: "",
    kg: "",
    rate: todayRate ? String(todayRate) : "",
    chickenCount: "1",
  }));
  const [amountMode, setAmountMode] = useState("manual");
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const kg = Number(form.kg || 0);
  const rate = Number(form.rate || 0);
  const chickenCount = Number(form.chickenCount || 0);
  const cuttingCharge = getCuttingCharge(chickenCount);
  const deliveryCharge = amountMode === "chicken" ? DELIVERY_CHARGE : 0;
  // No weight or rate yet → no bill (cutting + delivery alone isn't an order).
  const chickenReady = kg > 0 && rate > 0 && chickenCount > 0;
  const chickenSubtotal = chickenReady ? kg * rate + cuttingCharge + deliveryCharge : 0;
  const chickenAmount = roundCashAmount(chickenSubtotal);
  const roundingAdjustment = chickenAmount - chickenSubtotal;
  const totalAmount = amountMode === "chicken" ? chickenAmount : Number(form.totalAmount || 0);
  const previousCredit = Number(selectedCustomer?.totalCredit || 0);
  const customerCreditBalance = Number(selectedCustomer?.customerCreditBalance || 0);

  const handleChange = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  };

  const handleNumericChange = (event, { integer = false } = {}) => {
    const nextValue = event.target.value;
    const numericPattern = integer ? /^\d*$/ : /^\d*\.?\d*$/;

    if (!numericPattern.test(nextValue)) {
      return;
    }

    setForm((current) => ({ ...current, [event.target.name]: nextValue }));
  };

  const handleCustomerSearch = async (value) => {
    setForm((current) => ({ ...current, customerName: value }));
    setSelectedCustomer(null);

    if (!value.trim()) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    try {
      const result = await searchCustomers(value);
      setSuggestions(result.data || []);
      setShowSuggestions(true);
    } catch (error) {
      console.error(error);
    }
  };

  const selectCustomer = (customer) => {
    setSelectedCustomer(customer);
    setForm((current) => ({
      ...current,
      customerName: customer.name || "",
      phone: customer.phone || "",
      place: customer.place || "",
    }));
    setShowSuggestions(false);
  };

  const handleTodayRateChange = (nextRate) => {
    setTodayRate(nextRate);

    if (nextRate) {
      setForm((current) => ({ ...current, rate: String(nextRate) }));
    }
  };

  const clearCustomer = () => {
    setSelectedCustomer(null);
    setForm((current) => ({ ...current, customerName: "", phone: "", place: "" }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (totalAmount <= 0) {
      toast.error("Enter the order amount before saving");
      return;
    }

    if (amountMode === "chicken" && (kg <= 0 || rate <= 0 || chickenCount <= 0)) {
      toast.error("Enter kg, rate and number of chickens");
      return;
    }

    try {
      setLoading(true);

      await addDelivery({
        customerName: form.customerName.trim(),
        phone: form.phone.trim(),
        place: form.place.trim(),
        totalAmount,
        items:
          amountMode === "chicken"
            ? [
                {
                  name: "Chicken",
                  kg,
                  quantity: chickenCount,
                  pricePerKg: rate,
                  cuttingCharge,
                  deliveryCharge,
                  amount: totalAmount,
                },
              ]
            : [],
      });

      toast.success("Delivery saved");
      // Replace the form in history: back from the list must not reopen it.
      router.replace("/deliveries");
    } catch (error) {
      console.error(error);
      toast.error(getErrorMessage(error, "Save failed"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Page width="max-w-xl">
      <PageHeader title="New delivery" back />

      <form onSubmit={handleSubmit} className="space-y-4">
        <Card>
          <CardHeader title="Customer" icon={FiUser} />
          <div className="space-y-4 p-4">
            {selectedCustomer ? (
              <div className="flex items-center gap-3 rounded-xl border border-brand bg-brand-soft p-3">
                <Avatar name={selectedCustomer.name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-ink">{selectedCustomer.name}</p>
                  <p className="truncate text-sm text-muted">
                    {[selectedCustomer.phone, selectedCustomer.place].filter(Boolean).join(" · ") ||
                      "Existing customer"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={clearCustomer}
                  aria-label="Choose a different customer"
                  className="grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface"
                >
                  <FiX size={18} />
                </button>
              </div>
            ) : (
              <div className="relative">
                <Field label="Customer name" hint="Start typing to pick an existing customer">
                  <Input
                    value={form.customerName}
                    onChange={(event) => handleCustomerSearch(event.target.value)}
                    onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
                    onFocus={() => suggestions.length > 0 && setShowSuggestions(true)}
                    required
                    autoComplete="off"
                    autoFocus
                    placeholder="e.g. Kutti"
                  />
                </Field>

                {showSuggestions && suggestions.length > 0 && (
                  <div className="absolute inset-x-0 top-[76px] z-20 max-h-72 overflow-y-auto rounded-xl border border-line bg-surface shadow-pop">
                    {suggestions.map((customer) => (
                      <button
                        key={customer._id}
                        type="button"
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => selectCustomer(customer)}
                        className="flex w-full items-center gap-3 border-b border-line px-3 py-2.5 text-left transition last:border-b-0 hover:bg-surface-2"
                      >
                        <Avatar name={customer.name} className="size-9 text-xs" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold text-ink">{customer.name}</span>
                          <span className="block truncate text-sm text-muted">
                            {[customer.phone, customer.place].filter(Boolean).join(" · ") || "No details"}
                          </span>
                        </span>
                        {Number(customer.totalCredit || 0) > 0 && (
                          <span className="tabular shrink-0 text-sm font-semibold text-danger">
                            owes {formatCurrency(customer.totalCredit)}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Phone" optional>
                <Input
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  value={form.phone}
                  onChange={handleChange}
                  placeholder="For WhatsApp bills"
                />
              </Field>
              <Field label="Place">
                <Input name="place" value={form.place} onChange={handleChange} required placeholder="Delivery place" />
              </Field>
            </div>

            {(previousCredit > 0 || customerCreditBalance > 0) && (
              <div className="space-y-2">
                {previousCredit > 0 && (
                  <p className="flex items-center gap-2.5 rounded-xl bg-warning-soft px-3 py-2.5 text-sm text-warning">
                    <FiAlertCircle size={16} className="shrink-0" />
                    <span className="flex-1">Already owes from earlier orders</span>
                    <span className="tabular font-bold">{formatCurrency(previousCredit)}</span>
                  </p>
                )}
                {customerCreditBalance > 0 && (
                  <p className="flex items-center gap-2.5 rounded-xl bg-accent-soft px-3 py-2.5 text-sm text-accent">
                    <FiGift size={16} className="shrink-0" />
                    <span className="flex-1">Has a balance with you</span>
                    <span className="tabular font-bold">{formatCurrency(customerCreditBalance)}</span>
                  </p>
                )}
              </div>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Amount"
            icon={FiEdit3}
            action={<TodayRateButton rate={todayRate} onChange={handleTodayRateChange} />}
          />
          <div className="space-y-4 p-4">
            <Segmented
              label="How to enter the amount"
              value={amountMode}
              onChange={(mode) => {
                setAmountMode(mode);
                // Fill today's rate if it's set and the rate box is empty.
                const saved = getTodayRate();
                if (mode === "chicken" && saved && !form.rate) {
                  setTodayRate(saved);
                  setForm((current) => ({ ...current, rate: String(saved) }));
                }
              }}
              options={[
                { value: "manual", label: "Enter amount", icon: FiEdit3 },
                { value: "chicken", label: "Chicken by kg", icon: FiScissors },
              ]}
            />

            {amountMode === "manual" ? (
              <Field label="Order amount">
                <span className="relative block">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lg font-semibold text-subtle">₹</span>
                  <Input
                    name="totalAmount"
                    {...numericProps()}
                    value={form.totalAmount}
                    onChange={handleNumericChange}
                    required
                    placeholder="0"
                    className="tabular h-14 pl-8 text-2xl font-bold"
                  />
                </span>
              </Field>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-3">
                  <Field label="Weight (kg)">
                    <Input name="kg" {...numericProps()} value={form.kg} onChange={handleNumericChange} required placeholder="0" className="tabular" />
                  </Field>
                  <Field label="Rate / kg">
                    <Input name="rate" {...numericProps()} value={form.rate} onChange={handleNumericChange} required placeholder="₹" className="tabular" />
                  </Field>
                  <Field label="Chickens">
                    <Input
                      name="chickenCount"
                      {...numericProps(true)}
                      value={form.chickenCount}
                      onChange={(event) => handleNumericChange(event, { integer: true })}
                      required
                      placeholder="1"
                      className="tabular"
                    />
                  </Field>
                </div>

                <div className="divide-y divide-line rounded-xl bg-surface-2 px-4 py-1 text-[15px]">
                  <Row label={`${kg || 0} kg × ${formatCurrency(rate)}`} value={formatCurrency(kg * rate)} />
                  <Row label={`Cutting (${plural(chickenCount || 0, "chicken")})`} value={formatCurrency(chickenReady ? cuttingCharge : 0)} />
                  <Row label="Delivery charge" value={formatCurrency(chickenReady ? deliveryCharge : 0)} />
                  {roundingAdjustment !== 0 && (
                    <Row label="Rounded" value={formatCurrency(roundingAdjustment)} tone="brand" />
                  )}
                </div>
              </>
            )}
          </div>
        </Card>

        {/* Pinned above the bottom navigation so Save is always in reach. */}
        <div className="sticky bottom-[var(--bottom-bar-offset)] z-20">
          <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3 shadow-pop">
            <div className="min-w-0 flex-1 pl-1">
              <p className="text-sm text-muted">Total</p>
              <p className="tabular truncate text-2xl font-bold text-ink">{formatCurrency(totalAmount)}</p>
              {amountMode === "chicken" && !chickenReady && (
                <p className="text-xs text-subtle">Enter weight and rate</p>
              )}
            </div>
            <Button
              type="submit"
              size="lg"
              icon={FiCheck}
              loading={loading}
              loadingText="Saving delivery"
              busyAnimation="deliver"
              aria-label="Save delivery"
              disabled={totalAmount <= 0 || (amountMode === "chicken" && !chickenReady)}
            >
              Save delivery
            </Button>
          </div>
        </div>
      </form>
    </Page>
  );
}
