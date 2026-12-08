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
import { entryLabel, formatDay, hotelBillAsOrder, monthRange, pendingLabel, statusMeta, todayKey } from "@/utils/hotels";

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

const QuickAction = ({ icon: Icon, label, onClick, tone }) => (
  <button
    type="button"
    onClick={onClick}
    className="flex items-center gap-2.5 rounded-2xl border border-line bg-surface px-3 py-3 text-left shadow-card transition hover:bg-surface-2 active:scale-[0.98]"
  >
    <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", tone)}>
      <Icon size={18} />
    </span>
    <span className="text-[15px] font-semibold text-ink">{label}</span>
  </button>
);

const LEDGER_GRID = "sm:grid-cols-[4.5rem_minmax(120px,1fr)_5.5rem_5.5rem_6rem] sm:gap-x-3";

function LedgerRow({ date, title, note, link = false, debit = 0, credit = 0, balance, strong = false, onClick }) {
  const Tag = onClick ? "button" : "div";

  return (
    <Tag
      {...(onClick ? { type: "button", onClick } : {})}
      className={cn(
        LEDGER_GRID,
        "block w-full border-b border-line px-3 py-2.5 text-left text-sm last:border-0 sm:grid sm:items-start",
        onClick && "transition hover:bg-surface-2",
      )}
    >
      <span className="flex items-baseline gap-2 sm:contents">
        <span className="shrink-0 text-muted">{date ? formatDay(date).replace(/ \d{4}$/, "") : "—"}</span>
        <span className="min-w-0 flex-1">
          <span className={cn("block break-words font-medium", strong && "font-semibold", link ? "text-brand-text underline underline-offset-2" : "text-ink")}>
            {title}
          </span>
          {note && <span className="block break-words text-xs text-subtle">{note}</span>}
        </span>
      </span>
      <span className="mt-1 grid grid-cols-3 gap-2 text-[13px] sm:contents sm:text-sm">
        <span className="tabular text-ink sm:text-right">
          {debit ? (
            <>
              <span className="text-subtle sm:hidden">+ </span>
              {formatCurrency(debit)}
            </>
          ) : null}
        </span>
        <span className="tabular text-success sm:text-right">
          {credit ? (
            <>
              <span className="text-subtle sm:hidden">− </span>
              {formatCurrency(credit)}
            </>
          ) : null}
        </span>
        <span className={cn("tabular text-right font-semibold", balance < 0 ? "text-success" : "text-ink")}>
          <span className="font-normal text-subtle sm:hidden">Bal </span>
          {formatCurrency(balance)}
        </span>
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
        <div className={cn("p-4", pending < 0 ? "bg-success-soft" : "bg-danger-soft")}>
          <div className="flex items-center justify-between gap-2">
            <p className={cn("text-sm font-semibold", pending < 0 ? "text-success" : "text-danger")}>{pending < 0 ? "Advance" : "Pending"}</p>
            <Badge tone={hotel.paymentMode === "credit" ? "accent" : "info"}>{hotel.paymentMode === "credit" ? "Credit" : "Daily"}</Badge>
          </div>
          <p className={cn("tabular mt-1 text-4xl font-bold", pending < 0 ? "text-success" : "text-ink")}>{formatCurrency(Math.abs(pending))}</p>
          <p className="mt-1 text-sm text-muted">
            {unpaidBills.length > 0
              ? `${unpaidBills.length} unpaid bill${unpaidBills.length === 1 ? "" : "s"} · oldest ${Math.max(...unpaidBills.map((bill) => bill.daysOutstanding ?? 0))} days`
              : "All bills settled"}
          </p>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <QuickAction icon={FiDollarSign} label="Payment received" tone="bg-success-soft text-success" onClick={() => setEntrySheet({ type: "payment" })} />
        <QuickAction icon={FiTruck} label="Supply bill" tone="bg-brand-soft text-brand-text" onClick={() => setBillSheet({})} />
        <QuickAction icon={FiCoffee} label="Food taken" tone="bg-warning-soft text-warning" onClick={() => setEntrySheet({ type: "food" })} />
        <QuickAction icon={FiSliders} label="Adjustment" tone="bg-surface-2 text-muted" onClick={() => setEntrySheet({ type: "adjust" })} />
      </div>

      <Segmented
        value={activeTab}
        onChange={setTab}
        options={[
          { value: "ledger", label: "Ledger", icon: FiBookOpen },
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
          {/* Under 640px each entry is a small card (date + details, then the
              amounts); wider screens get a table whose Details column never
              shrinks below its words. */}
          <div className={cn(LEDGER_GRID, "hidden border-b border-line bg-surface-2 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-subtle sm:grid")}>
            <span>Date</span>
            <span>Details</span>
            <span className="text-right">+Supply</span>
            <span className="text-right">−Recd</span>
            <span className="text-right">Balance</span>
          </div>

          <LedgerRow
            date={passbook.opening.date}
            title={range.from ? "Opening for period" : "Opening balance"}
            note={range.from ? "Balance before this period" : ""}
            balance={passbook.opening.balance}
            strong
          />

          {passbook.rows.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted">No entries in this period.</p>
          ) : (
            passbook.rows.map((row) => {
              const isOpening = row.type === "opening";
              const isBill = row.type === "supply";
              const editable = row.source === "manual";
              const open = () => (isBill || (row.type === "payment" && row.source === "bill") ? setBillView(row.billId) : editable && setEntryMenu(row));

              return (
                <LedgerRow
                  key={row.id}
                  onClick={isOpening ? undefined : open}
                  date={row.date}
                  title={entryLabel(row)}
                  link={isBill}
                  note={row.source === "bill" && row.type === "payment" ? `On bill ${row.billNumber || ""}` : row.note}
                  debit={row.debit}
                  credit={row.credit}
                  balance={row.balance}
                />
              );
            })
          )}

          <div className="flex items-center justify-between border-t border-line bg-surface-2 px-4 py-3">
            <span className="font-semibold text-ink">Closing balance</span>
            <span className={cn("tabular text-lg font-bold", passbook.closing < 0 ? "text-success" : "text-ink")}>{pendingLabel(passbook.closing)}</span>
          </div>
        </Card>
      ) : (
        <Card className="divide-y divide-line overflow-hidden">
          {billRows.length === 0 ? (
            <EmptyState icon={FiFileText} title="No bills in this period" text="Add a supply bill with the button above." />
          ) : (
            billRows.map((row) => {
              const meta = statusMeta[row.status];
              const label = row.kind === "opening" ? "Opening balance" : row.kind === "adjust" ? "Adjustment (+)" : row.billNumber;

              return (
                <button
                  key={row.id}
                  type="button"
                  disabled={!row.billId}
                  onClick={() => row.billId && setBillView(row.billId)}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left transition enabled:hover:bg-surface-2"
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate font-semibold text-ink">{label}</span>
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                    </span>
                    <span className="block text-sm text-muted">
                      {formatDay(row.date)} · {formatCurrency(row.billAmount)}
                      {row.daysOutstanding !== null ? ` · ${plural(row.daysOutstanding, "day")}` : ""}
                    </span>
                  </span>
                  <span className={cn("tabular shrink-0 font-bold", row.dueAmount > 0 ? "text-danger" : "text-success")}>
                    {row.dueAmount > 0 ? formatCurrency(row.dueAmount) : "Paid"}
                  </span>
                </button>
              );
            })
          )}
          <div className="flex items-center justify-between bg-surface-2 px-4 py-3">
            <span className="font-semibold text-ink">Total due</span>
            <span className="tabular text-lg font-bold text-ink">{formatCurrency(data.allocation.totalDue)}</span>
          </div>
          {data.allocation.advance > 0 && (
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-muted">Advance held</span>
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
