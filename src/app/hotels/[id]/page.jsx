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
  FiInfo,
  FiMessageCircle,
  FiMoreVertical,
  FiPhone,
  FiPlus,
  FiShare2,
  FiSliders,
  FiTrash2,
  FiTruck,
} from "react-icons/fi";

import { deleteHotel, deleteHotelBill, deleteHotelEntry } from "@/service/hotelApi";
import { sendDueReminder } from "@/utils/dueReminder";
import { getErrorMessage } from "@/utils/errorMessage";
import { invalidateHotels, useHotelDetail } from "@/utils/hotelQueries";
import { formatCurrency, plural } from "@/utils/format";
import {
  LATE_DAYS,
  entryLabel,
  formatDay,
  hotelBillAsOrder,
  hotelReminder,
  monthRange,
  payModeLabel,
  relativeDay,
  statusMeta,
  todayKey,
} from "@/utils/hotels";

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
  Card,
  ChipGroup,
  EmptyState,
  Field,
  IconButton,
  Input,
  Page,
  PageHeader,
  Segmented,
  Select,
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

// Heading for a day in the history: Today / Yesterday / 9 Dec 2026.
const dayHeading = (key) => {
  const today = todayKey();
  const [y, m, d] = today.split("-").map(Number);
  const yesterday = new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
  if (key === today) return "Today";
  if (key === yesterday) return "Yesterday";
  return formatDay(key);
};

// "Balance ₹6,802" / "Advance ₹500".
const balanceText = (amount) => (amount < 0 ? `Advance ${formatCurrency(-amount)}` : `Balance ${formatCurrency(amount)}`);

const ENTRY_LOOK = {
  opening: { icon: FiBookOpen, tone: "bg-surface-3 text-muted" },
  supply: { icon: FiTruck, tone: "bg-brand-soft text-brand-text" },
  payment: { icon: FiDollarSign, tone: "bg-success-soft text-success" },
  food: { icon: FiCoffee, tone: "bg-warning-soft text-warning" },
  adjust: { icon: FiSliders, tone: "bg-info-soft text-info" },
};

const BILL_FILTERS = ["due", "partly", "paid"];

// One thing that happened, as a row in the history.
function HistoryItem({ row, onClick }) {
  const look = ENTRY_LOOK[row.type] || ENTRY_LOOK.adjust;
  const Icon = look.icon;
  const Tag = onClick ? "button" : "div";
  const note = row.source === "bill" && row.type === "payment" ? `Paid with bill ${row.billNumber || ""}` : row.note;

  return (
    <Tag
      {...(onClick ? { type: "button", onClick } : {})}
      className={cn("flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left", onClick && "transition hover:bg-surface-2")}
    >
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", look.tone)}>
        <Icon size={18} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block break-words font-semibold text-ink">{entryLabel(row)}</span>
        {note && <span className="block break-words text-sm text-muted">{note}</span>}
        <span className="tabular block text-xs text-subtle">{balanceText(row.balance)}</span>
      </span>
      <span className={cn("tabular shrink-0 font-bold", row.debit ? "text-danger" : "text-success")}>
        {row.debit ? `+${formatCurrency(row.debit)}` : row.credit ? `−${formatCurrency(row.credit)}` : ""}
      </span>
    </Tag>
  );
}

// Fixed bar at the bottom of the screen (this page hides the bottom nav).
function ActionBar({ compact = false, children }) {
  return (
    <>
      {/* Room so the last row is never hidden behind the bar. */}
      <div aria-hidden="true" className={compact ? "h-16" : "h-28"} />
      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+0.75rem)] z-30 px-3 lg:bottom-6 lg:pl-72 lg:pr-8">
        <div className="pointer-events-auto mx-auto max-w-md space-y-2 rounded-2xl border border-line bg-surface/95 p-2.5 shadow-lg backdrop-blur-xl lg:max-w-3xl">
          {children}
        </div>
      </div>
    </>
  );
}

const bigButton = "inline-flex h-12 min-w-0 items-center justify-center gap-1.5 rounded-xl px-2 text-sm sm:text-[15px] font-semibold shadow-card transition active:scale-[0.98]";
const cardAction =
  "flex h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-xl border border-line bg-surface text-xs font-semibold text-ink transition hover:bg-surface-2 active:scale-[0.98]";
const smallChip = "inline-flex h-11 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold transition";

export default function HotelDetailPage() {
  const { id } = useParams();
  const router = useRouter();

  const [tab, setTab] = useState(null);
  const [rangeKey, setRangeKey] = useState("this");
  const [custom, setCustom] = useState(() => ({ from: monthRange(0).from, to: todayKey() }));
  const range = useMemo(() => rangeFor(rangeKey, custom), [rangeKey, custom]);
  const [billFilter, setBillFilter] = useState(null);

  const [entrySheet, setEntrySheet] = useState(null); // { type, entry? }
  const [billSheet, setBillSheet] = useState(null); // { bill?, billPayment? }
  const [billView, setBillView] = useState(null); // bill id
  const [entryMenu, setEntryMenu] = useState(null); // entry
  const [hotelMenu, setHotelMenu] = useState(false);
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
  const billCounts = useMemo(
    () => Object.fromEntries(BILL_FILTERS.map((status) => [status, billRows.filter((row) => row.status === status).length])),
    [billRows],
  );
  // Until a chip is picked, open on the first status that has bills.
  const shownStatus = billFilter || BILL_FILTERS.find((status) => billCounts[status] > 0) || "due";
  const shownBills = billRows.filter((row) => row.status === shownStatus);

  const billsDue = useMemo(
    () => (data?.allocation.bills || []).filter((row) => row.billId).reduce((sum, row) => sum + row.dueAmount, 0),
    [data],
  );
  const unpaidBillCount = unpaidBills.filter((row) => row.kind === "supply").length;
  // Still owed from the old balance / balance fixes.
  const otherDue = Math.max(0, (data?.allocation.totalDue || 0) - billsDue);

  const viewedBill = billView ? data?.bills.find((bill) => bill._id === billView) : null;

  const afterChange = () => {
    setEntrySheet(null);
    setBillSheet(null);
    setBillView(null);
    load();
  };

  const remind = () => {
    try {
      sendDueReminder(hotelReminder(hotel, pending));
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't open WhatsApp"));
    }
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

  const totalDue = data.allocation.totalDue;
  const billShare = totalDue > 0 ? Math.round((billsDue / totalDue) * 100) : 0;
  const onBills = activeTab === "bills";
  const ownsText = pending > 0 ? `Owes you ${formatCurrency(pending)}` : pending < 0 ? `Advance ${formatCurrency(-pending)}` : "All paid up";

  return (
    <Page>
      <PageHeader
        title={hotel.name}
        subtitle={onBills ? ownsText : [hotel.place, payModeLabel(hotel.paymentMode)].filter(Boolean).join(" · ")}
        back
        actions={<IconButton icon={FiMoreVertical} label="More options" variant="ghost" onClick={() => setHotelMenu(true)} />}
      />

      {!onBills && (
        <Card className="animate-rise p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className={cn("text-sm font-medium", pending < 0 ? "text-success" : "text-muted")}>
                {pending > 0 ? "Owes you" : pending < 0 ? "Paid in advance" : "All paid up"}
              </p>
              <p className={cn("tabular mt-0.5 text-4xl font-bold tracking-tight", pending > 0 ? "text-danger" : "text-success")}>
                {formatCurrency(Math.abs(pending))}
              </p>
            </div>
            {pending > 0 && (
              <span className={cn("mt-1 shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold", late ? "bg-danger-soft text-danger" : "bg-warning-soft text-warning")}>
                {oldestDays > 0 ? `Unpaid ${plural(oldestDays, "day")}` : "Unpaid today"}
                {late ? " · late" : ""}
              </span>
            )}
          </div>
          <p className="mt-2 text-sm text-muted">
            {unpaidBills.length === 0 ? (
              "No unpaid bills"
            ) : (
              <>
                {unpaidBillCount > 0 && <span className="font-semibold text-ink">{plural(unpaidBillCount, "unpaid bill")}</span>}
                {unpaidBillCount > 0 && otherDue > 0 && " · "}
                {otherDue > 0 && (
                  <>
                    <span className="tabular font-semibold text-ink">{formatCurrency(otherDue)}</span> earlier due
                  </>
                )}
              </>
            )}
          </p>
          <div className={cn("mt-4 grid gap-2", hotel.phone ? (pending > 0 ? "grid-cols-3" : "grid-cols-2") : "grid-cols-1")}>
            {hotel.phone && (
              <a href={`tel:${hotel.phone}`} className={cardAction}>
                <FiPhone size={17} /> Call
              </a>
            )}
            {hotel.phone && pending > 0 && (
              <button type="button" onClick={remind} className={cardAction}>
                <FiMessageCircle size={17} /> Remind
              </button>
            )}
            <button type="button" onClick={() => setStatementOpen(true)} className={cardAction}>
              <FiShare2 size={17} /> Statement
            </button>
          </div>
        </Card>
      )}

      <div className="flex items-center gap-2">
        <Segmented
          className="min-w-0 flex-1"
          size="lg"
          value={activeTab}
          onChange={setTab}
          options={[
            { value: "ledger", label: "History" },
            { value: "bills", label: "Bills" },
          ]}
        />
        <div className="w-[9.25rem] shrink-0">
          <Select aria-label="Period" value={rangeKey} onChange={(event) => setRangeKey(event.target.value)} className="h-13! text-sm font-semibold">
            {RANGES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </div>
      </div>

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

      {!onBills ? (
        <div className="space-y-4">
          {groups.length === 0 ? (
            <Card>
              <EmptyState icon={FiClock} title="Nothing in this period" text="Chicken given, money received and food taken show up here." />
            </Card>
          ) : (
            groups.map((group) => (
              <section key={group.date} className="space-y-2">
                <h2 className="px-1 text-xs font-semibold uppercase tracking-wide text-subtle">{dayHeading(group.date)}</h2>
                <Card className="divide-y divide-line overflow-hidden">
                  {group.rows.map((row) => (
                    <HistoryItem key={row.id} row={row} onClick={openRow(row)} />
                  ))}
                </Card>
              </section>
            ))
          )}
          <div className="flex items-center justify-between border-t border-line px-1 pt-3 text-sm">
            <span className="text-subtle">Opening balance{range.from ? ` · ${shortDay(range.from)}` : ""}</span>
            <span className="tabular font-semibold text-muted">
              {passbook.opening.balance < 0 ? `Advance ${formatCurrency(-passbook.opening.balance)}` : formatCurrency(passbook.opening.balance || 0)}
            </span>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <Card className="p-4">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-medium text-muted">Total they owe</span>
              <span className={cn("tabular text-2xl font-bold", totalDue > 0 ? "text-danger" : "text-success")}>{formatCurrency(totalDue)}</span>
            </div>
            {totalDue > 0 && (
              <>
                <span className="mt-3 flex h-2 overflow-hidden rounded-full bg-surface-3" aria-hidden="true">
                  <span className="block h-full bg-danger" style={{ width: `${billShare}%` }} />
                  <span className="block h-full bg-warning" style={{ width: `${100 - billShare}%` }} />
                </span>
                <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <p className="flex items-center gap-1.5 text-xs text-subtle">
                      <span className="size-2 rounded-full bg-danger" /> Bills to pay · {unpaidBillCount}
                    </p>
                    <p className="tabular font-semibold text-ink">{formatCurrency(billsDue)}</p>
                  </div>
                  {otherDue > 0 && (
                    <div>
                      <p className="flex items-center gap-1.5 text-xs text-subtle">
                        <span className="size-2 rounded-full bg-warning" /> Earlier due
                      </p>
                      <p className="tabular font-semibold text-ink">{formatCurrency(otherDue)}</p>
                    </div>
                  )}
                </div>
              </>
            )}
            {data.allocation.advance > 0 && (
              <p className="mt-3 text-sm text-subtle">
                Advance paid by them: <span className="font-semibold text-success">{formatCurrency(data.allocation.advance)}</span>
              </p>
            )}
          </Card>

          <ChipGroup
            size="lg"
            value={shownStatus}
            onChange={setBillFilter}
            options={BILL_FILTERS.map((status) => ({ value: status, label: status === "due" ? "Unpaid" : statusMeta[status].label, count: billCounts[status] }))}
          />

          {shownBills.length === 0 ? (
            <Card>
              <EmptyState
                icon={FiFileText}
                title={billRows.length === 0 ? "No bills in this period" : "No bills here"}
                text={billRows.length === 0 ? "Tap “New bill” to add one." : "Try another status or period."}
              />
            </Card>
          ) : (
            shownBills.map((row) => {
              const meta = statusMeta[row.status];
              const paidShare = row.billAmount > 0 ? Math.min(100, Math.round(((row.billAmount - row.dueAmount) / row.billAmount) * 100)) : 100;
              const ago = relativeDay(row.date);

              return (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => setBillView(row.billId)}
                  className="block w-full rounded-2xl border border-line bg-surface p-4 text-left shadow-card transition hover:bg-surface-2 active:scale-[0.99]"
                >
                  <span className="flex items-start gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-text">
                      <FiFileText size={18} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-ink">{row.billNumber}</span>
                      <span className="block truncate text-sm text-muted">
                        {formatDay(row.date)}
                        {ago ? ` · ${ago}` : ""}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="tabular block font-bold text-ink">{formatCurrency(row.billAmount)}</span>
                      <Badge tone={meta.tone} className="mt-1">
                        {meta.label}
                      </Badge>
                    </span>
                  </span>
                  <span className="mt-3 block h-1.5 overflow-hidden rounded-full bg-surface-3">
                    <span className="block h-full rounded-full bg-success" style={{ width: `${paidShare}%` }} />
                  </span>
                  <span className="tabular mt-2 flex items-center justify-between text-xs">
                    <span className="text-muted">Paid {formatCurrency(row.paidAmount)}</span>
                    <span className={cn("font-semibold", row.dueAmount > 0 ? "text-danger" : "text-success")}>
                      {row.dueAmount > 0 ? `Due ${formatCurrency(row.dueAmount)}` : "Fully paid"}
                    </span>
                  </span>
                </button>
              );
            })
          )}

          <p className="flex items-start gap-2 px-1 text-sm text-subtle">
            <FiInfo size={15} className="mt-0.5 shrink-0" /> Money received always pays off the oldest bill first.
          </p>
        </div>
      )}

      {/* Actions, above the bottom nav ------------------------------------------- */}

      <ActionBar compact={onBills}>
        {!onBills && (
          <div className="flex gap-2">
            <button type="button" onClick={() => setEntrySheet({ type: "food" })} className={cn(smallChip, "border-warning/30 bg-warning-soft text-warning")}>
              <FiCoffee size={15} /> Food taken
            </button>
            <button type="button" onClick={() => setEntrySheet({ type: "adjust" })} className={cn(smallChip, "border-line bg-surface text-muted hover:text-ink")}>
              <FiSliders size={15} /> Correct due
            </button>
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setBillSheet({})} className={cn(bigButton, "bg-brand text-on-brand hover:bg-brand-hover")}>
            {onBills ? <FiPlus size={18} className="shrink-0" /> : <FiTruck size={18} className="shrink-0" />}
            <span className="truncate">{onBills ? "New bill" : "Chicken given"}</span>
          </button>
          <button type="button" onClick={() => setEntrySheet({ type: "payment" })} className={cn(bigButton, "bg-success text-surface hover:brightness-110")}>
            <FiDollarSign size={18} className="shrink-0" />
            <span className="truncate">Money received</span>
          </button>
        </div>
      </ActionBar>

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
        hotel={hotel}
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
        onMoneyReceived={() => {
          setBillView(null);
          setEntrySheet({ type: "payment" });
        }}
      />

      <ActionSheet
        open={hotelMenu}
        onClose={() => setHotelMenu(false)}
        title={hotel.name}
        items={[
          { label: "Edit hotel", icon: FiEdit3, onClick: () => setEditHotel(true) },
          { label: "Share statement", icon: FiShare2, onClick: () => setStatementOpen(true) },
          { label: "Delete hotel", icon: FiTrash2, tone: "danger", onClick: () => setConfirm({ kind: "hotel", target: hotel }) },
        ]}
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
