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

// Skeleton shaped like a typical page: header, a couple of tiles, a list.
export default function PageLoader({ label = "Loading" }) {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 pt-1" aria-busy="true">
      <span className="sr-only">{label}</span>
      <span className="skeleton block h-8 w-44 rounded-lg" />
      <div className="grid grid-cols-2 gap-3">
        <span className="skeleton block h-24 rounded-2xl" />
        <span className="skeleton block h-24 rounded-2xl" />
      </div>
      {[0, 1, 2, 3].map((row) => (
        <div
          key={row}
          className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-4"
        >
          <span className="skeleton block size-11 rounded-full" />
          <div className="flex-1 space-y-2">
            <span className="skeleton block h-4 w-2/5 rounded" />
            <span className="skeleton block h-3 w-3/5 rounded" />
          </div>
          <span className="skeleton block h-5 w-16 rounded" />
        </div>
      ))}
    </div>
  );
}
