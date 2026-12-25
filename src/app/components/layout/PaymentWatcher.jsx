"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { SmartphoneIcon } from "@/app/components/ui/icons";

import { payerLabel } from "@/lib/paymentNotice";
import { formatCurrency } from "@/utils/format";
import {
  isPaymentWatchAvailable,
  listenForNotices,
  onNewPayment,
  releaseStaleClaims,
  syncPayments,
} from "@/utils/incomingPayments";

// Takes GPay / bank payment notifications from the phone (Android app) while
// the app runs: when one arrives, when the app comes back, and at start.
// A payment no QR claimed shows "₹480 from SHAFEEQ P · Who paid?".
export default function PaymentWatcher() {
  const router = useRouter();

  useEffect(() => {
    if (!isPaymentWatchAvailable()) return undefined;

    let stopped = false;
    const stops = [];

    releaseStaleClaims();
    syncPayments();

    listenForNotices(() => syncPayments()).then((stop) => (stopped ? stop() : stops.push(stop)));

    import("@capacitor/app").then(async ({ App }) => {
      const handle = await App.addListener("appStateChange", ({ isActive }) => isActive && syncPayments());
      if (stopped) handle.remove();
      else stops.push(() => handle.remove());
    });

    return () => {
      stopped = true;
      stops.forEach((stop) => stop());
    };
  }, []);

  useEffect(() => {
    if (!isPaymentWatchAvailable()) return undefined;

    return onNewPayment((payment) => {
      // The list itself updates on the Payments page.
      if (window.location.pathname === "/payments") return;

      toast(
        (t) => (
          <span className="flex items-center gap-3">
            <SmartphoneIcon size={17} className="shrink-0 text-info" />
            <span className="min-w-0 flex-1">
              <b className="tabular">{formatCurrency(payment.amount)}</b> from {payerLabel(payment)}
            </span>
            <button
              type="button"
              onClick={() => {
                toast.dismiss(t.id);
                router.push("/payments");
              }}
              className="shrink-0 rounded-lg bg-brand-soft px-3 py-1.5 text-sm font-bold text-brand-text active:scale-95"
            >
              Who paid?
            </button>
          </span>
        ),
        { duration: 8000, id: `payment-${payment.id}` },
      );
    });
  }, [router]);

  return null;
}
