"use client";

import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  ArrowDownRightIcon,
  ArrowUpRightIcon,
  AlertCircleIcon,
  CalendarIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  MapPinIcon,
  MinusIcon,
  PieChartIcon,
  TrendingUpIcon,
  UsersIcon,
} from "@/app/components/ui/icons";

import { useTheme } from "@/context/ThemeContext";
import { addMonthsToKey, insightPeriod } from "@/lib/insights";
import { istDateKey } from "@/lib/ist";
import { presetRange } from "@/lib/periods";
import { getReportInsights } from "@/service/dashboardApi";
import { formatCurrency, formatCurrencyShort, plural } from "@/utils/format";
import { useQuery } from "@/utils/queryCache";
import { getErrorMessage } from "@/utils/errorMessage";

import { Card, CardHeader, EmptyState, Field, IconButton, Input, Segmented, cn } from "../ui/kit";
import { GrowBar } from "../ui/motion";
import { ChartTooltip, chartPalettes, compactCurrency } from "./chartTheme";

// Reports → "More insights" for a month, a year or custom dates (its own
// picker, separate from the period at the top of Reports). One request per
// period (/api/reports/insights), cached;
// marked stale with the rest of the dashboard after orders or payments.

// Chosen period, kept while the app is open. No month/year = the current one,
// so it moves on by itself when a new month starts.
let rememberedPick = { mode: "month", month: null, year: null, custom: null };

const MODES = [
  { value: "month", label: "Month" },
  { value: "year", label: "Year" },
  { value: "custom", label: "Custom" },
];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const FULL_DAYS = { Sun: "Sunday", Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday" };

const dayLabel = (key) => {
  const [, month, day] = key.split("-").map(Number);
  return `${day} ${MONTHS[month - 1]}`;
};
// "Dec", or "Dec 26" when the chart runs over more than one calendar year
// (two bars must not share a label).
const manyYears = (rows, field) => rows.length > 12 && rows[0][field].slice(0, 4) !== rows.at(-1)[field].slice(0, 4);
const monthLabelIn = (key, withYear) => `${MONTHS[Number(key.split("-")[1]) - 1]}${withYear ? ` ${key.slice(2, 4)}` : ""}`;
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

/** Value, change arrow + %, and the value of the period before. */
function CompareTile({ label, current, previous, previousName, format }) {
  const change = previous > 0 ? Math.round(((current - previous) / previous) * 100) : null;
  const tone = change === null ? (current > 0 ? "up" : "flat") : change > 0 ? "up" : change < 0 ? "down" : "flat";
  const Icon = tone === "up" ? ArrowUpRightIcon : tone === "down" ? ArrowDownRightIcon : MinusIcon;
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
      <p className="truncate text-xs text-subtle">{previousName} {format(previous)}</p>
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

/** Month / Year / Custom, with ‹ › to step or two dates to pick. */
function PeriodPicker({ pick, onChange, today, label, firstMonth }) {
  const byYear = pick.mode === "year";
  const current = byYear ? today.slice(0, 4) : today.slice(0, 7);
  const shown = (byYear ? pick.year : pick.month) || current;
  // Until the first reply says when orders begin, allow going back.
  const first = firstMonth ? (byYear ? firstMonth.slice(0, 4) : firstMonth) : "";
  const step = (by) => {
    const next = byYear ? String(Number(shown) + by) : addMonthsToKey(shown, by);
    onChange({ [byYear ? "year" : "month"]: next >= current ? null : next });
  };

  return (
    <div className="space-y-3">
      <Segmented label="Insights period" options={MODES} value={pick.mode} onChange={(mode) => onChange({ mode })} />
      {pick.mode === "custom" ? (
        <div className="grid grid-cols-2 gap-3">
          <Field label="From">
            <Input
              type="date"
              value={pick.custom.from}
              max={pick.custom.to || today}
              onChange={(event) => onChange({ custom: { ...pick.custom, from: event.target.value } })}
            />
          </Field>
          <Field label="To">
            <Input
              type="date"
              value={pick.custom.to}
              min={pick.custom.from}
              max={today}
              onChange={(event) => onChange({ custom: { ...pick.custom, to: event.target.value } })}
            />
          </Field>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3">
          <IconButton icon={ChevronLeftIcon} label={byYear ? "Previous year" : "Previous month"} onClick={() => step(-1)} disabled={shown <= first} />
          <p className="tabular text-base font-semibold text-ink" aria-live="polite">{label}</p>
          <IconButton icon={ChevronRightIcon} label={byYear ? "Next year" : "Next month"} onClick={() => step(1)} disabled={shown >= current} />
        </div>
      )}
    </div>
  );
}

export default function Insights() {
  const today = istDateKey();
  const [pick, setPickState] = useState(() => ({ ...rememberedPick, custom: rememberedPick.custom || presetRange("last30") }));
  const [firstMonth, setFirstMonth] = useState("");
  const setPick = (change) => {
    const next = { ...pick, ...change };
    rememberedPick = next;
    setPickState(next);
  };

  // Same rules as the server, so wrong dates show at once without a request.
  const { period, periodError } = useMemo(() => {
    try {
      const { mode, month, year, custom } = pick;
      return { period: insightPeriod({ mode, month, year, ...custom }, new Date(`${today}T12:00:00+05:30`)), periodError: "" };
    } catch (error) {
      return { period: null, periodError: error.message };
    }
  }, [pick, today]);

  const query = !period
    ? null
    : period.mode === "month"
      ? { mode: "month", month: period.from.slice(0, 7) }
      : period.mode === "year"
        ? { mode: "year", year: period.from.slice(0, 4) }
        : { mode: "custom", from: period.from, to: period.to };
  const { data, error } = useQuery(query ? `dashboard:insights:${Object.values(query).join(":")}` : null, () => getReportInsights(query), {
    staleTime: 60000,
  });

  if (data?.firstMonth && data.firstMonth !== firstMonth) {
    setFirstMonth(data.firstMonth);
  }

  return (
    <>
      <h2 className="pt-2 text-lg font-bold tracking-tight text-ink">More insights</h2>
      <PeriodPicker pick={pick} onChange={setPick} today={today} label={period?.label} firstMonth={firstMonth} />
      {periodError ? (
        <Card>
          <EmptyState icon={CalendarIcon} title="Check the dates" text={periodError} />
        </Card>
      ) : data ? (
        // A failed background refresh keeps showing the data we have.
        <InsightCards data={data} />
      ) : error ? (
        <Card>
          <EmptyState icon={AlertCircleIcon} title="Couldn't load insights" text={getErrorMessage(error, "Pull to refresh or try again in a moment.")} />
        </Card>
      ) : (
        <InsightsSkeleton />
      )}
    </>
  );
}

function InsightCards({ data }) {
  const { resolved } = useTheme();
  const palette = chartPalettes[resolved] || chartPalettes.light;

  const derived = useMemo(() => {
    const trendTotal = data.trend.rows.reduce((sum, row) => sum + row.orders, 0);
    const busiestDay = data.weekdays.reduce((best, row) => (row.orders > (best?.orders ?? 0) ? row : best), null);
    const busiestHour = data.hours.reduce((best, row) => (row.orders > (best?.orders ?? 0) ? row : best), null);
    const weekdayTotal = data.weekdays.reduce((sum, row) => sum + row.orders, 0);
    const paymentsTotal = data.payments.reduce((sum, row) => sum + row.cash + row.gpay, 0);
    const ageingTotal = data.ageing.reduce((sum, row) => sum + row.amount, 0);
    const oldDues = data.ageing.filter((row) => row.key === "16-30" || row.key === "30+").reduce((sum, row) => sum + row.amount, 0);

    return {
      trendTotal,
      busiestDay,
      busiestHour,
      weekdayTotal,
      paymentsTotal,
      ageingTotal,
      oldDues,
      trend: data.trend.rows.map((row) => ({ ...row, label: data.trend.monthly ? monthLabelIn(row.key, manyYears(data.trend.rows, "key")) : dayLabel(row.key) })),
      hours: data.hours.map((row) => ({ ...row, label: hourShort(row.hour) })),
      payments: data.payments.map((row) => ({ ...row, label: monthLabelIn(row.month, manyYears(data.payments, "month")) })),
    };
  }, [data]);

  const { comparison, period, trend } = data;
  // Busiest days/hours and cash vs GPay: one month says little, so month mode uses 6.
  const patternLabel = period.mode === "month" ? "Last 6 months" : period.label;
  const { previousName } = period;

  return (
    <>
      {/* This period vs the one before */}
      <Card className="overflow-hidden">
        <CardHeader
          title={period.title}
          subtitle={period.subtitle}
          icon={TrendingUpIcon}
        />
        <div className="grid grid-cols-2 divide-x divide-y divide-line">
          <CompareTile label="Orders" current={comparison.current.orders} previous={comparison.previous.orders} previousName={previousName} format={count} />
          <CompareTile label="Billed" current={comparison.current.billed} previous={comparison.previous.billed} previousName={previousName} format={formatCurrencyShort} />
          <CompareTile label="Average order" current={comparison.current.avgOrder} previous={comparison.previous.avgOrder} previousName={previousName} format={formatCurrency} />
          <CompareTile label="Chicken sold" current={comparison.current.kg} previous={comparison.previous.kg} previousName={previousName} format={kg} />
        </div>
        {comparison.current.avgRate > 0 && (
          <p className="border-t border-line px-4 py-2.5 text-sm text-muted">
            Average rate <span className="tabular font-semibold text-ink">{formatCurrency(comparison.current.avgRate)}/kg</span>
            {comparison.previous.avgRate > 0 && ` · ${previousName} ${formatCurrency(comparison.previous.avgRate)}/kg`}
          </p>
        )}
      </Card>

      {/* Orders per day (per month for long periods) */}
      <Card className="overflow-hidden">
        <CardHeader title={trend.monthly ? "Orders per month" : "Orders per day"} subtitle={`${period.label} · ${plural(derived.trendTotal, "order")}`} icon={CalendarIcon} />
        {derived.trendTotal === 0 ? (
          <EmptyState title="No orders in this period" />
        ) : (
          <div className={cn(CHART_HEIGHT, "px-1 pb-2 pt-4")}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={derived.trend} margin={{ top: 4, right: 12, bottom: 0, left: -8 }}>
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
                <Bar dataKey="orders" name="Orders" fill={palette.billed} radius={[4, 4, 0, 0]} maxBarSize={trend.monthly ? 28 : 14} animationDuration={700} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
        <NumbersTable
          columns={[
            { key: "label", label: trend.monthly ? "Month" : "Day" },
            { key: "orders", label: "Orders", align: "right" },
            { key: "billed", label: "Billed", align: "right", format: formatCurrency },
          ]}
          rows={derived.trend.filter((row) => row.orders > 0).reverse()}
        />
      </Card>

      {/* Busiest days of the week */}
      <Card className="overflow-hidden">
        <CardHeader
          title="Busiest days"
          subtitle={derived.busiestDay ? `${patternLabel} · most orders on ${FULL_DAYS[derived.busiestDay.day]}` : patternLabel}
          icon={PieChartIcon}
        />
        {derived.weekdayTotal === 0 ? (
          <EmptyState title="No orders in this period" />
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
          subtitle={derived.busiestHour ? `${patternLabel} · peak ${hourRange(derived.busiestHour.hour)}` : patternLabel}
          icon={ClockIcon}
        />
        {derived.hours.length === 0 ? (
          <EmptyState title="No orders in this period" />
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
        <CardHeader title="Cash vs GPay received" subtitle={`${patternLabel} · ${formatCurrencyShort(derived.paymentsTotal)}`} icon={TrendingUpIcon} />
        {derived.paymentsTotal === 0 ? (
          <EmptyState title="No payments in this period" />
        ) : (
          <div className="h-60 px-1 pb-2 pt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={derived.payments} margin={{ top: 4, right: 12, bottom: 0, left: -12 }}>
                <CartesianGrid stroke={palette.grid} vertical={false} />
                <XAxis dataKey="label" {...axisProps(palette)} interval="preserveStartEnd" minTickGap={6} />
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

      {/* Dues by age: always as of now, whatever period is picked */}
      <Card className="overflow-hidden">
        <CardHeader
          title="Dues by age"
          subtitle={
            derived.ageingTotal > 0
              ? derived.oldDues > 0
                ? `Now · ${formatCurrency(derived.oldDues)} older than 15 days`
                : `Now · ${formatCurrency(derived.ageingTotal)} owed · all recent`
              : "Nobody owes money"
          }
          icon={AlertCircleIcon}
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

      {/* Top customers and places in the period */}
      <Card className="overflow-hidden">
        <CardHeader title="Top customers" subtitle={`${period.label} · by amount billed`} icon={UsersIcon} />
        {data.top.customers.length > 0 ? (
          <RankList
            rows={data.top.customers}
            valueOf={(row) => row.billed}
            labelOf={(row) => row.name}
            hintOf={(row) => plural(row.orders, "order")}
            barClass="bg-brand"
          />
        ) : (
          <EmptyState title="No orders in this period" />
        )}
      </Card>

      <Card className="overflow-hidden">
        <CardHeader title="Top places" subtitle={`${period.label} · by amount billed`} icon={MapPinIcon} />
        {data.top.places.length > 0 ? (
          <RankList
            rows={data.top.places}
            valueOf={(row) => row.billed}
            labelOf={(row) => row.name || "No place saved"}
            hintOf={(row) => plural(row.orders, "order")}
            barClass="bg-brand"
          />
        ) : (
          <EmptyState title="No orders in this period" />
        )}
      </Card>
    </>
  );
}
