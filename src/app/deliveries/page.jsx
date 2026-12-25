"use client";

import { useEffect, useMemo, useState } from "react";

import { useRemembered } from "@/utils/pageMemory";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { CheckSquareIcon, PackageIcon, PlusIcon, SearchIcon, SlidersIcon, XIcon } from "@/app/components/ui/icons";

import { forgetHidden, hideFromLists, markOrderTotalsStale, useDeliveries } from "@/context/DeliveryContext";
import { deleteWithUndo } from "@/utils/undoDelete";
import { usePayment } from "@/context/PaymentContext";
import { formatPaymentMethod } from "@/utils/paymentLabels";
import { getErrorMessage } from "@/utils/errorMessage";
import { formatCurrency, formatDateHeading, getDateKey, plural } from "@/utils/format";
import { getOrderStatus, isOrderOpen } from "@/utils/orderStatus";
import { deleteCustomer } from "@/service/customerApi";
import { sendBillOnWhatsapp } from "@/utils/shareBill";

import CustomerCard from "../components/deliveries/CustomerCard";
import BillPdfSheet from "../components/deliveries/BillPdfSheet";
import PaymentModal from "../components/payments/PaymentModal";
import PayAllSheet from "../components/payments/PayAllSheet";
import MassPaySheet from "../components/payments/MassPaySheet";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import ChangePlaceSheet from "../components/places/ChangePlaceSheet";
import PageLoader from "../components/ui/Loader";
import {
  Button,
  Card,
  Checkbox,
  ChipGroup,
  EmptyState,
  Field,
  Input,
  Page,
  PageHeader,
  Select,
  Sheet,
  cn,
  inputClass,
} from "../components/ui/kit";

const GROUPS_PER_PAGE = 15;

const emptyFilters = {
  search: "",
  place: "",
  status: "",
  method: "",
  fromDate: "",
  toDate: "",
};

const getDeliveryDate = (order) => order.deliveryDate || order.createdAt;

const statusChips = [
  { value: "", label: "All" },
  { value: "pending", label: "Not paid" },
  { value: "partial", label: "Part paid" },
  { value: "credit", label: "Pay later" },
  { value: "gpay-later", label: "GPay later" },
  { value: "paid", label: "Paid" },
];

export default function DeliveriesPage() {
  const router = useRouter();
  const { deliveries, loading, loadError, removeDelivery, loadDeliveries } = useDeliveries();
  const { submitPayment, settleCustomerCredit, payAll, giveBackAll, massPay, loading: paymentLoading } = usePayment();

  const [selectedOrder, setSelectedOrder] = useState(null);
  const [pdfOrder, setPdfOrder] = useState(null);
  const [placeCustomer, setPlaceCustomer] = useState(null);
  const [payAllTarget, setPayAllTarget] = useState(null); // { customer, orders }
  // Mass payment selection (order ids).
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [massPayOpen, setMassPayOpen] = useState(false);
  const selecting = selectMode || selectedIds.size > 0;

  const toggleOrders = (orders, checked) =>
    setSelectedIds((current) => {
      const next = new Set(current);

      orders.forEach((order) => (checked ? next.add(order._id) : next.delete(order._id)));
      return next;
    });

  const clearSelection = () => {
    setSelectMode(false);
    setSelectedIds(new Set());
  };

  // Phone back button / Escape leaves selection mode (BackButtonHandler sends Escape).
  useEffect(() => {
    if (!selecting) return undefined;

    const onKey = (event) => {
      if (event.key === "Escape" && !massPayOpen) {
        setSelectMode(false);
        setSelectedIds(new Set());
      }
    };

    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [selecting, massPayOpen]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState({ type: null, loading: false, typedName: "" });
  // Remembered while the app is open, so going back to the list keeps them.
  const [filters, setFilters] = useRemembered("orders:filters", emptyFilters);
  const [visibleGroups, setVisibleGroups] = useRemembered("orders:visible", GROUPS_PER_PAGE);

  const updateFilter = (name, value) => {
    setVisibleGroups(GROUPS_PER_PAGE);
    setFilters((current) => ({ ...current, [name]: value }));
  };

  const resetFilters = () => {
    setVisibleGroups(GROUPS_PER_PAGE);
    setFilters(emptyFilters);
  };

  const closeConfirmDialog = () => {
    if (confirmDialog.loading) {
      return;
    }

    setConfirmDialog({ type: null, loading: false, typedName: "" });
  };

  const handleDelete = (id) =>
    setConfirmDialog({ type: "delivery", deliveryId: id, loading: false, typedName: "" });

  const handleCustomerDelete = (customer, orders = []) => {
    if (!customer?._id) {
      return;
    }

    setConfirmDialog({ type: "customer", customer, orders, loading: false, typedName: "" });
  };

  const handleSettleCustomerCredit = (customer, order) => {
    const orderCredit = Number(order?.customerCredit || 0);

    if (!customer?._id || !order?._id || orderCredit <= 0) {
      return;
    }

    setConfirmDialog({ type: "settle", customer, order, amount: orderCredit, loading: false, typedName: "" });
  };

  const runConfirmed = async (action, successMessage, failMessage) => {
    try {
      setConfirmDialog((current) => ({ ...current, loading: true }));
      await action();
      toast.success(successMessage);
      setConfirmDialog({ type: null, loading: false, typedName: "" });
    } catch (error) {
      console.error(error);
      toast.error(getErrorMessage(error, failMessage));
      setConfirmDialog((current) => ({ ...current, loading: false }));
    }
  };

  // Deletes disappear at once with a few seconds to undo (utils/undoDelete).
  const confirmDeliveryDelete = () => {
    const id = confirmDialog.deliveryId;
    const order = deliveries.find((item) => item._id === id);
    setConfirmDialog({ type: null, loading: false, typedName: "" });

    deleteWithUndo({
      label: order?.invoiceNumber ? `Order ${order.invoiceNumber} deleted` : "Order deleted",
      hide: () => hideFromLists({ orderIds: [id] }),
      commit: async () => {
        await removeDelivery(id);
        forgetHidden({ orderIds: [id] });
      },
    });
  };

  const confirmCustomerDelete = () => {
    const customer = confirmDialog.customer;
    setConfirmDialog({ type: null, loading: false, typedName: "" });

    deleteWithUndo({
      label: `${customer.name || "Customer"} deleted`,
      hide: () => hideFromLists({ customerId: customer._id }),
      commit: async () => {
        await deleteCustomer(customer._id);
        forgetHidden({ customerId: customer._id });
        markOrderTotalsStale();
        loadDeliveries();
      },
    });
  };

  const confirmSettleCustomerCredit = () =>
    runConfirmed(
      () =>
        settleCustomerCredit({
          customerId: confirmDialog.customer._id,
          deliveryId: confirmDialog.order._id,
          amount: confirmDialog.amount,
        }),
      "Marked as given back",
      "Couldn't mark the change as given. Try again.",
    );

  const handleWhatsapp = async (order) => {
    try {
      await sendBillOnWhatsapp(order);
    } catch (error) {
      console.error(error);
      toast.error(getErrorMessage(error, "Couldn't open WhatsApp. Is it installed?"));
    }
  };


  const handlePayAll = async (payload) => {
    try {
      const response = await payAll(payload);
      const change = Number(response?.data?.changeGiven || 0);

      toast.success(change > 0 ? `Payment saved. Give ${formatCurrency(change)} change` : "Payment saved");
      setPayAllTarget(null);
    } catch (error) {
      console.error(error);
      toast.error(getErrorMessage(error, "Couldn't save the payment. Try again."));
    }
  };

  const handleGiveBackAll = (customer, orders) => {
    const amount = orders.reduce((sum, order) => sum + Number(order.customerCredit || 0), 0);

    setConfirmDialog({ type: "giveBackAll", customer, orders, amount, loading: false, typedName: "" });
  };

  const confirmGiveBackAll = () =>
    runConfirmed(
      () => giveBackAll({ customerId: confirmDialog.customer._id, orders: confirmDialog.orders }),
      "Marked as given back",
      "Couldn't mark the change as given. Try again.",
    );

  const handleMassPay = async (payload) => {
    try {
      const response = await massPay(payload);
      const { paidOrders = 0, paidAmount = 0 } = response?.data || {};

      toast.success(`Received ${formatCurrency(paidAmount)} for ${paidOrders} order${paidOrders === 1 ? "" : "s"}`);
      setMassPayOpen(false);
      clearSelection();
    } catch (error) {
      console.error(error);
      toast.error(getErrorMessage(error, "Couldn't save the payment. Try again."));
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

  const filterOptions = useMemo(() => {
    const places = new Set();
    const methods = new Set();

    deliveries.forEach((order) => {
      if (order.place) places.add(order.place);
      if (order.paymentMethod) methods.add(order.paymentMethod);
    });

    return {
      places: [...places].sort((a, b) => a.localeCompare(b)),
      methods: [...methods].sort((a, b) => a.localeCompare(b)),
    };
  }, [deliveries]);

  // Everything except the status chip, so chip counts reflect the other filters.
  const baseFiltered = useMemo(() => {
    const search = filters.search.trim().toLowerCase();
    const fromTime = filters.fromDate ? new Date(`${filters.fromDate}T00:00:00`).getTime() : null;
    const toTime = filters.toDate ? new Date(`${filters.toDate}T23:59:59`).getTime() : null;

    return deliveries.filter((order) => {
      const orderTime = new Date(getDeliveryDate(order)).getTime();
      const searchableText = [
        order.invoiceNumber,
        order.place,
        order.customer?.name,
        order.customer?.phone,
        ...(order.items || []).map((item) => item.name),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      if (search && !searchableText.includes(search)) return false;
      if (filters.place && order.place !== filters.place) return false;
      if (filters.method && order.paymentMethod !== filters.method) return false;
      if (fromTime && orderTime < fromTime) return false;
      if (toTime && orderTime > toTime) return false;

      return true;
    });
  }, [deliveries, filters.search, filters.place, filters.method, filters.fromDate, filters.toDate]);

  const statusCounts = useMemo(() => {
    const counts = { "": baseFiltered.length };

    baseFiltered.forEach((order) => {
      const key = getOrderStatus(order).key;
      counts[key] = (counts[key] || 0) + 1;
    });

    return counts;
  }, [baseFiltered]);

  const filteredDeliveries = useMemo(
    () =>
      filters.status
        ? baseFiltered.filter((order) => getOrderStatus(order).key === filters.status)
        : baseFiltered,
    [baseFiltered, filters.status],
  );

  const dateCustomerGroups = useMemo(() => {
    const groups = [];
    const groupMap = new Map();

    [...filteredDeliveries]
      .sort((first, second) => new Date(getDeliveryDate(second)) - new Date(getDeliveryDate(first)))
      .forEach((order, index) => {
        const dateKey = getDateKey(getDeliveryDate(order));
        const customerId = order?.customer?._id || `unknown-${index}`;
        const groupKey = `${dateKey}:${customerId}`;

        if (!groupMap.has(groupKey)) {
          const group = {
            key: groupKey,
            dateKey,
            dateLabel: formatDateHeading(getDeliveryDate(order)),
            customer: order?.customer || { _id: customerId, name: "Unknown customer" },
            orders: [],
          };

          groupMap.set(groupKey, group);
          groups.push(group);
        }

        groupMap.get(groupKey).orders.push(order);
      });

    return groups;
  }, [filteredDeliveries]);

  // Each customer's open orders and change-to-give, from ALL orders (not the
  // filtered list), so the newest card can show what is still pending.
  const customerLedger = useMemo(() => {
    const ledger = new Map();

    deliveries.forEach((order) => {
      const customerId = order?.customer?._id;

      if (!customerId) return;

      const open = isOrderOpen(order);
      const change = Number(order.customerCredit || 0) > 0;

      if (!open && !change) return;

      if (!ledger.has(customerId)) ledger.set(customerId, { open: [], change: [] });
      if (open) ledger.get(customerId).open.push(order);
      if (change) ledger.get(customerId).change.push(order);
    });

    return ledger;
  }, [deliveries]);

  // Earlier dues go on the customer's newest visible card only.
  const earlierByGroup = useMemo(() => {
    const result = new Map();
    const seen = new Set();
    const none = { open: [], change: [] };

    dateCustomerGroups.forEach((group) => {
      const customerId = group.customer?._id;
      const entry = customerLedger.get(customerId);

      if (!entry || seen.has(customerId)) return;

      seen.add(customerId);

      const isEarlier = (order) => getDateKey(getDeliveryDate(order)) < group.dateKey;
      const earlier = { open: entry.open.filter(isEarlier), change: entry.change.filter(isEarlier) };

      result.set(group.key, earlier.open.length || earlier.change.length ? earlier : none);
    });

    return result;
  }, [dateCustomerGroups, customerLedger]);

  const visibleDateGroups = useMemo(
    () =>
      dateCustomerGroups.slice(0, visibleGroups).reduce((groups, group) => {
        const current = groups.at(-1);

        if (!current || current.key !== group.dateKey) {
          groups.push({ key: group.dateKey, label: group.dateLabel, groups: [group], total: 0 });
        } else {
          current.groups.push(group);
        }

        groups.at(-1).total += group.orders.reduce(
          (sum, order) => sum + Number(order.totalAmount || 0),
          0,
        );

        return groups;
      }, []),
    [dateCustomerGroups, visibleGroups],
  );

  // Selection is derived from live data, so orders that got paid drop out.
  const selectableOrders = useMemo(() => filteredDeliveries.filter(isOrderOpen), [filteredDeliveries]);
  const selectedOrders = useMemo(
    () => deliveries.filter((order) => selectedIds.has(order._id) && isOrderOpen(order)),
    [deliveries, selectedIds],
  );
  const selectedTotal = selectedOrders.reduce(
    (sum, order) => sum + Math.max(0, Number(order.totalAmount || 0) - Number(order.paidAmount || 0)),
    0,
  );
  const selectedVisibleCount = selectableOrders.filter((order) => selectedIds.has(order._id)).length;
  const allChecked =
    selectableOrders.length > 0 && selectedVisibleCount === selectableOrders.length
      ? true
      : selectedVisibleCount > 0
        ? "mixed"
        : false;

  const extraFilterCount = [filters.place, filters.method, filters.fromDate, filters.toDate].filter(Boolean).length;
  const hasActiveFilters = Object.values(filters).some(Boolean);
  const dialogCustomerName = confirmDialog.customer?.name || "Unknown customer";
  const customerNameMatches = confirmDialog.typedName.trim() === dialogCustomerName;

  if (loading) {
    return <PageLoader variant="list" label="Loading orders" />;
  }

  return (
    <>
      <Page>
        <PageHeader
          title="Orders"
          subtitle={`${plural(deliveries.length, "order")} in total`}
          actions={<Button href="/deliveries/new" icon={PlusIcon} size="md">New</Button>}
        />

        <div className="flex gap-2">
          <label className="relative min-w-0 flex-1">
            <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-subtle" size={18} />
            <input
              type="search"
              value={filters.search}
              onChange={(event) => updateFilter("search", event.target.value)}
              placeholder="Search name, phone, bill no. or place"
              className={cn(inputClass, "pl-10")}
            />
          </label>
          <button
            type="button"
            onClick={() => setFiltersOpen(true)}
            aria-label="More filters"
            className={cn(
              "relative grid size-12 shrink-0 place-items-center rounded-xl border transition",
              extraFilterCount > 0
                ? "border-brand bg-brand-soft text-brand-text"
                : "border-line bg-surface text-muted hover:bg-surface-2",
            )}
          >
            <SlidersIcon size={19} />
            {extraFilterCount > 0 && (
              <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-brand text-[11px] font-bold text-on-brand">
                {extraFilterCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => (selecting ? clearSelection() : setSelectMode(true))}
            aria-label={selecting ? "Stop selecting" : "Select orders to receive payment"}
            aria-pressed={selecting}
            className={cn(
              "grid size-12 shrink-0 place-items-center rounded-xl border transition",
              selecting
                ? "border-brand bg-brand-soft text-brand-text"
                : "border-line bg-surface text-muted hover:bg-surface-2",
            )}
          >
            <CheckSquareIcon size={19} />
          </button>
        </div>

        <ChipGroup
          value={filters.status}
          onChange={(value) => updateFilter("status", value)}
          options={statusChips.map((chip) => ({ ...chip, count: statusCounts[chip.value] || 0 }))}
        />

        {hasActiveFilters && (
          <div className="flex items-center justify-between gap-3 px-1 text-sm">
            <span className="text-muted">
              {filteredDeliveries.length} of {plural(deliveries.length, "order")}
            </span>
            <button type="button" onClick={resetFilters} className="inline-flex items-center gap-1 font-semibold text-brand-text">
              <XIcon size={15} /> Clear filters
            </button>
          </div>
        )}

        {loadError && (
          <Card>
            <EmptyState
              icon={PackageIcon}
              title="Couldn't load orders"
              text="No internet. New orders and payments are still saved on the phone."
              action={<Button variant="secondary" onClick={() => loadDeliveries()}>Try again</Button>}
            />
          </Card>
        )}

        {loadError && dateCustomerGroups.length === 0 ? null : dateCustomerGroups.length === 0 ? (
          <Card>
            <EmptyState
              icon={PackageIcon}
              title={hasActiveFilters ? "No matching orders" : "No orders yet"}
              text={hasActiveFilters ? "Try a different search or clear the filters." : "Orders you create will show up here."}
              action={
                hasActiveFilters ? (
                  <Button variant="secondary" onClick={resetFilters}>Clear filters</Button>
                ) : (
                  <Button href="/deliveries/new" icon={PlusIcon}>New delivery</Button>
                )
              }
            />
          </Card>
        ) : (
          <>
            {visibleDateGroups.map((dateGroup) => (
              <section key={dateGroup.key} className="space-y-3">
                <div className="sticky top-[calc(env(safe-area-inset-top)+3.5rem)] z-10 -mx-4 flex items-baseline justify-between bg-app/95 px-5 py-2 backdrop-blur">
                  <h2 className="text-sm font-bold text-ink">{dateGroup.label}</h2>
                  <span className="tabular text-sm text-subtle">{formatCurrency(dateGroup.total)}</span>
                </div>

                {dateGroup.groups.map((group) => (
                  <CustomerCard
                    key={group.key}
                    memoryKey={`orders:card:${group.key}`}
                    customer={group.customer}
                    orders={group.orders}
                    dateKey={group.dateKey}
                    earlier={earlierByGroup.get(group.key)}
                    onViewCustomer={(customer) => router.push(`/deliveries/customer/${customer._id}`)}
                    onView={(order) => router.push(`/deliveries/${order._id}`)}
                    onDelete={(order) => handleDelete(order._id)}
                    onDeleteCustomer={handleCustomerDelete}
                    onChangePlace={setPlaceCustomer}
                    onPayment={setSelectedOrder}
                    onSettleCustomerCredit={handleSettleCustomerCredit}
                    onPayAll={(customer, orders) => setPayAllTarget({ customer, orders })}
                    onGiveBackAll={handleGiveBackAll}
                    onWhatsapp={handleWhatsapp}
                    onSharePdf={setPdfOrder}
                    selecting={selecting}
                    selectedIds={selectedIds}
                    onToggleOrders={toggleOrders}
                  />
                ))}
              </section>
            ))}

            {/* Room so the selection bar never covers the last card. */}
            {selecting && <div className="h-20" aria-hidden="true" />}

            {visibleGroups < dateCustomerGroups.length && (
              <Button
                variant="secondary"
                block
                onClick={() => setVisibleGroups((count) => count + GROUPS_PER_PAGE)}
              >
                Show more ({dateCustomerGroups.length - visibleGroups} left)
              </Button>
            )}
          </>
        )}
      </Page>

      {/* Mass payment bar, pinned above the bottom navigation. */}
      {selecting && (
        <div data-back-closes className="animate-sheet fixed inset-x-0 bottom-[var(--bottom-bar-offset)] z-30 px-4 pb-2">
          <div className="mx-auto flex max-w-3xl items-center gap-3 rounded-2xl border border-line bg-surface p-3 shadow-pop">
            <label className="flex shrink-0 items-center gap-2">
              <Checkbox
                checked={allChecked}
                onChange={(checked) => toggleOrders(selectableOrders, checked)}
                label="Select all unpaid orders"
                disabled={selectableOrders.length === 0}
              />
              <span className="text-sm font-semibold text-ink">All</span>
            </label>
            <div className="min-w-0 flex-1 leading-tight">
              <p className="tabular truncate text-lg font-bold text-ink">{formatCurrency(selectedTotal)}</p>
              <p className="truncate text-xs text-muted">
                {selectedOrders.length} selected
              </p>
            </div>
            <Button size="md" onClick={() => setMassPayOpen(true)} disabled={selectedOrders.length === 0}>
              Receive
            </Button>
            <button
              type="button"
              onClick={clearSelection}
              aria-label="Cancel selection"
              className="grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface-2"
            >
              <XIcon size={18} />
            </button>
          </div>
        </div>
      )}

      <MassPaySheet
        key={massPayOpen ? "open" : "closed"}
        open={massPayOpen}
        orders={selectedOrders}
        loading={paymentLoading}
        onClose={() => setMassPayOpen(false)}
        onSubmit={handleMassPay}
      />

      <Sheet
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="Filter orders"
        footer={
          <div className="grid grid-cols-2 gap-3">
            <Button
              variant="secondary"
              size="lg"
              onClick={() =>
                setFilters((current) => ({ ...emptyFilters, search: current.search, status: current.status }))
              }
            >
              Reset
            </Button>
            <Button size="lg" onClick={() => setFiltersOpen(false)}>
              Show {plural(filteredDeliveries.length, "order")}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Field label="Place">
            <Select value={filters.place} onChange={(event) => updateFilter("place", event.target.value)}>
              <option value="">All places</option>
              {filterOptions.places.map((place) => (
                <option key={place} value={place}>{place}</option>
              ))}
            </Select>
          </Field>
          <Field label="Payment method">
            <Select value={filters.method} onChange={(event) => updateFilter("method", event.target.value)}>
              <option value="">All methods</option>
              {filterOptions.methods.map((method) => (
                <option key={method} value={method}>{formatPaymentMethod(method)}</option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="From date">
              <Input type="date" clearable value={filters.fromDate} onChange={(event) => updateFilter("fromDate", event.target.value)} />
            </Field>
            <Field label="To date">
              <Input type="date" clearable value={filters.toDate} onChange={(event) => updateFilter("toDate", event.target.value)} />
            </Field>
          </div>
        </div>
      </Sheet>

      <BillPdfSheet key={pdfOrder?._id || "none"} order={pdfOrder} onClose={() => setPdfOrder(null)} />

      <PaymentModal
        key={selectedOrder?._id || "none"}
        open={Boolean(selectedOrder)}
        order={selectedOrder}
        onClose={() => setSelectedOrder(null)}
        onSubmit={handlePayment}
        loading={paymentLoading}
      />

      <PayAllSheet
        key={payAllTarget ? payAllTarget.orders.map((order) => order._id).join() : "none"}
        open={Boolean(payAllTarget)}
        customer={payAllTarget?.customer}
        orders={payAllTarget?.orders}
        loading={paymentLoading}
        onClose={() => setPayAllTarget(null)}
        onSubmit={handlePayAll}
      />

      <ChangePlaceSheet customer={placeCustomer} onClose={() => setPlaceCustomer(null)} />

      <ConfirmDialog
        open={confirmDialog.type === "giveBackAll"}
        title={`Give back ${formatCurrency(confirmDialog.amount)}?`}
        description={`Confirm you returned ${formatCurrency(confirmDialog.amount)} in cash to ${confirmDialog.customer?.name || "the customer"}. This closes the balance on ${plural(confirmDialog.orders?.length || 0, "order")}.`}
        tone="success"
        confirmLabel="Yes, given back"
        loadingText={`Giving back ${formatCurrency(confirmDialog.amount)}`}
        busyAnimation="giveBack"
        loading={confirmDialog.loading}
        onClose={closeConfirmDialog}
        onConfirm={confirmGiveBackAll}
      />

      <ConfirmDialog
        open={confirmDialog.type === "delivery"}
        title="Delete this order?"
        description="The order and its payments will be deleted. You can undo it for a few seconds."
        confirmLabel="Delete order"
        loadingText="Deleting order"
        busyAnimation="delete"
        loading={confirmDialog.loading}
        onClose={closeConfirmDialog}
        onConfirm={confirmDeliveryDelete}
      />

      <ConfirmDialog
        open={confirmDialog.type === "customer"}
        title={`Delete ${dialogCustomerName}?`}
        description={`This deletes the customer, all ${confirmDialog.orders?.length || 0} of their orders shown here and all their payments. You can undo it for a few seconds.`}
        confirmLabel="Delete customer"
        loadingText="Deleting customer"
        busyAnimation="delete"
        loading={confirmDialog.loading}
        confirmDisabled={!customerNameMatches}
        onClose={closeConfirmDialog}
        onConfirm={confirmCustomerDelete}
      >
        <Field label={`Type "${dialogCustomerName}" to confirm`}>
          <Input
            value={confirmDialog.typedName}
            onChange={(event) => setConfirmDialog((current) => ({ ...current, typedName: event.target.value }))}
            placeholder={dialogCustomerName}
            autoComplete="off"
          />
        </Field>
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmDialog.type === "settle"}
        title={`Give back ${formatCurrency(confirmDialog.amount)}?`}
        description={`Confirm you returned ${formatCurrency(confirmDialog.amount)} in cash to ${confirmDialog.customer?.name || "the customer"}. This closes the extra amount on ${confirmDialog.order?.invoiceNumber || "this order"}.`}
        tone="success"
        confirmLabel="Yes, given back"
        loadingText={`Giving back ${formatCurrency(confirmDialog.amount)}`}
        busyAnimation="giveBack"
        loading={confirmDialog.loading}
        onClose={closeConfirmDialog}
        onConfirm={confirmSettleCustomerCredit}
      />
    </>
  );
}
