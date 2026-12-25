"use client";

import { useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import toast from "react-hot-toast";
import {
  AlertCircleIcon,
  CheckIcon,
  CreditCardIcon,
  RupeeIcon,
  Edit3Icon,
  LockIcon,
  MapPinIcon,
  PlusIcon,
  ScissorsIcon,
  SmartphoneIcon,
  Trash2Icon,
} from "@/app/components/ui/icons";

import { useDelivery, useDeliveryActions } from "@/context/DeliveryContext";
import { DELIVERY_CHARGE, getCuttingCharge, getLineSubtotal, getMultiBill } from "@/utils/chickenBill";
import { getTodayRate } from "@/utils/chickenRate";
import { getErrorMessage } from "@/utils/errorMessage";
import { formatCurrency } from "@/utils/format";
import { getOrderStatus } from "@/utils/orderStatus";
import { formatPaymentMethod } from "@/utils/paymentLabels";
import PageLoader from "../../../components/ui/Loader";
import {
  Button,
  Card,
  CardHeader,
  Checkbox,
  EmptyState,
  Field,
  IconButton,
  Input,
  Page,
  PageHeader,
  Row,
  Segmented,
} from "../../../components/ui/kit";
import StatusBadge from "../../../components/ui/StatusBadge";

const numericProps = (integer = false) => ({
  type: "text",
  inputMode: integer ? "numeric" : "decimal",
  autoComplete: "off",
});

// Only these can be corrected here (a wrong tap between Cash and GPay).
const CORRECTABLE_METHODS = new Set(["CASH", "GPAY"]);

let lineSeq = 0;
const newLine = (fields) => ({ id: `line-${(lineSeq += 1)}`, ...fields });

// Rebuild the purchase lines from the saved items. If today's formula doesn't
// reproduce the saved bill (older orders, other charges), open it as one
// plain amount instead, so just opening and saving never changes the total.
const initialLines = (delivery) => {
  const saved = Number(delivery.totalAmount || 0);
  const lines = (delivery.items || [])
    .map((item) =>
      Number(item.kg || 0) > 0
        ? newLine({
            mode: "chicken",
            kg: String(item.kg),
            rate: String(item.pricePerKg || ""),
            chickenCount: String(item.quantity || 1),
            delivery: Number(item.deliveryCharge || 0) > 0,
          })
        : Number(item.amount || 0) > 0
          ? newLine({ mode: "manual", amount: String(item.amount) })
          : null,
    )
    .filter(Boolean);

  if (lines.length > 0 && getMultiBill(lines).total === saved) {
    return lines;
  }

  return [newLine({ mode: "manual", amount: String(saved || "") })];
};

const toItems = (lines) => {
  // A single plain amount is stored like a manual order: no items.
  if (lines.length === 1 && lines[0].mode === "manual") {
    return [];
  }

  return lines.map((line) =>
    line.mode === "chicken"
      ? {
          name: "Chicken",
          kg: Number(line.kg),
          quantity: Number(line.chickenCount),
          pricePerKg: Number(line.rate),
          cuttingCharge: getCuttingCharge(line.chickenCount),
          deliveryCharge: line.delivery ? DELIVERY_CHARGE : 0,
          amount: getLineSubtotal(line),
        }
      : { name: "Chicken", amount: Number(line.amount) },
  );
};

const isNumber = (value, integer = false) => (integer ? /^\d*$/ : /^\d*\.?\d*$/).test(value);

// One purchase inside the bill: chicken by kg (with its own delivery toggle)
// or a plain amount.
function PurchaseLine({ line, index, count, onChange, onRemove }) {
  const set = (name, value) => onChange({ ...line, [name]: value });
  const setNumber = (name, integer) => (event) =>
    isNumber(event.target.value, integer) && set(name, event.target.value);

  return (
    <div className={count > 1 ? "animate-rise space-y-3 rounded-xl border border-line p-3" : "space-y-4"}>
      {count > 1 && (
        <div className="flex items-center justify-between gap-2">
          <p className="font-semibold text-ink">Chicken {index + 1}</p>
          <div className="flex items-center gap-1">
            <span className="tabular font-bold text-ink">{formatCurrency(getLineSubtotal(line))}</span>
            <IconButton icon={Trash2Icon} label={`Remove chicken ${index + 1}`} variant="ghost" size="sm" onClick={onRemove} />
          </div>
        </div>
      )}

      <Segmented
        value={line.mode}
        onChange={(mode) =>
          onChange({
            ...line,
            mode,
            // First purchase carries the delivery charge by default; added ones don't.
            delivery: line.delivery ?? index === 0,
            chickenCount: line.chickenCount || "1",
            rate: line.rate || String(getTodayRate() || ""),
          })
        }
        size={count > 1 ? "sm" : "md"}
        options={[
          { value: "manual", label: "Enter amount", icon: Edit3Icon },
          { value: "chicken", label: "Chicken by kg", icon: ScissorsIcon },
        ]}
      />

      {line.mode === "manual" ? (
        <Field label="Amount">
          <span className="relative block">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lg font-semibold text-subtle">₹</span>
            <Input
              {...numericProps()}
              value={line.amount}
              onChange={setNumber("amount")}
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
              <Input {...numericProps()} value={line.kg} onChange={setNumber("kg")} required placeholder="0" className="tabular" />
            </Field>
            <Field label="Rate / kg">
              <Input {...numericProps()} value={line.rate} onChange={setNumber("rate")} required placeholder="₹" className="tabular" />
            </Field>
            <Field label="Chickens">
              <Input {...numericProps(true)} value={line.chickenCount} onChange={setNumber("chickenCount", true)} required className="tabular" />
            </Field>
          </div>
          <div className="divide-y divide-line rounded-xl bg-surface-2 px-4 py-1 text-[15px]">
            <Row
              label={`${Number(line.kg || 0)} kg × ${formatCurrency(line.rate)}`}
              value={formatCurrency(Number(line.kg || 0) * Number(line.rate || 0))}
            />
            <Row label={`Cutting (${Number(line.chickenCount || 0)})`} value={formatCurrency(getCuttingCharge(line.chickenCount))} />
            <label className="flex cursor-pointer items-center justify-between gap-3 py-2.5">
              <span className="flex items-center gap-2.5 text-muted">
                <Checkbox
                  checked={line.delivery}
                  onChange={(checked) => set("delivery", checked)}
                  label="Add delivery charge"
                />
                Delivery charge
              </span>
              <span className="tabular font-semibold text-ink">
                {formatCurrency(line.delivery ? DELIVERY_CHARGE : 0)}
              </span>
            </label>
          </div>
        </>
      )}
    </div>
  );
}

// Order details only. Money in and out goes through Pay / Give back, so the
// payment record can't be rewritten by hand here.
function EditOrderForm({ delivery }) {
  const router = useRouter();
  const { editDelivery } = useDeliveryActions();
  const [saving, setSaving] = useState(false);
  const [place, setPlace] = useState(delivery.place || "");
  const [paymentMethod, setPaymentMethod] = useState(delivery.paymentMethod || "");
  const [lines, setLines] = useState(() => initialLines(delivery));
  const listEndRef = useRef(null);

  const bill = getMultiBill(lines);
  const total = bill.total;
  const paid = Number(delivery.paidAmount || 0);
  const tooLow = total > 0 && total < paid;
  const status = getOrderStatus(delivery);
  const canCorrectMethod = paid > 0 && CORRECTABLE_METHODS.has(delivery.paymentMethod);
  const originalTotal = Number(delivery.totalAmount || 0);

  const updateLine = (next) => setLines((current) => current.map((line) => (line.id === next.id ? next : line)));
  const removeLine = (id) => setLines((current) => current.filter((line) => line.id !== id));

  // "+": the customer bought again. New purchase defaults to chicken at
  // today's rate (or the last rate used), with no extra delivery charge.
  const addLine = () => {
    const lastRate = [...lines].reverse().find((line) => line.mode === "chicken")?.rate;

    setLines((current) => [
      ...current,
      newLine({
        mode: "chicken",
        kg: "",
        rate: String(getTodayRate() || lastRate || ""),
        chickenCount: "1",
        delivery: false,
      }),
    ]);
    setTimeout(() => listEndRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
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

    const incomplete = lines.some((line) =>
      line.mode === "chicken"
        ? !(Number(line.kg) > 0 && Number(line.rate) > 0 && Number(line.chickenCount) > 0)
        : !(Number(line.amount) > 0),
    );

    if (incomplete) {
      toast.error("Fill in every item, or remove the empty one.");
      return;
    }

    const payload = { place: place.trim(), totalAmount: total, items: toItems(lines) };

    if (canCorrectMethod && paymentMethod !== delivery.paymentMethod) {
      payload.paymentMethod = paymentMethod;
    }

    try {
      setSaving(true);
      await editDelivery(delivery._id, payload);
      toast.success("Order updated");
      router.push(`/deliveries/${delivery._id}`);
    } catch (error) {
      console.error(error);
      toast.error(getErrorMessage(error, "Couldn't save the changes. Try again."));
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
          <CardHeader title="Delivery" icon={MapPinIcon} />
          <div className="p-4">
            <Field label="Place">
              <Input value={place} onChange={(e) => setPlace(e.target.value)} required />
            </Field>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Bill"
            subtitle={lines.length > 1 ? `${lines.length} purchases` : undefined}
            icon={Edit3Icon}
            action={
              <Button variant="soft" size="sm" icon={PlusIcon} onClick={addLine} aria-label="Add another purchase">
                Add
              </Button>
            }
          />
          <div className="space-y-4 p-4">
            {lines.map((line, index) => (
              <PurchaseLine
                key={line.id}
                line={line}
                index={index}
                count={lines.length}
                onChange={updateLine}
                onRemove={() => removeLine(line.id)}
              />
            ))}
            <span ref={listEndRef} />

            {(lines.length > 1 || bill.rounding !== 0) && (
              <div className="divide-y divide-line rounded-xl bg-surface-2 px-4 py-1 text-[15px]">
                {lines.length > 1 &&
                  lines.map((line, index) => (
                    <Row key={line.id} label={`Chicken ${index + 1}`} value={formatCurrency(getLineSubtotal(line))} />
                  ))}
                {bill.rounding !== 0 && <Row label="Rounded" value={formatCurrency(bill.rounding)} tone="brand" />}
                <Row label="Bill" value={formatCurrency(total)} strong />
              </div>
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
                <AlertCircleIcon size={16} className="mt-0.5 shrink-0" />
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
            icon={CreditCardIcon}
            action={<StatusBadge status={status} />}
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
                  value={paymentMethod}
                  onChange={setPaymentMethod}
                  options={[
                    { value: "CASH", label: "Cash", icon: RupeeIcon },
                    { value: "GPAY", label: "GPay", icon: SmartphoneIcon },
                  ]}
                />
              </Field>
            )}

            <p className="flex items-start gap-2.5 text-sm text-subtle">
              <LockIcon size={15} className="mt-0.5 shrink-0" />
              Take payments and give back change with the Pay and Give back buttons on the order, so every rupee is recorded.
            </p>
          </div>
        </Card>

        <div className="grid grid-cols-2 gap-3">
          <Button variant="secondary" size="lg" onClick={() => router.back()} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" size="lg" icon={CheckIcon} loading={saving} loadingText="Saving changes" busyAnimation="save" disabled={tooLow || total <= 0}>
            Save changes
          </Button>
        </div>
      </form>
    </Page>
  );
}

export default function UpdateDelivery() {
  const { id } = useParams();
  const { delivery, notFound } = useDelivery(id);

  if (notFound) {
    return (
      <Page>
        <PageHeader title="Edit order" back />
        <Card>
          <EmptyState title="Order not found" text="This order was deleted, or the link is wrong." />
        </Card>
      </Page>
    );
  }

  if (!delivery) {
    return <PageLoader variant="detail" label="Loading order" />;
  }

  // Keyed so the form starts from the loaded order (no copy-in effect).
  return <EditOrderForm key={delivery._id} delivery={delivery} />;
}
