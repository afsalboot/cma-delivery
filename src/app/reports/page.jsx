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
  FiArrowRight,
  FiBarChart2,
  FiBookOpen,
  FiCreditCard,
  FiRefreshCw,
  FiTruck,
} from "react-icons/fi";

import { useDashboard } from "@/context/DashboardContext";
import { useTheme } from "@/context/ThemeContext";
import { getAccounts } from "@/service/accountApi";
import { takeDeliveryBoyPayout } from "@/service/dashboardApi";
import { getErrorMessage } from "@/utils/errorMessage";
import { formatPaymentMethod } from "@/utils/paymentLabels";
import { formatCurrency, plural } from "@/utils/format";
import TransactionRow from "../components/accounts/TransactionRow";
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
  Segmented,
} from "../components/ui/kit";
import { AnimatedNumber, GrowBar, riseDelay } from "../components/ui/motion";

// SVG attributes cannot read CSS variables, so charts get concrete colours.
const chartPalettes = {
  light: {
    billed: "#3b82f6",
    collected: "#059669",
    credit: "#dc2626",
    grid: "#e5e7eb",
    axis: "#6b7280",
    tooltipBg: "#ffffff",
    tooltipBorder: "#e2e5ea",
    text: "#111827",
    methods: { CASH: "#059669", GPAY: "#2563eb", MIXED: "#7c3aed", SHOP_CREDIT: "#dc2626", CREDIT: "#dc2626", CUSTOMER_CREDIT: "#8b5cf6", PENDING: "#9ca3af" },
  },
  dark: {
    billed: "#60a5fa",
    collected: "#34d399",
    credit: "#f87171",
    grid: "#272c34",
    axis: "#8b95a3",
    tooltipBg: "#1c2027",
    tooltipBorder: "#39404b",
    text: "#f3f4f6",
    methods: { CASH: "#34d399", GPAY: "#60a5fa", MIXED: "#a78bfa", SHOP_CREDIT: "#f87171", CREDIT: "#f87171", CUSTOMER_CREDIT: "#c4b5fd", PENDING: "#6b7280" },
  },
};

const compactCurrency = (value) => {
  const amount = Number(value || 0);

  if (amount >= 100000) return `₹${(amount / 100000).toFixed(1)}L`;
  if (amount >= 1000) return `₹${(amount / 1000).toFixed(amount >= 10000 ? 0 : 1)}k`;

  return `₹${amount}`;
};

const formatChartLabel = (value, period) => {
  if (!value) return "";

  const date = new Date(period === "daily" ? `${value}T00:00:00` : `${value}-01T00:00:00`);

  return period === "daily"
    ? date.toLocaleDateString("en-IN", { day: "numeric", month: "short" })
    : date.toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
};

const getCollectionRate = (report) => {
  const revenue = Number(report?.totalRevenue || 0);

  // Payment entries on old orders can pass the bill; the bar stops at 100%.
  return revenue > 0 ? Math.min(100, Math.round((Number(report?.totalCollected || 0) / revenue) * 100)) : 0;
};

const ChartTooltip = ({ active, payload, label, palette }) => {
  if (!active || !payload?.length) {
    return null;
  }

  return (
    <div
      className="rounded-xl px-3 py-2 text-sm shadow-pop"
      style={{ background: palette.tooltipBg, border: `1px solid ${palette.tooltipBorder}`, color: palette.text }}
    >
      <p className="mb-1 font-semibold">{label}</p>
      {payload.map((item) => (
        <div key={item.dataKey} className="flex min-w-36 items-center justify-between gap-4">
          <span style={{ color: item.color }}>{item.name}</span>
          <span className="tabular font-semibold">{formatCurrency(item.value)}</span>
        </div>
      ))}
    </div>
  );
};

export default function ReportsPage() {
  const { dailyReport, monthlyReport, dailyChart, monthlyChart, loading, loadDashboard } = useDashboard();
  const { resolved } = useTheme();
  const palette = chartPalettes[resolved] || chartPalettes.light;
  const [period, setPeriod] = useState("daily");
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

  const activeReport = period === "daily" ? dailyReport : monthlyReport;
  const activeChart = period === "daily" ? dailyChart : monthlyChart;
  const totalRevenue = Number(activeReport?.totalRevenue || 0);
  const payout = activeReport?.deliveryBoyPayout || {};
  const collectionRate = getCollectionRate(activeReport);

  const chartData = useMemo(
    () =>
      (activeChart || []).slice(-12).map((item) => ({
        label: formatChartLabel(item[period === "daily" ? "date" : "month"], period),
        revenue: Number(item.revenue || 0),
        collected: Number(item.collected || 0),
        credit: Number(item.credit || 0),
      })),
    [activeChart, period],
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
    await Promise.all([loadDashboard(), loadAccountPreview()]);
    setRefreshing(false);
  };

  // amount undefined = pay everything; a number = partial (oldest orders first).
  const handleTakePayout = async (amount) => {
    try {
      setTakingPayout(true);
      const response = await takeDeliveryBoyPayout({ period, amount });
      const { paidAmount = 0, remainingOrders = 0 } = response.data || {};

      toast.success(
        remainingOrders > 0
          ? `Paid ${formatCurrency(paidAmount)} · ${plural(remainingOrders, "order")} still pending`
          : `Payout recorded: ${formatCurrency(paidAmount)}`,
      );
      setPayoutConfirmOpen(false);
      // Background: the sheet closes as soon as the payout is saved.
      loadDashboard();
      loadAccountPreview();
    } catch (error) {
      console.error(error);
      toast.error(getErrorMessage(error, "Failed to take payout"));
    } finally {
      setTakingPayout(false);
    }
  };

  if (loading) {
    return <PageLoader variant="reports" label="Loading reports" />;
  }

  const periodLabel = period === "daily" ? "Today" : "This month";

  return (
    <Page>
      <PageHeader
        title="Reports"
        actions={
          <IconButton
            icon={FiRefreshCw}
            label="Refresh"
            onClick={refresh}
            disabled={refreshing}
            className={refreshing ? "[&_svg]:animate-spin" : ""}
          />
        }
      />

      <Segmented
        value={period}
        onChange={setPeriod}
        options={[
          { value: "daily", label: "Today" },
          { value: "monthly", label: "This month" },
        ]}
      />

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
            <p className="text-sm text-muted">Still on credit</p>
            <p className="tabular text-lg font-bold text-danger"><AnimatedNumber value={activeReport?.totalCredit} /></p>
          </div>
        </div>
      </Card>

      {/* How customers paid */}
      <Card>
        <CardHeader title="How customers paid" subtitle={periodLabel} icon={FiCreditCard} />
        {breakdown.length === 0 ? (
          <EmptyState title="No orders yet" text={`Nothing billed ${period === "daily" ? "today" : "this month"} so far.`} />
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
                  key={`${period}-${item.method}`}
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
          title={period === "daily" ? "Last 12 days" : "Last 12 months"}
          subtitle={period === "daily" ? "Billed vs collected · today included" : "Billed vs collected"}
          icon={FiBarChart2}
        />
        {chartData.length === 0 ? (
          <EmptyState title="No data yet" />
        ) : (
          <div className="h-64 px-1 pb-3 pt-4">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart key={period} data={chartData} margin={{ top: 4, right: 12, bottom: 0, left: -12 }}>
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
                  name="Credit"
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

      {/* Delivery boy payout */}
      <Card>
        <CardHeader
          title="Delivery boy payout"
          subtitle={`${formatCurrency(payout.payoutPerOrder || 10)} per order`}
          icon={FiTruck}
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
          icon={FiBookOpen}
          action={
            <Link href="/accounts" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-text">
              See all <FiArrowRight size={14} />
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

      <PayoutSheet
        key={payoutConfirmOpen ? `open-${payout.pendingOrders}` : "closed"}
        open={payoutConfirmOpen}
        pendingOrders={Number(payout.pendingOrders || 0)}
        perOrder={Number(payout.payoutPerOrder || 10)}
        loading={takingPayout}
        onClose={() => setPayoutConfirmOpen(false)}
        onSubmit={handleTakePayout}
      />
    </Page>
  );
}
