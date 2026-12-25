"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import toast from "react-hot-toast";
import {
  ArrowRightIcon,
  BarChart2Icon,
  BookOpenIcon,
  CalendarIcon,
  CreditCardIcon,
  RefreshCwIcon,
  TruckIcon,
} from "@/app/components/ui/icons";

import { useDashboard } from "@/context/DashboardContext";
import { useTheme } from "@/context/ThemeContext";
import { getAccounts } from "@/service/accountApi";
import { getPeriodReport, takeDeliveryBoyPayout } from "@/service/dashboardApi";
import { getErrorMessage } from "@/utils/errorMessage";
import { formatPaymentMethod } from "@/utils/paymentLabels";
import { formatCurrency, plural } from "@/utils/format";
import TransactionRow from "../components/accounts/TransactionRow";
import { ChartTooltip, chartPalettes, compactCurrency } from "../components/reports/chartTheme";
import HotelsReport from "../components/reports/HotelsReport";
import Insights from "../components/reports/Insights";
import { invalidateQueries, useQuery } from "@/utils/queryCache";
import { PRESETS, presetRange, rangeLabel, validateRange } from "@/lib/periods";
import { istDateKey as todayKey } from "@/lib/ist";
import PayoutSheet from "../components/reports/PayoutSheet";
import PageLoader from "../components/ui/Loader";
import {
  Button,
  Card,
  CardHeader,
  EmptyState,
  IconButton,
  Page,
  PageHeader,
  ChipGroup,
  Field,
  Input,
} from "../components/ui/kit";
import { AnimatedNumber, GrowBar, riseDelay } from "../components/ui/motion";

// Chosen period, kept while the app is open (coming back to Reports keeps it).
let rememberedPeriod = { preset: "today", custom: null };

const PERIOD_TEXT = { today: "today", yesterday: "yesterday" };

const periodSkeleton = (
  <div className="space-y-4" aria-busy="true">
    <span className="sr-only">Loading report</span>
    <span className="skeleton block h-44 rounded-2xl" />
    <span className="skeleton block h-48 rounded-2xl" />
    <span className="skeleton block h-72 rounded-2xl" />
  </div>
);

const getCollectionRate = (report) => {
  const revenue = Number(report?.totalRevenue || 0);

  // Payment entries on old orders can pass the bill; the bar stops at 100%.
  return revenue > 0 ? Math.min(100, Math.round((Number(report?.totalCollected || 0) / revenue) * 100)) : 0;
};

export default function ReportsPage() {
  // Bundle: payout figures (all-time) and the page's first load.
  const { dailyReport, loading, loadDashboard } = useDashboard();
  const { resolved } = useTheme();
  const palette = chartPalettes[resolved] || chartPalettes.light;
  const [preset, setPresetState] = useState(rememberedPeriod.preset);
  const [custom, setCustomState] = useState(() => rememberedPeriod.custom || presetRange("month"));
  const setPreset = (value) => {
    rememberedPeriod = { ...rememberedPeriod, preset: value };
    setPresetState(value);
  };
  const setCustom = (updater) =>
    setCustomState((current) => {
      const next = typeof updater === "function" ? updater(current) : updater;
      rememberedPeriod = { ...rememberedPeriod, custom: next };
      return next;
    });

  const today = todayKey();
  const { range, rangeError } = useMemo(() => {
    // Noon IST of `today`, so ranges move on after midnight.
    const now = new Date(`${today}T12:00:00+05:30`);
    if (preset !== "custom") {
      return { range: presetRange(preset, now), rangeError: "" };
    }
    try {
      const checked = validateRange(custom, now);
      return { range: { from: checked.from, to: checked.to }, rangeError: "" };
    } catch (error) {
      return { range: null, rangeError: error.message };
    }
  }, [preset, custom, today]);

  const includesToday = range?.to === today;
  const { data: periodData, error: periodError } = useQuery(
    range ? `dashboard:period:${range.from}:${range.to}` : null,
    () => getPeriodReport(range),
    { staleTime: 15000, refetchInterval: includesToday ? 30000 : 0 },
  );
  const presetLabel = PRESETS.find((option) => option.value === preset)?.label;
  const periodLabel = preset === "custom" && range ? rangeLabel(range) : presetLabel;
  const periodText = PERIOD_TEXT[preset] || "in this period";
  const [accountTransactions, setAccountTransactions] = useState([]);
  const [takingPayout, setTakingPayout] = useState(false);
  const [payoutConfirmOpen, setPayoutConfirmOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const loadAccountPreview = useCallback(async () => {
    try {
      const response = await getAccounts({ limit: 5 });
      setAccountTransactions(response.data?.transactions || []);
    } catch (error) {
      console.error(error);
    }
  }, []);

  const activeReport = periodData?.report;
  const activeChart = periodData?.chart;
  const chartKey = range ? `${range.from}-${range.to}` : "none";
  const totalRevenue = Number(activeReport?.totalRevenue || 0);
  const payout = dailyReport?.deliveryBoyPayout || {};
  const collectionRate = getCollectionRate(activeReport);

  const chartData = useMemo(
    () =>
      (activeChart?.points || []).map((item) => ({
        label: item.label,
        revenue: Number(item.revenue || 0),
        collected: Number(item.collected || 0),
        credit: Number(item.credit || 0),
      })),
    [activeChart],
  );

  const breakdown = useMemo(
    () =>
      (activeReport?.paymentBreakdown || []).map((item) => ({
        ...item,
        method: item.method || "PENDING",
        billed: Number(item.billed || 0),
        collected: Number(item.collected || 0),
        credit: Number(item.credit || 0),
      })),
    [activeReport],
  );

  useEffect(() => {
    const timeoutId = window.setTimeout(loadAccountPreview, 0);
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") {
        loadAccountPreview();
      }
    };
    const intervalId = window.setInterval(refreshIfVisible, 15000);

    window.addEventListener("focus", refreshIfVisible);
    document.addEventListener("visibilitychange", refreshIfVisible);

    return () => {
      window.clearTimeout(timeoutId);
      window.clearInterval(intervalId);
      window.removeEventListener("focus", refreshIfVisible);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [loadAccountPreview]);

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([loadDashboard(), loadAccountPreview(), invalidateQueries("dashboard:")]);
    setRefreshing(false);
  };

  // amount undefined = pay everything; a number = partial (oldest orders first).
  const handleTakePayout = async (amount) => {
    try {
      setTakingPayout(true);
      const response = await takeDeliveryBoyPayout({ period: preset, amount });
      const { paidAmount = 0, remainingOrders = 0 } = response.data || {};

      toast.success(
        remainingOrders > 0
          ? `Paid ${formatCurrency(paidAmount)}. ${plural(remainingOrders, "order")} still to pay for.`
          : `Paid the delivery boy ${formatCurrency(paidAmount)}`,
      );
      setPayoutConfirmOpen(false);
      // Background: the sheet closes as soon as the payout is saved.
      loadDashboard();
      loadAccountPreview();
    } catch (error) {
      console.error(error);
      toast.error(getErrorMessage(error, "Couldn't save the payout. Try again."));
    } finally {
      setTakingPayout(false);
    }
  };

  if (loading) {
    return <PageLoader variant="reports" label="Loading reports" />;
  }


  return (
    <Page>
      <PageHeader
        title="Reports"
        actions={
          <IconButton
            icon={RefreshCwIcon}
            label="Refresh"
            onClick={refresh}
            disabled={refreshing}
            className={refreshing ? "[&_svg]:animate-spin" : ""}
          />
        }
      />

      {/* Period: presets in one scrollable row, Custom shows two dates. */}
      <div className="space-y-3">
        <ChipGroup value={preset} onChange={setPreset} options={PRESETS} />
        {preset === "custom" && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="From">
              <Input
                type="date"
                value={custom.from}
                max={custom.to || today}
                onChange={(event) => setCustom((value) => ({ ...value, from: event.target.value }))}
              />
            </Field>
            <Field label="To">
              <Input
                type="date"
                value={custom.to}
                min={custom.from}
                max={today}
                onChange={(event) => setCustom((value) => ({ ...value, to: event.target.value }))}
              />
            </Field>
          </div>
        )}
        {range && preset !== "custom" && (
          <p className="text-sm text-muted">{rangeLabel(range)}</p>
        )}
      </div>

      {rangeError ? (
        <Card>
          <EmptyState icon={CalendarIcon} title="Check the dates" text={rangeError} />
        </Card>
      ) : !periodData && periodError ? (
        <Card>
          <EmptyState title="Couldn't load this report" text={getErrorMessage(periodError, "Try again in a moment.")} />
        </Card>
      ) : !periodData ? (
        periodSkeleton
      ) : (
      <>
      {/* Period summary */}
      <Card className="animate-rise p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-muted">{periodLabel} · billed</p>
            <p className="tabular mt-1 text-3xl font-bold text-ink"><AnimatedNumber value={totalRevenue} /></p>
          </div>
          <div className="text-right">
            <p className="text-sm font-medium text-muted">Orders</p>
            <p className="tabular mt-1 text-2xl font-bold text-ink"><AnimatedNumber value={activeReport?.totalOrders} format={Math.round} /></p>
          </div>
        </div>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-surface-3">
          <GrowBar percent={collectionRate} className="rounded-full bg-success" />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <div>
            <p className="text-sm text-muted">Collected · <AnimatedNumber value={collectionRate} format={Math.round} />%</p>
            <p className="tabular text-lg font-bold text-success"><AnimatedNumber value={activeReport?.totalCollected} /></p>
          </div>
          <div className="text-right">
            <p className="text-sm text-muted">Still unpaid</p>
            <p className="tabular text-lg font-bold text-danger"><AnimatedNumber value={activeReport?.totalCredit} /></p>
          </div>
        </div>
      </Card>

      {/* How customers paid */}
      <Card>
        <CardHeader title="How customers paid" subtitle={periodLabel} icon={CreditCardIcon} />
        {breakdown.length === 0 ? (
          <EmptyState title="No orders yet" text={`Nothing billed ${periodText}.`} />
        ) : (
          <div className="p-4">
            <div className="flex h-3 overflow-hidden rounded-full bg-surface-3">
              {breakdown.map((item, index) => (
                <GrowBar
                  key={item.method}
                  percent={totalRevenue > 0 ? (item.billed / totalRevenue) * 100 : 0}
                  delay={index * 80}
                  className="shrink-0"
                  style={{ background: palette.methods[item.method] || palette.methods.PENDING }}
                />
              ))}
            </div>
            <ul className="mt-3 divide-y divide-line">
              {breakdown.map((item, index) => (
                <li
                  key={`${chartKey}-${item.method}`}
                  className="animate-rise flex items-center gap-3 py-2.5"
                  style={riseDelay(index)}
                >
                  <span
                    className="size-3 shrink-0 rounded-full"
                    style={{ background: palette.methods[item.method] || palette.methods.PENDING }}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-ink">
                      {item.method === "PENDING" ? "Not paid yet" : formatPaymentMethod(item.method)}
                    </p>
                    <p className="text-sm text-muted">
                      {plural(item.orders, "order")}
                      {item.credit > 0 && ` · ${formatCurrency(item.credit)} due`}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="tabular font-bold text-ink"><AnimatedNumber value={item.billed} /></p>
                    <p className="text-sm text-subtle">
                      <AnimatedNumber value={totalRevenue > 0 ? (item.billed / totalRevenue) * 100 : 0} format={Math.round} />%
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      {/* Trend */}
      <Card>
        <CardHeader
          title={activeChart?.title || "Trend"}
          subtitle="Billed vs collected"
          icon={BarChart2Icon}
        />
        {chartData.length === 0 ? (
          <EmptyState title="No data yet" />
        ) : (
          <div className="h-64 px-1 pb-3 pt-4">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart key={chartKey} data={chartData} margin={{ top: 4, right: 12, bottom: 0, left: -12 }}>
                <CartesianGrid stroke={palette.grid} vertical={false} />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: palette.axis, fontSize: 11 }}
                  interval="preserveStartEnd"
                  minTickGap={16}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: palette.axis, fontSize: 11 }}
                  tickFormatter={compactCurrency}
                  width={48}
                />
                <Tooltip content={<ChartTooltip palette={palette} />} cursor={{ fill: palette.grid, opacity: 0.5 }} />
                <Legend wrapperStyle={{ fontSize: 13, color: palette.axis }} iconType="circle" iconSize={8} />
                {/* Bars rise first, then the lines draw across. Replays on period switch (key). */}
                <Bar
                  dataKey="revenue"
                  name="Billed"
                  fill={palette.billed}
                  radius={[5, 5, 0, 0]}
                  maxBarSize={28}
                  animationBegin={0}
                  animationDuration={700}
                  animationEasing="ease-out"
                />
                <Line
                  type="monotone"
                  dataKey="collected"
                  name="Collected"
                  stroke={palette.collected}
                  strokeWidth={2.5}
                  dot={false}
                  animationBegin={350}
                  animationDuration={1100}
                  animationEasing="ease-in-out"
                />
                <Line
                  type="monotone"
                  dataKey="credit"
                  name="Unpaid"
                  stroke={palette.credit}
                  strokeWidth={2}
                  dot={false}
                  strokeDasharray="4 3"
                  animationBegin={550}
                  animationDuration={1100}
                  animationEasing="ease-in-out"
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      </>
      )}

      {/* Hotels: same period as above */}
      {!rangeError && <HotelsReport range={range} periodLabel={periodLabel} />}

      {/* Delivery boy payout */}
      <Card>
        <CardHeader
          title="Delivery boy payout"
          subtitle={`${formatCurrency(payout.payoutPerOrder ?? 10)} per order · change in Settings`}
          icon={TruckIcon}
        />
        <div className="p-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-warning-soft p-3">
              <p className="text-sm font-medium text-warning">To pay now</p>
              <p className="tabular mt-0.5 text-xl font-bold text-ink"><AnimatedNumber value={payout.pendingPayout} /></p>
              <p className="text-sm text-muted">{plural(payout.pendingOrders || 0, "order")}</p>
            </div>
            <div className="rounded-xl bg-surface-2 p-3">
              <p className="text-sm font-medium text-muted">Already paid</p>
              <p className="tabular mt-0.5 text-xl font-bold text-ink"><AnimatedNumber value={payout.paidPayout} /></p>
              <p className="text-sm text-muted">{plural(payout.paidOrders || 0, "order")}</p>
            </div>
          </div>
          <Button
            variant="secondary"
            block
            className="mt-3"
            onClick={() => setPayoutConfirmOpen(true)}
            disabled={Number(payout.pendingPayout || 0) <= 0}
          >
            {Number(payout.pendingPayout || 0) > 0 ? "Pay delivery boy" : "Nothing to pay"}
          </Button>
        </div>
      </Card>

      {/* Latest entries */}
      <Card className="overflow-hidden">
        <CardHeader
          title="Latest entries"
          icon={BookOpenIcon}
          action={
            <Link href="/accounts" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-text">
              See all <ArrowRightIcon size={14} />
            </Link>
          }
        />
        {accountTransactions.length === 0 ? (
          <EmptyState title="No entries yet" />
        ) : (
          <div className="divide-y divide-line">
            {accountTransactions.map((transaction) => (
              <TransactionRow key={transaction._id} transaction={transaction} showCustomer />
            ))}
          </div>
        )}
      </Card>

      <Insights />

      <PayoutSheet
        key={payoutConfirmOpen ? `open-${payout.pendingOrders}` : "closed"}
        open={payoutConfirmOpen}
        pendingAmounts={payout.pendingAmounts || Array.from({ length: Number(payout.pendingOrders || 0) }, () => Number(payout.payoutPerOrder || 10))}
        perOrder={Number(payout.payoutPerOrder || 10)}
        loading={takingPayout}
        onClose={() => setPayoutConfirmOpen(false)}
        onSubmit={handleTakePayout}
      />
    </Page>
  );
}
