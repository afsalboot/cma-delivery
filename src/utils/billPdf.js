import { formatPaymentMethod } from "./paymentLabels";

// Customer bill as a compact PDF: fixed width, page height fits the content
// (receipt style, easy to read on a phone in WhatsApp). The delivery charge is
// never shown as its own line: it stays inside the item amount, so Total, Paid
// and Balance match what the app records.

export const SHOP = {
  name: "CMA Chicken Stall",
  address: "Pavittappuram, Near Thrissur Bus Stop",
  phone: "9846344129",
  gpay: "8111949433",
};

const WIDTH = 105; // mm (A6 width)
const M = 7;
const RED = [227, 38, 45];
const INK = [24, 24, 27];
const MUTED = [113, 113, 122];
const LINE = [228, 228, 231];
const SOFT = [246, 246, 247];
const GREEN = [5, 150, 105];
const AMBER = [217, 119, 6];

// Built-in PDF fonts have no ₹ glyph, so amounts use "Rs.".
const money = (value) =>
  `Rs. ${Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

const dateTimeText = (value) => {
  if (!value) {
    return "";
  }

  const date = new Date(value);

  return `${date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}, ${date.toLocaleTimeString(
    "en-IN",
    { hour: "numeric", minute: "2-digit" },
  )}`;
};

const itemDetails = (item) =>
  [
    Number(item.kg || 0) > 0 ? `${item.kg} kg` : null,
    Number(item.pricePerKg || 0) > 0 ? `@ ${money(item.pricePerKg)}/kg` : null,
    Number(item.quantity || 0) > 1 ? `x ${item.quantity}` : null,
  ]
    .filter(Boolean)
    .join("  ");

// Google "G" mark (official colours) for the GPay line.
const GOOGLE_G_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">
<path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
<path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
<path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
<path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
</svg>`;

/** An SVG (URL) drawn to a PNG data URL; null if the browser can't. */
const loadImage = (src, size = 128) =>
  new Promise((resolve) => {
    try {
      const image = new Image();
      image.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        canvas.getContext("2d").drawImage(image, 0, 0, size, size);
        resolve(canvas.toDataURL("image/png"));
      };
      image.onerror = () => resolve(null);
      image.src = src;
    } catch {
      resolve(null);
    }
  });

const loadImages = async () => {
  const [logo, gpay] = await Promise.all([
    loadImage("/logo.svg"),
    loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(GOOGLE_G_SVG)}`, 96),
  ]);

  return { logo, gpay };
};

const statusOf = (delivery, due) => {
  if (delivery.paymentStatus === "PAID" || due <= 0) {
    return { label: "PAID", color: GREEN };
  }

  if (delivery.paymentStatus === "CREDIT") {
    return { label: "ON CREDIT", color: AMBER };
  }

  if (Number(delivery.paidAmount || 0) > 0) {
    return { label: "PART PAID", color: AMBER };
  }

  return { label: "UNPAID", color: RED };
};

// Small vector icons (built from shapes so they stay sharp at any zoom).
const phoneIcon = (doc, x, y) => {
  doc.setDrawColor(...MUTED);
  doc.setLineWidth(0.3);
  doc.roundedRect(x + 0.4, y, 1.9, 2.9, 0.4, 0.4, "S");
  doc.setFillColor(...MUTED);
  doc.circle(x + 1.35, y + 2.4, 0.18, "F");
};

const walletIcon = (doc, x, y) => {
  doc.setDrawColor(...MUTED);
  doc.setLineWidth(0.3);
  doc.roundedRect(x, y + 0.4, 2.8, 2.2, 0.4, 0.4, "S");
  doc.line(x + 0.3, y + 0.4, x + 2.2, y - 0.1);
  doc.setFillColor(...MUTED);
  doc.circle(x + 2.15, y + 1.5, 0.22, "F");
};

const heartIcon = (doc, x, y, size = 2.8) => {
  const r = size / 4;
  doc.setFillColor(...RED);
  doc.circle(x + r, y + r, r, "F");
  doc.circle(x + 3 * r, y + r, r, "F");
  doc.triangle(x + 0.03, y + r * 1.25, x + size - 0.03, y + r * 1.25, x + size / 2, y + size * 0.95, "F");
};

/** Draws the bill and returns the y where the content ends. */
const drawBill = (doc, delivery, { logo, gpay }) => {
  const W = WIDTH;
  const right = W - M;

  const total = Number(delivery.totalAmount || 0);
  const paid = Number(delivery.paidAmount || 0);
  const due = Math.max(total - paid, 0);
  const change = Number(delivery.changeGiven || 0);
  const customerCredit = Number(delivery.customerCredit || 0);
  const customer = delivery.customer && typeof delivery.customer === "object" ? delivery.customer : {};

  const items = delivery.items?.length > 0 ? delivery.items : [{ name: "Order", amount: total }];
  const itemsSum = items.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const roundOff = total - itemsSum;

  const color = (rgb) => doc.setTextColor(...rgb);
  const font = (style, size) => {
    doc.setFont("helvetica", style);
    doc.setFontSize(size);
  };
  const text = (value, x, y, options) => doc.text(String(value ?? ""), x, y, options);
  const rule = (y, rgb = LINE, width = 0.2) => {
    doc.setDrawColor(...rgb);
    doc.setLineWidth(width);
    doc.line(M, y, right, y);
  };

  // Top accent
  doc.setFillColor(...RED);
  doc.rect(0, 0, W, 1.5, "F");

  // Shop
  let y = 6;
  const logoSize = 12;
  if (logo) {
    doc.addImage(logo, "PNG", M, y, logoSize, logoSize);
  }
  const shopX = logo ? M + logoSize + 3 : M;
  color(RED);
  font("bold", 13);
  text(SHOP.name, shopX, y + 4.5);
  color(MUTED);
  font("normal", 7.5);
  text(SHOP.address, shopX, y + 8.5);
  phoneIcon(doc, shopX, y + 10.2);
  text(SHOP.phone, shopX + 4.2, y + 12.3);
  if (gpay) {
    // Google Pay style mark: colour "G" + grey "Pay".
    doc.addImage(gpay, "PNG", shopX + 0.1, y + 13.7, 2.8, 2.8);
    doc.setTextColor(95, 99, 104);
    font("bold", 7.5);
    text("Pay", shopX + 3.3, y + 16.1);
    const payW = doc.getTextWidth("Pay");
    color(MUTED);
    font("normal", 7.5);
    text(SHOP.gpay, shopX + 3.3 + payW + 1.8, y + 16.1);
  } else {
    walletIcon(doc, shopX, y + 14);
    text(`GPay  ${SHOP.gpay}`, shopX + 4.2, y + 16.1);
  }

  y += 20;
  rule(y);

  // Bill no / date + status
  y += 5;
  color(INK);
  font("bold", 9);
  text(`Bill ${delivery.invoiceNumber || ""}`, M, y);
  color(MUTED);
  font("normal", 7.5);
  text(dateTimeText(delivery.deliveryDate || delivery.createdAt), M, y + 4);

  const status = statusOf(delivery, due);
  font("bold", 7.5);
  const stampW = doc.getTextWidth(status.label) + 6;
  doc.setDrawColor(...status.color);
  doc.setLineWidth(0.4);
  doc.roundedRect(right - stampW, y - 3.5, stampW, 6, 1.5, 1.5, "S");
  color(status.color);
  text(status.label, right - stampW / 2, y + 0.7, { align: "center" });

  // Customer
  y += 10;
  color(MUTED);
  font("normal", 7);
  text("TO", M, y);
  color(INK);
  font("bold", 10);
  text(customer.name || "Customer", M + 6, y);
  const contact = [customer.phone, delivery.place || customer.place].filter(Boolean).join("  ·  ");
  if (contact) {
    color(MUTED);
    font("normal", 7.5);
    text(contact, M + 6, y + 4);
    y += 4;
  }

  // Items
  y += 4;
  doc.setFillColor(...SOFT);
  doc.rect(M, y, W - M * 2, 6, "F");
  color(MUTED);
  font("bold", 7);
  text("ITEM", M + 2, y + 4);
  text("AMOUNT", right - 2, y + 4, { align: "right" });
  y += 6;

  items.forEach((item) => {
    const details = itemDetails(item);
    color(INK);
    font("bold", 9);
    text(item.name || "Item", M + 2, y + 4.5);
    text(money(item.amount), right - 2, y + 4.5, { align: "right" });

    if (details) {
      color(MUTED);
      font("normal", 7.5);
      text(details, M + 2, y + 8.5);
    }

    y += details ? 10.5 : 7;
    rule(y);
  });

  // Totals
  y += 4.5;
  const labelX = W * 0.45;
  const row = (label, value, valueColor = INK, bold = false) => {
    font(bold ? "bold" : "normal", 8.5);
    color(bold ? valueColor : MUTED);
    text(label, labelX, y);
    color(valueColor);
    text(value, right - 2, y, { align: "right" });
    y += 4.8;
  };

  if (Math.abs(roundOff) >= 0.01) {
    row("Subtotal", money(itemsSum));
    row("Round off", `${roundOff > 0 ? "+" : "-"} ${money(Math.abs(roundOff))}`);
    y += 1.5;
  }

  doc.setFillColor(...SOFT);
  doc.roundedRect(labelX - 2, y - 4.2, right - labelX + 2, 7, 1.5, 1.5, "F");
  font("bold", 10.5);
  color(INK);
  text("Total", labelX, y + 0.5);
  text(money(total), right - 2, y + 0.5, { align: "right" });
  y += 7;

  if (paid > 0) {
    const method = formatPaymentMethod(delivery.paymentMethod, "");
    row(method ? `Paid (${method})` : "Paid", money(paid), GREEN);
  }

  if (due > 0) {
    row(delivery.paymentStatus === "CREDIT" ? "On credit" : "Balance due", money(due), RED, true);
  }

  if (change > 0) {
    row("Change given", money(change));
  }

  if (customerCredit > 0) {
    row("Your credit with us", money(customerCredit), GREEN);
  }

  // Footer
  y += 1;
  rule(y);
  y += 5;
  const thanks = "Thanks for shopping with us";
  color(MUTED);
  font("normal", 8.5);
  const thanksW = doc.getTextWidth(thanks);
  const thanksX = (W - thanksW - 4) / 2;
  text(thanks, thanksX, y);
  heartIcon(doc, thanksX + thanksW + 1.6, y - 2.6);

  return y + 4;
};

/** @returns {Promise<{ doc: import("jspdf").jsPDF, fileName: string }>} */
export const buildBillPdf = async (delivery) => {
  const [{ jsPDF }, images] = await Promise.all([import("jspdf"), loadImages()]);

  // Measure on a tall scratch page, then draw on a page cut to fit.
  const height = drawBill(new jsPDF({ unit: "mm", format: [WIDTH, 2000] }), delivery, images);
  const pageHeight = Math.max(height + 2, 60);
  // jsPDF swaps width/height to match the orientation, so set it explicitly.
  const doc = new jsPDF({
    unit: "mm",
    format: [WIDTH, pageHeight],
    orientation: pageHeight >= WIDTH ? "portrait" : "landscape",
  });
  const end = drawBill(doc, delivery, images);

  doc.setFillColor(...RED);
  doc.rect(0, end + 0.5, WIDTH, 1.5, "F");

  const customer = delivery.customer && typeof delivery.customer === "object" ? delivery.customer : {};
  const safeName = String(customer.name || "customer").replace(/[^\w-]+/g, "_").slice(0, 30);
  const fileName = `Bill_${delivery.invoiceNumber || delivery._id}_${safeName}.pdf`;

  return { doc, fileName };
};
