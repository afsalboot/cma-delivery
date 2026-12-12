"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import {
  FiArrowRight,
  FiClock,
  FiCoffee,
  FiCreditCard,
  FiNavigation,
  FiPlus,
  FiRefreshCw,
  FiSmartphone,
} from "react-icons/fi";

import { useDashboard } from "@/context/DashboardContext";
import { useHotelsList } from "@/utils/hotelQueries";
import { usePayment } from "@/context/PaymentContext";
import { useProfile } from "@/service/profileApi";
import { getErrorMessage } from "@/utils/errorMessage";
import { formatCurrency, formatCurrencyShort, getGreeting, plural } from "@/utils/format";

import OrderCard from "./components/dashboard/OrderCard";
import PaymentModal from "./components/payments/PaymentModal";
import PendingPaymentsBanner from "./components/payments/PendingPaymentsBanner";
import PageLoader from "./components/ui/Loader";
import {
  Button,
  Card,
  cn,
  EmptyState,
  IconButton,
  Page,
  SectionTitle,
  StatTile,
} from "./components/ui/kit";
import { AnimatedNumber, GrowBar, riseDelay } from "./components/ui/motion";
import { QaBox, QaCloche, QaMap, QaPin, QaPlane, QaWallet } from "./components/dashboard/QuickIcons";

const sum = (orders, getAmount) =>
  (orders || []).reduce((total, order) => total + Number(getAmount(order) || 0), 0);

const QUICK_LINKS = [
  { href: "/deliveries", icon: QaBox, label: "Orders" },
  { href: "/hotels", icon: QaCloche, label: "Hotels" },
  { href: "/accounts", icon: QaWallet, label: "Accounts" },
  { href: "/summary", icon: QaPlane, label: "Tell the shop" },
  { href: "/dues", icon: QaPin, label: "Dues by area" },
  { href: "/places", icon: QaMap, label: "Places" },
];

// Quick-link tiles. Each icon plays its move (globals.css, .qa-anim) when Home
// loads, one after another; then a random tile replays every few seconds, and
// a tile replays when pressed. `plays[i]` counts plays; a new count re-mounts
// the icon so the animation starts again.
const QuickLinks = () => {
  const [plays, setPlays] = useState(() => QUICK_LINKS.map(() => 0));

  const replay = (index) =>
    setPlays((current) => current.map((count, i) => (i === index ? count + 1 : count)));

  useEffect(() => {
    const timers = QUICK_LINKS.map((_, index) => setTimeout(() => replay(index), 250 + index * 180));
    const idle = setInterval(() => replay(Math.floor(Math.random() * QUICK_LINKS.length)), 4500);

    return () => {
      timers.forEach(clearTimeout);
      clearInterval(idle);
    };
  }, []);

  return (
    <div className="grid grid-cols-3 gap-3">
      {QUICK_LINKS.map(({ href, icon: Icon, label }, index) => (
        <Link
          key={href}
          href={href}
          onPointerDown={() => replay(index)}
          className="flex flex-col items-center gap-1.5 rounded-2xl border border-line bg-surface p-3 text-center shadow-card transition hover:bg-surface-2 active:scale-[0.98]"
        >
          <span
            key={plays[index]}
            className={cn("grid size-12 place-items-center rounded-2xl bg-surface-2 text-ink", plays[index] > 0 && "qa-anim")}
          >
            <Icon size={26} />
          </span>
          <span className="whitespace-nowrap text-[13px] font-medium leading-tight text-ink">{label}</span>
        </Link>
      ))}
    </div>
  );
};

// Count-up text for days: never shows "0 day" on the way up (starts at 1 when
// the real value is 1 or more) and picks day/days for each step.
const dayCount = (target) => (value) => {
  const days = target >= 1 ? Math.max(1, Math.round(value)) : Math.round(value);
  return `${days} ${days === 1 ? "day" : "days"}`;
};

const HotelKpi = ({ label, value, hint, tone = "text-ink", index = 0 }) => (
  <div className="animate-rise min-w-0 px-2 py-3 text-center" style={riseDelay(index + 1, 80)}>
    <p className={`tabular truncate text-lg font-bold leading-tight ${tone}`}>{value}</p>
    <p className="mt-0.5 text-xs font-medium leading-tight text-muted">{label}</p>
    {hint && <p className="mt-0.5 truncate text-[11px] leading-tight text-subtle">{hint}</p>}
  </div>
);

// Hotels card: three hotel numbers at a glance; tap to open Hotels. Loads on
// its own so the dashboard never waits for it.
function HotelsCard() {
  // Shared with the Hotels page (cached; refreshed in the background).
  const { data } = useHotelsList();

  if (!data) {
    return null;
  }

  const hotels = data.hotels || [];

  if (hotels.length === 0) {
    return (
      <Link
        href="/hotels"
        className="animate-rise flex items-center gap-3 rounded-2xl border border-line bg-surface p-4 shadow-card transition hover:bg-surface-2 active:scale-[0.99]"
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent">
          <FiCoffee size={19} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-ink">Hotels</span>
          <span className="block text-sm text-subtle">Add the hotels you supply</span>
        </span>
        <FiArrowRight className="shrink-0 text-subtle" />
      </Link>
    );
  }

  const { totals } = data;
  const oldest = hotels
    .filter((hotel) => hotel.pending > 0 && hotel.oldestDueDays != null)
    .sort((a, b) => b.oldestDueDays - a.oldestDueDays)[0];

  return (
    <Link
      href="/hotels"
      className="animate-rise block overflow-hidden rounded-2xl border border-line bg-surface shadow-card transition hover:bg-surface-2 active:scale-[0.99]"
    >
      <span className="flex items-center gap-2 border-b border-line px-4 py-2.5">
        <FiCoffee className="shrink-0 text-accent" size={16} />
        <span className="flex-1 text-sm font-semibold text-ink">Hotels</span>
        <span className="text-xs font-medium text-subtle">See all</span>
        <FiArrowRight className="shrink-0 text-subtle" size={14} />
      </span>
      <span className="grid grid-cols-3 divide-x divide-line">
        <HotelKpi
          label="To collect"
          value={<AnimatedNumber value={totals.pending} format={(amount) => formatCurrencyShort(Math.round(amount))} />}
          hint={totals.hotelsWithDues > 0 ? plural(totals.hotelsWithDues, "hotel") : "All paid"}
          tone={totals.pending > 0 ? "text-danger" : "text-success"}
        />
        <HotelKpi
          label="Late (15+ days)"
          index={1}
          value={<AnimatedNumber value={totals.overdue15} format={Math.round} />}
          hint={totals.overdue15 > 0 ? "Ask them to pay" : "None late"}
          tone={totals.overdue15 > 0 ? "text-warning" : "text-ink"}
        />
        <HotelKpi
          label="Oldest unpaid"
          index={2}
          value={
            oldest ? <AnimatedNumber value={oldest.oldestDueDays} format={dayCount(oldest.oldestDueDays)} /> : "-"
          }
          hint={oldest ? oldest.name : "Nothing unpaid"}
        />
      </span>
    </Link>
  );
}

export default function Home() {
  // "Good morning, Afsal": first name, once a name is saved in Profile.
  const { data: profile } = useProfile();
  const firstName = String(profile?.name || "").trim().split(/\s+/)[0];
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const { stats, todayPending, todayCredit, customerCredits, loading, loadDashboard } =
    useDashboard();
  const { submitPayment, loading: paymentLoading } = usePayment();

  // Collected = payment entries (same as Accounts "Received"). Old imported
  // orders carry extra payment rows, so it can pass what was billed: the bar
  // stops at 100% and the extra is shown as a note.
  const billed = Number(stats?.totalAmount || 0);
  const collected = Number(stats?.totalCollected || 0);
  const collectionRate = billed > 0 ? Math.min(100, Math.round((collected / billed) * 100)) : 0;
  const overBilled = Math.max(0, Math.round((collected - billed) * 100) / 100);

  const pendingTotal = sum(todayPending, (order) => order.creditAmount || order.totalAmount);
  const creditTotal = sum(todayCredit, (order) => order.creditAmount || order.totalAmount);
  const changeToGive = sum(customerCredits, (order) => order.customerCredit);

  const refresh = async () => {
    setRefreshing(true);
    await loadDashboard();
    setRefreshing(false);
  };

  const handlePayment = async (payment) => {
    try {
      await submitPayment(payment);
      toast.success("Payment saved");
      setSelectedOrder(null);
    } catch (error) {
      console.error(error);
      toast.error(getErrorMessage(error, "Couldn't save the payment. Try again."));
    }
  };

  if (loading) {
    return <PageLoader variant="dashboard" label="Loading dashboard" />;
  }

  return (
    <Page width="max-w-3xl lg:max-w-6xl">
      <header className="flex items-end justify-between gap-3 pt-1">
        <div>
          <p className="text-[15px] text-muted">
            {getGreeting()}
            {firstName && (
              <>
                , <span className="font-semibold text-ink">{firstName}</span>
              </>
            )}
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            Today&apos;s overview
          </h1>
        </div>
        <IconButton
          icon={FiRefreshCw}
          label="Refresh"
          onClick={refresh}
          disabled={refreshing}
          className={refreshing ? "[&_svg]:animate-spin" : ""}
        />
      </header>

      {/* Phone: one column in this order (order-*). Desktop: money and shortcuts
          on the left, hotels and today's lists on the right. The column
          wrappers are display:contents on the phone so `order` works. */}
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6">
      <div className="contents lg:flex lg:flex-col lg:gap-4">
      <PendingPaymentsBanner className="order-1" />
      {/* What needs attention */}
      <Card className="animate-rise order-1 overflow-hidden">
        <div className="bg-brand-soft p-4">
          <p className="text-sm font-semibold text-brand-text">To collect from customers</p>
          <p className="tabular mt-1 text-3xl font-bold text-ink">
            <AnimatedNumber value={stats?.totalDue ?? stats?.totalCredit} />
          </p>
          <p className="mt-1 text-sm text-muted">
            {stats?.duesCustomers > 0
              ? `Owed by ${plural(stats.duesCustomers, "customer")}`
              : "Total amount customers still owe"}
          </p>
        </div>
        <div className="grid grid-cols-3 divide-x divide-line">
          <div className="p-3">
            <p className="text-xs font-medium text-subtle">Unpaid today</p>
            <p className="tabular mt-0.5 font-bold text-info"><AnimatedNumber value={pendingTotal} /></p>
          </div>
          <div className="p-3">
            <p className="text-xs font-medium text-subtle">Pay later today</p>
            <p className="tabular mt-0.5 font-bold text-danger"><AnimatedNumber value={creditTotal} /></p>
          </div>
          <div className="p-3">
            <p className="text-xs font-medium text-subtle">Change to give</p>
            <p className="tabular mt-0.5 font-bold text-accent"><AnimatedNumber value={changeToGive} /></p>
          </div>
        </div>
      </Card>

      <div className="order-2 grid grid-cols-[2fr_1fr] gap-3">
        <Button href="/deliveries/new" size="lg" block icon={FiPlus}>
          New delivery
        </Button>
        <Button href="/today" size="lg" block variant="secondary" icon={FiNavigation}>
          Route
        </Button>
      </div>

      <div className="order-3">
        <QuickLinks />
      </div>
      <div className="order-6 space-y-3">
      {/* All-time totals */}
      <SectionTitle
        action={
          <Link
            href="/reports"
            className="inline-flex items-center gap-1 text-sm font-semibold text-brand-text"
          >
            Reports <FiArrowRight size={14} />
          </Link>
        }
      >
        All-time totals
      </SectionTitle>
      <Card className="p-4">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-sm font-medium text-muted">Collected</p>
          <p className="text-sm font-semibold text-brand-text">
            {overBilled > 0 ? "100% of billed" : <><AnimatedNumber value={collectionRate} format={Math.round} />% of billed</>}
          </p>
        </div>
        <p className="tabular mt-1 text-2xl font-bold text-ink">
          <AnimatedNumber value={stats?.totalCollected} />
        </p>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-3">
          <GrowBar percent={collectionRate} className="rounded-full bg-brand" />
        </div>
        <p className="mt-2 text-sm text-subtle">
          Billed <AnimatedNumber value={stats?.totalAmount} /> across{" "}
          <AnimatedNumber value={stats?.totalDeliveries} format={Math.round} /> deliveries
        </p>
        {overBilled > 0 && (
          <p className="mt-1 text-xs text-subtle">
            Includes {formatCurrency(overBilled)} more than billed, from extra payment entries on old orders.
          </p>
        )}
      </Card>
      <div className="grid grid-cols-2 gap-3">
        <StatTile label="Cash" value={<span title={formatCurrency(stats?.cashCollection)}>{formatCurrencyShort(stats?.cashCollection)}</span>} icon={FiCreditCard} tone="success" className="animate-rise" />
        <StatTile label="GPay" value={<span title={formatCurrency(stats?.gpayCollection)}>{formatCurrencyShort(stats?.gpayCollection)}</span>} icon={FiSmartphone} tone="info" className="animate-rise" style={riseDelay(1)} />
      </div>
      </div>
      </div>

      <div className="contents lg:flex lg:flex-col lg:gap-4">
      <div className="order-4">
        <HotelsCard />
      </div>

      <div className="order-5 space-y-3">
      {/* Actionable lists */}
      <SectionTitle
        action={
          todayPending?.length > 0 && (
            <span className="text-sm font-semibold text-info">{plural(todayPending.length, "order")}</span>
          )
        }
      >
        Waiting for payment today
      </SectionTitle>
      {todayPending?.length > 0 ? (
        <div className="space-y-3">
          {todayPending.map((order) => (
            <OrderCard
              key={order._id}
              order={order}
              showPayButton
              onPayment={setSelectedOrder}
            />
          ))}
        </div>
      ) : (
        <Card>
          <EmptyState
            icon={FiClock}
            title="All caught up"
            text="No unpaid orders from today."
          />
        </Card>
      )}

      {todayCredit?.length > 0 && (
        <>
          <SectionTitle>Pay later today</SectionTitle>
          <div className="space-y-3">
            {todayCredit.map((order) => (
              <OrderCard key={order._id} order={order} />
            ))}
          </div>
        </>
      )}

      {customerCredits?.length > 0 && (
        <>
          <SectionTitle>Change to give back</SectionTitle>
          <div className="space-y-3">
            {customerCredits.map((order) => (
              <OrderCard
                key={order._id}
                order={order}
                amount={order.customerCredit}
                amountLabel="to give back"
              />
            ))}
          </div>
        </>
      )}

      </div>
      </div>
      </div>

      <PaymentModal
        key={selectedOrder?._id || "none"}
        open={Boolean(selectedOrder)}
        order={selectedOrder}
        onClose={() => setSelectedOrder(null)}
        onSubmit={handlePayment}
        loading={paymentLoading}
      />
    </Page>
  );
}
