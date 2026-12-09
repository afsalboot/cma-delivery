"use client";

import { useCallback, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import toast from "react-hot-toast";
import {
  FiAlertCircle,
  FiBookOpen,
  FiCoffee,
  FiDollarSign,
  FiEdit3,
  FiFileText,
  FiList,
  FiPhone,
  FiShare2,
  FiSliders,
  FiTrash2,
  FiTruck,
} from "react-icons/fi";

import { deleteHotel, deleteHotelBill, deleteHotelEntry } from "@/service/hotelApi";
import { getErrorMessage } from "@/utils/errorMessage";
import { invalidateHotels, useHotelDetail } from "@/utils/hotelQueries";
import { formatCurrency, plural } from "@/utils/format";
import { entryLabel, formatDay, hotelBillAsOrder, monthRange, payModeLabel, statusMeta, todayKey } from "@/utils/hotels";

import BillPdfSheet from "../../components/deliveries/BillPdfSheet";
import BillDetailSheet from "../../components/hotels/BillDetailSheet";
import EntrySheet from "../../components/hotels/EntrySheet";
import HotelBillSheet from "../../components/hotels/HotelBillSheet";
import HotelFormSheet from "../../components/hotels/HotelFormSheet";
import StatementSheet from "../../components/hotels/StatementSheet";
import ConfirmDialog from "../../components/ui/ConfirmDialog";
import PageLoader from "../../components/ui/Loader";
import {
  ActionSheet,
  Badge,
  Button,
  Card,
  ChipGroup,
  EmptyState,
  Field,
  IconButton,
  Input,
  Page,
  PageHeader,
  Segmented,
  cn,
} from "../../components/ui/kit";

const RANGES = [
  { value: "this", label: "This month" },
  { value: "last", label: "Last month" },
  { value: "all", label: "All" },
  { value: "custom", label: "Custom" },
];

const rangeFor = (key, custom) => {
  if (key === "this") return monthRange(0);
  if (key === "last") return monthRange(-1);
  if (key === "custom") return custom;
  return { from: "", to: "" };
};

const QuickAction = ({ icon: Icon, label, hint, onClick, tone }) => (
  <button
    type="button"
    onClick={onClick}
    className="flex items-center gap-2.5 rounded-2xl border border-line bg-surface px-3 py-3 text-left shadow-card transition hover:bg-surface-2 active:scale-[0.98]"
  >
    <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", tone)}>
      <Icon size={18} />
    </span>
    <span className="min-w-0">
      <span className="block text-[15px] font-semibold leading-tight text-ink">{label}</span>
      <span className="block text-xs text-subtle">{hint}</span>
    </span>
  </button>
);

// Short day for table rows: "9 Dec".
const shortDay = (key) => (key ? formatDay(key).replace(/ \d{4}$/, "") : "—");

// "₹6,802 owed" / "₹500 advance" / "₹0".
const balanceText = (amount) =>
  amount > 0 ? formatCurrency(amount) : amount < 0 ? `${formatCurrency(-amount)} adv.` : formatCurrency(0);

// Entries table: Date | Details | Amount | Balance. Fits a phone screen.
const TABLE_GRID = "grid grid-cols-[3.25rem_minmax(0,1fr)_4.75rem_5.25rem] items-start gap-x-2";

function EntryRow({ date, title, note, link = false, debit = 0, credit = 0, balance, onClick }) {
  const Tag = onClick ? "button" : "div";

  return (
    <Tag
      {...(onClick ? { type: "button", onClick } : {})}
      className={cn(TABLE_GRID, "w-full border-b border-line px-3 py-2.5 text-left text-sm last:border-0", onClick && "transition hover:bg-surface-2")}
    >
      <span className="text-muted">{shortDay(date)}</span>
      <span className="min-w-0">
        <span className={cn("block break-words font-medium", link ? "text-brand-text" : "text-ink")}>{title}</span>
        {note && <span className="block break-words text-xs text-subtle">{note}</span>}
      </span>
      <span className={cn("tabular text-right font-semibold", debit ? "text-danger" : "text-success")}>
        {debit ? `+${formatCurrency(debit)}` : credit ? `−${formatCurrency(credit)}` : ""}
      </span>
      <span className="tabular text-right font-semibold text-ink">{balanceText(balance)}</span>
    </Tag>
  );
}

// Bills table: Bill | Amount | Still due.
const BILL_GRID = "grid grid-cols-[minmax(0,1fr)_5rem_5.5rem] items-center gap-x-2";

export default function HotelDetailPage() {
  const { id } = useParams();
  const router = useRouter();

  const [tab, setTab] = useState(null);
  const [rangeKey, setRangeKey] = useState("this");
  const [custom, setCustom] = useState(() => ({ from: monthRange(0).from, to: todayKey() }));
  const range = useMemo(() => rangeFor(rangeKey, custom), [rangeKey, custom]);

  const [entrySheet, setEntrySheet] = useState(null); // { type, entry? }
  const [billSheet, setBillSheet] = useState(null); // { bill?, billPayment? }
  const [billView, setBillView] = useState(null); // bill id
  const [entryMenu, setEntryMenu] = useState(null); // entry
  const [confirm, setConfirm] = useState(null); // { kind, target }
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [editHotel, setEditHotel] = useState(false);
  const [pdfOrder, setPdfOrder] = useState(null);
  const [statementOpen, setStatementOpen] = useState(false);

  // Cached per hotel + period; refreshed after any change (invalidateHotels).
  const { data, error: loadError } = useHotelDetail(id, range);
  const error = loadError ? getErrorMessage(loadError, "Couldn't load this hotel") : "";
  const load = invalidateHotels;

  const hotel = data?.hotel;
  const pending = data?.balance ?? 0;
  const activeTab = tab || (hotel?.paymentMode === "daily" ? "bills" : "ledger");

  const statusByBill = useMemo(
    () => new Map((data?.allocation.bills || []).filter((row) => row.billId).map((row) => [row.billId, row])),
    [data],
  );
  const billPaymentOf = useCallback(
    (billId) => data?.entries.find((entry) => entry.billId === billId && entry.type === "payment" && entry.source === "bill") || null,
    [data],
  );
  const unpaidBills = useMemo(() => (data?.allocation.bills || []).filter((row) => row.dueAmount > 0), [data]);

  // Bills tab: bills in the range, plus anything still unpaid (dues never hide).
  const billRows = useMemo(() => {
    const rows = data?.allocation.bills || [];
    return rows
      .filter((row) => row.dueAmount > 0 || ((!range.from || (row.date || "") >= range.from) && (!range.to || (row.date || "") <= range.to)))
      .slice()
      .reverse();
  }, [data, range]);

  const viewedBill = billView ? data?.bills.find((bill) => bill._id === billView) : null;

  const afterChange = () => {
    setEntrySheet(null);
    setBillSheet(null);
    setBillView(null);
    load();
  };

  const runConfirm = async () => {
    setConfirmBusy(true);
    try {
      if (confirm.kind === "entry") await deleteHotelEntry(confirm.target._id);
      if (confirm.kind === "bill") await deleteHotelBill(confirm.target._id);
      if (confirm.kind === "hotel") {
        await deleteHotel(hotel._id);
        invalidateHotels();
        toast.success("Hotel deleted");
        router.replace("/hotels");
        return;
      }
      toast.success("Deleted");
      setConfirm(null);
      afterChange();
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't delete"));
    } finally {
      setConfirmBusy(false);
    }
  };

  if (error && !data) {
    return (
      <Page>
        <PageHeader title="Hotel" back />
        <Card>
          <EmptyState icon={FiAlertCircle} title="Couldn't load" text={error} />
        </Card>
      </Page>
    );
  }

  if (!data) {
    return <PageLoader variant="hotel" label="Loading hotel" />;
  }

  const { passbook } = data;

  // Totals for the chosen period, for the strip under the balance.
  const periodTotals = passbook.rows.reduce(
    (sum, row) => {
      if (row.type === "supply") sum.supplied += Number(row.debit || 0);
      else if (row.type === "payment") sum.received += Number(row.credit || 0);
      else if (row.type !== "opening") sum.other += Number(row.debit || 0) + Number(row.credit || 0);
      return sum;
    },
    { supplied: 0, received: 0, other: 0 },
  );
  const rangeName = { this: "this month", last: "last month", all: "all time", custom: "the chosen dates" }[rangeKey];
  const closingName = range.to && range.to < todayKey() ? `Balance on ${shortDay(range.to)}` : "Balance now";

  return (
    <Page>
      <PageHeader
        title={hotel.name}
        subtitle={[hotel.place, hotel.phone].filter(Boolean).join(" · ") || "Hotel account"}
        back
        actions={
          <>
            {hotel.phone && <IconButton icon={FiPhone} label={`Call ${hotel.name}`} variant="secondary" href={`tel:${hotel.phone}`} />}
            <IconButton icon={FiEdit3} label="Edit hotel" variant="secondary" onClick={() => setEditHotel(true)} />
          </>
        }
      />

      <Card className="animate-rise overflow-hidden">
        <div className={cn("p-4", pending > 0 ? "bg-danger-soft" : "bg-success-soft")}>
          <div className="flex items-center justify-between gap-2">
            <p className={cn("text-sm font-semibold", pending > 0 ? "text-danger" : "text-success")}>
              {pending > 0 ? `${hotel.name} owes you` : pending < 0 ? `${hotel.name} paid in advance` : "Nothing to collect"}
            </p>
            <Badge tone={hotel.paymentMode === "credit" ? "accent" : "info"}>{payModeLabel(hotel.paymentMode)}</Badge>
          </div>
          <p className={cn("tabular mt-1 text-4xl font-bold", pending > 0 ? "text-ink" : "text-success")}>{formatCurrency(Math.abs(pending))}</p>
          <p className="mt-1 text-sm text-muted">
            {unpaidBills.length > 0
              ? `${plural(unpaidBills.length, "unpaid bill")} · oldest ${plural(Math.max(...unpaidBills.map((bill) => bill.daysOutstanding ?? 0)), "day")}`
              : "All bills paid"}
          </p>
        </div>
        <div className="grid grid-cols-3 divide-x divide-line border-t border-line text-center">
          {[
            { label: "Chicken bills", value: periodTotals.supplied, tone: "text-ink" },
            { label: "Received", value: periodTotals.received, tone: "text-success" },
            { label: "Food & fixes", value: periodTotals.other, tone: "text-ink" },
          ].map((item) => (
            <div key={item.label} className="px-2 py-2.5">
              <p className={cn("tabular font-bold", item.tone)}>{formatCurrency(item.value)}</p>
              <p className="text-xs text-subtle">{item.label}</p>
            </div>
          ))}
        </div>
        <p className="border-t border-line px-4 py-1.5 text-center text-xs text-subtle">Totals for {rangeName}</p>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <QuickAction icon={FiTruck} label="Chicken given" hint="Add a bill" tone="bg-brand-soft text-brand-text" onClick={() => setBillSheet({})} />
        <QuickAction icon={FiDollarSign} label="Money received" hint="They paid you" tone="bg-success-soft text-success" onClick={() => setEntrySheet({ type: "payment" })} />
        <QuickAction icon={FiCoffee} label="Food taken" hint="Taken off their dues" tone="bg-warning-soft text-warning" onClick={() => setEntrySheet({ type: "food" })} />
        <QuickAction icon={FiSliders} label="Fix balance" hint="Correct a mistake" tone="bg-surface-2 text-muted" onClick={() => setEntrySheet({ type: "adjust" })} />
      </div>

      <Segmented
        value={activeTab}
        onChange={setTab}
        options={[
          { value: "ledger", label: "All entries", icon: FiBookOpen },
          { value: "bills", label: "Bills", icon: FiList },
        ]}
      />

      <ChipGroup value={rangeKey} onChange={setRangeKey} options={RANGES} />
      {rangeKey === "custom" && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="From">
            <Input type="date" value={custom.from} max={custom.to} onChange={(event) => setCustom((value) => ({ ...value, from: event.target.value }))} />
          </Field>
          <Field label="To">
            <Input type="date" value={custom.to} min={custom.from} onChange={(event) => setCustom((value) => ({ ...value, to: event.target.value }))} />
          </Field>
        </div>
      )}

      {activeTab === "ledger" ? (
        <Card className="overflow-hidden">
          <div className={cn(TABLE_GRID, "border-b border-line bg-surface-2 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-subtle")}>
            <span>Date</span>
            <span>Details</span>
            <span className="text-right">Amount</span>
            <span className="text-right">Balance</span>
          </div>
          <p className="border-b border-line px-3 py-1.5 text-xs text-subtle">
            <span className="font-semibold text-danger">+</span> adds to what they owe ·{" "}
            <span className="font-semibold text-success">−</span> paid or taken off
          </p>

          <EntryRow
            date={passbook.opening.date}
            title={range.from ? `Balance on ${shortDay(range.from)}` : "Starting balance"}
            note={range.from ? "Before this period" : ""}
            balance={passbook.opening.balance}
          />

          {passbook.rows.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted">Nothing added in this period.</p>
          ) : (
            passbook.rows.map((row) => {
              const isOpening = row.type === "opening";
              const isBill = row.type === "supply";
              const editable = row.source === "manual";
              const open = () => (isBill || (row.type === "payment" && row.source === "bill") ? setBillView(row.billId) : editable && setEntryMenu(row));

              return (
                <EntryRow
                  key={row.id}
                  onClick={isOpening ? undefined : open}
                  date={row.date}
                  title={entryLabel(row)}
                  link={isBill}
                  note={row.source === "bill" && row.type === "payment" ? `With bill ${row.billNumber || ""}` : row.note}
                  debit={row.debit}
                  credit={row.credit}
                  balance={row.balance}
                />
              );
            })
          )}

          <div className="flex items-center justify-between gap-3 border-t border-line bg-surface-2 px-4 py-3">
            <span className="font-semibold text-ink">{closingName}</span>
            <span className={cn("tabular text-right text-lg font-bold", passbook.closing < 0 ? "text-success" : passbook.closing > 0 ? "text-danger" : "text-ink")}>
              {passbook.closing > 0 ? `Owes ${formatCurrency(passbook.closing)}` : passbook.closing < 0 ? `Advance ${formatCurrency(-passbook.closing)}` : "Nothing due"}
            </span>
          </div>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className={cn(BILL_GRID, "border-b border-line bg-surface-2 px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-subtle")}>
            <span>Bill</span>
            <span className="text-right">Amount</span>
            <span className="text-right">Still due</span>
          </div>
          {billRows.length === 0 ? (
            <EmptyState icon={FiFileText} title="No bills in this period" text="Tap “Chicken given” above to add one." />
          ) : (
            billRows.map((row) => {
              const meta = statusMeta[row.status];
              const label = row.kind === "opening" ? "Old balance" : row.kind === "adjust" ? "Balance fix" : row.billNumber;

              return (
                <button
                  key={row.id}
                  type="button"
                  disabled={!row.billId}
                  onClick={() => row.billId && setBillView(row.billId)}
                  className={cn(BILL_GRID, "w-full border-b border-line px-4 py-3 text-left text-sm transition last:border-0 enabled:hover:bg-surface-2")}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-ink">{label}</span>
                    <span className="block text-xs text-muted">
                      {formatDay(row.date)}
                      {row.dueAmount > 0 && row.daysOutstanding !== null ? ` · ${plural(row.daysOutstanding, "day")} ago` : ""}
                    </span>
                  </span>
                  <span className="tabular text-right text-ink">{formatCurrency(row.billAmount)}</span>
                  <span className="text-right">
                    {row.dueAmount > 0 ? (
                      <span className="tabular block font-bold text-danger">{formatCurrency(row.dueAmount)}</span>
                    ) : null}
                    <Badge tone={meta.tone} className="mt-0.5">{meta.label}</Badge>
                  </span>
                </button>
              );
            })
          )}
          <div className="flex items-center justify-between border-t border-line bg-surface-2 px-4 py-3">
            <span className="font-semibold text-ink">Total still due</span>
            <span className="tabular text-lg font-bold text-danger">{formatCurrency(data.allocation.totalDue)}</span>
          </div>
          {data.allocation.advance > 0 && (
            <div className="flex items-center justify-between border-t border-line px-4 py-3">
              <span className="text-muted">Advance paid by them</span>
              <span className="tabular font-bold text-success">{formatCurrency(data.allocation.advance)}</span>
            </div>
          )}
        </Card>
      )}

      <Button size="lg" block variant="secondary" icon={FiShare2} onClick={() => setStatementOpen(true)}>
        Share statement
      </Button>
      <button type="button" onClick={() => setConfirm({ kind: "hotel", target: hotel })} className="w-full text-center text-sm font-semibold text-danger">
        Delete hotel
      </button>

      {/* Sheets ---------------------------------------------------------------- */}

      {entrySheet && (
        <EntrySheet
          open
          hotel={hotel}
          type={entrySheet.type}
          entry={entrySheet.entry}
          pending={pending}
          unpaidBills={unpaidBills}
          onClose={() => setEntrySheet(null)}
          onSaved={afterChange}
        />
      )}

      {billSheet && (
        <HotelBillSheet
          open
          hotel={hotel}
          bill={billSheet.bill}
          billPayment={billSheet.billPayment}
          pending={pending}
          onClose={() => setBillSheet(null)}
          onSaved={afterChange}
        />
      )}

      <BillDetailSheet
        open={Boolean(viewedBill)}
        bill={viewedBill}
        status={viewedBill ? statusByBill.get(viewedBill._id) : null}
        billPayment={viewedBill ? billPaymentOf(viewedBill._id) : null}
        onClose={() => setBillView(null)}
        onEdit={() => {
          setBillSheet({ bill: viewedBill, billPayment: billPaymentOf(viewedBill._id) });
          setBillView(null);
        }}
        onDelete={() => setConfirm({ kind: "bill", target: viewedBill })}
        onSharePdf={() => {
          setPdfOrder(
            hotelBillAsOrder({ bill: viewedBill, hotel, status: statusByBill.get(viewedBill._id), billPayment: billPaymentOf(viewedBill._id) }),
          );
          setBillView(null);
        }}
      />

      <ActionSheet
        open={Boolean(entryMenu)}
        onClose={() => setEntryMenu(null)}
        title={entryMenu ? entryLabel(entryMenu) : ""}
        subtitle={entryMenu ? `${formatDay(entryMenu.date)} · ${formatCurrency(entryMenu.amount)}` : ""}
        items={[
          {
            label: "Edit",
            icon: FiEdit3,
            onClick: () => {
              setEntrySheet({ type: entryMenu.type, entry: entryMenu });
              setEntryMenu(null);
            },
          },
          {
            label: "Delete",
            icon: FiTrash2,
            tone: "danger",
            onClick: () => {
              setConfirm({ kind: "entry", target: entryMenu });
              setEntryMenu(null);
            },
          },
        ]}
      />

      <ConfirmDialog
        open={Boolean(confirm)}
        title={
          confirm?.kind === "hotel"
            ? `Delete ${hotel.name}?`
            : confirm?.kind === "bill"
              ? `Delete ${confirm.target.billNumber}?`
              : "Delete this entry?"
        }
        description={
          confirm?.kind === "hotel"
            ? "All bills, payments and ledger entries of this hotel will be deleted. This can't be undone."
            : confirm?.kind === "bill"
              ? "The bill and any payment typed on it are removed. Payments added on this page stay and are re-applied to other bills."
              : confirm
                ? `${entryLabel(confirm.target)} of ${formatCurrency(confirm.target.amount)} on ${formatDay(confirm.target.date)} will be removed.`
                : ""
        }
        confirmLabel="Delete"
        loading={confirmBusy}
        loadingText="Deleting"
        busyAnimation="delete"
        onClose={() => setConfirm(null)}
        onConfirm={runConfirm}
      />

      <HotelFormSheet
        key={editHotel ? "edit-open" : "edit-closed"}
        open={editHotel}
        hotel={hotel}
        onClose={() => setEditHotel(false)}
        onSaved={() => {
          setEditHotel(false);
          load();
        }}
      />

      <BillPdfSheet key={pdfOrder?._id || "none"} order={pdfOrder} onClose={() => setPdfOrder(null)} />

      <StatementSheet
        key={statementOpen ? "statement-open" : "statement-closed"}
        open={statementOpen}
        hotel={hotel}
        passbook={passbook}
        range={range}
        onClose={() => setStatementOpen(false)}
      />
    </Page>
  );
}
