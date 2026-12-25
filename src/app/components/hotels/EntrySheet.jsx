"use client";

import { useMemo, useState } from "react";
import toast from "react-hot-toast";
import { RupeeIcon, MinusIcon, PlusIcon, SmartphoneIcon } from "@/app/components/ui/icons";

import { addHotelEntry, updateHotelEntry } from "@/service/hotelApi";
import { getErrorMessage } from "@/utils/errorMessage";
import { formatCurrency } from "@/utils/format";
import { formatDay, newId, todayKey } from "@/utils/hotels";

import UpiQr from "../payments/UpiQr";
import { Button, ChipGroup, Field, Input, Segmented, Select, Sheet } from "../ui/kit";

const TITLES = {
  payment: "Money received",
  food: "Food taken",
  adjust: "Correct the due",
};

const BUSY = { payment: "receive", food: "save", adjust: "save" };

/**
 * Add or edit a manual ledger entry (payment / food / adjust).
 * Mount with a key so values reset each time it opens.
 *
 * @param {{ open, hotel, type, entry?, pending, unpaidBills, onClose, onSaved }} props
 */
export default function EntrySheet({ open, hotel, type, entry, pending = 0, unpaidBills = [], onClose, onSaved }) {
  const editing = Boolean(entry?._id);
  // One id per open sheet: a retried save can't add the entry twice.
  const [id] = useState(() => entry?._id || newId());
  const [amount, setAmount] = useState(entry ? String(entry.amount) : type === "payment" && pending > 0 ? String(pending) : "");
  const [date, setDate] = useState(entry?.date || todayKey());
  const [mode, setMode] = useState(entry?.mode || "cash");
  const [direction, setDirection] = useState(entry?.direction || "minus");
  const [billId, setBillId] = useState(entry?.allocatedTo?.[0] || "");
  const [note, setNote] = useState(entry?.note || "");
  const [saving, setSaving] = useState(false);

  const value = Number(amount || 0);
  const after = useMemo(() => {
    const sign = type === "adjust" && direction === "plus" ? 1 : -1;
    const base = editing ? pending - (type === "adjust" && entry.direction === "plus" ? 1 : -1) * entry.amount : pending;
    return base + sign * value;
  }, [type, direction, value, pending, editing, entry]);

  const presets =
    type === "payment" && pending > 0 && !editing
      ? [
          { value: "full", amount: pending, label: `Full · ${formatCurrency(pending)}` },
          ...[1000, 2000, 5000].filter((preset) => preset < pending).map((preset) => ({ value: String(preset), amount: preset, label: formatCurrency(preset) })),
        ]
      : [];

  const save = async () => {
    if (value <= 0) {
      toast.error("Enter an amount above ₹0.");
      return;
    }

    if (type === "adjust" && !note.trim()) {
      toast.error("Write why you are changing the due, e.g. rate correction.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        amount: value,
        date,
        note: note.trim(),
        ...(type === "payment" ? { mode, allocatedTo: billId ? [billId] : [] } : {}),
        ...(type === "adjust" ? { direction } : {}),
      };

      const saved = editing
        ? await updateHotelEntry(entry._id, payload)
        : await addHotelEntry({ ...payload, id, hotelId: hotel._id, type });

      toast.success(editing ? "Entry updated" : `${TITLES[type]} saved`);
      onSaved?.(saved);
    } catch (error) {
      toast.error(getErrorMessage(error, "Couldn't save. Try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      dismissable={!saving}
      title={editing ? `Edit ${TITLES[type].toLowerCase()}` : TITLES[type]}
      subtitle={hotel?.name}
      footer={
        <Button block size="lg" onClick={save} loading={saving} loadingText="Saving" busyAnimation={BUSY[type]} disabled={value <= 0}>
          {value > 0 ? `${editing ? "Save" : "Add"} ${formatCurrency(value)}` : "Enter an amount"}
        </Button>
      }
    >
      <div className="space-y-4">
        {type === "adjust" && (
          <Segmented
            value={direction}
            onChange={setDirection}
            options={[
              { value: "minus", label: "Reduce due", icon: MinusIcon },
              { value: "plus", label: "Add to due", icon: PlusIcon },
            ]}
          />
        )}

        <span className="relative block">
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lg font-semibold text-subtle">₹</span>
          <Input
            type="text"
            inputMode="decimal"
            autoComplete="off"
            aria-label="Amount"
            value={amount}
            onChange={(event) => /^\d*\.?\d{0,2}$/.test(event.target.value) && setAmount(event.target.value)}
            className="tabular h-14 pl-8 text-center text-2xl font-bold"
          />
        </span>

        {presets.length > 0 && (
          <ChipGroup
            value={presets.find((preset) => preset.amount === value)?.value || ""}
            onChange={(key) => setAmount(String(presets.find((preset) => preset.value === key)?.amount || ""))}
            options={presets.map(({ value: key, label }) => ({ value: key, label }))}
          />
        )}

        {type === "payment" && (
          <>
            <Segmented
              value={mode}
              onChange={setMode}
              options={[
                { value: "cash", label: "Cash", icon: RupeeIcon },
                { value: "upi", label: "UPI", icon: SmartphoneIcon },
              ]}
            />
            {mode === "upi" && !editing && <UpiQr amount={value} note={hotel?.name} onPaid={save} paidBy={hotel?.name} />}
          </>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field label="Date">
            <Input type="date" value={date} max={todayKey()} onChange={(event) => setDate(event.target.value)} />
          </Field>
          {type === "payment" && unpaidBills.length > 0 ? (
            <Field label="Pay off">
              <Select value={billId} onChange={(event) => setBillId(event.target.value)}>
                <option value="">Oldest bills first</option>
                {unpaidBills.map((bill) => (
                  <option key={bill.id} value={bill.id}>
                    {bill.kind === "opening" ? "Earlier due" : bill.billNumber ? `Bill ${bill.billNumber}` : "Due correction"} · {formatCurrency(bill.dueAmount)}
                  </option>
                ))}
              </Select>
            </Field>
          ) : (
            <span />
          )}
        </div>

        <Field label={type === "adjust" ? "Reason" : "Note"} optional={type !== "adjust"}>
          <Input
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder={type === "food" ? "e.g. Staff lunch" : type === "adjust" ? "e.g. Rate correction" : "Optional"}
            autoComplete="off"
          />
        </Field>

        {value > 0 && (
          <div className="flex items-center justify-between rounded-xl bg-surface-2 px-4 py-3 text-[15px]">
            <span className="text-muted">{after < 0 ? "They will have advance" : "They will still owe"}</span>
            <span className={after < 0 ? "tabular font-bold text-success" : "tabular font-bold text-ink"}>
              {after < 0 ? `Advance ${formatCurrency(-after)}` : formatCurrency(after)}
            </span>
          </div>
        )}
        {date !== todayKey() && <p className="text-sm text-subtle">Saved on {formatDay(date)}. Amounts after that date update by themselves.</p>}
      </div>
    </Sheet>
  );
}
