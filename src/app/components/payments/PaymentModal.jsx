"use client";

import UpiQr from "./UpiQr";
import { useMemo, useState } from "react";
import {
  AlertCircleIcon,
  BookOpenIcon,
  CheckCircleIcon,
  ClockIcon,
  CornerUpLeftIcon,
  CreditCardIcon,
  RupeeIcon,
  GiftIcon,
  PlusIcon,
  ShuffleIcon,
  SmartphoneIcon,
  UserIcon,
  XIcon,
} from "@/app/components/ui/icons";
import { FcGoogle } from "react-icons/fc";

import { canPickContact, pickContactPhone, tidyPhone } from "@/utils/contactPicker";
import { roundCashAmountDown, roundCashAmountUp } from "@/utils/paymentMath";
import { formatCurrency } from "@/utils/format";
import { Button, Segmented, Sheet, cn, inputClass } from "../ui/kit";

const methodStyles = {
  CASH: "border-success bg-success-soft text-success",
  GPAY: "border-info bg-info-soft text-info",
  MIXED: "border-accent bg-accent-soft text-accent",
  SHOP_CREDIT: "border-danger bg-danger-soft text-danger",
  GPAY_LATER: "border-info bg-info-soft text-info",
  CUSTOMER_CREDIT: "border-accent bg-accent-soft text-accent",
};

// The two kinds of "pay later", picked after tapping Pay later.
const payLaterKinds = [
  { value: "SHOP_CREDIT", label: "Shop pay later", icon: ClockIcon, helper: "Add to their due" },
  { value: "GPAY_LATER", label: "GPay later", icon: FcGoogle, helper: "They'll send it by GPay" },
];

// Old pending for someone else: who it is for. The last names used come first.
const OLD_DUE_KEY = "oldDueFor:recent";
const OLD_DUE_DEFAULTS = ["Shop", "Father"];

const readRecentOldDueFor = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(OLD_DUE_KEY) || "[]");
    return [...new Set([...(Array.isArray(saved) ? saved : []), ...OLD_DUE_DEFAULTS])].slice(0, 6);
  } catch {
    return OLD_DUE_DEFAULTS;
  }
};

const rememberOldDueFor = (name) => {
  const clean = String(name || "").trim();
  if (!clean) return;
  try {
    const saved = JSON.parse(localStorage.getItem(OLD_DUE_KEY) || "[]");
    const list = [clean, ...(Array.isArray(saved) ? saved : []).filter((item) => item !== clean)].slice(0, 6);
    localStorage.setItem(OLD_DUE_KEY, JSON.stringify(list));
  } catch {
    // Not saved; the list just won't remember it.
  }
};

// Change given back now, rounded down to ₹10 (205 → 200), when the extra
// isn't already a round amount.
const roundedChange = (extra) => {
  const down = Math.floor(extra / 10) * 10;
  return down > 0 && down < extra ? String(down) : "";
};

const MethodButton = ({ item, active, onClick }) => {
  const Icon = item.icon;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "relative flex min-h-[72px] flex-col items-start justify-center rounded-xl border-2 px-3 py-2 text-left transition active:scale-[0.98]",
        active ? methodStyles[item.value] : "border-line bg-surface text-ink hover:bg-surface-2",
      )}
    >
      <span className="flex items-center gap-2 text-[15px] font-semibold">
        <Icon size={18} className="shrink-0" />
        {item.label}
      </span>
      <span className={cn("mt-0.5 text-xs", active ? "opacity-80" : "text-subtle")}>
        {item.helper}
      </span>
      {/* On the corner, so it never covers a long label. */}
      {active && <CheckCircleIcon className="absolute -right-1.5 -top-1.5 rounded-full bg-surface" size={20} />}
    </button>
  );
};

const MoneyInput = ({ label, value, onChange, autoFocus, large = false }) => (
  <label className="block">
    <span className="mb-1.5 block text-sm font-semibold text-ink">{label}</span>
    <span className="relative block">
      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-semibold text-subtle">
        ₹
      </span>
      <input
        type="text"
        inputMode="decimal"
        pattern="[0-9]*[.]?[0-9]*"
        value={value}
        onChange={onChange}
        onWheel={(event) => event.currentTarget.blur()}
        onFocus={(event) => event.currentTarget.select()}
        autoFocus={autoFocus}
        placeholder="0"
        className={cn(
          inputClass,
          "tabular pl-8 font-bold",
          large ? "h-14 text-2xl" : "text-lg",
        )}
      />
    </span>
  </label>
);

export default function PaymentModal({ open, order, onClose, onSubmit, loading = false }) {
  const totalAmount = Number(order?.totalAmount || 0);
  const alreadyPaid = Number(order?.paidAmount || 0);
  const dueAmount = Math.max(0, Number(order?.creditAmount ?? totalAmount - alreadyPaid));
  const basePayableAmount = dueAmount > 0 ? dueAmount : totalAmount;
  const customerCreditBalance = Number(order?.customer?.customerCreditBalance || 0);
  // The customer's open balance includes this order; show only the rest.
  const previousShopCredit = Math.max(
    0,
    Number(order?.customer?.totalCredit || 0) - (order?.paymentStatus === "PAID" ? 0 : dueAmount),
  );
  const orderCustomerCredit = Number(order?.customerCredit || 0);
  const [method, setMethod] = useState("CASH");
  const [roundingMode, setRoundingMode] = useState("EXACT");
  const [receivedAmount, setReceivedAmount] = useState(String(basePayableAmount || ""));
  const [cashAmount, setCashAmount] = useState("");
  const [gpayAmount, setGpayAmount] = useState(String(basePayableAmount || ""));
  const [extraAction, setExtraAction] = useState("CHANGE");
  // "Gave less change": the change handed back now; the rest stays to give.
  const [changeGivenNow, setChangeGivenNow] = useState("");
  // Old pending for someone else, paid along with this order.
  const [oldDueOpen, setOldDueOpen] = useState(false);
  const [oldDueAmount, setOldDueAmount] = useState("");
  const [oldDueFor, setOldDueFor] = useState("");
  const [oldDueNames, setOldDueNames] = useState(OLD_DUE_DEFAULTS);
  // GPay later: their number, asked only when the customer has none saved.
  // It is saved as the customer's phone number.
  const savedPhone = String(order?.customer?.phone || "").trim();
  const [gpayPhone, setGpayPhone] = useState("");
  const gpayPhoneClean = tidyPhone(gpayPhone);
  const gpayPhoneInvalid = gpayPhone.trim() !== "" && gpayPhoneClean.replace(/\D/g, "").length < 10;
  const [stateOrderId, setStateOrderId] = useState(order?._id);
  const roundedDownAmount = roundCashAmountDown(basePayableAmount);
  const roundedUpAmount = roundCashAmountUp(basePayableAmount);
  const payableAmount =
    roundingMode === "DOWN"
      ? roundedDownAmount
      : roundingMode === "UP"
        ? roundedUpAmount
        : basePayableAmount;
  const roundingAdjustment = payableAmount - basePayableAmount;
  const roundingEnabled = roundingMode !== "EXACT";
  const roundedTotalAmount = roundingEnabled ? alreadyPaid + payableAmount : null;
  const usableCustomerCredit = Math.min(customerCreditBalance, payableAmount);
  const canUseCustomerCredit = usableCustomerCredit > 0;
  const canRound = roundedDownAmount !== basePayableAmount || roundedUpAmount !== basePayableAmount;

  if (open && order?._id && stateOrderId !== order._id) {
    setStateOrderId(order._id);
    setMethod("CASH");
    setRoundingMode("EXACT");
    setExtraAction("CHANGE");
    setReceivedAmount(String(basePayableAmount || ""));
    setCashAmount("");
    setGpayAmount(String(basePayableAmount || ""));
    setGpayPhone("");
    setChangeGivenNow("");
    setOldDueOpen(false);
    setOldDueAmount("");
    setOldDueFor("");
  }

  const paymentMethods = useMemo(
    () => [
      { value: "CASH", label: "Cash", icon: RupeeIcon, helper: "Paid in cash" },
      { value: "GPAY", label: "GPay", icon: SmartphoneIcon, helper: "Paid online" },
      { value: "MIXED", label: "Cash + GPay", icon: ShuffleIcon, helper: "Split payment" },
      // GPay later is chosen inside Pay later (see payLaterKinds).
      { value: "SHOP_CREDIT", label: "Pay later", icon: ClockIcon, helper: "No money now" },
      ...(canUseCustomerCredit
        ? [
            {
              value: "CUSTOMER_CREDIT",
              label: "Use advance",
              icon: GiftIcon,
              helper: `${formatCurrency(usableCustomerCredit)} available`,
            },
          ]
        : []),
    ],
    [canUseCustomerCredit, usableCustomerCredit],
  );

  // Pay later / GPay later: nothing is received now.
  const noMoneyNow = method === "SHOP_CREDIT" || method === "GPAY_LATER";

  const displayReceivedAmount =
    method === "CUSTOMER_CREDIT"
      ? usableCustomerCredit
      : noMoneyNow
        ? 0
        : method === "MIXED"
          ? Number(cashAmount || 0) + Number(gpayAmount || 0)
          : Number(receivedAmount || 0);

  // Old pending is only taken with money in hand (cash / GPay).
  const takesMoney = ["CASH", "GPAY", "MIXED"].includes(method);
  const oldDue = takesMoney && oldDueOpen ? Math.max(0, Number(oldDueAmount || 0)) : 0;
  // What is left for this order once the old pending is taken off.
  const billReceivedAmount = Math.max(0, displayReceivedAmount - oldDue);

  const remainingDue = Math.max(payableAmount - billReceivedAmount, 0);
  const extraAmount = Math.max(billReceivedAmount - payableAmount, 0);
  const givenNow = Math.min(Number(changeGivenNow || 0), extraAmount);
  const changeStillToGive = extraAction === "PART" ? Math.max(0, extraAmount - givenNow) : 0;
  const isPartialCashPayment =
    method !== "CUSTOMER_CREDIT" &&
    !noMoneyNow &&
    billReceivedAmount > 0 &&
    billReceivedAmount < payableAmount;
  const canSubmit =
    (noMoneyNow || method === "CUSTOMER_CREDIT" || billReceivedAmount > 0) &&
    !(method === "GPAY_LATER" && gpayPhoneInvalid) &&
    !(oldDue > 0 && displayReceivedAmount <= oldDue);

  // Adding old pending raises "amount received" by the same amount, unless
  // it was already typed in by hand.
  const shiftReceived = (fromOldDue, toOldDue) => {
    const delta = toOldDue - fromOldDue;
    if (!delta) return;

    if (method === "MIXED") {
      if (Number(cashAmount || 0) + Number(gpayAmount || 0) === payableAmount + fromOldDue) {
        setCashAmount(String(Math.max(0, Number(cashAmount || 0) + delta) || ""));
      }
    } else if (Number(receivedAmount || 0) === payableAmount + fromOldDue) {
      setReceivedAmount(String(payableAmount + toOldDue || ""));
    }
  };

  const openOldDue = () => {
    setOldDueNames(readRecentOldDueFor());
    setOldDueOpen(true);
  };

  const closeOldDue = () => {
    shiftReceived(oldDue, 0);
    setOldDueOpen(false);
    setOldDueAmount("");
    setOldDueFor("");
  };

  const handleOldDueAmount = (event) => {
    const nextValue = event.target.value;
    if (!/^\d*\.?\d*$/.test(nextValue)) return;
    shiftReceived(oldDue, Math.max(0, Number(nextValue || 0)));
    setOldDueAmount(nextValue);
  };

  const handleExtraAction = (nextAction) => {
    setExtraAction(nextAction);
    if (nextAction === "PART" && changeGivenNow === "") {
      setChangeGivenNow(roundedChange(extraAmount));
    }
  };

  const handleMethodChange = (nextMethod) => {
    setMethod(nextMethod);

    if (nextMethod === "CUSTOMER_CREDIT") {
      setReceivedAmount(usableCustomerCredit);
      return;
    }

    if (nextMethod === "SHOP_CREDIT" || nextMethod === "GPAY_LATER") {
      setReceivedAmount("");
      return;
    }

    // Old pending already entered stays part of what they hand over.
    const withOldDue = payableAmount + (oldDueOpen ? Math.max(0, Number(oldDueAmount || 0)) : 0);

    if (nextMethod === "MIXED") {
      setCashAmount("");
      setGpayAmount(String(withOldDue || ""));
      setReceivedAmount(String(withOldDue || ""));
      return;
    }

    setReceivedAmount(String(withOldDue || ""));
  };

  const updateMoneyValue = (setter) => (event) => {
    const nextValue = event.target.value;

    if (/^\d*\.?\d*$/.test(nextValue)) {
      setter(nextValue);
    }
  };

  const setPaymentInputAmount = (nextAmount) => {
    if (method === "MIXED") {
      setCashAmount("");
      setGpayAmount(String(nextAmount || ""));
    } else if (!["CUSTOMER_CREDIT", "SHOP_CREDIT", "GPAY_LATER"].includes(method)) {
      setReceivedAmount(String(nextAmount || ""));
    }
  };

  const handleRoundingModeChange = (nextRoundingMode) => {
    const nextPayableAmount =
      nextRoundingMode === "DOWN"
        ? roundedDownAmount
        : nextRoundingMode === "UP"
          ? roundedUpAmount
          : basePayableAmount;

    setRoundingMode(nextRoundingMode);
    setPaymentInputAmount(nextPayableAmount);
  };

  const getAppliedSplitAmounts = () => {
    // Old pending comes out of the cash first, then GPay.
    const rawCash = Number(cashAmount || 0);
    const rawCashAmount = Math.max(0, rawCash - oldDue);
    const rawGpayAmount = Math.max(0, Number(gpayAmount || 0) - Math.max(0, oldDue - rawCash));
    const appliedAmount =
      extraAmount > 0 && extraAction === "CHANGE"
        ? payableAmount
        : extraAmount > 0 && extraAction === "PART"
          ? billReceivedAmount - givenNow
          : billReceivedAmount;
    const appliedCashAmount = Math.min(rawCashAmount, appliedAmount);
    const appliedGpayAmount = Math.min(rawGpayAmount, Math.max(appliedAmount - appliedCashAmount, 0));

    return { cashAmount: appliedCashAmount, gpayAmount: appliedGpayAmount };
  };

  const handleSubmit = () => {
    if (!canSubmit) {
      return;
    }

    const splitAmounts =
      method === "MIXED" ? getAppliedSplitAmounts() : { cashAmount: 0, gpayAmount: 0 };

    if (oldDue > 0) {
      rememberOldDueFor(oldDueFor);
    }

    onSubmit({
      method,
      receivedAmount: billReceivedAmount,
      ...splitAmounts,
      extraAction,
      changeGivenNow: extraAction === "PART" ? givenNow : 0,
      ...(oldDue > 0 ? { oldDueAmount: oldDue, oldDueFor: oldDueFor.trim() } : {}),
      totalAmount: payableAmount,
      roundedTotalAmount,
      deliveryId: order._id,
      customerId: order.customer?._id,
      creditAmount: usableCustomerCredit,
      ...(method === "GPAY_LATER" && !savedPhone && gpayPhoneClean ? { phone: gpayPhoneClean } : {}),
    });
  };

  if (!open || !order) {
    return null;
  }

  const submitLabel =
    method === "SHOP_CREDIT"
      ? "Save as pay later"
      : method === "GPAY_LATER"
        ? "Save as GPay later"
        : method === "CUSTOMER_CREDIT"
        ? `Use ${formatCurrency(usableCustomerCredit)} advance`
        : isPartialCashPayment
          ? `Receive part ${formatCurrency(displayReceivedAmount)}`
          : `Receive ${formatCurrency(displayReceivedAmount)}`;
  const busyLabel =
    noMoneyNow
      ? "Saving"
      : method === "CUSTOMER_CREDIT"
        ? "Using advance"
        : `Receiving ${formatCurrency(displayReceivedAmount)}`;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      dismissable={!loading}
      title="Collect payment"
      subtitle={`${order.customer?.name || "Unknown customer"} · ${order.invoiceNumber || ""}`}
      footer={
        <div className="space-y-3">
          <div className="flex items-center justify-between text-[15px]">
            {extraAmount > 0 && method !== "CUSTOMER_CREDIT" ? (
              <>
                <span className="text-muted">
                  {extraAction === "CHANGE"
                    ? "Give back change"
                    : extraAction === "PART"
                      ? "Change still to give"
                      : "Keep as their advance"}
                </span>
                <span className="tabular font-bold text-accent">
                  {formatCurrency(extraAction === "PART" ? changeStillToGive : extraAmount)}
                </span>
              </>
            ) : (
              <>
                <span className="text-muted">
                  {method === "SHOP_CREDIT" ? "Added to their due" : method === "GPAY_LATER" ? "Waiting on GPay" : remainingDue > 0 ? "Still due after this" : "Fully paid"}
                </span>
                <span
                  className={cn(
                    "tabular font-bold",
                    noMoneyNow || remainingDue > 0 ? "text-warning" : "text-success",
                  )}
                >
                  {formatCurrency(noMoneyNow ? payableAmount : remainingDue)}
                </span>
              </>
            )}
          </div>
          {oldDue > 0 && (
            <div className="-mt-1 flex items-center justify-between text-sm">
              <span className="text-muted">Old pending{oldDueFor.trim() ? ` for ${oldDueFor.trim()}` : ""}</span>
              <span className="tabular font-semibold text-info">{formatCurrency(oldDue)}</span>
            </div>
          )}
          <div className="grid grid-cols-[auto_1fr] gap-3">
            <Button variant="secondary" size="lg" onClick={onClose} disabled={loading}>
              Cancel
            </Button>
            <Button
              size="lg"
              onClick={handleSubmit}
              loading={loading}
              loadingText={busyLabel}
              busyAnimation={noMoneyNow ? "save" : "receive"}
              disabled={!canSubmit}
            >
              {submitLabel}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Amount due */}
        <div className="rounded-2xl bg-surface-2 p-4 text-center">
          <p className="text-sm font-medium text-muted">Amount due</p>
          <p className="tabular mt-1 text-4xl font-bold tracking-tight text-ink">
            {formatCurrency(payableAmount)}
          </p>
          <p className="mt-1 text-sm text-subtle">
            Bill {formatCurrency(totalAmount)}
            {alreadyPaid > 0 && ` · already paid ${formatCurrency(alreadyPaid)}`}
            {roundingEnabled &&
              ` · rounded ${roundingAdjustment < 0 ? "down" : "up"} ${formatCurrency(Math.abs(roundingAdjustment))}`}
          </p>
          {canRound && (
            <Segmented
              size="sm"
              className="mt-3"
              value={roundingMode}
              onChange={handleRoundingModeChange}
              options={[
                { value: "DOWN", label: `↓ ${formatCurrency(roundedDownAmount)}` },
                { value: "EXACT", label: "Exact" },
                { value: "UP", label: `↑ ${formatCurrency(roundedUpAmount)}` },
              ]}
            />
          )}
        </div>

        {/* Things the person collecting should know */}
        {(previousShopCredit > 0 || customerCreditBalance > 0 || orderCustomerCredit > 0) && (
          <div className="space-y-2">
            {previousShopCredit > 0 && (
              <div className="flex items-center gap-2.5 rounded-xl bg-warning-soft px-3 py-2.5 text-sm text-warning">
                <AlertCircleIcon className="shrink-0" size={16} />
                <span className="flex-1">Customer already owes</span>
                <span className="tabular font-bold">{formatCurrency(previousShopCredit)}</span>
              </div>
            )}
            {customerCreditBalance > 0 && (
              <div className="flex items-center gap-2.5 rounded-xl bg-accent-soft px-3 py-2.5 text-sm text-accent">
                <GiftIcon className="shrink-0" size={16} />
                <span className="flex-1">Customer paid in advance</span>
                <span className="tabular font-bold">{formatCurrency(customerCreditBalance)}</span>
              </div>
            )}
            {orderCustomerCredit > 0 && (
              <div className="flex items-center gap-2.5 rounded-xl bg-info-soft px-3 py-2.5 text-sm text-info">
                <CornerUpLeftIcon className="shrink-0" size={16} />
                <span className="flex-1">Change still to give on this order</span>
                <span className="tabular font-bold">{formatCurrency(orderCustomerCredit)}</span>
              </div>
            )}
          </div>
        )}

        {/* How they paid */}
        <div>
          <p className="mb-2 text-sm font-semibold text-ink">How did they pay?</p>
          <div className="grid grid-cols-2 gap-2">
            {paymentMethods.map((item) => (
              <MethodButton
                key={item.value}
                item={item}
                active={method === item.value || (item.value === "SHOP_CREDIT" && method === "GPAY_LATER")}
                onClick={() => {
                  // Tapping Pay later again keeps the kind already picked.
                  if (!(item.value === "SHOP_CREDIT" && noMoneyNow)) handleMethodChange(item.value);
                }}
              />
            ))}
          </div>
        </div>

        {/* Pay later: shop's due, or the customer sends it by GPay */}
        {noMoneyNow && (
          <div>
            <p className="mb-2 text-sm font-semibold text-ink">How will they pay later?</p>
            <div className="grid grid-cols-2 gap-2">
              {payLaterKinds.map((item) => (
                <MethodButton
                  key={item.value}
                  item={item}
                  active={method === item.value}
                  onClick={() => handleMethodChange(item.value)}
                />
              ))}
            </div>
          </div>
        )}

        {/* How much */}
        {method === "CUSTOMER_CREDIT" ? (
          <p className="rounded-xl bg-accent-soft p-3 text-[15px] text-accent">
            <CreditCardIcon className="mr-1.5 inline" />
            {formatCurrency(usableCustomerCredit)} of their balance will be used for this bill.
          </p>
        ) : method === "SHOP_CREDIT" ? (
          <p className="rounded-xl bg-danger-soft p-3 text-[15px] text-danger">
            <ClockIcon className="mr-1.5 inline" />
            No money now. {formatCurrency(payableAmount)} will be added to what the customer owes.
          </p>
        ) : method === "GPAY_LATER" ? (
          <div className="space-y-3">
            <p className="rounded-xl bg-info-soft p-3 text-[15px] text-info">
              <FcGoogle className="mr-1.5 inline" />
              No money now. Marked &quot;GPay later&quot; so you can check your GPay. Not added to the shop&apos;s pay later.
            </p>
            {savedPhone ? (
              <p className="px-1 text-sm text-muted">
                Their number: <span className="tabular font-semibold text-ink">{savedPhone}</span>
              </p>
            ) : (
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-ink">
                  Their GPay number <span className="font-normal text-subtle">(optional)</span>
                </span>
                <span className="relative block">
                  <input
                    type="tel"
                    inputMode="tel"
                    autoComplete="off"
                    value={gpayPhone}
                    onChange={(event) => setGpayPhone(event.target.value)}
                    placeholder="10-digit number"
                    aria-invalid={gpayPhoneInvalid || undefined}
                    className={cn(inputClass, "tabular", canPickContact() && "pr-12")}
                  />
                  {canPickContact() && (
                    <button
                      type="button"
                      aria-label="Pick from contacts"
                      onClick={async () => {
                        const picked = await pickContactPhone().catch(() => null);
                        if (picked?.phone) setGpayPhone(tidyPhone(picked.phone));
                      }}
                      className="absolute inset-y-0 right-0 grid w-12 place-items-center text-subtle hover:text-ink"
                    >
                      <BookOpenIcon size={18} />
                    </button>
                  )}
                </span>
                <span className={cn("mt-1 block text-xs", gpayPhoneInvalid ? "text-danger" : "text-subtle")}>
                  {gpayPhoneInvalid
                    ? "Enter the full 10-digit number."
                    : `Saved as ${order.customer?.name || "the customer"}'s phone number.`}
                </span>
              </label>
            )}
          </div>
        ) : method === "MIXED" ? (
          <div className="grid grid-cols-2 gap-3">
            <MoneyInput label="Cash" value={cashAmount} onChange={updateMoneyValue(setCashAmount)} />
            <MoneyInput label="GPay" value={gpayAmount} onChange={updateMoneyValue(setGpayAmount)} />
          </div>
        ) : (
          <div>
            <MoneyInput
              large
              label="Amount received"
              value={receivedAmount}
              onChange={updateMoneyValue(setReceivedAmount)}
            />
            {Number(receivedAmount || 0) !== payableAmount + oldDue && (
              <button
                type="button"
                onClick={() => setReceivedAmount(String(payableAmount + oldDue))}
                className="mt-2 text-sm font-semibold text-brand-text"
              >
                Use full amount {formatCurrency(payableAmount + oldDue)}
              </button>
            )}
          </div>
        )}

        {/* Old pending for someone else (shop, father, another boy) */}
        {takesMoney &&
          (oldDueOpen ? (
            <div className="space-y-3 rounded-2xl border-2 border-info bg-surface p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-info">Old pending paid with this</p>
                <button
                  type="button"
                  aria-label="Remove old pending"
                  onClick={closeOldDue}
                  className="grid size-8 place-items-center rounded-full text-subtle hover:bg-surface-2 hover:text-ink"
                >
                  <XIcon size={16} />
                </button>
              </div>
              <MoneyInput label="Old pending amount" value={oldDueAmount} onChange={handleOldDueAmount} autoFocus />
              <div>
                <p className="mb-1.5 text-sm font-semibold text-ink">For whom?</p>
                <div className="mb-2 flex flex-wrap gap-2">
                  {oldDueNames.map((name) => (
                    <button
                      key={name}
                      type="button"
                      aria-pressed={oldDueFor.trim() === name}
                      onClick={() => setOldDueFor(name)}
                      className={cn(
                        "rounded-full border px-3 py-1.5 text-sm font-semibold transition",
                        oldDueFor.trim() === name ? "border-info bg-info text-white" : "border-line bg-surface text-ink",
                      )}
                    >
                      {name}
                    </button>
                  ))}
                </div>
                <span className="relative block">
                  <UserIcon className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-subtle" size={16} />
                  <input
                    type="text"
                    value={oldDueFor}
                    onChange={(event) => setOldDueFor(event.target.value.slice(0, 60))}
                    placeholder="Or type a name (e.g. Rafi)"
                    className={cn(inputClass, "pl-10")}
                  />
                </span>
              </div>
              <p className="text-xs text-muted">
                {oldDue > 0
                  ? `${formatCurrency(oldDue)} is kept aside as a note on this order, to pass on. It is not added to this bill.`
                  : "Money they paid for an old due that is not in this app."}
              </p>
              {oldDue > 0 && displayReceivedAmount <= oldDue && (
                <p className="text-sm text-danger">Amount received must be more than the old pending.</p>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={openOldDue}
              className="flex w-full items-center gap-2 rounded-xl border border-dashed border-line px-3 py-2.5 text-left text-sm font-semibold text-info hover:bg-surface-2"
            >
              <PlusIcon size={16} className="shrink-0" />
              <span className="flex-1">They also paid old pending</span>
              <span className="text-xs font-normal text-subtle">shop, father…</span>
            </button>
          ))}

        {/* Scan-to-pay QR for the GPay part */}
        {method === "GPAY" && (
          <UpiQr
            amount={receivedAmount}
            note={`Bill ${order.invoiceNumber || ""}`.trim()}
            label={[order.invoiceNumber, order.customer?.name].filter(Boolean).join(" · ")}
            onPaid={handleSubmit}
            paidBy={order.customer?.name}
          />
        )}
        {method === "MIXED" && (
          <UpiQr
            amount={gpayAmount}
            note={`Bill ${order.invoiceNumber || ""}`.trim()}
            label={[order.invoiceNumber, order.customer?.name].filter(Boolean).join(" · ")}
            onPaid={handleSubmit}
            paidBy={order.customer?.name}
          />
        )}

        {isPartialCashPayment && (
          <p className="text-sm text-warning">
            This saves a part payment. {formatCurrency(remainingDue)} will stay due.
          </p>
        )}

        {/* Paid too much */}
        {extraAmount > 0 && method !== "CUSTOMER_CREDIT" && (
          <div>
            <p className="mb-2 text-sm font-semibold text-ink">
              They gave {formatCurrency(extraAmount)} extra. What did you do?
            </p>
            <div className="grid grid-cols-3 gap-2">
              {[
                { value: "CHANGE", icon: CornerUpLeftIcon, label: "Gave all", helper: `Returned ${formatCurrency(extraAmount)}` },
                { value: "PART", icon: AlertCircleIcon, label: "Gave less", helper: "Rest to give later" },
                { value: "CUSTOMER_CREDIT", icon: GiftIcon, label: "Advance", helper: "Use next order" },
              ].map((option) => (
                <MethodButton
                  key={option.value}
                  item={{ ...option, value: option.value === "CHANGE" ? "CASH" : option.value === "PART" ? "MIXED" : "CUSTOMER_CREDIT" }}
                  active={extraAction === option.value}
                  onClick={() => handleExtraAction(option.value)}
                />
              ))}
            </div>
            {extraAction === "PART" && (
              <div className="mt-3 space-y-2">
                <MoneyInput
                  label="Change you gave now"
                  value={changeGivenNow}
                  onChange={updateMoneyValue(setChangeGivenNow)}
                />
                {Number(changeGivenNow || 0) >= extraAmount ? (
                  <p className="text-sm text-muted">That is all the change: saved as fully given back.</p>
                ) : (
                  <p className="rounded-xl bg-accent-soft px-3 py-2.5 text-sm text-accent">
                    <CornerUpLeftIcon className="mr-1.5 inline" />
                    <span className="tabular font-bold">{formatCurrency(changeStillToGive)}</span> still to give back to{" "}
                    {order.customer?.name || "the customer"}. It shows on Home under &quot;Give back&quot; until you give it.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </Sheet>
  );
}
