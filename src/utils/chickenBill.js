import { roundCashAmount } from "./paymentMath";

// Chicken-by-kg bill, shared by the new and edit order pages.
export const DELIVERY_CHARGE = 10;

export const getCuttingCharge = (chickenCount) => {
  const count = Math.max(0, Number(chickenCount || 0));

  if (count <= 0) {
    return 0;
  }

  return count === 1 ? 13 : 13 + (count - 1) * 11;
};

/** kg × rate + cutting + delivery, rounded the cash way. */
export const getChickenBill = ({ kg, rate, chickenCount }) => {
  const meat = Number(kg || 0) * Number(rate || 0);
  const cuttingCharge = getCuttingCharge(chickenCount);
  const subtotal = meat + cuttingCharge + DELIVERY_CHARGE;
  const total = roundCashAmount(subtotal);

  return { meat, cuttingCharge, deliveryCharge: DELIVERY_CHARGE, subtotal, total, rounding: total - subtotal };
};

/**
 * A bill made of several purchases (edit order "+"). Each line is either
 *   { mode: "chicken", kg, rate, chickenCount, delivery: boolean }
 *   { mode: "manual", amount }
 * Chicken lines: kg × rate + cutting (+ delivery charge when the line's
 * toggle is on). Chicken lines are rounded together, the cash way; manual
 * amounts are added as typed.
 */
export const getLineSubtotal = (line) =>
  line.mode === "chicken"
    ? Number(line.kg || 0) * Number(line.rate || 0) +
      getCuttingCharge(line.chickenCount) +
      (line.delivery ? DELIVERY_CHARGE : 0)
    : Number(line.amount || 0);

export const getMultiBill = (lines) => {
  const chicken = lines.filter((line) => line.mode === "chicken");
  const chickenSubtotal = chicken.reduce((sum, line) => sum + getLineSubtotal(line), 0);
  const manualTotal = lines
    .filter((line) => line.mode !== "chicken")
    .reduce((sum, line) => sum + getLineSubtotal(line), 0);
  const chickenTotal = chicken.length > 0 ? roundCashAmount(chickenSubtotal) : 0;

  return {
    total: chickenTotal + manualTotal,
    rounding: chickenTotal - chickenSubtotal,
  };
};
