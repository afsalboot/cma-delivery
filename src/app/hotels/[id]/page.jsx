"use client";

import { useCallback, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import toast from "react-hot-toast";
import {
  FiAlertCircle,
  FiBookOpen,
  FiClock,
  FiCoffee,
  FiDollarSign,
  FiEdit3,
  FiFileText,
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
import { LATE_DAYS, entryLabel, formatDay, hotelBillAsOrder, monthRange, payModeLabel, statusMeta, todayKey } from "@/utils/hotels";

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

// Short day: "9 Dec".
const shortDay = (key) => (key ? formatDay(key).replace(/ \d{4}$/, "") : "—");

// Heading for a day in the history: Today / Yesterday / 9 Dec.
const dayHeading = (key) => {
  const today = todayKey();
  const [y, m, d] = today.split("-").map(Number);
  const yesterday = new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
  if (key === today) return "Today";
  if (key === yesterday) return "Yesterday";
  return formatDay(key);
};

// "2 unpaid bills + earlier due" / "Earlier due": the opening amount is not a bill.
const unpaidSummary = (rows) => {
  const bills = rows.filter((row) => row.kind === "supply").length;
  const other = rows.length > bills;
  if (!bills) return "Earlier due";
  return `${plural(bills, "unpaid bill")}${other ? " + earlier due" : ""}`;
};

// "Owes ₹6,802" / "Advance ₹500" / "Nothing due".
const balanceText = (amount) =>
  amount > 0 ? `Owes ${formatCurrency(amount)}` : amount < 0 ? `Advance ${formatCurrency(-amount)}` : "Nothing due";

const ENTRY_LOOK = {
  opening: { icon: FiBookOpen, tone: "bg-surface-3 text-muted" },
  supply: { icon: FiTruck, tone: "bg-brand-soft text-brand-text" },
  payment: { icon: FiDollarSign, tone: "bg-success-soft text-success" },
  food: { icon: FiCoffee, tone: "bg-warning-soft text-warning" },
  adjust: { icon: FiSliders, tone: "bg-info-soft text-info" },
};

// One thing that happened, as a card in the history.
function HistoryItem({ row, onClick }) {
  const look = ENTRY_LOOK[row.type] || ENTRY_LOOK.adjust;
  const Icon = look.icon;
  const Tag = onClick ? "button" : "div";
  const note = row.source === "bill" && row.type === "payment" ? `Paid with bill ${row.billNumber || ""}` : row.note;

  return (
    <Tag
      {...(onClick ? { type: "button", onClick } : {})}
      className={cn("flex w-full items-center gap-3 px-4 py-3 text-left", onClick && "transition hover:bg-surface-2")}
    >
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-full", look.tone)}>
        <Icon size={18} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block break-words font-semibold text-ink">{entryLabel(row)}</span>
        {note && <span className="block break-words text-sm text-subtle">{note}</span>}
      </span>
      <span className="shrink-0 text-right">
        <span className={cn("tabular block font-bold", row.debit ? "text-danger" : "text-success")}>
          {row.debit ? `+${formatCurrency(row.debit)}` : row.credit ? `−${formatCurrency(row.credit)}` : ""}
        </span>
        <span className="tabular block text-xs text-subtle">{balanceText(row.balance)}</span>
      </span>
    </Tag>
  );
}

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

  // Bills tab: real bills only (old balance and balance fixes live in History),
  // in the range, plus any bill still unpaid (dues never hide).
  const billRows = useMemo(() => {
    const rows = (data?.allocation.bills || []).filter((row) => row.billId);
    return rows
      .filter((row) => row.dueAmount > 0 || ((!range.from || (row.date || "") >= range.from) && (!range.to || (row.date || "") <= range.to)))
      .slice()
      .reverse();
  }, [data, range]);
  const billsDue = useMemo(
    () => (data?.allocation.bills || []).filter((row) => row.billId).reduce((sum, row) => sum + row.dueAmount, 0),
    [data],
  );
  // Still owed from the old balance / balance fixes, shown as a note under the total.
  const otherDue = Math.max(0, (data?.allocation.totalDue || 0) - billsDue);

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
      toast.success(confirm?.kind === "bill" ? "Bill deleted" : "Entry deleted");
      setConfirm(null);
      afterChange();
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't delete. Try again."));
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

  // History, newest first, grouped by day.
  const groups = [];
  passbook.rows
    .slice()
    .reverse()
    .forEach((row) => {
      const last = groups.at(-1);
      if (last && last.date === row.date) last.rows.push(row);
      else groups.push({ date: row.date, rows: [row] });
    });

  const oldestDays = unpaidBills.length > 0 ? Math.max(...unpaidBills.map((bill) => bill.daysOutstanding ?? 0)) : 0;
  const late = pending > 0 && oldestDays > LATE_DAYS;
  const openRow = (row) => {
    if (row.type === "supply" || (row.type === "payment" && row.source === "bill")) return () => setBillView(row.billId);
    if (row.source === "manual" && row.type !== "opening") return () => setEntryMenu(row);
    return undefined;
  };

  return (
    <Page>
      <PageHeader
        title={hotel.name}
        subtitle={[hotel.place, payModeLabel(hotel.paymentMode)].filter(Boolean).join(" · ")}
        back
        actions={
          <>
            {hotel.phone && <IconButton icon={FiPhone} label={`Call ${hotel.name}`} variant="secondary" href={`tel:${hotel.phone}`} />}
            <IconButton icon={FiEdit3} label="Edit hotel" variant="secondary" onClick={() => setEditHotel(true)} />
          </>
        }
      />

      <Card className="animate-rise overflow-hidden">
        <div className={cn("px-5 pb-5 pt-6 text-center", pending > 0 ? (late ? "bg-danger-soft" : "bg-warning-soft") : "bg-success-soft")}>
          <p className={cn("text-sm font-semibold", pending > 0 ? (late ? "text-danger" : "text-warning") : "text-success")}>
            {pending > 0 ? `${hotel.name} owes you` : pending < 0 ? `${hotel.name} paid in advance` : "All paid up"}
          </p>
          <p className={cn("tabular mt-1 text-5xl font-bold tracking-tight", pending > 0 ? "text-ink" : "text-success")}>
            {formatCurrency(Math.abs(pending))}
          </p>
          <p className="mt-2 text-sm text-muted">
            {unpaidBills.length > 0
              ? `${unpaidSummary(unpaidBills)} · waiting ${plural(oldestDays, "day")}${late ? " · late" : ""}`
              : "No unpaid bills"}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 p-4">
          <button
            type="button"
            onClick={() => setBillSheet({})}
            className="flex flex-col items-center gap-1.5 rounded-2xl bg-brand px-3 py-4 text-on-brand shadow-card transition hover:bg-brand-hover active:scale-[0.98]"
          >
            <FiTruck size={24} />
            <span className="text-base font-semibold">Chicken given</span>
          </button>
          <button
            type="button"
            onClick={() => setEntrySheet({ type: "payment" })}
            className="flex flex-col items-center gap-1.5 rounded-2xl border-2 border-success bg-success-soft px-3 py-4 text-success transition hover:brightness-95 active:scale-[0.98]"
          >
            <FiDollarSign size={24} />
            <span className="text-base font-semibold">Money received</span>
          </button>
        </div>
        <div className="flex items-center justify-center gap-2 border-t border-line px-4 py-2.5 text-sm">
          <button type="button" onClick={() => setEntrySheet({ type: "food" })} className="flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium text-warning transition hover:bg-warning-soft">
            <FiCoffee size={15} /> Food taken
          </button>
          <span className="text-line-strong">·</span>
          <button type="button" onClick={() => setEntrySheet({ type: "adjust" })} className="flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium text-muted transition hover:bg-surface-2">
            <FiSliders size={15} /> Correct due
          </button>
        </div>
      </Card>

      <Segmented
        value={activeTab}
        onChange={setTab}
        options={[
          { value: "ledger", label: "History", icon: FiClock },
          { value: "bills", label: "Bills", icon: FiFileText },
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
        <div className="space-y-4">
          {groups.length === 0 ? (
            <Card>
              <EmptyState icon={FiClock} title="Nothing in this period" text="Chicken given, money received and food taken show up here." />
            </Card>
          ) : (
            groups.map((group) => (
              <section key={group.date} className="space-y-2">
                <p className="px-1 text-xs font-semibold uppercase tracking-wide text-subtle">{dayHeading(group.date)}</p>
                <Card className="divide-y divide-line overflow-hidden">
                  {group.rows.map((row) => (
                    <HistoryItem key={row.id} row={row} onClick={openRow(row)} />
                  ))}
                </Card>
              </section>
            ))
          )}
          <p className="text-center text-xs text-subtle">
            {range.from ? `They owed on ${shortDay(range.from)}: ` : "They owed at the start: "}
            <span className="font-semibold text-muted">{passbook.opening.balance ? balanceText(passbook.opening.balance) : formatCurrency(0)}</span>
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {billRows.length === 0 ? (
            <Card>
              <EmptyState icon={FiFileText} title="No bills in this period" text="Tap “Chicken given” to add one." />
            </Card>
          ) : (
            billRows.map((row) => {
              const meta = statusMeta[row.status];
              const label = `Bill ${row.billNumber}`;
              const paidShare = row.billAmount > 0 ? Math.min(100, Math.round(((row.billAmount - row.dueAmount) / row.billAmount) * 100)) : 100;

              return (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => setBillView(row.billId)}
                  className="block w-full rounded-2xl border border-line bg-surface p-4 text-left shadow-card transition enabled:hover:bg-surface-2 enabled:active:scale-[0.99]"
                >
                  <span className="flex items-start justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-ink">{label}</span>
                      <span className="block text-sm text-muted">
                        {formatDay(row.date)}
                        {row.dueAmount > 0 && row.daysOutstanding !== null ? ` · ${plural(row.daysOutstanding, "day")} ago` : ""}
                      </span>
                    </span>
                    <Badge tone={meta.tone}>{meta.label}</Badge>
                  </span>
                  <span className="mt-3 block h-2 overflow-hidden rounded-full bg-surface-3">
                    <span className="block h-full rounded-full bg-success" style={{ width: `${paidShare}%` }} />
                  </span>
                  <span className="mt-2 flex items-center justify-between text-sm">
                    <span className="text-muted">
                      Bill <span className="tabular font-semibold text-ink">{formatCurrency(row.billAmount)}</span>
                    </span>
                    {row.dueAmount > 0 ? (
                      <span className="tabular font-bold text-danger">{formatCurrency(row.dueAmount)} to pay</span>
                    ) : (
                      <span className="font-semibold text-success">Fully paid</span>
                    )}
                  </span>
                </button>
              );
            })
          )}
          <Card className="flex items-center justify-between px-4 py-3">
            <span className="font-semibold text-ink">Bills still to pay</span>
            <span className={cn("tabular text-lg font-bold", billsDue > 0 ? "text-danger" : "text-success")}>
              {formatCurrency(billsDue)}
            </span>
          </Card>
          {otherDue > 0 && (
            <p className="text-center text-sm text-subtle">
              Plus earlier due <span className="tabular font-semibold text-danger">{formatCurrency(otherDue)}</span> (see History).
              Total they owe: {formatCurrency(data.allocation.totalDue)}.
            </p>
          )}
          {data.allocation.advance > 0 && (
            <p className="text-center text-sm text-subtle">
              Advance paid by them: <span className="font-semibold text-success">{formatCurrency(data.allocation.advance)}</span>
            </p>
          )}
        </div>
      )}

      <Button size="lg" block variant="secondary" icon={FiShare2} onClick={() => setStatementOpen(true)}>
        Share statement
      </Button>
      <button type="button" onClick={() => setConfirm({ kind: "hotel", target: hotel })} className="w-full py-1 text-center text-sm font-semibold text-danger">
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
            ? "All bills and payments of this hotel will be deleted. This can't be undone."
            : confirm?.kind === "bill"
              ? "The bill and any payment saved with it are deleted. Other payments stay and pay off other bills instead."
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
