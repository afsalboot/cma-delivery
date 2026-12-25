"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircleIcon, Maximize2Icon } from "@/app/components/ui/icons";

import { payerLabel } from "@/lib/paymentNotice";
import { useShop } from "@/hooks/useShop";
import {
  isPaymentWatchAvailable,
  isPaymentWatchEnabled,
  markPaymentDone,
  releasePayment,
  watchForPayment,
} from "@/utils/incomingPayments";

import { formatCurrency } from "@/utils/format";
import { upiQrDataUrl } from "@/utils/upi";

import { cn } from "../ui/kit";
import QrZoomModal from "./QrZoomModal";

// How long a QR waits for its payment, and the countdown before it saves.
const WAIT_MS = 10 * 60 * 1000;
const SAVE_IN_SECONDS = 3;

/**
 * Scan-to-pay QR for the shop's UPI ID with the amount filled in.
 * The customer scans it with any UPI app; then save the payment as usual.
 *
 * With `onPaid` (Android app, notification access on): when the GPay for
 * Business notification for exactly this amount comes in, it shows
 * "₹480 received" and calls onPaid after a short countdown that can be
 * cancelled. The payment then goes to "Payments to check" instead.
 */
export default function UpiQr({ amount, note, label, onPaid, paidBy }) {
  const value = Math.round(Number(amount || 0) * 100) / 100;
  const shop = useShop();
  // Which UPI ID the money goes to (Settings can have several).
  const [upiChoice, setUpiChoice] = useState(null);
  const payee = shop.upiIds.find((entry) => entry.id === upiChoice) || shop.upiIds.find((entry) => entry.id === shop.defaultUpi) || shop.upiIds[0];
  const upi = payee.upi;
  const [qr, setQr] = useState({ key: "", url: "" });
  const key = `${value}|${note || ""}|${upi}`;
  const [zoomed, setZoomed] = useState(false);
  // Full-size render for the zoom view, so the big QR stays sharp.
  const getLargeQr = useCallback(() => upiQrDataUrl({ amount: value, note, upi }, 1024), [value, note, upi]);

  // Auto-save when the money comes in.
  const canWatch = Boolean(onPaid) && isPaymentWatchAvailable();
  const [watchOn, setWatchOn] = useState(false);
  const [match, setMatch] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [gaveUp, setGaveUp] = useState(false);
  const onPaidRef = useRef(onPaid);
  const matchRef = useRef(null);

  useEffect(() => {
    onPaidRef.current = onPaid;
  });

  useEffect(() => {
    if (!canWatch) return undefined;
    let active = true;
    isPaymentWatchEnabled().then((enabled) => active && setWatchOn(enabled));
    return () => {
      active = false;
    };
  }, [canWatch]);

  useEffect(() => {
    if (!canWatch || !watchOn || value <= 0 || match || gaveUp) return undefined;

    const stop = watchForPayment({
      amount: value,
      onMatch: (payment) => {
        matchRef.current = payment;
        setMatch(payment);
        setSecondsLeft(SAVE_IN_SECONDS);
      },
    });
    const timer = window.setTimeout(() => {
      stop();
      setGaveUp(true);
    }, WAIT_MS);

    return () => {
      stop();
      window.clearTimeout(timer);
    };
  }, [canWatch, watchOn, value, match, gaveUp]);

  useEffect(() => {
    if (!match || secondsLeft <= 0) return undefined;

    const timer = window.setTimeout(() => {
      if (secondsLeft > 1) {
        setSecondsLeft(secondsLeft - 1);
        return;
      }

      setSecondsLeft(0);
      const payment = match;
      matchRef.current = null;
      Promise.resolve(onPaidRef.current?.(payment))
        .then(() => markPaymentDone(payment.id, { customerName: paidBy || label || note || "QR payment", how: "qr" }))
        .catch(() => releasePayment(payment.id));
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [match, secondsLeft, paidBy, label, note]);

  // Closed while counting down: the payment waits in Payments to check.
  useEffect(
    () => () => {
      if (matchRef.current) releasePayment(matchRef.current.id);
    },
    [],
  );

  const cancelAutoSave = () => {
    if (match) releasePayment(match.id);
    matchRef.current = null;
    setMatch(null);
    setSecondsLeft(0);
    setGaveUp(true);
  };

  useEffect(() => {
    let active = true;

    if (value > 0) {
      upiQrDataUrl({ amount: value, note, upi })
        .then((url) => active && setQr({ key, url }))
        .catch((error) => console.error(error));
    }

    return () => {
      active = false;
    };
  }, [key, value, note, upi]);

  if (value <= 0) {
    return null;
  }

  const ready = qr.key === key && qr.url;

  if (match) {
    return (
      <div className="flex items-center gap-3 rounded-xl border-2 border-success bg-success-soft p-4 text-success">
        <CheckCircleIcon size={28} className="shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="tabular text-xl font-bold">{formatCurrency(match.amount)} received</p>
          <p className="truncate text-sm">from {payerLabel(match)}</p>
          <p className="mt-0.5 text-sm font-semibold">{secondsLeft > 0 ? `Saving in ${secondsLeft}…` : "Saving…"}</p>
        </div>
        {secondsLeft > 0 && (
          <button
            type="button"
            onClick={cancelAutoSave}
            className="shrink-0 rounded-lg bg-surface px-3 py-2 text-sm font-bold text-ink active:scale-95"
          >
            Cancel
          </button>
        )}
      </div>
    );
  }

  const waiting = canWatch && watchOn && !gaveUp;

  return (
    <div className="space-y-2">
      {shop.upiIds.length > 1 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5" role="radiogroup" aria-label="Pay to">
          <span className="shrink-0 text-xs font-semibold text-subtle">Pay to</span>
          {shop.upiIds.map((entry) => (
            <button
              key={entry.id}
              type="button"
              role="radio"
              aria-checked={entry.id === payee.id}
              onClick={() => setUpiChoice(entry.id)}
              className={cn(
                "shrink-0 rounded-full border px-3 py-1.5 text-sm font-semibold transition active:scale-95",
                entry.id === payee.id ? "border-brand bg-brand-soft text-brand-text" : "border-line bg-surface text-muted",
              )}
            >
              {entry.label}
            </button>
          ))}
        </div>
      )}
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
          <Maximize2Icon size={12} /> Tap to enlarge
        </span>
      </button>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-ink">Scan to pay</p>
        <p className="tabular text-2xl font-bold text-ink">{formatCurrency(value)}</p>
        <p className="mt-1 truncate text-xs text-muted">{shop.upiIds.length > 1 ? payee.label : shop.name}</p>
        <p className="truncate text-xs text-subtle">{upi}</p>
        {waiting ? (
          <p className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-info">
            <span className="size-2 shrink-0 animate-pulse rounded-full bg-info" />
            Waiting for payment. Saves by itself.
          </p>
        ) : (
          <p className="mt-1.5 text-xs text-subtle">Any UPI app. Save after they pay.</p>
        )}
      </div>

      <QrZoomModal
        open={zoomed}
        onClose={() => setZoomed(false)}
        qrSrc={ready ? qr.url : undefined}
        getQrSrc={getLargeQr}
        amount={value}
        upiId={upi}
        label={label || note || shop.name}
      />
    </div>
    </div>
  );
}
