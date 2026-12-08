"use client";

import { useEffect, useState } from "react";

import { SHOP } from "@/utils/shop";
import { formatCurrency } from "@/utils/format";
import { upiQrDataUrl } from "@/utils/upi";

/**
 * Scan-to-pay QR for the shop's UPI ID with the amount filled in.
 * The customer scans it with any UPI app; then save the payment as usual.
 */
export default function UpiQr({ amount, note }) {
  const value = Math.round(Number(amount || 0) * 100) / 100;
  const [qr, setQr] = useState({ key: "", url: "" });
  const key = `${value}|${note || ""}`;

  useEffect(() => {
    let active = true;

    if (value > 0) {
      upiQrDataUrl({ amount: value, note })
        .then((url) => active && setQr({ key, url }))
        .catch((error) => console.error(error));
    }

    return () => {
      active = false;
    };
  }, [key, value, note]);

  if (value <= 0) {
    return null;
  }

  const ready = qr.key === key && qr.url;

  return (
    <div className="flex items-center gap-4 rounded-xl border border-line bg-surface-2 p-3">
      <div className="grid size-32 shrink-0 place-items-center rounded-lg bg-white p-1.5">
        {ready ? (
          // eslint-disable-next-line @next/next/no-img-element -- data URL, nothing to optimise
          <img src={qr.url} alt={`UPI QR to pay ${formatCurrency(value)}`} className="size-full" />
        ) : (
          <span className="size-full animate-pulse rounded bg-zinc-200" />
        )}
      </div>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-ink">Scan to pay</p>
        <p className="tabular text-2xl font-bold text-ink">{formatCurrency(value)}</p>
        <p className="mt-1 truncate text-xs text-muted">{SHOP.name}</p>
        <p className="truncate text-xs text-subtle">{SHOP.upi}</p>
        <p className="mt-1.5 text-xs text-subtle">Any UPI app. Save after they pay.</p>
      </div>
    </div>
  );
}
