"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { RupeeIcon, ListIcon, PlusIcon, SmartphoneIcon, Trash2Icon, TypeIcon } from "@/app/components/ui/icons";

import { saveHotelBill } from "@/service/hotelApi";
import { getTodayRate } from "@/utils/chickenRate";
import { getErrorMessage } from "@/utils/errorMessage";
import { formatCurrency } from "@/utils/format";
import { newId, todayKey } from "@/utils/hotels";

import UpiQr from "../payments/UpiQr";
import { Button, Field, IconButton, Input, Segmented, Sheet } from "../ui/kit";

const isNumber = (value) => /^\d*\.?\d{0,3}$/.test(value);
const lineAmount = (line) => Math.round(Number(line.kg || 0) * Number(line.rate || 0) * 100) / 100;

const initialLines = (bill) => {
  const kgLines = (bill?.items || []).filter((item) => Number(item.kg) > 0);

  if (kgLines.length > 0) {
    return kgLines.map((item) => ({ id: newId(), kg: String(item.kg), rate: String(item.pricePerKg || "") }));
  }

  return [{ id: newId(), kg: "", rate: String(getTodayRate() || "") }];
};

/**
 * Create or edit a supply bill for a hotel.
 * Daily hotels: the payment taken on delivery is saved with the bill.
 * Credit hotels: the bill just goes on their account.
 *
 * @param {{ open, hotel, bill?, billPayment?, pending, onClose, onSaved }} props
 */
export default function HotelBillSheet({ open, hotel, bill, billPayment, pending = 0, onClose, onSaved }) {
  const editing = Boolean(bill?._id);
  const isDaily = hotel?.paymentMode === "daily";
  // Chosen once per open sheet, so a retried save updates instead of duplicating.
  const [id] = useState(() => bill?._id || newId());
  const hasKgItems = !bill || (bill.items || []).some((item) => Number(item.kg) > 0);
  const [entry, setEntry] = useState(hasKgItems ? "kg" : "total");
  const [lines, setLines] = useState(() => initialLines(bill));
  const [total, setTotal] = useState(bill && !hasKgItems ? String(bill.amount) : "");
  const [date, setDate] = useState(bill?.date || todayKey());
  const [note, setNote] = useState(bill?.note || "");
  const [paid, setPaid] = useState(billPayment ? String(billPayment.amount) : "");
  const [paidTouched, setPaidTouched] = useState(Boolean(billPayment) || editing);
  const [mode, setMode] = useState(billPayment?.mode || "cash");
  const [saving, setSaving] = useState(false);

  const amount = entry === "kg" ? Math.round(lines.reduce((sum, line) => sum + lineAmount(line), 0)) : Number(total || 0);
  // New daily bill: assume they paid in full unless changed.
  const paidValue = isDaily ? (paidTouched ? Number(paid || 0) : amount) : 0;
  const stillDue = Math.max(0, amount - paidValue);

  const updateLine = (lineId, name) => (event) =>
    isNumber(event.target.value) &&
    setLines((current) => current.map((line) => (line.id === lineId ? { ...line, [name]: event.target.value } : line)));

  const save = async () => {
    if (amount <= 0) {
      toast.error("Enter the bill amount");
      return;
    }

    if (paidValue > amount) {
      toast.error("Paid can't be more than the bill. Add the extra as a payment on the hotel page.");
      return;
    }

    setSaving(true);
    try {
      const items =
        entry === "kg"
          ? lines
              .filter((line) => lineAmount(line) > 0)
              .map((line) => ({ name: "Chicken", kg: Number(line.kg), pricePerKg: Number(line.rate), amount: lineAmount(line) }))
          : [];

      const saved = await saveHotelBill({
        id,
        hotelId: hotel._id,
        date,
        items,
        amount,
        note: note.trim(),
        ...(isDaily ? { payment: { amount: paidValue, mode } } : {}),
      });

      toast.success(editing ? "Bill updated" : `${saved.billNumber} saved`);
      onSaved?.(saved);
    } catch (error) {
      toast.error(getErrorMessage(error, "Couldn't save the bill"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      dismissable={!saving}
      title={editing ? `Edit ${bill.billNumber}` : "Chicken given"}
      subtitle={`${hotel?.name || ""} · ${isDaily ? "Pays daily" : "Pays later"}`}
      footer={
        <Button block size="lg" onClick={save} loading={saving} loadingText="Saving bill" busyAnimation="deliver" disabled={amount <= 0}>
          {amount > 0 ? `Save bill ${formatCurrency(amount)}` : "Enter the bill amount"}
        </Button>
      }
    >
      <div className="space-y-4">
        <Segmented
          value={entry}
          onChange={setEntry}
          options={[
            { value: "kg", label: "By kg", icon: ListIcon },
            { value: "total", label: "Total only", icon: TypeIcon },
          ]}
        />

        {entry === "kg" ? (
          <div className="space-y-2">
            {lines.map((line, index) => (
              <div key={line.id} className="flex items-end gap-2">
                <Field label={index === 0 ? "Kg" : undefined} className="flex-1">
                  <Input inputMode="decimal" value={line.kg} onChange={updateLine(line.id, "kg")} placeholder="0" className="tabular" aria-label={`Kg, line ${index + 1}`} />
                </Field>
                <Field label={index === 0 ? "Rate / kg" : undefined} className="flex-1">
                  <Input inputMode="decimal" value={line.rate} onChange={updateLine(line.id, "rate")} placeholder="0" className="tabular" aria-label={`Rate, line ${index + 1}`} />
                </Field>
                <span className="tabular w-20 shrink-0 pb-3 text-right font-semibold text-ink">{formatCurrency(lineAmount(line))}</span>
                <IconButton
                  icon={Trash2Icon}
                  label={`Remove line ${index + 1}`}
                  variant="ghost"
                  size="sm"
                  className="mb-1.5"
                  disabled={lines.length === 1}
                  onClick={() => setLines((current) => current.filter((item) => item.id !== line.id))}
                />
              </div>
            ))}
            <Button
              variant="soft"
              size="sm"
              icon={PlusIcon}
              onClick={() => setLines((current) => [...current, { id: newId(), kg: "", rate: current.at(-1)?.rate || "" }])}
            >
              Add line
            </Button>
          </div>
        ) : (
          <Field label="Bill amount">
            <span className="relative block">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lg font-semibold text-subtle">₹</span>
              <Input
                inputMode="decimal"
                value={total}
                onChange={(event) => /^\d*\.?\d{0,2}$/.test(event.target.value) && setTotal(event.target.value)}
                placeholder="0"
                className="tabular h-14 pl-8 text-2xl font-bold"
              />
            </span>
          </Field>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field label="Date">
            <Input type="date" value={date} max={todayKey()} onChange={(event) => setDate(event.target.value)} />
          </Field>
          <Field label="Note" optional>
            <Input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Optional" autoComplete="off" />
          </Field>
        </div>

        {isDaily ? (
          <div className="space-y-3 rounded-xl bg-surface-2 p-3">
            <Field label="Paid now">
              <span className="relative block">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-semibold text-subtle">₹</span>
                <Input
                  inputMode="decimal"
                  value={paidTouched ? paid : amount ? String(amount) : ""}
                  onChange={(event) => {
                    if (/^\d*\.?\d{0,2}$/.test(event.target.value)) {
                      setPaidTouched(true);
                      setPaid(event.target.value);
                    }
                  }}
                  placeholder="0"
                  className="tabular pl-8"
                />
              </span>
            </Field>
            <Segmented
              value={mode}
              onChange={setMode}
              size="sm"
              options={[
                { value: "cash", label: "Cash", icon: RupeeIcon },
                { value: "upi", label: "UPI", icon: SmartphoneIcon },
              ]}
            />
            {mode === "upi" && paidValue > 0 && <UpiQr amount={paidValue} note={hotel?.name} onPaid={save} paidBy={hotel?.name} />}
            {amount > 0 && (
              <p className={stillDue > 0 ? "text-sm font-semibold text-warning" : "text-sm text-success"}>
                {stillDue > 0 ? `${formatCurrency(stillDue)} stays due` : "Fully paid"}
              </p>
            )}
          </div>
        ) : (
          amount > 0 && (
            <p className="rounded-xl bg-info-soft px-4 py-3 text-[15px] text-info">
              Added to account — pending {formatCurrency(pending + amount - (editing ? Number(bill.amount || 0) : 0))}
            </p>
          )
        )}
      </div>
    </Sheet>
  );
}
