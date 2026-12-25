"use client";

import { useEffect, useMemo, useState } from "react";
import { BookOpenIcon, SearchIcon, SlidersIcon, XIcon } from "@/app/components/ui/icons";

import { getAccounts } from "@/service/accountApi";
import { useQuery } from "@/utils/queryCache";
import { getErrorMessage } from "@/utils/errorMessage";
import { formatPaymentMethod } from "@/utils/paymentLabels";
import { formatCurrency, formatDateHeading, getDateKey, plural } from "@/utils/format";
import TransactionRow from "../components/accounts/TransactionRow";
import DeletePaymentDialog from "../components/accounts/DeletePaymentDialog";
import PageLoader from "../components/ui/Loader";
import {
  Button,
  Card,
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

const PAGE_SIZE = 25;
const methodOptions = ["CASH", "GPAY", "CREDIT", "SHOP_CREDIT", "CUSTOMER_CREDIT", "MIXED"];

const emptyFilters = {
  search: "",
  type: "",
  method: "",
  fromDate: "",
  toDate: "",
  page: 1,
  limit: PAGE_SIZE,
};

const emptyAccounts = {
  transactions: [],
  totalCount: 0,
  totalAmount: 0,
  typeSummary: {},
  page: 1,
  limit: PAGE_SIZE,
  totalPages: 1,
};

export default function AccountsPage() {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [filters, setFilters] = useState(emptyFilters);
  // Typing in search waits a moment; every other filter applies at once, and
  // the first load starts immediately (cached: revisits show data at once).
  const [query, setQuery] = useState(emptyFilters);

  useEffect(() => {
    const delay = filters.search !== query.search ? 250 : 0;
    const timeoutId = window.setTimeout(() => setQuery(filters), delay);

    return () => window.clearTimeout(timeoutId);
  }, [filters, query.search]);

  const {
    data,
    error: loadError,
    fetching,
    refetch,
  } = useQuery(`accounts:${JSON.stringify(query)}`, async () => (await getAccounts(query)).data || emptyAccounts, {
    staleTime: 15000,
  });
  // Each search / filter is a new query with no data yet. Keep showing the last
  // results meanwhile, so the page (and the search box with the keyboard)
  // stays put instead of being swapped for the full-page loader.
  const [lastData, setLastData] = useState(null);
  if (data && data !== lastData) setLastData(data);
  const shown = data || lastData;
  const accounts = shown || emptyAccounts;
  const loading = !data && !loadError;
  const firstLoad = loading && !shown;
  const error = loadError ? getErrorMessage(loadError, "Check your internet and try again.") : "";
  const loadAccounts = refetch;

  const updateFilter = (name, value) =>
    setFilters((current) => ({ ...current, [name]: value, page: 1, limit: PAGE_SIZE }));

  const groupedTransactions = useMemo(
    () =>
      accounts.transactions.reduce((groups, transaction) => {
        const key = getDateKey(transaction.createdAt);
        const current = groups.at(-1);

        if (!current || current.key !== key) {
          groups.push({ key, label: formatDateHeading(transaction.createdAt), transactions: [transaction] });
        } else {
          current.transactions.push(transaction);
        }

        return groups;
      }, []),
    [accounts.transactions],
  );

  const summary = accounts.typeSummary || {};
  const extraFilterCount = [filters.method, filters.fromDate, filters.toDate].filter(Boolean).length;
  const hasActiveFilters = [filters.search, filters.type, filters.method, filters.fromDate, filters.toDate].some(Boolean);

  if (firstLoad) {
    return <PageLoader variant="accounts" label="Loading accounts" />;
  }

  return (
    <Page>
      <PageHeader title="Accounts" subtitle="Every payment, pay later, advance and change" backHref="/reports" />

      {/* Totals for the current filters */}
      <Card className="grid grid-cols-2 divide-x divide-y divide-line overflow-hidden">
        <div className="p-3">
          <p className="text-xs font-medium text-subtle">Received</p>
          <p className="tabular mt-0.5 font-bold text-success">{formatCurrency(summary.PAYMENT)}</p>
        </div>
        <div className="p-3">
          <p className="text-xs font-medium text-subtle">Pay later</p>
          <p className="tabular mt-0.5 font-bold text-danger">{formatCurrency(summary.CREDIT)}</p>
        </div>
        <div className="p-3">
          <p className="text-xs font-medium text-subtle">Advance kept</p>
          <p className="tabular mt-0.5 font-bold text-accent">{formatCurrency(summary.CUSTOMER_CREDIT)}</p>
        </div>
        <div className="p-3">
          <p className="text-xs font-medium text-subtle">Change given</p>
          <p className="tabular mt-0.5 font-bold text-warning">{formatCurrency(summary.CHANGE_GIVEN)}</p>
        </div>
      </Card>

      <div className="flex gap-2">
        <label className="relative min-w-0 flex-1">
          {loading || fetching ? (
            <span className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 animate-spin rounded-full border-2 border-subtle border-t-transparent" aria-hidden="true" />
          ) : (
            <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-subtle" size={18} />
          )}
          <input
            type="search"
            value={filters.search}
            onChange={(event) => updateFilter("search", event.target.value)}
            placeholder="Search name, bill no. or place"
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
      </div>

      <ChipGroup
        value={filters.type}
        onChange={(value) => updateFilter("type", value)}
        options={[
          { value: "", label: "All" },
          { value: "PAYMENT", label: "Payments" },
          { value: "CREDIT", label: "Pay later" },
          { value: "CUSTOMER_CREDIT", label: "Advance" },
          { value: "CHANGE_GIVEN", label: "Change given" },
        ]}
      />

      <div className="flex items-center justify-between gap-3 px-1 text-sm">
        <span className="text-muted">
          {plural(accounts.totalCount, "entry", "entries")} · <span className="tabular font-semibold text-ink">{formatCurrency(accounts.totalAmount)}</span>
        </span>
        {hasActiveFilters && (
          <button type="button" onClick={() => setFilters(emptyFilters)} className="inline-flex items-center gap-1 font-semibold text-brand-text">
            <XIcon size={15} /> Clear
          </button>
        )}
      </div>

      {error && !data ? (
        <Card>
          <EmptyState title="Couldn't load accounts" text={error} action={<Button onClick={() => loadAccounts()}>Try again</Button>} />
        </Card>
      ) : accounts.transactions.length === 0 ? (
        <Card>
          <EmptyState icon={BookOpenIcon} title="Nothing here yet" text={hasActiveFilters ? "Nothing matches these filters. Try other filters." : "Payments, pay later orders and change given will show here."} />
        </Card>
      ) : (
        <Card className={cn("overflow-hidden transition-opacity", loading && "opacity-60")}>
          {groupedTransactions.map((group) => (
            <div key={group.key}>
              <p className="border-b border-line bg-surface-2 px-4 py-1.5 text-sm font-semibold text-muted">{group.label}</p>
              <div className="divide-y divide-line border-b border-line last:border-b-0">
                {group.transactions.map((transaction) => (
                  <TransactionRow key={transaction._id} transaction={transaction} showCustomer onDelete={setDeleting} />
                ))}
              </div>
            </div>
          ))}
        </Card>
      )}

      {accounts.transactions.length < accounts.totalCount && (
        <Button
          variant="secondary"
          block
          loading={loading}
          loadingText="Loading more"
          busyAnimation="more"
          onClick={() => setFilters((current) => ({ ...current, page: 1, limit: current.limit + PAGE_SIZE }))}
        >
          Show more ({accounts.totalCount - accounts.transactions.length} left)
        </Button>
      )}

      <DeletePaymentDialog transaction={deleting} onClose={() => setDeleting(null)} onDeleted={() => loadAccounts()} />

      <Sheet
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="Filter entries"
        footer={
          <div className="grid grid-cols-2 gap-3">
            <Button
              variant="secondary"
              size="lg"
              onClick={() =>
                setFilters((current) => ({ ...current, method: "", fromDate: "", toDate: "", page: 1, limit: PAGE_SIZE }))
              }
            >
              Reset
            </Button>
            <Button size="lg" onClick={() => setFiltersOpen(false)}>
              Done
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Field label="Payment method">
            <Select value={filters.method} onChange={(event) => updateFilter("method", event.target.value)}>
              <option value="">All methods</option>
              {methodOptions.map((method) => (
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
    </Page>
  );
}
