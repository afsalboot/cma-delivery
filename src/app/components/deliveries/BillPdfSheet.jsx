"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { FileTextIcon } from "@/app/components/ui/icons";

import { getErrorMessage } from "@/utils/errorMessage";
import { shareBillPdf } from "@/utils/shareBill";

import { Button, Field, Input, Sheet } from "../ui/kit";

/**
 * Asks which name to print on the PDF bill before sharing it. Starts with the
 * customer's saved name; Skip shares the bill with no customer section.
 *
 * Mount with a `key` per order so the name resets for each bill.
 *
 * @param {{ order: object | null, onClose: () => void }} props
 */
export default function BillPdfSheet({ order, onClose }) {
  const [name, setName] = useState(order?.customer?.name || "");
  const [busy, setBusy] = useState(null); // "name" | "skip" | null

  const share = async (billName, which) => {
    setBusy(which);
    try {
      await shareBillPdf(order, { billName });
      onClose();
    } catch (error) {
      console.error(error);
      toast.error(getErrorMessage(error, "Couldn't share the bill. Try again."));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Sheet
      open={Boolean(order)}
      onClose={onClose}
      dismissable={!busy}
      title="Share bill as PDF"
      subtitle={order?.invoiceNumber}
      footer={
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="secondary"
            size="lg"
            onClick={() => share("", "skip")}
            loading={busy === "skip"}
            loadingText="Making PDF"
            disabled={Boolean(busy)}
          >
            Skip name
          </Button>
          <Button
            size="lg"
            icon={FileTextIcon}
            onClick={() => share(name.trim(), "name")}
            loading={busy === "name"}
            loadingText="Making PDF"
            disabled={Boolean(busy) || !name.trim()}
          >
            Share
          </Button>
        </div>
      }
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim() && !busy) {
            share(name.trim(), "name");
          }
        }}
      >
        <Field label="Name on the bill" hint="Type the customer's full name, or tap Skip name to leave it off.">
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Customer name"
            autoComplete="off"
            enterKeyHint="done"
          />
        </Field>
      </form>
    </Sheet>
  );
}
