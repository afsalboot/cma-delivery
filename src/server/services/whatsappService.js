import { deliveries } from "../db";
import { getItemName } from "../../utils/orderStatus";
import {
  formatPaymentMethod,
  formatPaymentStatus,
} from "../../utils/paymentLabels";

const formatMoney = (value) =>
  `INR ${Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;

const formatDate = (value) =>
  new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));

// Bill text in English or Malayalam (shop setting on the phone, sent as ?lang=ml).
const TEXT = {
  en: {
    invoice: "Invoice",
    date: "Date",
    customer: "Customer",
    place: "Place",
    details: "Order Details",
    qty: "Qty",
    deliveryOrder: "Delivery order",
    summary: "Payment Summary",
    total: "Total",
    paid: "Paid",
    method: "Method",
    status: "Status",
    notRecorded: "Not recorded",
    customerCredit: "Customer credit balance",
    change: "Give change",
    paidFull: "Payment received in full. Thank you!",
    balanceDue: "Balance due",
    addedCredit: "Added to store credit",
    amountDue: "Amount due",
    thanks: "Thanks for shopping with us.",
    statuses: null,
  },
  ml: {
    invoice: "ബിൽ",
    date: "തീയതി",
    customer: "ഉപഭോക്താവ്",
    place: "സ്ഥലം",
    details: "ഓർഡർ വിവരങ്ങൾ",
    qty: "എണ്ണം",
    deliveryOrder: "ഡെലിവറി ഓർഡർ",
    summary: "പേയ്‌മെന്റ് വിവരങ്ങൾ",
    total: "ആകെ",
    paid: "അടച്ചത്",
    method: "രീതി",
    status: "സ്ഥിതി",
    notRecorded: "രേഖപ്പെടുത്തിയിട്ടില്ല",
    customerCredit: "നിങ്ങളുടെ മുൻകൂർ ബാക്കി",
    change: "തിരികെ നൽകിയ ബാക്കി",
    paidFull: "മുഴുവൻ തുകയും ലഭിച്ചു. നന്ദി!",
    balanceDue: "ഇനി അടയ്ക്കാനുള്ളത്",
    addedCredit: "കടത്തിൽ ചേർത്തു",
    amountDue: "അടയ്ക്കാനുള്ള തുക",
    thanks: "ഞങ്ങളിൽ നിന്ന് വാങ്ങിയതിന് നന്ദി.",
    statuses: {
      PENDING: "അടയ്ക്കാനുണ്ട്",
      PAID: "അടച്ചു",
      PARTIAL: "കുറച്ച് അടച്ചു",
      CREDIT: "കടം",
    },
  },
};

const formatItem = (t) => (item, index) => {
  const details = [
    Number(item.kg || 0) > 0 ? `${item.kg} kg` : null,
    Number(item.quantity || 0) > 1 ? `${t.qty} ${item.quantity}` : null,
    Number(item.pricePerKg || 0) > 0
      ? `${formatMoney(item.pricePerKg)}/kg`
      : null,
  ].filter(Boolean);

  const detailText = details.length > 0 ? ` (${details.join(", ")})` : "";

  return `${index + 1}. ${getItemName(item)}${detailText} - ${formatMoney(
    item.amount,
  )}`;
};

const getStatusLine = (delivery, balanceDue, t) => {
  if (delivery.paymentStatus === "PAID") {
    return t.paidFull;
  }

  if (delivery.paymentStatus === "PARTIAL") {
    return `${t.balanceDue}: ${formatMoney(balanceDue)}`;
  }

  if (delivery.paymentStatus === "CREDIT") {
    return `${t.addedCredit}: ${formatMoney(
      delivery.creditAmount || balanceDue,
    )}`;
  }

  return `${t.amountDue}: ${formatMoney(balanceDue)}`;
};

export const generateWhatsappMessage = async (deliveryId, { lang = "en" } = {}) => {
  const t = TEXT[lang] || TEXT.en;
  const delivery = await deliveries.findById(deliveryId, { withCustomer: true });

  if (!delivery) {
    throw new Error("Delivery not found");
  }

  const totalAmount = Number(delivery.totalAmount || 0);
  const paidAmount = Number(delivery.paidAmount || 0);
  const balanceDue = Math.max(totalAmount - paidAmount, 0);
  const customerCredit = Number(delivery.customerCredit || 0);
  const changeGiven = Number(delivery.changeGiven || 0);
  const itemLines =
    delivery.items?.length > 0
      ? delivery.items.map(formatItem(t)).join("\n")
      : `1. ${t.deliveryOrder} - ${formatMoney(totalAmount)}`;
  const placeLine = delivery.place ? `${t.place}: ${delivery.place}\n` : "";
  const customerCreditLine =
    customerCredit > 0
      ? `${t.customerCredit}: ${formatMoney(customerCredit)}\n`
      : "";
  const changeLine =
    changeGiven > 0 ? `${t.change}: ${formatMoney(changeGiven)}\n` : "";
  const status = t.statuses?.[delivery.paymentStatus] || formatPaymentStatus(delivery.paymentStatus);

  return `*${t.invoice} ${delivery.invoiceNumber}*
${t.date}: ${formatDate(delivery.deliveryDate)}

*${t.customer}*
${delivery.customer.name}
${placeLine}
*${t.details}*
${itemLines}

*${t.summary}*
${t.total}: ${formatMoney(totalAmount)}
${t.paid}: ${formatMoney(paidAmount)}
${t.method}: ${formatPaymentMethod(delivery.paymentMethod, t.notRecorded)}
${t.status}: ${status}
${customerCreditLine}${changeLine}${getStatusLine(delivery, balanceDue, t)}

${t.thanks}`;
};
