"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { FiX } from "react-icons/fi";

import { formatCurrency } from "@/utils/format";

/**
 * Full-screen QR for the customer to scan.
 *
 * Pass `qrSrc` (an image URL / data URL) or `getQrSrc` (async, renders the QR
 * again at full size so it stays sharp instead of scaling the small one).
 * Closes on ✕, backdrop tap, Esc or the phone's back button. Keeps the screen
 * awake while open (Wake Lock API, where supported).
 *
 * @param {{ open: boolean, onClose: () => void, qrSrc?: string,
 *   getQrSrc?: () => Promise<string>, amount?: number, upiId?: string, label?: string }} props
 */
export default function QrZoomModal({ open, onClose, qrSrc, getQrSrc, amount, upiId, label }) {
  // Remember which render the large image belongs to, so a changed amount
  // never shows the previous QR.
  const [sharp, setSharp] = useState({ from: null, src: null });

  // Re-render the QR at full size.
  useEffect(() => {
    if (!open || !getQrSrc) {
      return undefined;
    }

    let active = true;
    getQrSrc()
      .then((src) => active && setSharp({ from: getQrSrc, src }))
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [open, getQrSrc]);

  // Esc / back button, scroll lock, screen wake lock.
  useEffect(() => {
    if (!open) {
      return undefined;
    }

    // Capture phase on window runs before the payment sheet's own Esc handler,
    // so closing the QR doesn't close the sheet underneath too.
    const onKey = (event) => {
      if (event.key === "Escape") {
        event.stopImmediatePropagation();
        event.stopPropagation();
        onClose();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey, true);

    let wakeLock = null;
    let released = false;
    (async () => {
      try {
        const lock = await navigator.wakeLock?.request("screen");
        if (released) {
          lock?.release();
        } else {
          wakeLock = lock || null;
        }
      } catch {
        // Not supported or not allowed: the QR still works.
      }
    })();

    return () => {
      released = true;
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey, true);
      try {
        wakeLock?.release();
      } catch {
        // ignore
      }
    };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") {
    return null;
  }

  const src = (sharp.from === getQrSrc && sharp.src) || qrSrc;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`QR code to pay ${formatCurrency(amount)}`}
      onClick={onClose}
      className="qr-zoom-backdrop fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 p-4"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close QR code"
        className="absolute right-4 top-[calc(env(safe-area-inset-top)+1rem)] grid size-11 place-items-center rounded-full bg-white/15 text-white transition hover:bg-white/25 active:scale-95"
      >
        <FiX size={22} />
      </button>

      <div
        onClick={(event) => event.stopPropagation()}
        className="qr-zoom-card flex flex-col items-center rounded-3xl bg-white p-3 pt-5 text-center text-zinc-900 shadow-2xl"
      >
        {amount > 0 && <p className="tabular text-3xl font-bold">{formatCurrency(amount)}</p>}
        {label && <p className="mt-0.5 max-w-[85vw] truncate text-sm text-zinc-500 sm:max-w-[400px]">{label}</p>}

        <div className="mt-3 aspect-square w-[85vw] max-w-[400px]">
          {src ? (
            // eslint-disable-next-line @next/next/no-img-element -- data URL, nothing to optimise
            <img src={src} alt="UPI QR code" className="size-full object-contain [image-rendering:pixelated]" />
          ) : (
            <span className="block size-full animate-pulse rounded-xl bg-zinc-200" />
          )}
        </div>

        {upiId && <p className="mt-3 break-all text-sm font-semibold text-zinc-700">{upiId}</p>}
        <p className="mb-2 mt-1 text-xs text-zinc-500">Scan with GPay, PhonePe, Paytm or any UPI app</p>
      </div>
    </div>,
    document.body,
  );
}
