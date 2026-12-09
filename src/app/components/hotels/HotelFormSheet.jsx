"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { FiCalendar, FiClock } from "react-icons/fi";

import { createHotel, updateHotel } from "@/service/hotelApi";
import { getErrorMessage } from "@/utils/errorMessage";
import { todayKey } from "@/utils/hotels";

import { Button, Field, Input, Segmented, Sheet } from "../ui/kit";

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
  });
  const [saving, setSaving] = useState(false);
  const set = (name) => (event) => setForm((current) => ({ ...current, [name]: event.target.value }));

  const save = async (event) => {
    event?.preventDefault();

    if (!form.name.trim()) {
      toast.error("Enter the hotel name");
      return;
    }

    setSaving(true);
    try {
      const payload = { ...form, openingBalance: Number(form.openingBalance || 0) };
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
              ? "Bills go on their account; they pay lump sums later."
              : "They pay each bill on delivery; any balance stays due."
          }
        >
          <Segmented
            value={form.paymentMode}
            onChange={(value) => setForm((current) => ({ ...current, paymentMode: value }))}
            options={[
              { value: "daily", label: "Pays daily", icon: FiCalendar },
              { value: "credit", label: "Pays later", icon: FiClock },
            ]}
          />
        </Field>
        {editing && hotel.paymentMode !== form.paymentMode && (
          <p className="-mt-2 text-sm text-subtle">Old bills and payments stay as they are.</p>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field label="Opening balance" hint="Old pending when the account starts">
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
          <Field label="As on">
            <Input type="date" value={form.openingBalanceDate} onChange={set("openingBalanceDate")} />
          </Field>
        </div>

        <Field label="Notes" optional>
          <Input value={form.notes} onChange={set("notes")} placeholder="e.g. Pays on Saturdays" autoComplete="off" />
        </Field>
      </form>
    </Sheet>
  );
}
