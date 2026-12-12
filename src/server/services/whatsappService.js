import { deliveries } from "../db";
import { getItemName } from "../../utils/orderStatus";
import { getShopService } from "./shopService";

// The bill sent to the customer on WhatsApp: short, in plain words, with
// what was bought, the total and whether anything is left to pay. Like the
// PDF bill, cutting, delivery and round off are inside the item amount and
// never shown as their own lines. English or Malayalam (shop setting on the phone, sent as ?lang=ml).

const money = (value) => {
  const amount = Math.round(Number(value || 0) * 100) / 100;
  return `₹${amount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
};

const formatDate = (value) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(new Date(value));

const TEXT = {
  en: {
    bill: "Bill",
    hello: (name) => `Hi ${name},`,
    thanksOrder: "Thank you for your order.",
    chicken: "Chicken",
    chickens: (count) => `${count} chicken${count === 1 ? "" : "s"}`,
    order: "Order",
    total: "Total",
    paidFull: (method) => `✅ Paid${method ? ` by ${method}` : ""}. Thank you!`,
    paid: "Paid",
    toPay: "To pay",
    balance: "Balance to pay",
    payLater: "To pay later",
    change: "Change given",
    advance: "Your advance with us",
    payBy: (gpay) => `You can pay by GPay to ${gpay}`,
    questions: (phone) => `Questions? Call ${phone}`,
  },
  ml: {
    bill: "ബിൽ",
    hello: (name) => `നമസ്കാരം ${name},`,
    thanksOrder: "ഓർഡറിന് നന്ദി.",
    chicken: "ചിക്കൻ",
    chickens: (count) => `${count} കോഴി`,
    order: "ഓർഡർ",
    total: "ആകെ",
    paidFull: (method) => `✅ ${method ? `${method} വഴി ` : ""}മുഴുവൻ തുകയും ലഭിച്ചു. നന്ദി!`,
    paid: "അടച്ചത്",
    toPay: "അടയ്ക്കാനുള്ളത്",
    balance: "ഇനി അടയ്ക്കാനുള്ളത്",
    payLater: "പിന്നീട് അടയ്ക്കാനുള്ളത്",
    change: "തിരികെ നൽകിയ ബാക്കി",
    advance: "നിങ്ങളുടെ മുൻകൂർ തുക",
    payBy: (gpay) => `${gpay} എന്ന നമ്പറിലേക്ക് GPay ചെയ്യാം`,
    questions: (phone) => `സംശയങ്ങൾക്ക് വിളിക്കുക: ${phone}`,
  },
};

const METHOD_NAMES = { CASH: "Cash", GPAY: "GPay" };

// One line per item, same details as the PDF bill:
// "🐔 Chicken 5.5 kg @ ₹140/kg · 3 chickens: ₹815".
const itemLines = (item, t) => {
  const kg = Number(item.kg || 0);
  const rate = Number(item.pricePerKg || 0);
  const count = Number(item.quantity || 0);
  const isChicken = getItemName(item) === "Chicken";
  const name = isChicken ? t.chicken : getItemName(item);
  const weight = [kg > 0 ? `${kg} kg` : null, rate > 0 ? `@ ${money(rate)}/kg` : null].filter(Boolean).join(" ");
  const details = [weight || null, count > 1 ? (isChicken ? t.chickens(count) : `× ${count}`) : null].filter(Boolean);

  return [`${isChicken ? "🐔 " : ""}${name}${details.length ? ` ${details.join(" · ")}` : ""}: ${money(item.amount)}`];
};

// What is paid and what is left. Unpaid bills end with how to pay.
const paymentLines = (delivery, t, shop) => {
  const total = Number(delivery.totalAmount || 0);
  const paid = Number(delivery.paidAmount || 0);
  const left = Math.max(total - paid, 0);
  const method = METHOD_NAMES[delivery.paymentMethod] || "";

  if (delivery.paymentStatus === "PAID" || left <= 0) {
    return [t.paidFull(method)];
  }

  const lines = [];
  if (paid > 0) lines.push(`${t.paid}: ${money(paid)}`);

  if (delivery.paymentStatus === "CREDIT") {
    lines.push(`*${t.payLater}: ${money(delivery.creditAmount || left)}*`);
  } else {
    lines.push(`*${paid > 0 ? t.balance : t.toPay}: ${money(left)}*`);
  }

  lines.push("", t.payBy(shop.gpay));
  return lines;
};

export const generateWhatsappMessage = async (deliveryId, { lang = "en" } = {}) => {
  const delivery = await deliveries.findById(deliveryId, { withCustomer: true });

  if (!delivery) {
    throw new Error("This order was deleted. Pull down to refresh.");
  }

  const t = TEXT[lang] || TEXT.en;
  const shop = await getShopService();
  const name = String(delivery.customer?.name || "").trim();
  const change = Number(delivery.changeGiven || 0);
  const advance = Number(delivery.customerCredit || 0);

  const items =
    delivery.items?.length > 0
      ? delivery.items.flatMap((item) => itemLines(item, t))
      : [`${t.order}: ${money(delivery.totalAmount)}`];

  return [
    `*${shop.name}*`,
    `${t.bill} ${delivery.invoiceNumber} · ${formatDate(delivery.deliveryDate)}`,
    "",
    name ? t.hello(name) : null,
    t.thanksOrder,
    "",
    ...items,
    "",
    `*${t.total}: ${money(delivery.totalAmount)}*`,
    ...paymentLines(delivery, t, shop),
    change > 0 ? `${t.change}: ${money(change)}` : null,
    advance > 0 ? `${t.advance}: ${money(advance)}` : null,
    "",
    t.questions(shop.phone),
  ]
    .filter((line) => line !== null)
    .join("\n");
};
