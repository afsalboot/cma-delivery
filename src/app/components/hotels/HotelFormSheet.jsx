"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { CalendarIcon, ClockIcon } from "@/app/components/ui/icons";

import { createHotel, updateHotel } from "@/service/hotelApi";
import { getErrorMessage } from "@/utils/errorMessage";
import { todayKey } from "@/utils/hotels";

import { previewNumber } from "../settings/NumberingCard";
import { Button, Field, Input, Segmented, Sheet } from "../ui/kit";

// Same guess the database makes for a new hotel: first letters (RNF-), or the
// first three letters of a one-word name (SAR-).
const guessPrefix = (name) => {
  const words = String(name || "").toUpperCase().replace(/[^A-Z0-9 ]/g, "").split(/\s+/).filter(Boolean);
  if (!words.length) return "H-";
  const base = words.length === 1 ? words[0].slice(0, 3) : words.map((word) => word[0]).join("").slice(0, 6);
  return `${base}-`;
};

/**
 * Add or edit a hotel. Mount with a key so values reset on open.
 * @param {{ open, hotel?, onClose, onSaved(hotel) }} props
 */
export default function HotelFormSheet({ open, hotel, onClose, onSaved }) {
  const editing = Boolean(hotel?._id);
  const [form, setForm] = useState({
    name: hotel?.name || "",
    phone: hotel?.phone || "",
    place: hotel?.place || "",
    paymentMode: hotel?.paymentMode || "credit",
    openingBalance: hotel ? String(hotel.openingBalance || "") : "",
    openingBalanceDate: hotel?.openingBalanceDate || todayKey(),
    notes: hotel?.notes || "",
    billPrefix: hotel?.billNumbering?.prefix || hotel?.billPrefix || "",
    billNext: String(hotel?.billNumbering?.next ?? 1),
  });
  const numbering = hotel?.billNumbering || null;
  const [saving, setSaving] = useState(false);
  const set = (name) => (event) => setForm((current) => ({ ...current, [name]: event.target.value }));
  const prefixInvalid = !/^[A-Za-z0-9/_-]{0,12}$/.test(form.billPrefix.trim());
  const nextInvalid = !/^\d{1,9}$/.test(form.billNext) || Number(form.billNext) < 1;
  const shownPrefix = form.billPrefix.trim().toUpperCase() || guessPrefix(form.name);

  const save = async (event) => {
    event?.preventDefault();

    if (!form.name.trim()) {
      toast.error("Enter the hotel name");
      return;
    }

    if (prefixInvalid || nextInvalid) {
      toast.error("Check the bill number fields");
      return;
    }

    setSaving(true);
    try {
      const { billNext, ...rest } = form;
      const payload = {
        ...rest,
        billPrefix: form.billPrefix.trim().toUpperCase(),
        openingBalance: Number(form.openingBalance || 0),
        // Only move the count when it was changed here.
        ...(billNext !== String(numbering?.next ?? 1) ? { billNext: Number(billNext) } : {}),
      };
      const saved = editing ? await updateHotel(hotel._id, payload) : await createHotel(payload);
      toast.success(editing ? "Hotel updated" : "Hotel added");
      onSaved?.(saved);
    } catch (error) {
      toast.error(getErrorMessage(error, "Couldn't save the hotel"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      dismissable={!saving}
      title={editing ? "Edit hotel" : "Add hotel"}
      footer={
        <Button block size="lg" onClick={save} loading={saving} loadingText="Saving" busyAnimation="save">
          {editing ? "Save changes" : "Add hotel"}
        </Button>
      }
    >
      <form onSubmit={save} className="space-y-4">
        <Field label="Hotel name">
          <Input value={form.name} onChange={set("name")} placeholder="e.g. Hotel Saravana" autoComplete="off" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Phone" optional>
            <Input type="tel" inputMode="tel" value={form.phone} onChange={set("phone")} placeholder="WhatsApp number" />
          </Field>
          <Field label="Place" optional>
            <Input value={form.place} onChange={set("place")} placeholder="Area" autoComplete="off" />
          </Field>
        </div>

        <Field
          label="How they pay"
          hint={
            form.paymentMode === "credit"
              ? "Bills add up; they pay a lump sum later."
              : "They pay each bill when you deliver. Anything they don't pay stays due."
          }
        >
          <Segmented
            value={form.paymentMode}
            onChange={(value) => setForm((current) => ({ ...current, paymentMode: value }))}
            options={[
              { value: "daily", label: "Pays daily", icon: CalendarIcon },
              { value: "credit", label: "Pays later", icon: ClockIcon },
            ]}
          />
        </Field>
        {editing && hotel.paymentMode !== form.paymentMode && (
          <p className="-mt-2 text-sm text-subtle">Bills and payments already saved stay the same.</p>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field label="Earlier due" hint="What they owed before you started using this app">
            <span className="relative block">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-semibold text-subtle">₹</span>
              <Input
                type="text"
                inputMode="decimal"
                value={form.openingBalance}
                onChange={(event) => /^-?\d*\.?\d{0,2}$/.test(event.target.value) && set("openingBalance")(event)}
                placeholder="0"
                className="tabular pl-8"
              />
            </span>
          </Field>
          <Field label="Owed on date">
            <Input type="date" value={form.openingBalanceDate} onChange={set("openingBalanceDate")} />
          </Field>
        </div>

        <div className="space-y-3 rounded-xl bg-surface-2 p-3">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-sm font-semibold text-ink">Bill numbers</p>
            <p className="tabular truncate text-sm font-bold text-ink">
              {previewNumber({ prefix: shownPrefix, date: numbering?.date || "", padding: numbering?.padding ?? 4, next: form.billNext })}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Prefix" error={prefixInvalid ? "Letters, numbers, - / _" : undefined}>
              <Input
                value={form.billPrefix}
                onChange={set("billPrefix")}
                maxLength={12}
                autoCapitalize="characters"
                autoComplete="off"
                placeholder={guessPrefix(form.name)}
                className="uppercase"
              />
            </Field>
            <Field label="Next number" error={nextInvalid ? "From 1" : undefined}>
              <Input
                type="text"
                inputMode="numeric"
                value={form.billNext}
                onChange={(event) => /^\d{0,9}$/.test(event.target.value) && set("billNext")(event)}
                className="tabular"
              />
            </Field>
          </div>
          <p className="text-xs text-subtle">This hotel&apos;s own series. Bills already made keep their numbers.</p>
        </div>

        <Field label="Notes" optional>
          <Input value={form.notes} onChange={set("notes")} placeholder="e.g. Pays on Saturdays" autoComplete="off" />
        </Field>
      </form>
    </Sheet>
  );
}
