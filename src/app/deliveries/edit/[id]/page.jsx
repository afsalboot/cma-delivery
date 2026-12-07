"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import toast from "react-hot-toast";
import {
  FiAlertCircle,
  FiCheck,
  FiCreditCard,
  FiDollarSign,
  FiEdit3,
  FiLock,
  FiMapPin,
  FiScissors,
  FiSmartphone,
} from "react-icons/fi";

import { useDeliveries } from "@/context/DeliveryContext";
import { getChickenBill } from "@/utils/chickenBill";
import { getErrorMessage } from "@/utils/errorMessage";
import { formatCurrency } from "@/utils/format";
import { getOrderStatus } from "@/utils/orderStatus";
import { formatPaymentMethod } from "@/utils/paymentLabels";
import PageLoader from "../../../components/ui/Loader";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Field,
  Input,
  Page,
  PageHeader,
  Row,
  Segmented,
} from "../../../components/ui/kit";

const numericProps = (integer = false) => ({
  type: "text",
  inputMode: integer ? "numeric" : "decimal",
  autoComplete: "off",
});

// Only these can be corrected here (a wrong tap between Cash and GPay).
const CORRECTABLE_METHODS = new Set(["CASH", "GPAY"]);

const initialForm = (delivery) => {
  const chicken = (delivery.items || []).find((item) => Number(item.kg || 0) > 0);
  // Open in kg mode only if today's formula reproduces the saved bill, so
  // just opening and saving never changes an older order's amount.
  const matches =
    chicken &&
    getChickenBill({ kg: chicken.kg, rate: chicken.pricePerKg, chickenCount: chicken.quantity || 1 }).total ===
      Number(delivery.totalAmount || 0);

  return {
    mode: matches ? "chicken" : "manual",
    place: delivery.place || "",
    totalAmount: String(delivery.totalAmount || ""),
    kg: chicken ? String(chicken.kg) : "",
    rate: chicken ? String(chicken.pricePerKg || "") : "",
    chickenCount: chicken ? String(chicken.quantity || 1) : "1",
    paymentMethod: delivery.paymentMethod || "",
  };
};

// Order details only. Money in and out goes through Pay / Give back, so the
// payment record can't be rewritten by hand here.
function EditOrderForm({ delivery }) {
  const router = useRouter();
  const { editDelivery } = useDeliveries();
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(() => initialForm(delivery));

  const bill = getChickenBill(form);
  const total = form.mode === "chicken" ? bill.total : Number(form.totalAmount || 0);
  const paid = Number(delivery.paidAmount || 0);
  const tooLow = total > 0 && total < paid;
  const status = getOrderStatus(delivery);
  const canCorrectMethod = paid > 0 && CORRECTABLE_METHODS.has(delivery.paymentMethod);
  const originalTotal = Number(delivery.totalAmount || 0);

  const set = (name, value) => setForm((current) => ({ ...current, [name]: value }));

  const setNumber = (event, integer = false) => {
    const pattern = integer ? /^\d*$/ : /^\d*\.?\d*$/;

    if (pattern.test(event.target.value)) {
      set(event.target.name, event.target.value);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (total <= 0) {
      toast.error("Enter the bill amount");
      return;
    }

    if (tooLow) {
      toast.error(`Bill can't be less than the ${formatCurrency(paid)} already paid`);
      return;
    }

    const payload = { place: form.place.trim(), totalAmount: total };

    if (form.mode === "chicken") {
      payload.items = [
        {
          name: "Chicken",
          kg: Number(form.kg),
          quantity: Number(form.chickenCount),
          pricePerKg: Number(form.rate),
          cuttingCharge: bill.cuttingCharge,
          deliveryCharge: bill.deliveryCharge,
          amount: total,
        },
      ];
    } else if ((delivery.items || []).some((item) => Number(item.kg || 0) > 0)) {
      // Switched to a plain amount: drop the old kg breakdown so it can't disagree.
      payload.items = [];
    }

    if (canCorrectMethod && form.paymentMethod !== delivery.paymentMethod) {
      payload.paymentMethod = form.paymentMethod;
    }

    try {
      setSaving(true);
      await editDelivery(delivery._id, payload);
      toast.success("Order updated");
      router.push(`/deliveries/${delivery._id}`);
    } catch (error) {
      console.error(error);
      toast.error(getErrorMessage(error, "Could not save changes"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Page width="max-w-xl">
      <PageHeader
        title="Edit order"
        subtitle={`${delivery.invoiceNumber} · ${delivery.customer?.name || "Unknown customer"}`}
        back
      />

      <form onSubmit={handleSubmit} className="space-y-4">
        <Card>
          <CardHeader title="Delivery" icon={FiMapPin} />
          <div className="p-4">
            <Field label="Place">
              <Input value={form.place} onChange={(e) => set("place", e.target.value)} required />
            </Field>
          </div>
        </Card>

        <Card>
          <CardHeader title="Bill" icon={FiEdit3} />
          <div className="space-y-4 p-4">
            <Segmented
              value={form.mode}
              onChange={(mode) => set("mode", mode)}
              options={[
                { value: "manual", label: "Enter amount", icon: FiEdit3 },
                { value: "chicken", label: "Chicken by kg", icon: FiScissors },
              ]}
            />

            {form.mode === "manual" ? (
              <Field label="Bill amount">
                <span className="relative block">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lg font-semibold text-subtle">₹</span>
                  <Input
                    name="totalAmount"
                    {...numericProps()}
                    value={form.totalAmount}
                    onChange={setNumber}
                    required
                    className="tabular h-14 pl-8 text-2xl font-bold"
                  />
                </span>
              </Field>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-3">
                  <Field label="Weight (kg)">
                    <Input name="kg" {...numericProps()} value={form.kg} onChange={setNumber} required placeholder="0" className="tabular" />
                  </Field>
                  <Field label="Rate / kg">
                    <Input name="rate" {...numericProps()} value={form.rate} onChange={setNumber} required placeholder="₹" className="tabular" />
                  </Field>
                  <Field label="Chickens">
                    <Input name="chickenCount" {...numericProps(true)} value={form.chickenCount} onChange={(e) => setNumber(e, true)} required className="tabular" />
                  </Field>
                </div>
                <div className="divide-y divide-line rounded-xl bg-surface-2 px-4 py-1 text-[15px]">
                  <Row label={`${Number(form.kg || 0)} kg × ${formatCurrency(form.rate)}`} value={formatCurrency(bill.meat)} />
                  <Row label="Cutting" value={formatCurrency(bill.cuttingCharge)} />
                  <Row label="Delivery charge" value={formatCurrency(bill.deliveryCharge)} />
                  {bill.rounding !== 0 && <Row label="Rounded" value={formatCurrency(bill.rounding)} tone="brand" />}
                  <Row label="Bill" value={formatCurrency(bill.total)} strong />
                </div>
              </>
            )}

            {total > 0 && total !== originalTotal && !tooLow && (
              <p className="text-sm text-muted">
                Was <span className="tabular font-semibold line-through">{formatCurrency(originalTotal)}</span>
                {" → "}
                <span className="tabular font-bold text-ink">{formatCurrency(total)}</span>
                {paid > 0 && total > paid && (
                  <> · <span className="tabular font-semibold text-warning">{formatCurrency(total - paid)} will be due</span></>
                )}
              </p>
            )}
            {tooLow && (
              <p className="flex items-start gap-2.5 rounded-xl bg-danger-soft px-3 py-2.5 text-sm text-danger">
                <FiAlertCircle size={16} className="mt-0.5 shrink-0" />
                <span>
                  The customer already paid <b className="tabular">{formatCurrency(paid)}</b>. The bill can&apos;t be lower than that.
                </span>
              </p>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Payment"
            icon={FiCreditCard}
            action={<Badge tone={status.tone}>{status.label}</Badge>}
          />
          <div className="space-y-4 p-4">
            <div className="divide-y divide-line rounded-xl bg-surface-2 px-4 py-1 text-[15px]">
              <Row label="Paid" value={formatCurrency(paid)} />
              {delivery.paymentMethod && <Row label="Paid by" value={formatPaymentMethod(delivery.paymentMethod)} />}
              {Number(delivery.customerCredit || 0) > 0 && (
                <Row label="To give back" value={formatCurrency(delivery.customerCredit)} tone="accent" />
              )}
            </div>

            {canCorrectMethod && (
              <Field label="Wrong method? Correct it" hint="Only switches between Cash and GPay. The amount stays the same.">
                <Segmented
                  value={form.paymentMethod}
                  onChange={(method) => set("paymentMethod", method)}
                  options={[
                    { value: "CASH", label: "Cash", icon: FiDollarSign },
                    { value: "GPAY", label: "GPay", icon: FiSmartphone },
                  ]}
                />
              </Field>
            )}

            <p className="flex items-start gap-2.5 text-sm text-subtle">
              <FiLock size={15} className="mt-0.5 shrink-0" />
              Take payments and give back change with the Pay and Give back buttons on the order, so every rupee is recorded.
            </p>
          </div>
        </Card>

        <div className="grid grid-cols-2 gap-3">
          <Button variant="secondary" size="lg" onClick={() => router.back()} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" size="lg" icon={FiCheck} loading={saving} loadingText="Saving changes" busyAnimation="save" disabled={tooLow || total <= 0}>
            Save changes
          </Button>
        </div>
      </form>
    </Page>
  );
}

export default function UpdateDelivery() {
  const { id } = useParams();
  const { deliveries } = useDeliveries();
  const delivery = deliveries.find((item) => item._id === id);

  if (!delivery) {
    return <PageLoader label="Loading order" />;
  }

  // Keyed so the form starts from the loaded order (no copy-in effect).
  return <EditOrderForm key={delivery._id} delivery={delivery} />;
}
