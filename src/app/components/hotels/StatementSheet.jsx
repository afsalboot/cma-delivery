"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { Share2Icon } from "@/app/components/ui/icons";

import { getErrorMessage } from "@/utils/errorMessage";
import { formatCurrency } from "@/utils/format";
import { formatDay, pendingLabel } from "@/utils/hotels";
import { sharePdf } from "@/utils/shareBill";
import { buildStatementPdf } from "@/utils/statementPdf";

import { Button, Row, Sheet } from "../ui/kit";

/**
 * Share the ledger for the selected period as a PDF (to the hotel's WhatsApp
 * in the Android app).
 * @param {{ open, hotel, passbook, range, onClose }} props
 */
export default function StatementSheet({ open, hotel, passbook, range, onClose }) {
  const [busy, setBusy] = useState(false);
  const supplied = passbook.rows.reduce((sum, row) => sum + (row.type === "supply" ? row.debit : 0), 0);
  const otherAdded = passbook.rows.reduce((sum, row) => sum + (row.type === "supply" ? 0 : row.debit), 0);
  const received = passbook.rows.reduce((sum, row) => sum + row.credit, 0);

  const share = async () => {
    setBusy(true);
    try {
      const { doc, fileName } = await buildStatementPdf({ hotel, passbook, range });
      await sharePdf({ doc, fileName, title: `Statement ${hotel.name}`, phone: hotel.phone });
      onClose();
    } catch (error) {
      console.error(error);
      toast.error(getErrorMessage(error, "Couldn't share the statement"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      dismissable={!busy}
      title="Share statement"
      subtitle={range.from ? `${formatDay(range.from)} – ${formatDay(range.to)}` : "All entries"}
      footer={
        <Button block size="lg" icon={Share2Icon} onClick={share} loading={busy} loadingText="Making PDF">
          {hotel.phone ? "Send on WhatsApp" : "Share PDF"}
        </Button>
      }
    >
      <div className="divide-y divide-line rounded-xl bg-surface-2 px-4 py-1">
        <Row label={range.from ? `Due on ${formatDay(range.from)}` : "Due at start"} value={pendingLabel(passbook.opening.balance)} />
        <Row label={`Chicken given (${passbook.rows.filter((row) => row.type === "supply").length})`} value={formatCurrency(supplied)} />
        {otherAdded > 0 && <Row label="Earlier due / due corrected" value={formatCurrency(otherAdded)} />}
        <Row label="Paid + food taken" value={formatCurrency(received)} tone="success" />
        <Row label={passbook.closing < 0 ? "Advance now" : "Due now"} value={pendingLabel(passbook.closing)} strong />
      </div>
      <p className="mt-3 text-sm text-subtle">
        Change the period with the date chips on the hotel page before sharing.
      </p>
    </Sheet>
  );
}
