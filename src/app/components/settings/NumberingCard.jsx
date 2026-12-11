"use client";

import { useState } from "react";
import toast from "react-hot-toast";

import { saveNumbering } from "@/service/settingsApi";
import { getErrorMessage } from "@/utils/errorMessage";

import { Button, Card, Field, Input, Select } from "../ui/kit";

// Bill number rules for orders or hotel bills, with a live preview of the
// next number. Same format as the database makes (migration 0008).

const two = (value) => String(value).padStart(2, "0");

const dateParts = (date = new Date()) => {
  const yyyy = String(date.getFullYear());
  return { yyyy, yy: yyyy.slice(2), mm: two(date.getMonth() + 1), dd: two(date.getDate()), hh: two(date.getHours()), mi: two(date.getMinutes()) };
};

const formatDatePart = (format, date = new Date()) => {
  const { yyyy, yy, mm, dd, hh, mi } = dateParts(date);
  switch (format) {
    case "YYYYMMDD": return `${yyyy}${mm}${dd}`;
    case "YYMMDD": return `${yy}${mm}${dd}`;
    case "DDMMYY": return `${dd}${mm}${yy}`;
    case "DDMMYYYY": return `${dd}${mm}${yyyy}`;
    case "YYYYMM": return `${yyyy}${mm}`;
    case "YYYYMMDD-HH24MI": return `${yyyy}${mm}${dd}-${hh}${mi}`;
    default: return "";
  }
};

export const previewNumber = ({ prefix, date, padding, next }) => {
  const datePart = formatDatePart(date);
  const number = String(Math.max(1, Number(next) || 1));
  return `${prefix || ""}${datePart ? `${datePart}-` : ""}${number.padStart(Number(padding) || 1, "0")}`;
};

const DATE_OPTIONS = [
  { value: "", label: "No date" },
  { value: "YYYYMMDD", label: "Year month day" },
  { value: "YYMMDD", label: "Short year month day" },
  { value: "DDMMYY", label: "Day month short year" },
  { value: "DDMMYYYY", label: "Day month year" },
  { value: "YYYYMM", label: "Year and month" },
  { value: "YYYYMMDD-HH24MI", label: "Date and time" },
];

const RESET_OPTIONS = [
  { value: "never", label: "Never, keep counting" },
  { value: "daily", label: "Every day" },
  { value: "monthly", label: "Every month" },
  { value: "yearly", label: "Every year" },
];

const PERIOD = { daily: "today", monthly: "this month", yearly: "this year" };

/**
 * perHotel: each hotel has its own prefix and count (set in the hotel's Edit),
 * so only the shared date / digits / restart rules are shown here.
 * @param {{ kind: "order" | "hotel", title: string, hint: string, saved: object, onSaved: (state) => void, perHotel?: boolean }} props
 */
export default function NumberingCard({ kind, title, hint, saved, onSaved, perHotel = false }) {
  const [form, setForm] = useState(() => ({
    prefix: saved.prefix ?? "",
    date: saved.date ?? "",
    padding: String(saved.padding ?? 4),
    reset: saved.reset ?? "never",
    next: String(saved.next ?? 1),
  }));
  const [saving, setSaving] = useState(false);

  const set = (name) => (event) => setForm((current) => ({ ...current, [name]: event.target.value }));

  const prefixInvalid = !/^[A-Za-z0-9/_-]{0,12}$/.test(form.prefix.trim());
  const nextInvalid = !perHotel && (!/^\d{1,9}$/.test(form.next) || Number(form.next) < 1);
  const resetChanged = form.reset !== (saved.reset ?? "never");
  const nextChanged = !perHotel && form.next !== String(saved.next ?? 1);
  const dirty =
    form.prefix.trim() !== (saved.prefix ?? "") ||
    form.date !== (saved.date ?? "") ||
    form.padding !== String(saved.padding ?? 4) ||
    resetChanged ||
    nextChanged;

  const save = async () => {
    setSaving(true);
    try {
      const state = await saveNumbering({
        kind,
        prefix: form.prefix.trim(),
        date: form.date,
        padding: Number(form.padding),
        reset: form.reset,
        // Only move the count when it was changed here. A new restart rule
        // uses its own count (e.g. starts at 1 for this month).
        ...(nextChanged ? { next: Number(form.next) } : {}),
      });
      setForm({
        prefix: state.prefix ?? "",
        date: state.date ?? "",
        padding: String(state.padding ?? 4),
        reset: state.reset ?? "never",
        next: String(state.next ?? 1),
      });
      onSaved(state);
      toast.success(perHotel ? `${title} saved` : `${title} saved. Next: ${previewNumber(state)}`);
    } catch (error) {
      toast.error(getErrorMessage(error, "Couldn't save. Try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="space-y-4 p-4">
      <div>
        <p className="text-[15px] font-semibold text-ink">{title}</p>
        <p className="text-sm text-subtle">{hint}</p>
      </div>

      <div className="rounded-xl bg-surface-2 px-4 py-3 text-center">
        <p className="text-xs font-medium text-subtle">{perHotel ? "Looks like" : "Next number"}</p>
        <p className="tabular mt-0.5 break-all text-xl font-bold tracking-tight text-ink">
          {perHotel ? previewNumber({ ...form, prefix: "RNF-", next: 1 }) : previewNumber(form)}
        </p>
        {perHotel && <p className="mt-1 text-xs text-subtle">Each hotel has its own prefix and count. Change them in the hotel&apos;s Edit.</p>}
      </div>

      <div className="grid grid-cols-2 gap-3">
        {!perHotel && (
          <Field label="Prefix" optional error={prefixInvalid ? "Letters, numbers, - / _ (up to 12)" : undefined}>
            <Input value={form.prefix} onChange={set("prefix")} maxLength={12} autoCapitalize="characters" autoComplete="off" placeholder="e.g. INV-" />
          </Field>
        )}
        <Field label="Digits">
          <Select value={form.padding} onChange={set("padding")}>
            {[1, 2, 3, 4, 5, 6, 7, 8].map((digits) => (
              <option key={digits} value={String(digits)}>
                {digits} · {"1".padStart(digits, "0")}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <Field label="Date in the number">
        <Select value={form.date} onChange={set("date")}>
          {DATE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.value ? `${option.label} · ${formatDatePart(option.value)}` : option.label}
            </option>
          ))}
        </Select>
      </Field>

      <div className={perHotel ? "" : "grid grid-cols-2 gap-3"}>
        <Field label="Start from 1 again">
          <Select value={form.reset} onChange={set("reset")}>
            {RESET_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </Field>
        {!perHotel && (
        <Field
          label="Next number"
          error={nextInvalid ? "A whole number from 1" : undefined}
          hint={resetChanged && !nextChanged ? "Saving sets this from the new rule" : PERIOD[form.reset] ? `Count for ${PERIOD[form.reset]}` : undefined}
        >
          <Input type="text" inputMode="numeric" value={form.next} onChange={(event) => /^\d{0,9}$/.test(event.target.value) && set("next")(event)} className="tabular" />
        </Field>
        )}
      </div>

      <Button block onClick={save} loading={saving} loadingText="Saving" busyAnimation="save" disabled={!dirty || prefixInvalid || nextInvalid}>
        {dirty ? "Save" : "Saved"}
      </Button>
    </Card>
  );
}
