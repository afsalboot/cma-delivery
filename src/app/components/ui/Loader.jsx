const dotDelays = ["0ms", "120ms", "240ms"];

export function Spinner({ className = "" }) {
  return (
    <span className={`inline-flex items-end gap-1 ${className}`} aria-hidden="true">
      {dotDelays.map((delay) => (
        <span
          key={delay}
          className="loader-dot h-1.5 w-1.5 rounded-full bg-current opacity-80"
          style={{ animationDelay: delay }}
        />
      ))}
    </span>
  );
}

export function ButtonLoader() {
  return (
    <span className="inline-flex items-center justify-center gap-2">
      <Spinner />
    </span>
  );
}

const Bar = ({ className = "" }) => <span className={`skeleton block rounded ${className}`} />;

const ListRows = ({ count = 4 }) =>
  Array.from({ length: count }, (_, row) => (
    <div key={row} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-4">
      <span className="skeleton block size-11 shrink-0 rounded-full" />
      <div className="flex-1 space-y-2">
        <Bar className="h-4 w-2/5" />
        <Bar className="h-3 w-3/5" />
      </div>
      <Bar className="h-5 w-16" />
    </div>
  ));

const SummaryCard = () => (
  <div className="space-y-2 rounded-2xl border border-line bg-surface p-4">
    <Bar className="h-4 w-32" />
    <Bar className="h-8 w-40 rounded-lg" />
    <Bar className="h-3 w-48" />
  </div>
);

// Placeholder per screen, shaped like what loads into it.
const layouts = {
  // Home: greeting, "to collect" card, button, quick links, list.
  dashboard: () => (
    <>
      <Bar className="h-8 w-44 rounded-lg" />
      <SummaryCard />
      <Bar className="h-12 w-full rounded-2xl" />
      <div className="grid grid-cols-3 gap-3">
        {[0, 1, 2, 3, 4, 5].map((key) => (
          <span key={key} className="skeleton block h-24 rounded-2xl" />
        ))}
      </div>
      <ListRows count={2} />
    </>
  ),
  // Customers, orders, dues: title, search, rows.
  list: () => (
    <>
      <Bar className="h-8 w-44 rounded-lg" />
      <Bar className="h-11 w-full rounded-xl" />
      <ListRows count={5} />
    </>
  ),
  // Accounts: totals grid, search, grouped entries.
  accounts: () => (
    <>
      <Bar className="h-8 w-36 rounded-lg" />
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line">
        {[0, 1, 2, 3].map((key) => (
          <div key={key} className="space-y-2 bg-surface p-3">
            <Bar className="h-3 w-16" />
            <Bar className="h-5 w-24" />
          </div>
        ))}
      </div>
      <Bar className="h-11 w-full rounded-xl" />
      <Bar className="h-4 w-24" />
      <ListRows count={4} />
    </>
  ),
  // Reports: tabs, period card, breakdown, chart.
  reports: () => (
    <>
      <Bar className="h-8 w-32 rounded-lg" />
      <Bar className="h-12 w-full rounded-xl" />
      <SummaryCard />
      <span className="skeleton block h-40 rounded-2xl" />
      <span className="skeleton block h-64 rounded-2xl" />
    </>
  ),
  // Hotels list: pending card, filters, hotels.
  hotels: () => (
    <>
      <Bar className="h-8 w-32 rounded-lg" />
      <SummaryCard />
      <div className="flex gap-2">
        {[0, 1, 2].map((key) => (
          <Bar key={key} className="h-9 w-24 rounded-full" />
        ))}
      </div>
      <ListRows count={4} />
    </>
  ),
  // One hotel: balance card, actions, ledger rows.
  hotel: () => (
    <>
      <Bar className="h-8 w-40 rounded-lg" />
      <SummaryCard />
      <div className="grid grid-cols-2 gap-3">
        {[0, 1, 2, 3].map((key) => (
          <span key={key} className="skeleton block h-14 rounded-2xl" />
        ))}
      </div>
      <div className="space-y-px overflow-hidden rounded-2xl border border-line">
        {[0, 1, 2, 3, 4].map((key) => (
          <div key={key} className="space-y-2 bg-surface p-3">
            <Bar className="h-4 w-1/2" />
            <Bar className="h-3 w-3/4" />
          </div>
        ))}
      </div>
    </>
  ),
  // Order details / forms: header, two cards.
  detail: () => (
    <>
      <Bar className="h-8 w-40 rounded-lg" />
      <span className="skeleton block h-40 rounded-2xl" />
      <span className="skeleton block h-56 rounded-2xl" />
    </>
  ),
  // Tell the shop: cash card, day picker, 2x2 tiles, list.
  summary: () => (
    <>
      <Bar className="h-8 w-40 rounded-lg" />
      <SummaryCard />
      <Bar className="h-10 w-full rounded-xl" />
      <div className="grid grid-cols-2 gap-3">
        {[0, 1, 2, 3].map((key) => (
          <span key={key} className="skeleton block h-24 rounded-2xl" />
        ))}
      </div>
      <ListRows count={3} />
    </>
  ),
};

export default function PageLoader({ label = "Loading", variant = "list" }) {
  const Layout = layouts[variant] || layouts.list;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 pt-1" aria-busy="true">
      <span className="sr-only">{label}</span>
      <Layout />
    </div>
  );
}
