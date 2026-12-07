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
