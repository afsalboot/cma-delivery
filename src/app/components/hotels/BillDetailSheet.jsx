"use client";

import { FiEdit3, FiFileText, FiTrash2 } from "react-icons/fi";

import { formatCurrency } from "@/utils/format";
import { formatDay, statusMeta } from "@/utils/hotels";

import { Badge, Button, Row, Sheet } from "../ui/kit";

/**
 * One supply bill with its computed paid / due.
 * @param {{ open, bill, status, billPayment, onClose, onEdit, onDelete, onSharePdf }} props
 */
export default function BillDetailSheet({ open, bill, status, billPayment, onClose, onEdit, onDelete, onSharePdf }) {
  if (!bill) {
    return <Sheet open={false} onClose={onClose} />;
  }

  const meta = statusMeta[status?.status] || statusMeta.due;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={bill.billNumber}
      subtitle={formatDay(bill.date)}
      footer={
        <div className="grid grid-cols-3 gap-2">
          <Button variant="secondary" icon={FiFileText} onClick={onSharePdf}>
            PDF
          </Button>
          <Button variant="secondary" icon={FiEdit3} onClick={onEdit}>
            Edit
          </Button>
          <Button variant="danger-soft" icon={FiTrash2} onClick={onDelete}>
            Delete
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <span className="tabular text-3xl font-bold text-ink">{formatCurrency(bill.amount)}</span>
          <Badge tone={meta.tone}>{meta.label}</Badge>
        </div>

        {bill.items?.length > 0 && (
          <ul className="divide-y divide-line rounded-xl bg-surface-2 px-4">
            {bill.items.map((item, index) => (
              <li key={index} className="flex items-center justify-between gap-3 py-2.5 text-[15px]">
                <span className="text-ink">
                  {item.name || "Chicken"}
                  {Number(item.kg) > 0 && (
                    <span className="ml-1.5 text-muted">
                      {item.kg} kg × {formatCurrency(item.pricePerKg)}
                    </span>
                  )}
                </span>
                <span className="tabular font-semibold text-ink">{formatCurrency(item.amount)}</span>
              </li>
            ))}
          </ul>
        )}

        <div className="divide-y divide-line rounded-xl border border-line px-4 py-1">
          <Row label="Paid" value={formatCurrency(status?.paidAmount)} tone="success" />
          <Row label="Due" value={formatCurrency(status?.dueAmount)} tone={status?.dueAmount > 0 ? "danger" : undefined} strong />
          {status?.daysOutstanding !== null && status?.daysOutstanding !== undefined && (
            <Row label="Outstanding" value={`${status.daysOutstanding} day${status.daysOutstanding === 1 ? "" : "s"}`} />
          )}
        </div>

        {billPayment && (
          <p className="text-sm text-muted">
            {formatCurrency(billPayment.amount)} paid by {billPayment.mode === "upi" ? "UPI" : "cash"} on delivery.
          </p>
        )}
        {bill.note && <p className="text-sm text-muted">Note: {bill.note}</p>}
        <p className="text-xs text-subtle">Paid and due are worked out from the hotel&apos;s ledger, oldest bills first.</p>
      </div>
    </Sheet>
  );
}
