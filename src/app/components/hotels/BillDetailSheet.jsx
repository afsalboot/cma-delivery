"use client";

import { RupeeIcon, Edit3Icon, Share2Icon, Trash2Icon } from "@/app/components/ui/icons";

import { formatCurrency, plural } from "@/utils/format";
import { formatDay, statusMeta } from "@/utils/hotels";

import { Badge, Button, Sheet, cn } from "../ui/kit";

/**
 * One supply bill with its computed paid / due.
 * @param {{ open, bill, hotel, status, billPayment, onClose, onEdit, onDelete, onSharePdf, onMoneyReceived }} props
 */
export default function BillDetailSheet({ open, bill, hotel, status, billPayment, onClose, onEdit, onDelete, onSharePdf, onMoneyReceived }) {
  if (!bill) {
    return <Sheet open={false} onClose={onClose} />;
  }

  const meta = statusMeta[status?.status] || statusMeta.due;
  const amount = Number(bill.amount || 0);
  const paid = Number(status?.paidAmount || 0);
  const due = Number(status?.dueAmount ?? amount);
  const paidShare = amount > 0 ? Math.min(100, Math.round((paid / amount) * 100)) : 100;
  const days = status?.daysOutstanding;

  // Only the payment taken with the bill is linked to it; anything else came
  // from later payments, which always pay off the oldest bill first.
  const paidWithBill = billPayment ? Math.min(paid, Number(billPayment.amount || 0)) : 0;
  const paidLater = Math.max(0, Math.round((paid - paidWithBill) * 100) / 100);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      kicker={[hotel?.name, formatDay(bill.date)].filter(Boolean).join(" · ")}
      title={`Bill ${bill.billNumber}`}
      footer={
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" size="lg" icon={Share2Icon} onClick={onSharePdf} className="px-2! text-sm! sm:text-base!">
              Share PDF
            </Button>
            {due > 0 ? (
              <Button variant="success" size="lg" icon={RupeeIcon} onClick={onMoneyReceived} className="px-2! text-sm! sm:text-base!">
                Money received
              </Button>
            ) : (
              <Button variant="secondary" size="lg" icon={Edit3Icon} onClick={onEdit} className="px-2! text-sm! sm:text-base!">
                Edit bill
              </Button>
            )}
          </div>
          <div className="flex items-center justify-between border-t border-line pt-2">
            {due > 0 ? (
              <Button variant="ghost" icon={Edit3Icon} onClick={onEdit}>
                Edit bill
              </Button>
            ) : (
              <span />
            )}
            <Button variant="ghost-danger" icon={Trash2Icon} onClick={onDelete}>
              Delete bill
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="rounded-2xl border border-line bg-surface-2 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-muted">{due > 0 ? "Still due" : "Fully paid"}</p>
              <p className={cn("tabular mt-0.5 text-4xl font-bold tracking-tight", due > 0 ? "text-danger" : "text-success")}>
                {formatCurrency(due > 0 ? due : amount)}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <Badge tone={meta.tone}>{meta.label}</Badge>
              {due > 0 && days !== null && days !== undefined && (
                <p className="mt-1.5 text-xs text-subtle">{days === 0 ? "Billed today" : `Unpaid for ${plural(days, "day")}`}</p>
              )}
            </div>
          </div>

          <span className="mt-4 block h-2 overflow-hidden rounded-full bg-surface-3" aria-hidden="true">
            <span className="block h-full rounded-full bg-success" style={{ width: `${paidShare}%` }} />
          </span>

          <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
            <div>
              <p className="text-xs text-subtle">Bill</p>
              <p className="tabular font-semibold text-ink">{formatCurrency(amount)}</p>
            </div>
            <div>
              <p className="text-xs text-subtle">Paid</p>
              <p className="tabular font-semibold text-success">{formatCurrency(paid)}</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-subtle">Due</p>
              <p className={cn("tabular font-semibold", due > 0 ? "text-danger" : "text-ink")}>{formatCurrency(due)}</p>
            </div>
          </div>
        </div>

        {bill.items?.length > 0 && (
          <ul className="divide-y divide-line rounded-xl border border-line px-4">
            {bill.items.map((item, index) => (
              <li key={index} className="flex items-center justify-between gap-3 py-2.5 text-[15px]">
                <span className="min-w-0 text-ink">
                  {item.name || "Chicken"}
                  {Number(item.kg) > 0 && (
                    <span className="ml-1.5 text-muted">
                      {item.kg} kg × {formatCurrency(item.pricePerKg)}
                    </span>
                  )}
                </span>
                <span className="tabular shrink-0 font-semibold text-ink">{formatCurrency(item.amount)}</span>
              </li>
            ))}
          </ul>
        )}

        <section>
          <h3 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-subtle">Payments on this bill</h3>
          {paid > 0 ? (
            <ul className="divide-y divide-line rounded-xl border border-line px-4">
              {paidWithBill > 0 && (
                <li className="flex items-center justify-between gap-3 py-2.5 text-[15px]">
                  <span className="min-w-0">
                    <span className="block text-ink">Paid with the bill</span>
                    <span className="block text-xs text-subtle">
                      {billPayment.mode === "upi" ? "UPI" : "Cash"} · {formatDay(billPayment.date || bill.date)}
                    </span>
                  </span>
                  <span className="tabular shrink-0 font-semibold text-success">{formatCurrency(paidWithBill)}</span>
                </li>
              )}
              {paidLater > 0 && (
                <li className="flex items-center justify-between gap-3 py-2.5 text-[15px]">
                  <span className="min-w-0">
                    <span className="block text-ink">From later payments</span>
                    <span className="block text-xs text-subtle">Money received pays the oldest bill first</span>
                  </span>
                  <span className="tabular shrink-0 font-semibold text-success">{formatCurrency(paidLater)}</span>
                </li>
              )}
            </ul>
          ) : (
            <p className="rounded-xl border border-dashed border-line px-4 py-3 text-center text-sm text-subtle">No payments yet</p>
          )}
        </section>

        {bill.note && <p className="text-sm text-muted">Note: {bill.note}</p>}
      </div>
    </Sheet>
  );
}
