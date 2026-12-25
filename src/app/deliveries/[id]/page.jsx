"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import toast from "react-hot-toast";
import {
  ChevronRightIcon,
  CornerUpLeftIcon,
  CreditCardIcon,
  Edit3Icon,
  FileTextIcon,
  MapPinIcon,
  PackageIcon,
  PhoneIcon,
  ShoppingBagIcon,
  UserIcon,
} from "@/app/components/ui/icons";
import { SiWhatsapp } from "react-icons/si";

import { useDelivery } from "@/context/DeliveryContext";
import { usePayment } from "@/context/PaymentContext";
import { getErrorMessage } from "@/utils/errorMessage";
import { formatPaymentMethod } from "@/utils/paymentLabels";
import { formatCurrency, formatDateTime } from "@/utils/format";
import { getDueAmount, getItemName, getOrderStatus } from "@/utils/orderStatus";
import { sendBillOnWhatsapp } from "@/utils/shareBill";

import BillPdfSheet from "../../components/deliveries/BillPdfSheet";
import PaymentModal from "../../components/payments/PaymentModal";
import ConfirmDialog from "../../components/ui/ConfirmDialog";
import PageLoader from "../../components/ui/Loader";
import {
  Avatar,
  Button,
  Card,
  CardHeader,
  EmptyState,
  IconButton,
  Page,
  PageHeader,
  Row,
} from "../../components/ui/kit";
import StatusBadge from "../../components/ui/StatusBadge";

export default function DeliveryDetailPage() {
  const { id } = useParams();
  const { delivery, loading } = useDelivery(id);
  const { submitPayment, settleCustomerCredit, loading: paymentLoading } = usePayment();

  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [settleDialogOpen, setSettleDialogOpen] = useState(false);
  const [settleLoading, setSettleLoading] = useState(false);
  const [pdfOpen, setPdfOpen] = useState(false);

  if (loading) {
    return <PageLoader variant="detail" label="Loading order" />;
  }

  if (!delivery) {
    return (
      <Page>
        <PageHeader title="Order" back />
        <Card>
          <EmptyState
            icon={PackageIcon}
            title="Order not found"
            text="This order was deleted, or the link is wrong."
            action={<Button href="/deliveries" variant="secondary">Go to orders</Button>}
          />
        </Card>
      </Page>
    );
  }

  const status = getOrderStatus(delivery);
  const totalAmount = Number(delivery.totalAmount || 0);
  const paidAmount = Number(delivery.paidAmount || 0);
  const dueAmount = delivery.paymentStatus === "PAID" ? 0 : getDueAmount(delivery);
  const customerCredit = Number(delivery.customerCredit || 0);
  const changeGiven = Number(delivery.changeGiven || 0);
  const oldDueAmount = Number(delivery.oldDueAmount || 0);
  const canCollectPayment = delivery.paymentStatus !== "PAID";
  const canGiveChange = customerCredit > 0;
  const paidPercent = totalAmount > 0 ? Math.min(100, Math.round((paidAmount / totalAmount) * 100)) : 0;
  const phone = String(delivery.customer?.phone || "").replace(/\D/g, "");

  const handleWhatsapp = async () => {
    try {
      await sendBillOnWhatsapp(delivery);
    } catch (error) {
      console.error(error);
      toast.error(getErrorMessage(error, "Couldn't open WhatsApp. Is it installed?"));
    }
  };


  const confirmSettleCustomerCredit = async () => {
    try {
      setSettleLoading(true);
      await settleCustomerCredit({
        customerId: delivery.customer._id,
        deliveryId: delivery._id,
        amount: customerCredit,
      });
      toast.success("Marked as given back");
      setSettleDialogOpen(false);
    } catch (error) {
      console.error(error);
      toast.error(getErrorMessage(error, "Couldn't mark the change as given. Try again."));
    } finally {
      setSettleLoading(false);
    }
  };

  const handlePayment = async (payment) => {
    try {
      await submitPayment(payment);
      toast.success("Payment saved");
      setPaymentModalOpen(false);
    } catch (error) {
      console.error(error);
      toast.error(getErrorMessage(error, "Couldn't save the payment. Try again."));
    }
  };

  return (
    <Page>
      <PageHeader
        title={delivery.invoiceNumber}
        subtitle={formatDateTime(delivery.deliveryDate || delivery.createdAt)}
        back
        actions={
          <IconButton icon={Edit3Icon} label="Edit order" href={`/deliveries/edit/${delivery._id}`} />
        }
      />

      {/* Money first */}
      <Card className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-muted">
              {canCollectPayment ? "Amount due" : "Bill amount"}
            </p>
            <p className="tabular mt-1 text-3xl font-bold text-ink">
              {formatCurrency(canCollectPayment ? dueAmount : totalAmount)}
            </p>
          </div>
          <StatusBadge status={status} className="mt-1 px-3 py-1 text-sm" />
        </div>

        <div className="mt-4 h-2 overflow-hidden rounded-full bg-surface-3">
          <div className="h-full rounded-full bg-success" style={{ width: `${paidPercent}%` }} />
        </div>
        <p className="mt-2 text-sm text-muted">
          Paid <span className="tabular font-semibold text-success">{formatCurrency(paidAmount)}</span> of{" "}
          <span className="tabular font-semibold text-ink">{formatCurrency(totalAmount)}</span>
        </p>

        {oldDueAmount > 0 && (
          <div className="mt-3 flex items-start gap-2.5 rounded-xl bg-info-soft px-3 py-2.5 text-sm text-info">
            <UserIcon className="mt-0.5 shrink-0" size={16} />
            <span className="flex-1">
              Also collected old pending{delivery.oldDueFor ? ` for ${delivery.oldDueFor}` : ""}
              {delivery.oldDueAt ? ` · ${formatDateTime(delivery.oldDueAt)}` : ""}
            </span>
            <span className="tabular font-bold">{formatCurrency(oldDueAmount)}</span>
          </div>
        )}
        {customerCredit > 0 && (
          <div className="mt-3 flex items-center gap-2.5 rounded-xl bg-accent-soft px-3 py-2.5 text-sm text-accent">
            <CornerUpLeftIcon className="shrink-0" size={16} />
            <span className="flex-1">Change still to give back</span>
            <span className="tabular font-bold">{formatCurrency(customerCredit)}</span>
          </div>
        )}

        <div className="mt-4 grid gap-2">
          {canCollectPayment && (
            <Button size="lg" block icon={CreditCardIcon} onClick={() => setPaymentModalOpen(true)}>
              Collect {formatCurrency(dueAmount || totalAmount)}
            </Button>
          )}
          {canGiveChange && (
            <Button size="lg" block variant="accent-soft" icon={CornerUpLeftIcon} onClick={() => setSettleDialogOpen(true)}>
              Give back {formatCurrency(customerCredit)}
            </Button>
          )}
          <Button
            variant="secondary"
            block
            icon={SiWhatsapp}
            onClick={handleWhatsapp}
            disabled={!phone}
          >
            {phone ? "Send bill on WhatsApp" : "No phone number for WhatsApp"}
          </Button>
          <Button variant="secondary" block icon={FileTextIcon} onClick={() => setPdfOpen(true)}>
            Share bill as PDF
          </Button>
        </div>
      </Card>

      {/* Customer */}
      <Card className="overflow-hidden">
        <Link
          href={delivery.customer?._id ? `/deliveries/customer/${delivery.customer._id}` : "#"}
          className="flex items-center gap-3 p-4 transition hover:bg-surface-2"
        >
          <Avatar name={delivery.customer?.name} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-ink">{delivery.customer?.name || "Unknown customer"}</p>
            {delivery.place && (
              <p className="flex items-center gap-1 truncate text-sm text-muted">
                <MapPinIcon size={13} className="shrink-0" /> {delivery.place}
              </p>
            )}
          </div>
          <ChevronRightIcon className="shrink-0 text-subtle" />
        </Link>
        {phone && (
          <a
            href={`tel:${delivery.customer.phone}`}
            className="flex items-center gap-3 border-t border-line px-4 py-3 text-[15px] font-medium text-brand-text transition hover:bg-surface-2"
          >
            <PhoneIcon size={17} /> Call {delivery.customer.phone}
          </a>
        )}
      </Card>

      {/* Items */}
      <Card>
        <CardHeader title="What was delivered" icon={ShoppingBagIcon} />
        {delivery.items?.length > 0 ? (
          <ul className="divide-y divide-line">
            {delivery.items.map((item, index) => (
              <li key={`${item.name}-${index}`} className="flex items-start justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="font-semibold text-ink">{getItemName(item)}</p>
                  <p className="text-sm text-muted">
                    {[
                      Number(item.kg) > 0 && `${item.kg} kg`,
                      Number(item.pricePerKg) > 0 && `${formatCurrency(item.pricePerKg)}/kg`,
                      Number(item.quantity) > 0 && `${item.quantity} pc`,
                      Number(item.cuttingCharge) > 0 && `cutting ${formatCurrency(item.cuttingCharge)}`,
                      Number(item.deliveryCharge) > 0 && `delivery ${formatCurrency(item.deliveryCharge)}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <p className="tabular shrink-0 font-semibold text-ink">{formatCurrency(item.amount)}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-4 py-4 text-[15px] text-muted">
            Only the total amount was entered for this order.
          </p>
        )}
      </Card>

      {/* Payment details */}
      <Card>
        <CardHeader title="Payment details" icon={CreditCardIcon} />
        <div className="divide-y divide-line px-4 py-1 text-[15px]">
          <Row label="Paid by" value={formatPaymentMethod(delivery.paymentMethod)} />
          <Row label="Bill amount" value={formatCurrency(totalAmount)} />
          <Row label="Paid" value={formatCurrency(paidAmount)} tone="success" />
          <Row label="Still due" value={formatCurrency(dueAmount)} tone={dueAmount > 0 ? "warning" : undefined} />
          {customerCredit > 0 && <Row label="Change to give back" value={formatCurrency(customerCredit)} tone="accent" />}
          {changeGiven > 0 && <Row label="Change given" value={formatCurrency(changeGiven)} />}
          {oldDueAmount > 0 && (
            <Row
              label={`Old pending${delivery.oldDueFor ? ` for ${delivery.oldDueFor}` : ""}`}
              value={formatCurrency(oldDueAmount)}
              tone="info"
            />
          )}
        </div>
      </Card>

      <BillPdfSheet key={pdfOpen ? "open" : "closed"} order={pdfOpen ? delivery : null} onClose={() => setPdfOpen(false)} />

      <PaymentModal
        key={`${delivery._id}-${paymentModalOpen}`}
        open={paymentModalOpen}
        order={delivery}
        onClose={() => setPaymentModalOpen(false)}
        onSubmit={handlePayment}
        loading={paymentLoading}
      />

      <ConfirmDialog
        open={settleDialogOpen}
        title={`Give back ${formatCurrency(customerCredit)}?`}
        description={`Confirm you returned ${formatCurrency(customerCredit)} in cash to ${delivery.customer?.name || "the customer"}. This closes the extra amount on this order.`}
        tone="success"
        confirmLabel="Yes, given back"
        loadingText={`Giving back ${formatCurrency(customerCredit)}`}
        busyAnimation="giveBack"
        loading={settleLoading}
        onClose={() => setSettleDialogOpen(false)}
        onConfirm={confirmSettleCustomerCredit}
      />
    </Page>
  );
}
