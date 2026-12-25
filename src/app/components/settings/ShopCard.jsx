"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { CheckIcon, Edit2Icon, HomeIcon, MapPinIcon, PhoneIcon, PlusIcon, SmartphoneIcon, StarIcon, Trash2Icon, TruckIcon } from "@/app/components/ui/icons";

import { useShop } from "@/hooks/useShop";
import { saveShop } from "@/service/settingsApi";
import { getErrorMessage } from "@/utils/errorMessage";
import { formatCurrency } from "@/utils/format";
import { applyShop } from "@/utils/shop";

import { Button, Card, Field, Input, SectionTitle, Sheet, cn } from "../ui/kit";

// Settings: shop details (bills, QR codes, messages) with any number of UPI
// IDs, and the delivery boy's pay per order. Saved on the server.

const save = async (patch, success) => {
  const shop = await saveShop(patch);
  applyShop(shop);
  toast.success(success);
  return shop;
};

function Line({ icon: Icon, label, value }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <span className="grid size-9 shrink-0 icon-duo place-items-center rounded-xl bg-surface-2 text-muted">
        <Icon size={17} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm text-subtle">{label}</p>
        <p className="truncate text-[15px] font-medium text-ink">{value || "—"}</p>
      </div>
    </div>
  );
}

const newRow = () => ({ id: `upi-${Date.now().toString(36)}`, label: "", upi: "" });

function ShopSheet({ open, shop, onClose }) {
  const fromShop = () => ({
    name: shop.name,
    address: shop.address,
    phone: shop.phone,
    gpay: shop.gpay,
    upiIds: shop.upiIds.map((entry) => ({ ...entry })),
    defaultUpi: shop.defaultUpi,
  });
  const [form, setForm] = useState(fromShop);
  const [saving, setSaving] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);

  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setForm(fromShop());
  }

  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const setUpi = (id, key) => (event) =>
    setForm((current) => ({
      ...current,
      upiIds: current.upiIds.map((entry) => (entry.id === id ? { ...entry, [key]: key === "upi" ? event.target.value.trim() : event.target.value } : entry)),
    }));
  const addUpi = () => setForm((current) => ({ ...current, upiIds: [...current.upiIds, newRow()] }));
  const removeUpi = (id) =>
    setForm((current) => {
      const upiIds = current.upiIds.filter((entry) => entry.id !== id);
      return { ...current, upiIds, defaultUpi: current.defaultUpi === id ? upiIds[0]?.id : current.defaultUpi };
    });

  const submit = async (event) => {
    event?.preventDefault();
    const upiIds = form.upiIds.filter((entry) => entry.upi || entry.label);
    if (upiIds.length === 0) {
      toast.error("Add at least one UPI ID.");
      return;
    }
    setSaving(true);
    try {
      await save({ ...form, upiIds, defaultUpi: upiIds.some((entry) => entry.id === form.defaultUpi) ? form.defaultUpi : upiIds[0].id }, "Shop details saved");
      onClose();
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
      title="Shop details"
      subtitle="On bills, QR codes and WhatsApp messages"
      footer={
        <Button block size="lg" onClick={submit} loading={saving} loadingText="Saving">
          Save
        </Button>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <Field label="Shop name">
          <Input value={form.name} onChange={set("name")} maxLength={60} placeholder="Shop name" />
        </Field>
        <Field label="Address" optional>
          <Input value={form.address} onChange={set("address")} maxLength={120} placeholder="Shown on bills" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Shop phone" optional>
            <Input type="tel" inputMode="tel" value={form.phone} onChange={set("phone")} placeholder="Phone" className="tabular" />
          </Field>
          <Field label="GPay number" optional>
            <Input type="tel" inputMode="tel" value={form.gpay} onChange={set("gpay")} placeholder="For messages" className="tabular" />
          </Field>
        </div>

        <div>
          <p className="mb-1 text-sm font-semibold text-ink">UPI IDs</p>
          <p className="mb-2 text-xs text-subtle">The QR sends money to the default one (★). With more than one, you pick on the QR.</p>
          <ul className="space-y-2">
            {form.upiIds.map((entry, index) => {
              const isDefault = entry.id === form.defaultUpi;
              return (
                <li key={entry.id} className={cn("space-y-2 rounded-xl border p-3", isDefault ? "border-brand" : "border-line")}>
                  <div className="flex items-center gap-2">
                    <Input
                      value={entry.label}
                      onChange={setUpi(entry.id, "label")}
                      placeholder={`Name, e.g. ${index === 0 ? "Shop GPay Business" : "My GPay"}`}
                      maxLength={30}
                      aria-label="UPI name"
                      className="flex-1"
                    />
                    <button
                      type="button"
                      onClick={() => setForm((current) => ({ ...current, defaultUpi: entry.id }))}
                      aria-label={isDefault ? "Default UPI ID" : "Make default"}
                      aria-pressed={isDefault}
                      className={cn(
                        "grid size-11 shrink-0 place-items-center rounded-xl border transition active:scale-95",
                        isDefault ? "border-brand bg-brand-soft text-brand-text" : "border-line text-subtle",
                      )}
                    >
                      <StarIcon size={17} className={isDefault ? "fill-current" : ""} />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeUpi(entry.id)}
                      disabled={form.upiIds.length <= 1}
                      aria-label="Remove this UPI ID"
                      className="grid size-11 shrink-0 place-items-center rounded-xl border border-line text-danger transition active:scale-95 disabled:opacity-30"
                    >
                      <Trash2Icon size={17} />
                    </button>
                  </div>
                  <Input
                    value={entry.upi}
                    onChange={setUpi(entry.id, "upi")}
                    placeholder="UPI ID, e.g. 8111949433@okbizicici"
                    autoCapitalize="none"
                    autoComplete="off"
                    spellCheck={false}
                    aria-label="UPI ID"
                    className="tabular"
                  />
                  {isDefault && <p className="text-xs font-semibold text-brand-text">Default</p>}
                </li>
              );
            })}
          </ul>
          {form.upiIds.length < 6 && (
            <Button variant="secondary" icon={PlusIcon} block className="mt-2" onClick={addUpi}>
              Add UPI ID
            </Button>
          )}
        </div>
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}

function PaySheet({ open, current, onClose }) {
  const [value, setValue] = useState(String(current));
  const [saving, setSaving] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);

  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setValue(String(current));
  }

  const submit = async (event) => {
    event?.preventDefault();
    setSaving(true);
    try {
      await save({ payPerOrder: Number(value || 0) }, `Pay set to ${formatCurrency(Number(value || 0))} per order`);
      onClose();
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
      title="Your pay per order"
      footer={
        <Button block size="lg" onClick={submit} loading={saving} loadingText="Saving" disabled={value === ""}>
          Save
        </Button>
      }
    >
      <form onSubmit={submit} className="space-y-3">
        <span className="relative block">
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lg font-semibold text-subtle">₹</span>
          <Input
            type="text"
            inputMode="decimal"
            value={value}
            onChange={(event) => /^\d*\.?\d*$/.test(event.target.value) && setValue(event.target.value)}
            onFocus={(event) => event.currentTarget.select()}
            autoFocus
            aria-label="Pay per order"
            className="tabular h-14 pl-8 text-2xl font-bold"
          />
        </span>
        <p className="text-sm text-muted">
          New orders from now get this pay. Orders already made keep the pay they had, so your payout stays right.
        </p>
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}

export default function ShopCard() {
  const shop = useShop();
  const [editing, setEditing] = useState(null); // "shop" | "pay"

  return (
    <>
      <section className="space-y-2">
        <SectionTitle
          action={
            <button type="button" onClick={() => setEditing("shop")} className="inline-flex items-center gap-1 text-sm font-semibold text-brand-text">
              <Edit2Icon size={14} /> Edit
            </button>
          }
        >
          Shop details
        </SectionTitle>
        <Card className="divide-y divide-line">
          <Line icon={HomeIcon} label="Shop name" value={shop.name} />
          <Line icon={MapPinIcon} label="Address" value={shop.address} />
          <Line icon={PhoneIcon} label="Phone · GPay number" value={[shop.phone, shop.gpay].filter(Boolean).join(" · ")} />
          <div className="px-4 py-3">
            <div className="flex items-center gap-3">
              <span className="grid size-9 shrink-0 icon-duo place-items-center rounded-xl bg-surface-2 text-muted">
                <SmartphoneIcon size={17} />
              </span>
              <p className="text-sm text-subtle">UPI IDs</p>
            </div>
            <ul className="mt-2 space-y-1.5 pl-12">
              {shop.upiIds.map((entry) => (
                <li key={entry.id} className="min-w-0">
                  <p className="flex items-center gap-1.5 text-[15px] font-medium text-ink">
                    <span className="truncate">{entry.label}</span>
                    {entry.id === shop.defaultUpi && shop.upiIds.length > 1 && (
                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand-text">
                        <CheckIcon size={11} /> Default
                      </span>
                    )}
                  </p>
                  <p className="tabular truncate text-sm text-muted">{entry.upi}</p>
                </li>
              ))}
            </ul>
          </div>
        </Card>
      </section>

      <section className="space-y-2">
        <SectionTitle>Your pay</SectionTitle>
        <Card>
          <button type="button" onClick={() => setEditing("pay")} className="flex w-full items-center gap-3 px-4 py-3.5 text-left">
            <span className="grid size-9 shrink-0 icon-duo place-items-center rounded-xl bg-surface-2 text-muted">
              <TruckIcon size={18} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-medium text-ink">Pay per order</span>
              <span className="block text-sm text-subtle">For new orders. Payouts in Reports.</span>
            </span>
            <span className="tabular text-lg font-bold text-ink">{formatCurrency(shop.payPerOrder)}</span>
            <Edit2Icon size={15} className="shrink-0 text-subtle" />
          </button>
        </Card>
      </section>

      <ShopSheet open={editing === "shop"} shop={shop} onClose={() => setEditing(null)} />
      <PaySheet open={editing === "pay"} current={shop.payPerOrder} onClose={() => setEditing(null)} />
    </>
  );
}
