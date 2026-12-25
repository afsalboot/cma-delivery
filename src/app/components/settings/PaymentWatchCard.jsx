"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRightIcon, SmartphoneIcon } from "@/app/components/ui/icons";

import { isPaymentWatchAvailable, isPaymentWatchEnabled, openPaymentWatchSettings } from "@/utils/incomingPayments";
import { Button, Card, SectionTitle } from "../ui/kit";

/** Settings: turn on reading GPay / bank payment notifications (Android 1.0.14+). */
export default function PaymentWatchCard() {
  // null until checked (and always in the browser / older APKs).
  const [enabled, setEnabled] = useState(null);

  useEffect(() => {
    if (!isPaymentWatchAvailable()) return undefined;

    const check = () => isPaymentWatchEnabled().then(setEnabled);
    check();
    const onVisible = () => document.visibilityState === "visible" && check();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  if (enabled === null) return null;

  return (
    <section className="space-y-2">
      <SectionTitle>GPay payments</SectionTitle>
      <Card className="divide-y divide-line">
        <div className="space-y-3 p-4">
          <div className="flex items-center gap-3">
            <span className="grid size-9 shrink-0 icon-duo place-items-center rounded-xl bg-surface-2 text-muted">
              <SmartphoneIcon size={18} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-medium text-ink">Catch GPay payments</p>
              <p className="text-sm leading-snug text-subtle">
                {enabled
                  ? "On. GPay, GPay for Business and bank SMS payments come to Payments to check; the QR saves by itself."
                  : "Reads only payment notifications, to mark who paid and let the QR save by itself."}
              </p>
            </div>
          </div>
          {enabled === false && (
            <Button block onClick={() => openPaymentWatchSettings()}>
              Allow in phone settings
            </Button>
          )}
          {enabled && (
            <Button block variant="secondary" onClick={() => openPaymentWatchSettings()}>
              Phone setting
            </Button>
          )}
        </div>
        <Link href="/payments" className="flex items-center justify-between gap-3 px-4 py-3.5 text-[15px] font-medium text-ink">
          Payments to check
          <ChevronRightIcon className="text-subtle" />
        </Link>
      </Card>
    </section>
  );
}
