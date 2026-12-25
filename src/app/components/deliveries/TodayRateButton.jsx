"use client";

import { useState } from "react";
import { TagIcon } from "@/app/components/ui/icons";

import { clearTodayRate, saveTodayRate } from "@/utils/chickenRate";
import { formatCurrency } from "@/utils/format";

import { Button, Field, Input, Sheet } from "../ui/kit";

/**
 * "Today's rate" chip + sheet. Saves the rate for the day on this device.
 *
 * @param {{ rate: number | null, onChange: (rate: number | null) => void }} props
 */
export default function TodayRateButton({ rate, onChange }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");

  const openSheet = () => {
    setValue(rate ? String(rate) : "");
    setOpen(true);
  };

  const parsed = Number(value);
  const valid = value !== "" && parsed > 0;

  const save = () => {
    if (!valid) {
      return;
    }

    saveTodayRate(parsed);
    onChange(parsed);
    setOpen(false);
  };

  const clear = () => {
    clearTodayRate();
    onChange(null);
    setOpen(false);
  };

  return (
    <>
      <Button
        variant={rate ? "soft" : "secondary"}
        size="sm"
        icon={TagIcon}
        onClick={openSheet}
        aria-label={rate ? `Today's rate ${formatCurrency(rate)} per kg. Change` : "Set today's rate"}
      >
        {rate ? `${formatCurrency(rate)}/kg` : "Today's rate"}
      </Button>

      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title="Today's chicken rate"
        subtitle="Filled in on every order today"
        footer={
          <div className="flex gap-3">
            {rate && (
              <Button variant="danger-soft" onClick={clear}>
                Clear
              </Button>
            )}
            {/* type="button": this sheet renders inside the delivery form. */}
            <Button block onClick={save} disabled={!valid}>
              Save rate
            </Button>
          </div>
        }
      >
        <Field label="Rate per kg">
          <span className="relative block">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lg font-semibold text-subtle">
              ₹
            </span>
            <Input
              type="text"
              inputMode="decimal"
              autoComplete="off"
              autoFocus
              value={value}
              onChange={(event) => {
                if (/^\d*\.?\d*$/.test(event.target.value)) {
                  setValue(event.target.value);
                }
              }}
              onKeyDown={(event) => {
                // Enter saves the rate instead of submitting the delivery form.
                if (event.key === "Enter") {
                  event.preventDefault();
                  save();
                }
              }}
              placeholder="0"
              className="tabular h-14 pl-8 text-2xl font-bold"
            />
          </span>
        </Field>
      </Sheet>
    </>
  );
}
