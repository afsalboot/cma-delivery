"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import {
  AlertCircleIcon,
  CheckIcon,
  Edit3Icon,
  GiftIcon,
  MicIcon,
  RepeatIcon,
  ScissorsIcon,
  UserIcon,
  XIcon,
} from "@/app/components/ui/icons";

import { useDeliveryActions } from "@/context/DeliveryContext";
import { getCustomer, getCustomers, searchCustomers } from "@/service/customerApi";
import { getDeliveries } from "@/service/deliveryApi";
import { DELIVERIES_KEY } from "@/context/DeliveryContext";
import { findPlace } from "@/lib/places";
import { getQueryData, useQuery } from "@/utils/queryCache";
import { getErrorMessage } from "@/utils/errorMessage";
import { roundCashAmount } from "@/utils/paymentMath";
import { getTodayRate } from "@/utils/chickenRate";
import { DELIVERY_CHARGE, getCuttingCharge } from "@/utils/chickenBill";
import { formatCurrency, formatDate, formatTime, plural } from "@/utils/format";
import {
  Avatar,
  Button,
  Card,
  cn,
  CardHeader,
  Field,
  Input,
  Page,
  PageHeader,
  Row,
  Segmented,
} from "../../components/ui/kit";
import TodayRateButton from "../../components/deliveries/TodayRateButton";
import PlacePicker, { usePlaces } from "../../components/places/PlacePicker";
import PhoneInput from "../../components/ui/PhoneInput";
import ConfirmDialog from "../../components/ui/ConfirmDialog";
import { phoneKey } from "@/utils/contactPicker";
import { clearCustomerAlert, showCustomerAlert } from "@/utils/customerAlert";
import { canUseVoice, listenAll } from "@/utils/voiceInput";
import { isClearMatch, matchCustomers, pickBestHearing } from "@/lib/voiceOrder";


const numericProps = (integer = false) => ({
  type: "text",
  inputMode: integer ? "numeric" : "decimal",
  pattern: integer ? "[0-9]*" : "[0-9]*[.]?[0-9]*",
  autoComplete: "off",
});

// Saved customers matching a search, for when the server can't be reached.
const searchSavedCustomers = (value) => {
  const term = value.trim().toLowerCase();
  return (getQueryData("customers") || [])
    .filter((customer) => `${customer.name} ${customer.phone || ""} ${customer.place || ""}`.toLowerCase().includes(term))
    .slice(0, 10);
};

// Same customer and amount saved in the last few minutes: probably a double
// tap or a retry on slow internet. Looks at the saved list, which also holds
// orders waiting on the phone.
const SAME_ORDER_MINUTES = 15;

const findRecentSameOrder = ({ customerId, customerName, totalAmount }) => {
  const since = Date.now() - SAME_ORDER_MINUTES * 60 * 1000;
  const name = customerName.trim().toLowerCase();

  return (
    (getQueryData(DELIVERIES_KEY) || []).find((order) => {
      const when = new Date(order.createdAt || order.deliveryDate || 0).getTime();
      if (when < since || Number(order.totalAmount) !== Number(totalAmount)) return false;

      return customerId
        ? order.customer?._id === customerId
        : Boolean(name) && (order.customer?.name || "").trim().toLowerCase() === name;
    }) || null
  );
};

// Orders, newest first: from the server, or the saved list offline.
const loadOrders = async ({ customerId, limit }) => {
  try {
    return (await getDeliveries({ customerId, limit })).data || [];
  } catch {
    const saved = getQueryData(DELIVERIES_KEY) || [];
    return (customerId ? saved.filter((order) => order.customer?._id === customerId) : saved).slice(0, limit);
  }
};

// The weights ordered most often (a tie goes to the more recent one). With
// `chickens`, only purchases of that many chickens count.
const commonKgs = (orders, chickens = 0, count = 4) => {
  const tally = new Map();

  orders.forEach((order, index) => {
    (order?.items || []).forEach((item) => {
      const kg = Math.round(Number(item.kg || 0) * 100) / 100;
      if (kg <= 0) return;
      if (chickens > 0 && Number(item.quantity || 1) !== chickens) return;
      const row = tally.get(kg) || { kg, times: 0, newest: index };
      row.times += 1;
      tally.set(kg, row);
    });
  });

  return [...tally.values()]
    .sort((a, b) => b.times - a.times || a.newest - b.newest)
    .slice(0, count)
    .map((row) => row.kg);
};

const chickenItemOf = (order) => (order?.items || []).find((item) => Number(item.kg || 0) > 0) || null;

// Picking a customer with money pending: a phone notification in the Android
// app (drops down like any other app's), else a message at the top of the page.
// They owe you (earlier orders), or you owe them (a balance to give back / use).
const showMoneyToast = async (customer) => {
  const owes = Number(customer?.totalCredit || 0);
  const owedToThem = Number(customer?.customerCreditBalance || 0);
  const name = customer?.name || "This customer";

  if (owes <= 0 && owedToThem <= 0) {
    toast.dismiss("customer-money");
    clearCustomerAlert();
    return;
  }

  const lines = [
    owes > 0 && { tone: "warning", icon: AlertCircleIcon, title: `${name} owes you ${formatCurrency(owes)}`, text: "From earlier orders. Ask for it today." },
    owedToThem > 0 && { tone: "accent", icon: GiftIcon, title: `You owe ${name} ${formatCurrency(owedToThem)}`, text: "Give it back, or take it off this bill." },
  ].filter(Boolean);

  const notified = await showCustomerAlert({
    title: lines.map((line) => line.title).join(" · "),
    body: lines.map((line) => line.text).join(" "),
  });

  if (notified) {
    toast.dismiss("customer-money");
    return;
  }

  toast.custom(
    (t) => (
      <button
        type="button"
        onClick={() => toast.dismiss(t.id)}
        className={`w-[min(92vw,26rem)] space-y-2 rounded-2xl border border-line bg-surface p-3 text-left shadow-pop transition ${t.visible ? "animate-rise" : "opacity-0"}`}
      >
        {lines.map(({ tone, icon: Icon, title, text }) => (
          <span key={title} className={`flex items-start gap-3 rounded-xl p-3 ${tone === "warning" ? "bg-warning-soft" : "bg-accent-soft"}`}>
            <Icon size={20} className={`mt-0.5 shrink-0 ${tone === "warning" ? "text-warning" : "text-accent"}`} />
            <span className="min-w-0">
              <span className={`block font-semibold ${tone === "warning" ? "text-warning" : "text-accent"}`}>{title}</span>
              <span className="block text-sm text-muted">{text}</span>
            </span>
          </span>
        ))}
        <span className="block text-center text-xs text-subtle">Tap or swipe to close</span>
      </button>
    ),
    { id: "customer-money", duration: 8000 },
  );

  // A short buzz on phones that support it.
  navigator.vibrate?.(60);
};

// Typical weight of one chicken (the middle value), from past purchases.
// Needs a few purchases to be worth trusting.
const kgPerChicken = (orders, minimum = 1) => {
  const each = orders
    .flatMap((order) => order?.items || [])
    .filter((item) => Number(item.kg || 0) > 0)
    .map((item) => Number(item.kg) / Math.max(1, Number(item.quantity || 1)))
    .sort((a, b) => a - b);

  if (each.length < minimum || each.length === 0) return 0;
  const half = Math.floor(each.length / 2);
  return each.length % 2 ? each[half] : (each[half - 1] + each[half]) / 2;
};

// No past order with this many chickens: estimate from one chicken's weight,
// with a lighter and a heavier choice around it (nearest 0.25 kg).
const estimatedKgs = (perChicken, chickens) => {
  const quarter = (value) => Math.round(value * 4) / 4;
  const middle = quarter(perChicken * chickens);
  return [middle - 0.5, middle, middle + 0.5].filter((kg) => kg > 0);
};

export default function NewDelivery() {
  const router = useRouter();
  const { addDelivery } = useDeliveryActions();

  // Focus the name box after the + burst (bottom bar) has played, so the
  // keyboard doesn't cover it the moment the form opens.
  const nameInputRef = useRef(null);
  useEffect(() => {
    const timer = setTimeout(() => nameInputRef.current?.focus(), 500);
    return () => clearTimeout(timer);
  }, []);

  // Rendered only on the client (after AuthGate), so reading storage here is safe.
  const [todayRate, setTodayRate] = useState(() =>
    typeof window === "undefined" ? null : getTodayRate(),
  );
  const [form, setForm] = useState(() => ({
    customerName: "",
    phone: "",
    place: "",
    totalAmount: "",
    kg: "",
    rate: todayRate ? String(todayRate) : "",
    chickenCount: "1",
  }));
  const [amountMode, setAmountMode] = useState("manual");
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  // Empty name box: every saved customer, A to Z, to pick from.
  const { data: savedCustomers } = useQuery("customers", async () => (await getCustomers()) || [], { staleTime: 60000 });
  const allCustomers = useMemo(
    () => [...(savedCustomers || [])].sort((a, b) => String(a.name).localeCompare(String(b.name))).slice(0, 200),
    [savedCustomers],
  );
  // The name being searched now: a slow reply for older typing is ignored.
  const latestSearch = useRef("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [lastOrder, setLastOrder] = useState(null);
  // Quick kg picks: this customer's usual weights, else the most ordered overall.
  const [allOrders, setAllOrders] = useState([]);
  const [customerOrders, setCustomerOrders] = useState({ id: null, orders: [] });

  useEffect(() => {
    let cancelled = false;
    loadOrders({ limit: 200 }).then((orders) => !cancelled && setAllOrders(orders));
    return () => {
      cancelled = true;
    };
  }, []);
  // A same-looking order saved a few minutes ago: ask before saving again.
  const [duplicate, setDuplicate] = useState(null);
  // Voice works in the Android app only; known after the first render.
  const [voiceReady, setVoiceReady] = useState(false);
  const [listening, setListening] = useState(false);
  const { data: placeData } = usePlaces();
  const places = placeData?.places || [];

  const kg = Number(form.kg || 0);
  const kgPicks = useMemo(() => {
    const chickens = Math.max(0, Math.floor(Number(form.chickenCount || 0)));
    const own = selectedCustomer && customerOrders.id === selectedCustomer._id ? customerOrders.orders : [];
    const firstName = (selectedCustomer?.name || "This customer").split(" ")[0];
    const forCount = chickens > 0 ? ` for ${plural(chickens, "chicken")}` : "";

    // Best match first: this customer with this many chickens, then everyone
    // with this many chickens, then this customer's / everyone's usual weights.
    const perChicken = kgPerChicken(own, 3) || kgPerChicken(allOrders);
    const options = [
      { kgs: commonKgs(own, chickens), label: `${firstName} usually takes${forCount}` },
      { kgs: commonKgs(allOrders, chickens), label: `Most ordered${forCount}` },
      ...(chickens > 1 && perChicken > 0
        ? [{ kgs: estimatedKgs(perChicken, chickens), label: `Estimate${forCount} (about ${Math.round(perChicken * 100) / 100} kg each)` }]
        : []),
      { kgs: commonKgs(own), label: `${firstName} usually takes` },
      { kgs: commonKgs(allOrders), label: "Most ordered weights" },
    ];

    return options.find((option) => option.kgs.length > 0) || { kgs: [], label: "" };
  }, [form.chickenCount, selectedCustomer, customerOrders, allOrders]);
  const rate = Number(form.rate || 0);
  const chickenCount = Number(form.chickenCount || 0);
  const cuttingCharge = getCuttingCharge(chickenCount);
  const deliveryCharge = amountMode === "chicken" ? DELIVERY_CHARGE : 0;
  // No weight or rate yet → no bill (cutting + delivery alone isn't an order).
  const chickenReady = kg > 0 && rate > 0 && chickenCount > 0;
  const chickenSubtotal = chickenReady ? kg * rate + cuttingCharge + deliveryCharge : 0;
  const chickenAmount = roundCashAmount(chickenSubtotal);
  const roundingAdjustment = chickenAmount - chickenSubtotal;
  const totalAmount = amountMode === "chicken" ? chickenAmount : Number(form.totalAmount || 0);
  const previousCredit = Number(selectedCustomer?.totalCredit || 0);
  const customerCreditBalance = Number(selectedCustomer?.customerCreditBalance || 0);

  const handleChange = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  };

  const handleNumericChange = (event, { integer = false } = {}) => {
    const nextValue = event.target.value;
    const numericPattern = integer ? /^\d*$/ : /^\d*\.?\d*$/;

    if (!numericPattern.test(nextValue)) {
      return;
    }

    setForm((current) => ({ ...current, [event.target.name]: nextValue }));
  };

  const handleCustomerSearch = async (value) => {
    setForm((current) => ({ ...current, customerName: value }));
    setSelectedCustomer(null);
    latestSearch.current = value;

    if (!value.trim()) {
      setSuggestions(allCustomers);
      setShowSuggestions(true);
      return;
    }

    let found;
    try {
      found = (await searchCustomers(value)).data || [];
    } catch (error) {
      console.error(error);
      found = searchSavedCustomers(value);
    }

    if (latestSearch.current !== value) return;
    setSuggestions(found);
    setShowSuggestions(true);
  };

  const showCustomerList = () => {
    if (!form.customerName.trim()) setSuggestions(allCustomers);
    setShowSuggestions(true);
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- native check, client only
    setVoiceReady(canUseVoice());
  }, []);

  // "Ummer 2 kilo 3 chicken Mankulam" → customer, weight, chickens, place.
  // "Arafath 320 rupees" → customer and amount.
  const speakOrder = async () => {
    let guesses;
    setListening(true);
    try {
      guesses = await listenAll("Say name, kilo or amount, and place");
    } catch (error) {
      toast.error(getErrorMessage(error, "Voice typing doesn't work on this phone."));
      return;
    } finally {
      setListening(false);
    }
    if (guesses.length === 0) return;

    // The speech app gives several guesses: use the one that fits a saved
    // customer / place best, and match names by sound ("Umar chaya kada"
    // finds "Ummer Chayakada").
    const saved = savedCustomers || getQueryData("customers") || [];
    const best = pickBestHearing(guesses, { places, customers: saved });
    const heard = best.text;
    const said = best.order;

    if (said.name) {
      let matches = best.matches;
      if (matches.length === 0) {
        // Not in the saved list (e.g. not loaded yet): ask the server.
        try {
          matches = matchCustomers(said.name, (await searchCustomers(said.name)).data || []);
        } catch {
          matches = matchCustomers(said.name, searchSavedCustomers(said.name));
        }
      }

      if (isClearMatch(matches)) {
        selectCustomer(matches[0].customer);
      } else {
        // Close call or nobody: show the name with the best fits to pick from.
        setSelectedCustomer(null);
        setLastOrder(null);
        setForm((current) => ({ ...current, customerName: said.name, phone: "" }));
        setSuggestions(matches.map((row) => row.customer));
        setShowSuggestions(matches.length > 0);
      }
    }

    if (said.place) {
      setForm((current) => ({ ...current, place: said.place.name }));
    }

    if (said.kg) {
      setAmountMode("chicken");
      setForm((current) => ({
        ...current,
        kg: String(said.kg),
        chickenCount: String(said.chickens || current.chickenCount || 1),
      }));
    } else if (said.amount) {
      setAmountMode("manual");
      setForm((current) => ({ ...current, totalAmount: String(said.amount) }));
    }

    toast.success(`Heard: “${heard}”`, { duration: 4000 });
  };

  // A number picked from the phone's contacts: if a saved customer has it,
  // choose that customer; otherwise fill the phone (and the name if empty).
  const pickedContact = async ({ name, phone }) => {
    const key = phoneKey(phone);
    const samePhone = (customer) => phoneKey(customer.phone) === key;
    let existing = null;

    if (key.length === 10) {
      try {
        existing = ((await searchCustomers(key)).data || []).find(samePhone) || null;
      } catch {
        existing = (getQueryData("customers") || []).find(samePhone) || null;
      }
    }

    if (existing) {
      selectCustomer(existing);
      toast.success(`${existing.name} is already saved`);
      return;
    }

    setForm((current) => ({ ...current, phone, customerName: current.customerName.trim() ? current.customerName : name }));
  };

  // Fill name, phone and place from the customer (an old spelling of a place,
  // e.g. "knprm", becomes the place name; saving the order updates the customer).
  const selectCustomer = (customer, { repeat = false } = {}) => {
    setSelectedCustomer(customer);
    showMoneyToast(customer);
    setForm((current) => ({
      ...current,
      customerName: customer.name || "",
      phone: customer.phone || "",
      place: findPlace(places, customer.place)?.name || customer.place || "",
    }));
    setShowSuggestions(false);
    setLastOrder(null);

    loadOrders({ customerId: customer._id, limit: 50 }).then((orders) => {
      const order = orders[0] || null;
      setLastOrder(order);
      setCustomerOrders({ id: customer._id, orders });
      if (repeat && order) repeatOrder(order);
    });
  };

  // "Same as last time": weight and chickens again at today's rate, or the same amount.
  const repeatOrder = (order) => {
    const item = chickenItemOf(order);

    if (item) {
      const savedRate = getTodayRate();
      setAmountMode("chicken");
      setForm((current) => ({
        ...current,
        kg: String(item.kg),
        chickenCount: String(item.quantity || 1),
        rate: String(savedRate || item.pricePerKg || current.rate || ""),
      }));
    } else {
      setAmountMode("manual");
      setForm((current) => ({ ...current, totalAmount: String(Number(order.totalAmount || 0)) }));
    }
  };

  // Opened from a customer's page: /deliveries/new?customer=<id>&repeat=1
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get("customer");

    if (!id) {
      return;
    }

    const saved = (getQueryData("customers") || []).find((customer) => customer._id === id);
    const pick = (customer) => customer && selectCustomer(customer, { repeat: params.get("repeat") === "1" });

    if (saved) {
      pick(saved);
    } else {
      getCustomer(id).then((result) => pick(result?.data || result)).catch((error) => console.error(error));
    }
    // Run once on open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleTodayRateChange = (nextRate) => {
    setTodayRate(nextRate);

    if (nextRate) {
      setForm((current) => ({ ...current, rate: String(nextRate) }));
    }
  };

  const clearCustomer = () => {
    setSelectedCustomer(null);
    setLastOrder(null);
    latestSearch.current = "";
    setForm((current) => ({ ...current, customerName: "", phone: "", place: "" }));
    // Back to the full list, not the last search ("ummer chayakada" only).
    setSuggestions(allCustomers);
    clearCustomerAlert();
    toast.dismiss("customer-money");
    setTimeout(() => nameInputRef.current?.focus(), 0);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (totalAmount <= 0) {
      toast.error("Enter the order amount.");
      return;
    }

    if (!form.place.trim()) {
      toast.error("Choose the place");
      return;
    }

    if (amountMode === "chicken" && (kg <= 0 || rate <= 0 || chickenCount <= 0)) {
      toast.error("Enter the kg, rate per kg and number of chickens.");
      return;
    }

    const same = findRecentSameOrder({
      customerId: selectedCustomer?._id,
      customerName: form.customerName,
      totalAmount,
    });

    if (same) {
      setDuplicate(same);
      return;
    }

    saveOrder();
  };

  const saveOrder = async () => {
    setDuplicate(null);

    try {
      setLoading(true);

      const saved = await addDelivery({
        customerId: selectedCustomer?._id,
        customerName: form.customerName.trim(),
        phone: form.phone.trim(),
        place: form.place.trim(),
        totalAmount,
        items:
          amountMode === "chicken"
            ? [
                {
                  name: "Chicken",
                  kg,
                  quantity: chickenCount,
                  pricePerKg: rate,
                  cuttingCharge,
                  deliveryCharge,
                  amount: totalAmount,
                },
              ]
            : [],
      });

      if (saved?.offline) {
        toast.success("No internet: saved on phone. It uploads by itself.", { duration: 4000 });
      } else {
        toast.success("Delivery saved");
      }
      // Replace the form in history: back from the list must not reopen it.
      router.replace("/deliveries");
    } catch (error) {
      console.error(error);
      toast.error(getErrorMessage(error, "Couldn't save the delivery. Try again."));
    } finally {
      setLoading(false);
    }
  };

  return (
    // form-burst: the form grows out of the bottom-bar + button (globals.css).
    <Page width="max-w-xl" className="form-burst">
      <PageHeader
        title="New delivery"
        back
        actions={
          voiceReady && (
            <Button size="sm" variant="soft" icon={MicIcon} onClick={speakOrder} loading={listening} loadingText="Listening">
              Speak
            </Button>
          )
        }
      />

      <form onSubmit={handleSubmit} className="space-y-4">
        <Card>
          <CardHeader title="Customer" icon={UserIcon} />
          <div className="space-y-4 p-4">
            {selectedCustomer ? (
              <div className="flex items-center gap-3 rounded-xl border border-brand bg-brand-soft p-3">
                <Avatar name={selectedCustomer.name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-ink">{selectedCustomer.name}</p>
                  <p className="truncate text-sm text-muted">
                    {[selectedCustomer.phone, selectedCustomer.place].filter(Boolean).join(" · ") ||
                      "Existing customer"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={clearCustomer}
                  aria-label="Choose a different customer"
                  className="grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface"
                >
                  <XIcon size={18} />
                </button>
              </div>
            ) : (
              <div className="relative">
                <Field label="Customer name" hint="Start typing to pick an existing customer">
                  <Input
                    value={form.customerName}
                    onChange={(event) => handleCustomerSearch(event.target.value)}
                    onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
                    onFocus={showCustomerList}
                    required
                    autoComplete="off"
                    ref={nameInputRef}
                    placeholder="e.g. Kutti"
                  />
                </Field>

                {showSuggestions && suggestions.length > 0 && (
                  <div className="absolute inset-x-0 top-[76px] z-20 max-h-72 overflow-y-auto rounded-xl border border-line bg-surface shadow-pop">
                    {suggestions.map((customer) => (
                      <button
                        key={customer._id}
                        type="button"
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => selectCustomer(customer)}
                        className="flex w-full items-center gap-3 border-b border-line px-3 py-2.5 text-left transition last:border-b-0 hover:bg-surface-2"
                      >
                        <Avatar name={customer.name} className="size-9 text-xs" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold text-ink">{customer.name}</span>
                          <span className="block truncate text-sm text-muted">
                            {[customer.phone, customer.place].filter(Boolean).join(" · ") || "No details"}
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Phone" optional>
                <PhoneInput
                  name="phone"
                  value={form.phone}
                  onChange={handleChange}
                  onPick={pickedContact}
                  placeholder="For WhatsApp bills"
                />
              </Field>
              <PlacePicker
                value={form.place}
                onChange={(place) => setForm((current) => ({ ...current, place }))}
                hint={selectedCustomer ? `Changing it also updates ${selectedCustomer.name}'s place` : undefined}
              />
            </div>

            {lastOrder && (
              <div className="flex items-center gap-3 rounded-xl border border-line bg-surface-2 p-3">
                <span className="min-w-0 flex-1">
                  <span className="block text-sm text-muted">Last order · {formatDate(lastOrder.deliveryDate || lastOrder.createdAt)}</span>
                  <span className="block truncate font-semibold text-ink">
                    {chickenItemOf(lastOrder)
                      ? `${chickenItemOf(lastOrder).kg} kg · ${plural(chickenItemOf(lastOrder).quantity || 1, "chicken")} · ${formatCurrency(lastOrder.totalAmount)}`
                      : formatCurrency(lastOrder.totalAmount)}
                  </span>
                </span>
                <Button size="sm" variant="soft" icon={RepeatIcon} onClick={() => repeatOrder(lastOrder)}>
                  Same again
                </Button>
              </div>
            )}

            {(previousCredit > 0 || customerCreditBalance > 0) && (
              <div className="space-y-2">
                {previousCredit > 0 && (
                  <p className="flex items-center gap-2.5 rounded-xl bg-warning-soft px-3 py-2.5 text-sm text-warning">
                    <AlertCircleIcon size={16} className="shrink-0" />
                    <span className="flex-1">Already owes from earlier orders</span>
                    <span className="tabular font-bold">{formatCurrency(previousCredit)}</span>
                  </p>
                )}
                {customerCreditBalance > 0 && (
                  <p className="flex items-center gap-2.5 rounded-xl bg-accent-soft px-3 py-2.5 text-sm text-accent">
                    <GiftIcon size={16} className="shrink-0" />
                    <span className="flex-1">Paid in advance</span>
                    <span className="tabular font-bold">{formatCurrency(customerCreditBalance)}</span>
                  </p>
                )}
              </div>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Amount"
            icon={Edit3Icon}
            action={<TodayRateButton rate={todayRate} onChange={handleTodayRateChange} />}
          />
          <div className="space-y-4 p-4">
            <Segmented
              label="How to enter the amount"
              value={amountMode}
              onChange={(mode) => {
                setAmountMode(mode);
                // Fill today's rate if it's set and the rate box is empty.
                const saved = getTodayRate();
                if (mode === "chicken" && saved && !form.rate) {
                  setTodayRate(saved);
                  setForm((current) => ({ ...current, rate: String(saved) }));
                }
              }}
              options={[
                { value: "manual", label: "Enter amount", icon: Edit3Icon },
                { value: "chicken", label: "Chicken by kg", icon: ScissorsIcon },
              ]}
            />

            {amountMode === "manual" ? (
              <Field label="Order amount">
                <span className="relative block">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lg font-semibold text-subtle">₹</span>
                  <Input
                    name="totalAmount"
                    {...numericProps()}
                    value={form.totalAmount}
                    onChange={handleNumericChange}
                    required
                    placeholder="0"
                    className="tabular h-14 pl-8 text-2xl font-bold"
                  />
                </span>
              </Field>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-3">
                  <Field label="Weight (kg)">
                    <Input name="kg" {...numericProps()} value={form.kg} onChange={handleNumericChange} required placeholder="0" className="tabular" />
                  </Field>
                  <Field label="Rate / kg">
                    <Input name="rate" {...numericProps()} value={form.rate} onChange={handleNumericChange} required placeholder="₹" className="tabular" />
                  </Field>
                  <Field label="Chickens">
                    <Input
                      name="chickenCount"
                      {...numericProps(true)}
                      value={form.chickenCount}
                      onChange={(event) => handleNumericChange(event, { integer: true })}
                      required
                      placeholder="1"
                      className="tabular"
                    />
                  </Field>
                </div>

                {kgPicks.kgs.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-sm text-muted">{kgPicks.label}</p>
                    <div className="flex flex-wrap gap-2">
                      {kgPicks.kgs.map((value) => {
                        const active = kg === value;
                        return (
                          <button
                            key={value}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setForm((current) => ({ ...current, kg: String(value) }))}
                            className={cn(
                              "tabular h-10 rounded-full border px-4 text-[15px] font-semibold transition active:scale-95",
                              active ? "border-brand bg-brand-soft text-brand-text" : "border-line bg-surface text-ink hover:bg-surface-2",
                            )}
                          >
                            {value} kg
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="divide-y divide-line rounded-xl bg-surface-2 px-4 py-1 text-[15px]">
                  <Row label={`${kg || 0} kg × ${formatCurrency(rate)}`} value={formatCurrency(kg * rate)} />
                  <Row label={`Cutting (${plural(chickenCount || 0, "chicken")})`} value={formatCurrency(chickenReady ? cuttingCharge : 0)} />
                  <Row label="Delivery charge" value={formatCurrency(chickenReady ? deliveryCharge : 0)} />
                  {roundingAdjustment !== 0 && (
                    <Row label="Rounded" value={formatCurrency(roundingAdjustment)} tone="brand" />
                  )}
                </div>
              </>
            )}
          </div>
        </Card>

        {/* Pinned to the bottom (the nav bar hides on this page) so Save is always in reach. */}
        <div className="sticky bottom-[var(--bottom-bar-offset)] z-20">
          <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3 shadow-pop">
            <div className="min-w-0 flex-1 pl-1">
              <p className="text-sm text-muted">Total</p>
              <p className="tabular truncate text-2xl font-bold text-ink">{formatCurrency(totalAmount)}</p>
              {amountMode === "chicken" && !chickenReady && (
                <p className="text-xs text-subtle">Enter weight and rate</p>
              )}
            </div>
            <Button
              type="submit"
              size="lg"
              icon={CheckIcon}
              loading={loading}
              loadingText="Saving delivery"
              busyAnimation="deliver"
              aria-label="Save delivery"
              disabled={totalAmount <= 0 || (amountMode === "chicken" && !chickenReady)}
            >
              Save delivery
            </Button>
          </div>
        </div>
      </form>

      <ConfirmDialog
        open={Boolean(duplicate)}
        tone="warning"
        title="Already saved this one?"
        description={
          duplicate
            ? `${duplicate.customer?.name || "This customer"} already has a ${formatCurrency(duplicate.totalAmount)} order from ${formatTime(duplicate.createdAt || duplicate.deliveryDate)}. Save another one?`
            : ""
        }
        confirmLabel="Save again"
        cancelLabel="Don't save"
        onClose={() => setDuplicate(null)}
        onConfirm={saveOrder}
      />
    </Page>
  );
}
