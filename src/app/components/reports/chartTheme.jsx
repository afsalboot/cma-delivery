"use client";

import { formatCurrency } from "@/utils/format";

// Chart colours. SVG attributes cannot read CSS variables, so charts get
// concrete values per theme. Cash/GPay pairs were checked with the palette
// validator in both modes (lightness band, colour-blind separation, contrast);
// dark steps are chosen for the dark card surface, not flipped.
export const chartPalettes = {
  light: {
    surface: "#ffffff",
    billed: "#3b82f6",
    collected: "#059669",
    credit: "#dc2626",
    cash: "#059669",
    gpay: "#2563eb",
    grid: "#e5e7eb",
    axis: "#6b7280",
    tooltipBg: "#ffffff",
    tooltipBorder: "#e2e5ea",
    text: "#111827",
    muted: "#6b7280",
    methods: { CASH: "#059669", GPAY: "#2563eb", MIXED: "#7c3aed", SHOP_CREDIT: "#dc2626", CREDIT: "#dc2626", CUSTOMER_CREDIT: "#8b5cf6", OTHER: "#64748b", PENDING: "#9ca3af" },
  },
  dark: {
    surface: "#15181d",
    billed: "#60a5fa",
    collected: "#34d399",
    credit: "#f87171",
    cash: "#10b981",
    gpay: "#3b82f6",
    grid: "#272c34",
    axis: "#8b95a3",
    tooltipBg: "#1c2027",
    tooltipBorder: "#39404b",
    text: "#f3f4f6",
    muted: "#8b95a3",
    methods: { CASH: "#34d399", GPAY: "#60a5fa", MIXED: "#a78bfa", SHOP_CREDIT: "#f87171", CREDIT: "#f87171", CUSTOMER_CREDIT: "#c4b5fd", OTHER: "#94a3b8", PENDING: "#6b7280" },
  },
};

export const compactCurrency = (value) => {
  const amount = Number(value || 0);

  if (amount >= 100000) return `₹${(amount / 100000).toFixed(1)}L`;
  if (amount >= 1000) return `₹${(amount / 1000).toFixed(amount >= 10000 ? 0 : 1)}k`;

  return `₹${amount}`;
};

/**
 * Hover card for every chart. Text stays in text colours; the series colour
 * is a swatch beside the name. `format` formats each value (money by
 * default); `footer` adds a line under the values (e.g. a total).
 */
export const ChartTooltip = ({ active, payload, label, palette, format = formatCurrency, labelFormat, footer }) => {
  if (!active || !payload?.length) {
    return null;
  }

  return (
    <div
      className="rounded-xl px-3 py-2 text-sm shadow-pop"
      style={{ background: palette.tooltipBg, border: `1px solid ${palette.tooltipBorder}`, color: palette.text }}
    >
      <p className="mb-1 font-semibold">{labelFormat ? labelFormat(label, payload) : label}</p>
      {payload.map((item) => (
        <div key={item.dataKey} className="flex min-w-36 items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5" style={{ color: palette.muted }}>
            <span className="size-2 rounded-full" style={{ background: item.color }} aria-hidden="true" />
            {item.name}
          </span>
          <span className="tabular font-semibold">{format(item.value, item)}</span>
        </div>
      ))}
      {footer && <div className="mt-1 border-t pt-1" style={{ borderColor: palette.tooltipBorder }}>{footer(payload)}</div>}
    </div>
  );
};
