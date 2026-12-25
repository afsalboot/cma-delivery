"use client";

import { useMemo, useState } from "react";

import { useRemembered } from "@/utils/pageMemory";
import { useParams } from "next/navigation";
import toast from "react-hot-toast";
import { MapPinIcon, PackageIcon, PhoneIcon, PlusIcon, RepeatIcon } from "@/app/components/ui/icons";
import { SiWhatsapp } from "react-icons/si";

import { getDeliveries } from "@/service/deliveryApi";
import { useQuery } from "@/utils/queryCache";
import { usePayment } from "@/context/PaymentContext";
import { getErrorMessage } from "@/utils/errorMessage";
import { formatCurrency } from "@/utils/format";
import { getDueAmount, isOrderOpen } from "@/utils/orderStatus";
import { remindedToday, sendDueReminder, useReminded } from "@/utils/dueReminder";

import OrderCard from "../../../components/dashboard/OrderCard";
import PaymentModal from "../../../components/payments/PaymentModal";
import PageLoader from "../../../components/ui/Loader";
import {
  Avatar,
  Button,
  Card,
  EmptyState,
  Page,
  PageHeader,
  Segmented,
} from "../../../components/ui/kit";

const ORDERS_PER_PAGE = 15;

export default function CustomerDeliveriesPage() {
  const params = useParams();
  const customerId = params?.id;
  // Only this customer's orders (refreshed after payments: "customer:" keys).
  const { data, loading } = useQuery(
    customerId ? `customer:orders:${customerId}` : null,
    async () => (await getDeliveries({ customerId })).data || [],
    { staleTime: 4000, refetchInterval: 15000 },
  );
  const deliveries = useMemo(() => data || [], [data]);
  const { submitPayment, loading: paymentLoading } = usePayment();
  const [view, setView] = useRemembered(`customer:${customerId}:view`, "all");
  const [visible, setVisible] = useRemembered(`customer:${customerId}:visible`, ORDERS_PER_PAGE);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const reminded = useReminded();

  const customerOrders = useMemo(
    () =>
      deliveries
        .filter((order) => order.customer?._id === customerId)
        .sort(
          (a, b) => new Date(b.deliveryDate || b.createdAt) - new Date(a.deliveryDate || a.createdAt),
        ),
    [customerId, deliveries],
  );

  const summary = useMemo(
    () =>
      customerOrders.reduce(
        (acc, order) => {
          acc.total += Number(order.totalAmount || 0);
          acc.paid += Number(order.paidAmount || 0);
          acc.due += isOrderOpen(order) ? getDueAmount(order) : 0;
          acc.open += isOrderOpen(order) ? 1 : 0;
          return acc;
        },
        { total: 0, paid: 0, due: 0, open: 0 },
      ),
    [customerOrders],
  );

  const shownOrders = view === "due" ? customerOrders.filter(isOrderOpen) : customerOrders;
  const customer = customerOrders[0]?.customer;
  const phone = String(customer?.phone || "").replace(/\D/g, "");

  const oldestOpen = customerOrders.filter(isOrderOpen).at(-1);

  const remind = () => {
    try {
      sendDueReminder({
        id: customerId,
        name: customer?.name,
        phone: customer?.phone,
        due: summary.due,
        orders: summary.open,
        oldest: oldestOpen?.deliveryDate || oldestOpen?.createdAt,
      });
    } catch (error) {
      toast.error(getErrorMessage(error, "Couldn't open WhatsApp. Is it installed?"));
    }
  };

  const handlePayment = async (payment) => {
    try {
      await submitPayment(payment);
      toast.success("Payment saved");
      setSelectedOrder(null);
    } catch (error) {
      console.error(error);
      toast.error(getErrorMessage(error, "Couldn't save the payment. Try again."));
    }
  };

  if (loading) {
    return <PageLoader variant="detail" label="Loading customer" />;
  }

  return (
    <Page>
      <PageHeader title="Customer orders" back />

      {customerOrders.length === 0 ? (
        <Card>
          <EmptyState icon={PackageIcon} title="No orders for this customer" />
        </Card>
      ) : (
        <>
          <Card className="p-4">
            <div className="flex items-center gap-3">
              <Avatar name={customer?.name} className="size-13 text-base" />
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-xl font-bold text-ink">{customer?.name || "Unknown customer"}</h2>
                {(customer?.place || customerOrders[0]?.place) && (
                  <p className="flex items-center gap-1 truncate text-sm text-muted">
                    <MapPinIcon size={13} className="shrink-0" />
                    {customer?.place || customerOrders[0]?.place}
                  </p>
                )}
              </div>
              {phone && (
                <Button href={`tel:${customer.phone}`} variant="soft" icon={PhoneIcon} size="sm">
                  Call
                </Button>
              )}
            </div>

            <div className="mt-4 grid grid-cols-3 divide-x divide-line rounded-xl bg-surface-2 py-3 text-center">
              <div>
                <p className="text-xs font-medium text-subtle">Orders</p>
                <p className="tabular mt-0.5 font-bold text-ink">{customerOrders.length}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-subtle">Paid</p>
                <p className="tabular mt-0.5 font-bold text-success">{formatCurrency(summary.paid)}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-subtle">Due</p>
                <p className={`tabular mt-0.5 font-bold ${summary.due > 0 ? "text-danger" : "text-ink"}`}>
                  {formatCurrency(summary.due)}
                </p>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <Button href={`/deliveries/new?customer=${customerId}&repeat=1`} variant="secondary" icon={RepeatIcon} size="sm">
                Same again
              </Button>
              {summary.due > 0 && phone ? (
                <Button variant="soft" icon={SiWhatsapp} size="sm" onClick={remind}>
                  {remindedToday(reminded, customerId) ? "Remind again" : "Remind on WhatsApp"}
                </Button>
              ) : (
                <Button href={`/deliveries/new?customer=${customerId}`} variant="secondary" icon={PlusIcon} size="sm">
                  New order
                </Button>
              )}
            </div>
          </Card>

          {summary.open > 0 && (
            <Segmented
              value={view}
              onChange={(value) => {
                setView(value);
                setVisible(ORDERS_PER_PAGE);
              }}
              options={[
                { value: "all", label: `All (${customerOrders.length})` },
                { value: "due", label: `Due only (${summary.open})` },
              ]}
            />
          )}

          <div className="space-y-3">
            {shownOrders.slice(0, visible).map((order) => (
              <OrderCard
                key={order._id}
                order={order}
                showCustomer={false}
                showPayButton={isOrderOpen(order)}
                onPayment={setSelectedOrder}
              />
            ))}
          </div>

          {visible < shownOrders.length && (
            <Button variant="secondary" block onClick={() => setVisible((count) => count + ORDERS_PER_PAGE)}>
              Show more ({shownOrders.length - visible} left)
            </Button>
          )}
        </>
      )}

      <PaymentModal
        key={selectedOrder?._id || "none"}
        open={Boolean(selectedOrder)}
        order={selectedOrder}
        onClose={() => setSelectedOrder(null)}
        onSubmit={handlePayment}
        loading={paymentLoading}
      />
    </Page>
  );
}
