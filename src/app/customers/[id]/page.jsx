"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import toast from "react-hot-toast";
import { Edit2Icon, FileTextIcon, MapPinIcon, PackageIcon, PhoneIcon } from "@/app/components/ui/icons";

import { getAccounts } from "@/service/accountApi";
import { getCustomer } from "@/service/customerApi";
import { getErrorMessage } from "@/utils/errorMessage";
import { useQuery } from "@/utils/queryCache";
import { formatCurrency, formatDateHeading, getDateKey, plural } from "@/utils/format";
import TransactionRow from "../../components/accounts/TransactionRow";
import DeletePaymentDialog from "../../components/accounts/DeletePaymentDialog";
import ChangePlaceSheet from "../../components/places/ChangePlaceSheet";
import PageLoader from "../../components/ui/Loader";
import {
  Avatar,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Page,
  PageHeader,
} from "../../components/ui/kit";

export default function CustomerDetailPage() {
  const params = useParams();
  const customerId = params?.id;
  const [deleting, setDeleting] = useState(null);
  const [changingPlace, setChangingPlace] = useState(false);
  // Cached: a second visit shows at once and refreshes in the background.
  // Saving an order or a payment marks "customer:" stale (markOrderTotalsStale).
  const { data, error, loading } = useQuery(
    customerId ? `customer:${customerId}:history` : null,
    async () => {
      const [customerData, accountsData] = await Promise.all([
        getCustomer(customerId),
        getAccounts({ customerId, limit: 0 }),
      ]);
      return { customer: customerData, transactions: accountsData.data?.transactions || [] };
    },
    { staleTime: 15000 },
  );
  const customer = data?.customer || null;
  const transactions = useMemo(() => data?.transactions || [], [data]);

  useEffect(() => {
    if (error && !data) {
      toast.error(getErrorMessage(error, "Couldn't load this customer. Pull down to try again."));
    }
  }, [error, data]);

  const groupedTransactions = useMemo(
    () =>
      transactions.reduce((groups, transaction) => {
        const key = getDateKey(transaction.createdAt);
        const current = groups.at(-1);

        if (!current || current.key !== key) {
          groups.push({ key, label: formatDateHeading(transaction.createdAt), transactions: [transaction] });
        } else {
          current.transactions.push(transaction);
        }

        return groups;
      }, []),
    [transactions],
  );

  const totalPaid = useMemo(
    () =>
      transactions
        .filter((transaction) => ["PAYMENT", "PAYMENT_RECEIVED"].includes(transaction.type))
        .reduce((sum, transaction) => sum + Number(transaction.amount || 0), 0),
    [transactions],
  );

  if (loading && !customer) {
    return <PageLoader variant="detail" label="Loading customer" />;
  }

  const due = Number(customer?.totalDue || 0);
  const balance = Number(customer?.customerCreditBalance || 0);

  return (
    <Page>
      <PageHeader title="Customer" back />

      <Card className="p-4">
        <div className="flex items-center gap-3">
          <Avatar name={customer?.name} className="size-13 text-base" tone={due > 0 ? "danger" : "brand"} />
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-xl font-bold text-ink">{customer?.name || "Customer"}</h2>
            <button
              type="button"
              onClick={() => customer && setChangingPlace(true)}
              className="flex max-w-full items-center gap-1 truncate text-sm text-muted hover:text-ink"
              title="Change place"
            >
              <MapPinIcon size={13} className="shrink-0" />
              <span className="truncate">{customer?.place || "Add place"}</span>
              <Edit2Icon size={12} className="shrink-0 text-subtle" />
            </button>
            {customer?.gpayNames?.length > 0 && (
              <p className="truncate text-xs text-subtle" title="Names their GPay money comes under">
                GPay: {customer.gpayNames.join(", ")}
              </p>
            )}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-3 divide-x divide-line rounded-xl bg-surface-2 py-3 text-center">
          <div>
            <p className="text-xs font-medium text-subtle">Orders</p>
            <p className="tabular mt-0.5 font-bold text-ink">{customer?.totalOrders || 0}</p>
          </div>
          <div>
            <p className="text-xs font-medium text-subtle">Owes you</p>
            <p className={`tabular mt-0.5 font-bold ${due > 0 ? "text-danger" : "text-ink"}`}>{formatCurrency(due)}</p>
          </div>
          <div>
            <p className="text-xs font-medium text-subtle">{balance > 0 ? "Their advance" : "Total paid"}</p>
            <p className={`tabular mt-0.5 font-bold ${balance > 0 ? "text-accent" : "text-success"}`}>
              {formatCurrency(balance > 0 ? balance : totalPaid)}
            </p>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button href={`/deliveries/customer/${customerId}`} variant="secondary" icon={PackageIcon}>
            Orders
          </Button>
          {customer?.phone ? (
            <Button href={`tel:${customer.phone}`} variant="soft" icon={PhoneIcon}>
              Call
            </Button>
          ) : (
            <Button variant="secondary" icon={PhoneIcon} disabled>
              No phone
            </Button>
          )}
        </div>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader title="Payment history" subtitle={plural(transactions.length, "entry", "entries")} icon={FileTextIcon} />
        {transactions.length === 0 ? (
          <EmptyState title="No payments yet" text="Payments, pay later orders and advance for this customer will show here." />
        ) : (
          groupedTransactions.map((group) => (
            <div key={group.key}>
              <p className="border-y border-line bg-surface-2 px-4 py-1.5 text-sm font-semibold text-muted first:border-t-0">
                {group.label}
              </p>
              <div className="divide-y divide-line">
                {group.transactions.map((transaction) => (
                  <TransactionRow key={transaction._id} transaction={transaction} onDelete={setDeleting} />
                ))}
              </div>
            </div>
          ))
        )}
      </Card>

      <DeletePaymentDialog transaction={deleting} onClose={() => setDeleting(null)} />
      <ChangePlaceSheet customer={changingPlace ? customer : null} onClose={() => setChangingPlace(false)} />
    </Page>
  );
}
