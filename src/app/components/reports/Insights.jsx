"use client";

import { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  FiArrowDownRight,
  FiArrowUpRight,
  FiAlertCircle,
  FiCalendar,
  FiClock,
  FiMapPin,
  FiMinus,
  FiPieChart,
  FiTrendingUp,
  FiUsers,
} from "react-icons/fi";

import { useTheme } from "@/context/ThemeContext";
import { getReportInsights } from "@/service/dashboardApi";
import { formatCurrency, formatCurrencyShort, plural } from "@/utils/format";
import { useQuery } from "@/utils/queryCache";

import { Card, CardHeader, EmptyState, cn } from "../ui/kit";
import { GrowBar } from "../ui/motion";
import { ChartTooltip, chartPalettes, compactCurrency } from "./chartTheme";

// Reports → "More insights". One request (/api/reports/insights), cached;
// marked stale with the rest of the dashboard after orders or payments.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const FULL_DAYS = { Sun: "Sunday", Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday" };

const dayLabel = (key) => {
  const [, month, day] = key.split("-").map(Number);
  return `${day} ${MONTHS[month - 1]}`;
};
const monthLabel = (key) => MONTHS[Number(key.split("-")[1]) - 1];
const hourShort = (hour) => `${hour % 12 || 12}${hour < 12 ? "a" : "p"}`;
const hourRange = (hour) => {
  const next = (hour + 1) % 24;
  const part = (value) => `${value % 12 || 12} ${value < 12 ? "AM" : "PM"}`;
  return `${part(hour)} – ${part(next)}`;
};
const kg = (value) => `${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 1 })} kg`;
const count = (value) => Number(value || 0).toLocaleString("en-IN");

const CHART_HEIGHT = "h-52";

// Shared axis/grid look: recessive grid, no axis lines.
const axisProps = (palette) => ({
  axisLine: false,
  tickLine: false,
  tick: { fill: palette.axis, fontSize: 11 },
});

/** "View numbers": the same data as a small table (also for screen readers). */
function NumbersTable({ columns, rows }) {
  return (
    <details className="group border-t border-line px-4 py-2.5 text-sm">
      <summary className="cursor-pointer select-none font-semibold text-brand-text">View numbers</summary>
      <div className="mt-2 max-h-64 overflow-auto">
        <table className="w-full text-left">
          <thead className="text-xs uppercase tracking-wide text-subtle">
            <tr>
              {columns.map((column) => (
                <th key={column.key} className={cn("py-1 font-semibold", column.align === "right" && "text-right")}>
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((row, index) => (
              <tr key={index}>
                {columns.map((column) => (
                  <td key={column.key} className={cn("tabular py-1 text-ink", column.align === "right" && "text-right")}>
                    {column.format ? column.format(row[column.key], row) : row[column.key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/** This month vs the same days last month: value, change arrow + %, last month. */
function CompareTile({ label, current, previous, format }) {
  const change = previous > 0 ? Math.round(((current - previous) / previous) * 100) : null;
  const tone = change === null ? (current > 0 ? "up" : "flat") : change > 0 ? "up" : change < 0 ? "down" : "flat";
  const Icon = tone === "up" ? FiArrowUpRight : tone === "down" ? FiArrowDownRight : FiMinus;
  const text = change === null ? (current > 0 ? "New" : "No change") : `${change > 0 ? "+" : ""}${change}%`;

  return (
    <div className="min-w-0 p-3">
      <p className="truncate text-xs font-medium text-subtle">{label}</p>
      <p className="tabular mt-0.5 break-words text-lg font-bold leading-tight text-ink">{format(current)}</p>
      <p
        className={cn(
          "mt-0.5 inline-flex items-center gap-0.5 text-xs font-semibold",
          tone === "up" ? "text-success" : tone === "down" ? "text-danger" : "text-muted",
        )}
      >
        <Icon size={13} aria-hidden="true" />
        {text}
      </p>
      <p className="truncate text-xs text-subtle">Last month {format(previous)}</p>
    </div>
  );
}

/** Ranked list with a proportional bar (top customers / places, dues by age). */
function RankList({ rows, valueOf, labelOf, hintOf, barClass }) {
  const max = Math.max(...rows.map(valueOf), 0);

  return (
    <ul className="divide-y divide-line">
      {rows.map((row, index) => (
        <li key={row.key ?? index} className="px-4 py-2.5">
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 break-words font-medium text-ink">{labelOf(row)}</span>
            <span className="tabular shrink-0 font-semibold text-ink">{formatCurrency(valueOf(row))}</span>
          </div>
          <div className="mt-1.5 flex items-center gap-3">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-3">
              <GrowBar percent={max > 0 ? (valueOf(row) / max) * 100 : 0} delay={index * 60} className={cn("rounded-full", barClass)} />
            </div>
            <span className="shrink-0 text-xs text-subtle">{hintOf(row)}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}

function InsightsSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true">
      <span className="sr-only">Loading insights</span>
      <span className="skeleton block h-44 rounded-2xl" />
      <span className="skeleton block h-72 rounded-2xl" />
      <span className="skeleton block h-72 rounded-2xl" />
    </div>
  );
}

export default function Insights() {
  const { resolved } = useTheme();
  const palette = chartPalettes[resolved] || chartPalettes.light;
  const { data, loading } = useQuery("dashboard:insights", getReportInsights, { staleTime: 60000 });

  const derived = useMemo(() => {
    if (!data) return null;

    const perDayTotal = data.perDay.reduce((sum, row) => sum + row.orders, 0);
    const busiestDay = data.weekdays.reduce((best, row) => (row.orders > (best?.orders ?? 0) ? row : best), null);
    const busiestHour = data.hours.reduce((best, row) => (row.orders > (best?.orders ?? 0) ? row : best), null);
    const weekdayTotal = data.weekdays.reduce((sum, row) => sum + row.orders, 0);
    const paymentsTotal = data.payments.reduce((sum, row) => sum + row.cash + row.gpay, 0);
    const ageingTotal = data.ageing.reduce((sum, row) => sum + row.amount, 0);
    const oldDues = data.ageing.filter((row) => row.key === "16-30" || row.key === "30+").reduce((sum, row) => sum + row.amount, 0);

    return {
      perDayTotal,
      busiestDay,
      busiestHour,
      weekdayTotal,
      paymentsTotal,
      ageingTotal,
      oldDues,
      perDay: data.perDay.map((row) => ({ ...row, label: dayLabel(row.date) })),
      hours: data.hours.map((row) => ({ ...row, label: hourShort(row.hour) })),
      payments: data.payments.map((row) => ({ ...row, label: monthLabel(row.month) })),
    };
  }, [data]);

  if (loading) {
    return <InsightsSkeleton />;
  }

  // A failed background refresh keeps showing the data we have.
  if (!data) {
    return (
      <Card>
        <EmptyState icon={FiAlertCircle} title="Couldn't load insights" text="Pull to refresh or try again in a moment." />
      </Card>
    );
  }

  const { comparison } = data;
  const monthName = MONTHS[Number(comparison.month.split("-")[1]) - 1];
  const previousName = MONTHS[Number(comparison.previousMonth.split("-")[1]) - 1];

  return (
    <>
      <h2 className="pt-2 text-lg font-bold tracking-tight text-ink">More insights</h2>

      {/* This month vs last month */}
      <Card className="overflow-hidden">
        <CardHeader
          title="This month vs last month"
          subtitle={`1–${comparison.throughDay} ${monthName} vs 1–${comparison.throughDay} ${previousName}`}
          icon={FiTrendingUp}
        />
        <div className="grid grid-cols-2 divide-x divide-y divide-line">
          <CompareTile label="Orders" current={comparison.current.orders} previous={comparison.previous.orders} format={count} />
          <CompareTile label="Billed" current={comparison.current.billed} previous={comparison.previous.billed} format={formatCurrencyShort} />
          <CompareTile label="Average order" current={comparison.current.avgOrder} previous={comparison.previous.avgOrder} format={formatCurrency} />
          <CompareTile label="Chicken sold" current={comparison.current.kg} previous={comparison.previous.kg} format={kg} />
        </div>
        {comparison.current.avgRate > 0 && (
          <p className="border-t border-line px-4 py-2.5 text-sm text-muted">
            Average rate this month <span className="tabular font-semibold text-ink">{formatCurrency(comparison.current.avgRate)}/kg</span>
            {comparison.previous.avgRate > 0 && ` · last month ${formatCurrency(comparison.previous.avgRate)}/kg`}
          </p>
        )}
      </Card>

      {/* Orders per day */}
      <Card className="overflow-hidden">
        <CardHeader title="Orders per day" subtitle={`Last 30 days · ${plural(derived.perDayTotal, "order")}`} icon={FiCalendar} />
        {derived.perDayTotal === 0 ? (
          <EmptyState title="No orders in the last 30 days" />
        ) : (
          <div className={cn(CHART_HEIGHT, "px-1 pb-2 pt-4")}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={derived.perDay} margin={{ top: 4, right: 12, bottom: 0, left: -8 }}>
                <CartesianGrid stroke={palette.grid} vertical={false} />
                <XAxis dataKey="label" {...axisProps(palette)} interval="preserveStartEnd" minTickGap={18} />
                <YAxis {...axisProps(palette)} allowDecimals={false} width={36} />
                <Tooltip
                  cursor={{ fill: palette.grid, opacity: 0.5 }}
                  content={
                    <ChartTooltip
                      palette={palette}
                      format={(value) => count(value)}
                      footer={(payload) => (
                        <span className="text-xs" style={{ color: palette.muted }}>
                          Billed <span className="tabular font-semibold" style={{ color: palette.text }}>{formatCurrency(payload[0]?.payload.billed)}</span>
                        </span>
                      )}
                    />
                  }
                />
                <Bar dataKey="orders" name="Orders" fill={palette.billed} radius={[4, 4, 0, 0]} maxBarSize={14} animationDuration={700} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
        <NumbersTable
          columns={[
            { key: "label", label: "Day" },
            { key: "orders", label: "Orders", align: "right" },
            { key: "billed", label: "Billed", align: "right", format: formatCurrency },
          ]}
          rows={derived.perDay.filter((row) => row.orders > 0).reverse()}
        />
      </Card>

      {/* Busiest days of the week */}
      <Card className="overflow-hidden">
        <CardHeader
          title="Busiest days"
          subtitle={derived.busiestDay ? `Last 6 months · most orders on ${FULL_DAYS[derived.busiestDay.day]}` : "Last 6 months"}
          icon={FiPieChart}
        />
        {derived.weekdayTotal === 0 ? (
          <EmptyState title="No orders yet" />
        ) : (
          <div className={cn(CHART_HEIGHT, "px-1 pb-2 pt-4")}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.weekdays} margin={{ top: 4, right: 12, bottom: 0, left: -8 }}>
                <CartesianGrid stroke={palette.grid} vertical={false} />
                <XAxis dataKey="day" {...axisProps(palette)} />
                <YAxis {...axisProps(palette)} allowDecimals={false} width={36} />
                <Tooltip
                  cursor={{ fill: palette.grid, opacity: 0.5 }}
                  content={
                    <ChartTooltip
                      palette={palette}
                      labelFormat={(label) => FULL_DAYS[label]}
                      format={(value) => count(value)}
                      footer={(payload) => (
                        <span className="text-xs" style={{ color: palette.muted }}>
                          Billed <span className="tabular font-semibold" style={{ color: palette.text }}>{formatCurrency(payload[0]?.payload.billed)}</span>
                        </span>
                      )}
                    />
                  }
                />
                <Bar dataKey="orders" name="Orders" fill={palette.billed} radius={[4, 4, 0, 0]} maxBarSize={28} animationDuration={700} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
        <NumbersTable
          columns={[
            { key: "day", label: "Day", format: (value) => FULL_DAYS[value] },
            { key: "orders", label: "Orders", align: "right" },
            { key: "billed", label: "Billed", align: "right", format: formatCurrency },
          ]}
          rows={data.weekdays}
        />
      </Card>

      {/* Busiest hours */}
      <Card className="overflow-hidden">
        <CardHeader
          title="Busiest hours"
          subtitle={derived.busiestHour ? `Last 6 months · peak ${hourRange(derived.busiestHour.hour)}` : "Last 6 months"}
          icon={FiClock}
        />
        {derived.hours.length === 0 ? (
          <EmptyState title="No orders yet" />
        ) : (
          <div className={cn(CHART_HEIGHT, "px-1 pb-2 pt-4")}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={derived.hours} margin={{ top: 4, right: 12, bottom: 0, left: -8 }}>
                <CartesianGrid stroke={palette.grid} vertical={false} />
                <XAxis dataKey="label" {...axisProps(palette)} interval="preserveStartEnd" minTickGap={10} />
                <YAxis {...axisProps(palette)} allowDecimals={false} width={36} />
                <Tooltip
                  cursor={{ fill: palette.grid, opacity: 0.5 }}
                  content={
                    <ChartTooltip
                      palette={palette}
                      labelFormat={(label, payload) => hourRange(payload[0]?.payload.hour ?? 0)}
                      format={(value) => count(value)}
                    />
                  }
                />
                <Bar dataKey="orders" name="Orders" fill={palette.billed} radius={[4, 4, 0, 0]} maxBarSize={18} animationDuration={700} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
        <NumbersTable
          columns={[
            { key: "hour", label: "Time", format: (value) => hourRange(value) },
            { key: "orders", label: "Orders", align: "right" },
          ]}
          rows={data.hours.filter((row) => row.orders > 0)}
        />
      </Card>

      {/* Cash vs GPay by month */}
      <Card className="overflow-hidden">
        <CardHeader title="Cash vs GPay received" subtitle={`Last 6 months · ${formatCurrencyShort(derived.paymentsTotal)}`} icon={FiTrendingUp} />
        {derived.paymentsTotal === 0 ? (
          <EmptyState title="No payments yet" />
        ) : (
          <div className="h-60 px-1 pb-2 pt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={derived.payments} margin={{ top: 4, right: 12, bottom: 0, left: -12 }}>
                <CartesianGrid stroke={palette.grid} vertical={false} />
                <XAxis dataKey="label" {...axisProps(palette)} />
                <YAxis {...axisProps(palette)} tickFormatter={compactCurrency} width={48} />
                <Tooltip
                  cursor={{ fill: palette.grid, opacity: 0.5 }}
                  content={
                    <ChartTooltip
                      palette={palette}
                      footer={(payload) => (
                        <span className="flex justify-between gap-4 text-xs" style={{ color: palette.muted }}>
                          Total
                          <span className="tabular font-semibold" style={{ color: palette.text }}>
                            {formatCurrency((payload[0]?.payload.cash || 0) + (payload[0]?.payload.gpay || 0))}
                          </span>
                        </span>
                      )}
                    />
                  }
                />
                <Legend wrapperStyle={{ fontSize: 13, color: palette.axis }} iconType="circle" iconSize={8} />
                {/* 2px surface-coloured edge keeps the stacked segments apart. */}
                <Bar dataKey="cash" name="Cash" stackId="paid" fill={palette.cash} stroke={palette.surface} strokeWidth={2} maxBarSize={32} animationDuration={700} />
                <Bar dataKey="gpay" name="GPay" stackId="paid" fill={palette.gpay} stroke={palette.surface} strokeWidth={2} radius={[4, 4, 0, 0]} maxBarSize={32} animationDuration={700} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
        <NumbersTable
          columns={[
            { key: "label", label: "Month" },
            { key: "cash", label: "Cash", align: "right", format: formatCurrency },
            { key: "gpay", label: "GPay", align: "right", format: formatCurrency },
          ]}
          rows={derived.payments}
        />
      </Card>

      {/* Dues by age */}
      <Card className="overflow-hidden">
        <CardHeader
          title="Dues by age"
          subtitle={
            derived.ageingTotal > 0
              ? derived.oldDues > 0
                ? `${formatCurrency(derived.oldDues)} older than 15 days`
                : `${formatCurrency(derived.ageingTotal)} owed · all recent`
              : "Nobody owes money"
          }
          icon={FiAlertCircle}
        />
        {derived.ageingTotal > 0 ? (
          <RankList
            rows={data.ageing}
            valueOf={(row) => row.amount}
            labelOf={(row) => row.label}
            hintOf={(row) => plural(row.orders, "order")}
            barClass="bg-danger"
          />
        ) : (
          <EmptyState title="All paid up" text="No open orders." />
        )}
      </Card>

      {/* Top customers and places this month */}
      <Card className="overflow-hidden">
        <CardHeader title="Top customers" subtitle={`${monthName} · by amount billed`} icon={FiUsers} />
        {data.top.customers.length > 0 ? (
          <RankList
            rows={data.top.customers}
            valueOf={(row) => row.billed}
            labelOf={(row) => row.name}
            hintOf={(row) => plural(row.orders, "order")}
            barClass="bg-brand"
          />
        ) : (
          <EmptyState title="No orders this month yet" />
        )}
      </Card>

      <Card className="overflow-hidden">
        <CardHeader title="Top places" subtitle={`${monthName} · by amount billed`} icon={FiMapPin} />
        {data.top.places.length > 0 ? (
          <RankList
            rows={data.top.places}
            valueOf={(row) => row.billed}
            labelOf={(row) => row.name || "No place saved"}
            hintOf={(row) => plural(row.orders, "order")}
            barClass="bg-brand"
          />
        ) : (
          <EmptyState title="No orders this month yet" />
        )}
      </Card>
    </>
  );
}
