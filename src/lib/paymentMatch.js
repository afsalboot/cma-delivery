// Works out who sent an incoming payment. Never decides alone: it ranks the
// customers who owe money, and the person taps who it was.
//
// Clues, strongest first:
//   - a saved GPay name (or UPI ID) equals the sender's name
//   - the amount equals one open order (a "GPay later" order counts extra)
//     or everything the customer owes
//   - the sender's bank name sounds like the saved name ("MUHAMMED RAHIM K" ~ "Rahim")

import { nameScore } from "./voiceOrder.js";

const norm = (value) =>
  String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9@.]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const same = (a, b) => Math.abs(Number(a || 0) - Number(b || 0)) < 0.01;

/** Is this one of the customer's saved GPay names? */
export const isKnownGpayName = (payer, payment) => {
  const keys = [norm(payment?.payerName), norm(payment?.payerVpa)].filter(Boolean);
  return keys.length > 0 && (payer?.gpayNames || []).some((name) => keys.includes(norm(name)));
};

/** 0..1: how much the sender's name looks like this customer. */
export const payerNameScore = (payer, payment) => {
  const sender = payment?.payerName || "";
  if (!sender) return 0;

  const saved = [payer?.name, ...(payer?.gpayNames || [])].filter(Boolean);
  // Saved "Rahim" inside bank "MUHAMMED RAHIM K" scores high; the other way a bit less.
  return Math.max(0, ...saved.map((name) => Math.max(nameScore(name, sender), nameScore(sender, name) * 0.9)));
};

const byDate = (a, b) => new Date(a.date || 0) - new Date(b.date || 0);

/**
 * Which orders this payment pays, and how much of it is recorded.
 * One order with exactly this balance (GPay later first) is paid alone;
 * otherwise the oldest orders first. Never more than they owe.
 * @returns {{ deliveryIds: string[], amount: number, extra: number, exactOrder: object|null }}
 */
export const planPayment = (payer, amount) => {
  const orders = [...(payer?.orders || [])].sort(byDate);
  const exactOrder =
    orders.find((order) => order.gpayLater && same(order.due, amount)) || orders.find((order) => same(order.due, amount)) || null;

  if (exactOrder) {
    return { deliveryIds: [exactOrder.id], amount: Number(amount), extra: 0, exactOrder };
  }

  const owed = orders.reduce((sum, order) => sum + Number(order.due || 0), 0);
  const applied = Math.min(Number(amount || 0), owed);

  return {
    deliveryIds: orders.map((order) => order.id),
    amount: Math.round(applied * 100) / 100,
    extra: Math.round(Math.max(0, Number(amount || 0) - owed) * 100) / 100,
    exactOrder: null,
  };
};

/**
 * Customers who might have sent it, best first.
 * @param {{ amount: number, payerName?: string, payerVpa?: string }} payment
 * @param {{ id, name, gpayNames, due, orders }[]} payers  from GET /payments/open-payers
 * @returns {{ payer, score, known: boolean, nameScore: number, why: string }[]}
 */
export const rankPayers = (payment, payers = [], limit = 5) => {
  const amount = Number(payment?.amount || 0);

  return payers
    .map((payer) => {
      const known = isKnownGpayName(payer, payment);
      const name = known ? 1 : payerNameScore(payer, payment);
      const orders = payer.orders || [];
      const gpayLaterOrder = orders.find((order) => order.gpayLater && same(order.due, amount));
      const exactOrder = gpayLaterOrder || orders.find((order) => same(order.due, amount));
      const exactTotal = same(payer.due, amount);
      const hasGpayLater = orders.some((order) => order.gpayLater);

      let score = 0;
      const why = [];

      if (known) {
        score += 100;
        why.push("GPay name saved");
      } else if (name >= 0.75) {
        score += Math.round(name * 45);
        why.push("name looks the same");
      }

      if (gpayLaterOrder) {
        score += 60;
        why.push("GPay later order of this amount");
      } else if (exactOrder) {
        score += 50;
        why.push("order of this amount");
      } else if (exactTotal) {
        score += 45;
        why.push("owes exactly this");
      } else if (amount < payer.due) {
        score += 4;
      } else {
        score -= 10;
      }

      if (hasGpayLater) {
        score += 8;
      }

      return { payer, score, known, nameScore: name, why: why.join(" · ") };
    })
    .filter((row) => row.known || row.nameScore >= 0.75 || row.score >= 45)
    .sort((a, b) => b.score - a.score || a.payer.name.localeCompare(b.payer.name))
    .slice(0, limit);
};

/** The top match is a saved GPay name, and nobody else comes close. */
export const isSureMatch = (ranked) =>
  ranked.length > 0 && ranked[0].known && (ranked.length === 1 || ranked[0].score - ranked[1].score >= 40);
