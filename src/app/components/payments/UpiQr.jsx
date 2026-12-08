"use client";

import { useCallback, useEffect, useState } from "react";
import { FiMaximize2 } from "react-icons/fi";

import { SHOP } from "@/utils/shop";
import { formatCurrency } from "@/utils/format";
import { upiQrDataUrl } from "@/utils/upi";

import QrZoomModal from "./QrZoomModal";

/**
 * Scan-to-pay QR for the shop's UPI ID with the amount filled in.
 * The customer scans it with any UPI app; then save the payment as usual.
 */
export default function UpiQr({ amount, note, label }) {
  const value = Math.round(Number(amount || 0) * 100) / 100;
  const [qr, setQr] = useState({ key: "", url: "" });
  const key = `${value}|${note || ""}`;
  const [zoomed, setZoomed] = useState(false);
  // Full-size render for the zoom view, so the big QR stays sharp.
  const getLargeQr = useCallback(() => upiQrDataUrl({ amount: value, note }, 1024), [value, note]);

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
      <button
        type="button"
        onClick={() => setZoomed(true)}
        disabled={!ready}
        aria-label={`Show QR code full screen to pay ${formatCurrency(value)}`}
        className="group flex shrink-0 cursor-pointer flex-col items-center gap-1 disabled:cursor-default"
      >
        <span className="grid size-32 place-items-center rounded-lg bg-white p-1.5 transition group-enabled:group-active:scale-95">
          {ready ? (
            // eslint-disable-next-line @next/next/no-img-element -- data URL, nothing to optimise
            <img src={qr.url} alt={`UPI QR to pay ${formatCurrency(value)}`} className="size-full" />
          ) : (
            <span className="size-full animate-pulse rounded bg-zinc-200" />
          )}
        </span>
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand-text">
          <FiMaximize2 size={12} /> Tap to enlarge
        </span>
      </button>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-ink">Scan to pay</p>
        <p className="tabular text-2xl font-bold text-ink">{formatCurrency(value)}</p>
        <p className="mt-1 truncate text-xs text-muted">{SHOP.name}</p>
        <p className="truncate text-xs text-subtle">{SHOP.upi}</p>
        <p className="mt-1.5 text-xs text-subtle">Any UPI app. Save after they pay.</p>
      </div>

      <QrZoomModal
        open={zoomed}
        onClose={() => setZoomed(false)}
        qrSrc={ready ? qr.url : undefined}
        getQrSrc={getLargeQr}
        amount={value}
        upiId={SHOP.upi}
        label={label || note || SHOP.name}
      />
    </div>
  );
}
