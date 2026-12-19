"use client";

import { useState } from "react";
import toast from "react-hot-toast";

import { loadDeliveries, markOrderTotalsStale } from "@/context/DeliveryContext";
import { deletePayment } from "@/service/paymentApi";
import { getErrorMessage } from "@/utils/errorMessage";
import { formatPaymentMethod } from "@/utils/paymentLabels";
import { formatCurrency, formatTime } from "@/utils/format";
import ConfirmDialog from "../ui/ConfirmDialog";

// Asks before deleting a payment entry saved by mistake, then refreshes
// every list that shows money (orders, dues, accounts, cash in hand).
export default function DeletePaymentDialog({ transaction, onClose, onDeleted }) {
  const [deleting, setDeleting] = useState(false);

  const confirm = async () => {
    try {
      setDeleting(true);
      const result = await deletePayment(transaction._id);

      markOrderTotalsStale();
      loadDeliveries();
      toast.success(
        result?.orderPaidReducedBy > 0
          ? `Payment deleted. ${formatCurrency(result.orderPaidReducedBy)} is due again on the order.`
          : "Extra payment entry deleted. The order didn't change.",
      );
      onDeleted?.(transaction);
      onClose();
    } catch (error) {
      toast.error(getErrorMessage(error, "Couldn't delete the payment. Try again."));
    } finally {
      setDeleting(false);
    }
  };

  const details = transaction
    ? [
        transaction.customer?.name,
        transaction.delivery?.invoiceNumber,
        formatPaymentMethod(transaction.method),
        formatTime(transaction.createdAt),
      ]
        .filter(Boolean)
        .join(" · ")
    : "";

  return (
    <ConfirmDialog
      open={Boolean(transaction)}
      onClose={() => !deleting && onClose()}
      onConfirm={confirm}
      loading={deleting}
      loadingText="Deleting"
      title={`Delete ${formatCurrency(transaction?.amount)} payment?`}
      description={`${details}. Use this only for a payment saved by mistake, like the same money saved twice. If the order counted this money, it becomes due again.`}
      confirmLabel="Delete payment"
    />
  );
}
