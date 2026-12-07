"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { FiCheck, FiCreditCard, FiMapPin } from "react-icons/fi";

import { useDeliveries } from "@/context/DeliveryContext";
import { formatPaymentMethod } from "@/utils/paymentLabels";
import { roundCashAmount } from "@/utils/paymentMath";
import { getErrorMessage } from "@/utils/errorMessage";
import { formatCurrency } from "@/utils/format";
import PageLoader from "../../../components/ui/Loader";
import {
  Button,
  Card,
  CardHeader,
  Field,
  Input,
  Page,
  PageHeader,
  Select,
} from "../../../components/ui/kit";

const paymentMethodOptions = ["", "CASH", "GPAY", "MIXED", "SHOP_CREDIT", "CUSTOMER_CREDIT"];

const moneyProps = { type: "text", inputMode: "decimal", autoComplete: "off" };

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
    Number(form.totalAmount || 0) > 0 && roundedTotalAmount !== Number(form.totalAmount || 0);

  useEffect(() => {
    if (!delivery || initialized.current) {
      return;
    }

    initialized.current = true;

    // One-time copy of the loaded order into the editable form.
    setForm({
      place: delivery.place || "",
      totalAmount: String(delivery.totalAmount || ""),
      paymentMethod: delivery.paymentMethod || "",
      changeGiven: String(delivery.changeGiven || ""),
      customerCredit: String(delivery.customerCredit || ""),
    });
  }, [delivery]);

  const handleChange = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  };

  const handleMoneyChange = (event) => {
    if (/^\d*\.?\d*$/.test(event.target.value)) {
      handleChange(event);
    }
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

      toast.success("Order updated");
      router.push(`/deliveries/${id}`);
    } catch (error) {
      console.error(error);
      toast.error(getErrorMessage(error, "Could not save changes"));
    } finally {
      setSaving(false);
    }
  };

  if (!delivery) {
    return <PageLoader label="Loading order" />;
  }

  return (
    <Page width="max-w-xl">
      <PageHeader
        title="Edit order"
        subtitle={`${delivery.invoiceNumber} · ${delivery.customer?.name || "Unknown customer"}`}
        back
      />

      <form onSubmit={handleSubmit} className="space-y-4">
        <Card>
          <CardHeader title="Order" icon={FiMapPin} />
          <div className="space-y-4 p-4">
            <Field label="Place">
              <Input name="place" value={form.place} onChange={handleChange} required />
            </Field>

            <Field
              label="Bill amount"
              hint={canRoundTotal ? undefined : "Rounding: 591–594 → 590, 595 stays, 596–599 → 600"}
            >
              <span className="relative block">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-semibold text-subtle">₹</span>
                <Input
                  name="totalAmount"
                  {...moneyProps}
                  value={form.totalAmount}
                  onChange={handleMoneyChange}
                  required
                  className="tabular pl-8 text-lg font-bold"
                />
              </span>
            </Field>
            {canRoundTotal && (
              <Button
                variant="soft"
                size="sm"
                onClick={() => setForm((current) => ({ ...current, totalAmount: String(roundedTotalAmount) }))}
              >
                Round to {formatCurrency(roundedTotalAmount)}
              </Button>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Payment" icon={FiCreditCard} subtitle={`Already paid ${formatCurrency(delivery.paidAmount)}`} />
          <div className="space-y-4 p-4">
            <Field label="Paid by">
              <Select name="paymentMethod" value={form.paymentMethod} onChange={handleChange}>
                {paymentMethodOptions.map((method) => (
                  <option key={method || "NONE"} value={method}>
                    {method ? formatPaymentMethod(method) : "Not paid yet"}
                  </option>
                ))}
              </Select>
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Change given">
                <Input name="changeGiven" {...moneyProps} value={form.changeGiven} onChange={handleMoneyChange} placeholder="0" className="tabular" />
              </Field>
              <Field label="Change to give back">
                <Input name="customerCredit" {...moneyProps} value={form.customerCredit} onChange={handleMoneyChange} placeholder="0" className="tabular" />
              </Field>
            </div>
          </div>
        </Card>

        <div className="grid grid-cols-2 gap-3">
          <Button variant="secondary" size="lg" onClick={() => router.back()} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" size="lg" icon={FiCheck} loading={saving}>
            Save changes
          </Button>
        </div>
      </form>
    </Page>
  );
}
