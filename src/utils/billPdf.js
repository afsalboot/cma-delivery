import { getItemName } from "./orderStatus";
import { SHOP } from "./shop";
import { upiQrDataUrl } from "./upi";
import { formatPaymentMethod } from "./paymentLabels";

// Customer bill as a compact PDF: fixed width, page height fits the content
// (receipt style, easy to read on a phone in WhatsApp). The delivery charge is
// never shown as its own line: it stays inside the item amount, so Total, Paid
// and Balance match what the app records.

export { SHOP };

export const WIDTH = 105; // mm (A6 width)
export const M = 7;
export const RED = [227, 38, 45];
export const INK = [24, 24, 27];
export const MUTED = [113, 113, 122];
export const LINE = [228, 228, 231];
export const SOFT = [246, 246, 247];
export const GREEN = [5, 150, 105];
const AMBER = [217, 119, 6];

// Built-in PDF fonts have no ₹ glyph, so amounts use "Rs.".
export const money = (value) =>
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

const dateText = (value) =>
  value ? new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "";

const itemDetails = (item) =>
  [
    Number(item.kg || 0) > 0 ? `${item.kg} kg` : null,
    Number(item.pricePerKg || 0) > 0 ? `@ ${money(item.pricePerKg)}/kg` : null,
    Number(item.quantity || 0) > 1 ? `x ${item.quantity}` : null,
  ]
    .filter(Boolean)
    .join("  ");

// Google Pay mark (no outline): 531 x 214 artwork, drawn 7.2 x 2.9 mm.
const GPAY_MARK = { px: [496, 200], w: 7.2, h: 2.9 };

/** An SVG (URL) drawn to a PNG data URL; null if the browser can't. */
const loadImage = (src, width = 128, height = width) =>
  new Promise((resolve) => {
    try {
      const image = new Image();
      image.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        canvas.getContext("2d").drawImage(image, 0, 0, width, height);
        resolve(canvas.toDataURL("image/png"));
      };
      image.onerror = () => resolve(null);
      image.src = src;
    } catch {
      resolve(null);
    }
  });

export const loadImages = async () => {
  const [logo, gpay] = await Promise.all([
    loadImage("/logo.svg"),
    // Official Google Pay acceptance mark (Google Pay brand assets).
    loadImage("/gpay-mark.svg", GPAY_MARK.px[0], GPAY_MARK.px[1]),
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

export const heartIcon = (doc, x, y, size = 2.8) => {
  const r = size / 4;
  doc.setFillColor(...RED);
  doc.circle(x + r, y + r, r, "F");
  doc.circle(x + 3 * r, y + r, r, "F");
  doc.triangle(x + 0.03, y + r * 1.25, x + size - 0.03, y + r * 1.25, x + size / 2, y + size * 0.95, "F");
};

/** Text centred on (cx, cy), rotated `angle` degrees counter-clockwise. */
const rotatedText = (doc, value, cx, cy, angle) => {
  const rad = (angle * Math.PI) / 180;
  const w = doc.getTextWidth(value);
  const capH = (doc.getFontSize() / 72) * 25.4 * 0.7;
  const dir = [Math.cos(rad), -Math.sin(rad)];
  const up = [-Math.sin(rad), -Math.cos(rad)];
  const x = cx - (dir[0] * w) / 2 - (up[0] * capH) / 2;
  const y = cy - (dir[1] * w) / 2 - (up[1] * capH) / 2;
  doc.text(value, x, y, { angle });
};

/** Rubber-stamp style "PAID" seal: double ring, tilted text. */
const paidSeal = (doc, cx, cy, r, { top, bottom }) => {
  const angle = 14;
  const rad = (angle * Math.PI) / 180;
  const up = [-Math.sin(rad), -Math.cos(rad)];
  const at = (offset) => [cx + up[0] * offset, cy + up[1] * offset];
  const hasGState = typeof doc.GState === "function";

  if (hasGState) {
    doc.saveGraphicsState();
    doc.setGState(new doc.GState({ opacity: 0.85 }));
  }

  doc.setDrawColor(...GREEN);
  doc.setTextColor(...GREEN);
  doc.setLineWidth(0.7);
  doc.circle(cx, cy, r, "S");
  doc.setLineWidth(0.25);
  doc.circle(cx, cy, r - 1.4, "S");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  rotatedText(doc, "PAID", cx, cy, angle);

  doc.setFontSize(5.5);
  if (top) {
    rotatedText(doc, top, ...at(5.6), angle);
  }
  if (bottom) {
    rotatedText(doc, bottom, ...at(-5.6), angle);
  }

  // Small dots either side of the word.
  doc.setFillColor(...GREEN);
  [-1, 1].forEach((side) => {
    const dir = [Math.cos(rad) * side, -Math.sin(rad) * side];
    doc.circle(cx + dir[0] * (r - 2.6), cy + dir[1] * (r - 2.6), 0.45, "F");
  });

  if (hasGState) {
    doc.restoreGraphicsState();
  }
};

/**
 * Red top accent + logo, shop name, address, phone and GPay column, then a
 * rule. Shared by the bill and the hotel statement. Returns the y below it.
 */
export const drawShopHeader = (doc, { logo, gpay }, W = WIDTH) => {
  const right = W - M;
  const color = (rgb) => doc.setTextColor(...rgb);
  const font = (style, size) => {
    doc.setFont("helvetica", style);
    doc.setFontSize(size);
  };
  const text = (value, x, y, options) => doc.text(String(value ?? ""), x, y, options);
  const rule = (y) => {
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.2);
    doc.line(M, y, right, y);
  };

  // Top accent
  doc.setFillColor(...RED);
  doc.rect(0, 0, W, 1.5, "F");

  // Shop
  let y = 6;
  const logoSize = 12;
  if (logo) {
    doc.addImage(logo, "PNG", M, y, logoSize, logoSize, "logo", "FAST");
  }
  const shopX = logo ? M + logoSize + 3 : M;
  color(RED);
  font("bold", 13);
  text(SHOP.name, shopX, y + 4.5);
  color(MUTED);
  font("normal", 7.5);
  text(SHOP.address, shopX, y + 8.5);

  // Contact column on the right: numbers right-aligned, icons in one column
  // (phone icon centred over the GPay mark).
  const iconW = gpay ? GPAY_MARK.w : 2.8;
  const numberW = Math.max(doc.getTextWidth(SHOP.phone), doc.getTextWidth(SHOP.gpay));
  const iconX = right - numberW - 1.6 - iconW;
  phoneIcon(doc, iconX + (iconW - 2.7) / 2, y + 2.4);
  text(SHOP.phone, right, y + 4.5, { align: "right" });
  if (gpay) {
    doc.addImage(gpay, "PNG", iconX, y + 6.6, GPAY_MARK.w, GPAY_MARK.h, "gpay", "FAST");
  } else {
    walletIcon(doc, iconX, y + 6.8);
  }
  text(SHOP.gpay, right, y + 8.9, { align: "right" });

  y += logoSize + 4;
  rule(y);

  return y;
};

/** Draws the bill and returns the y where the content ends. */
const drawBill = (doc, delivery, { logo, gpay, upiQr }, billName) => {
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

  let y = drawShopHeader(doc, { logo, gpay }, W);

  // Bill no / date + status
  y += 5;
  color(INK);
  font("bold", 9);
  text(`Bill ${delivery.invoiceNumber || ""}`, M, y);
  color(MUTED);
  font("normal", 7.5);
  text(dateTimeText(delivery.deliveryDate || delivery.createdAt), M, y + 4);

  const status = statusOf(delivery, due);
  const isPaid = status.label === "PAID";
  // Paid bills get a big seal by the totals instead of the small pill.
  if (!isPaid) {
  font("bold", 7.5);
  const stampW = doc.getTextWidth(status.label) + 6;
  doc.setDrawColor(...status.color);
  doc.setLineWidth(0.4);
  doc.roundedRect(right - stampW, y - 3.5, stampW, 6, 1.5, 1.5, "S");
  color(status.color);
  text(status.label, right - stampW / 2, y + 0.7, { align: "center" });
  }

  // Customer (name chosen when sharing; empty = no customer section)
  if (billName) {
    y += 10;
    color(INK);
    font("bold", 10);
    text(billName, M, y);
    const contact = [customer.phone, delivery.place || customer.place].filter(Boolean).join("  ·  ");
    if (contact) {
      color(MUTED);
      font("normal", 7.5);
      text(contact, M, y + 4);
      y += 4;
    }
  } else {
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
    text(getItemName(item), M + 2, y + 4.5);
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
  const totalsTop = y;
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

  if (isPaid) {
    const r = 11;
    paidSeal(doc, M + r + 3, totalsTop + r - 3.5, r, {
      top: formatPaymentMethod(delivery.paymentMethod, "").toUpperCase(),
      bottom: dateText(delivery.updatedAt || delivery.deliveryDate || delivery.createdAt),
    });
    y = Math.max(y, totalsTop + r * 2 - 2);
  } else if (upiQr && due > 0) {
    // Scan-to-pay QR for the balance (customer can scan it from the gallery).
    const size = 22;
    const qrX = M + 2;
    doc.addImage(upiQr, "PNG", qrX, totalsTop - 3, size, size, "upiqr", "FAST");
    color(INK);
    font("bold", 7);
    text(`Scan to pay ${money(due)}`, qrX + size / 2, totalsTop + size + 0.5, { align: "center" });
    color(MUTED);
    font("normal", 6);
    text("Any UPI app", qrX + size / 2, totalsTop + size + 3.5, { align: "center" });
    y = Math.max(y, totalsTop + size + 6);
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

/**
 * @param {object} delivery
 * @param {{ billName?: string }} [options]  billName: name printed on the bill;
 *   "" prints no customer section; undefined uses the customer's name.
 * @returns {Promise<{ doc: import("jspdf").jsPDF, fileName: string }>}
 */
export const buildBillPdf = async (delivery, { billName } = {}) => {
  const customerName = delivery.customer && typeof delivery.customer === "object" ? delivery.customer.name : "";
  const name = String(billName ?? customerName ?? "").trim();
  const due = Math.max(Number(delivery.totalAmount || 0) - Number(delivery.paidAmount || 0), 0);
  const [{ jsPDF }, images, upiQr] = await Promise.all([
    import("jspdf"),
    loadImages(),
    due > 0 ? upiQrDataUrl({ amount: due, note: `Bill ${delivery.invoiceNumber || ""}`.trim() }).catch(() => null) : null,
  ]);
  images.upiQr = upiQr;

  // Measure on a tall scratch page, then draw on a page cut to fit.
  const height = drawBill(new jsPDF({ unit: "mm", format: [WIDTH, 2000] }), delivery, images, name);
  const pageHeight = Math.max(height + 2, 60);
  // jsPDF swaps width/height to match the orientation, so set it explicitly.
  const doc = new jsPDF({
    unit: "mm",
    format: [WIDTH, pageHeight],
    orientation: pageHeight >= WIDTH ? "portrait" : "landscape",
  });
  const end = drawBill(doc, delivery, images, name);

  doc.setFillColor(...RED);
  doc.rect(0, end + 0.5, WIDTH, 1.5, "F");

  // Customer name, bill number, date, e.g. "Afsal demo - INV-0375 - 8 Dec 2026.pdf"
  // (no name when "Skip name" was chosen).
  const fileName = `${[
    name.slice(0, 40),
    delivery.invoiceNumber || String(delivery._id).slice(-6),
    dateText(delivery.deliveryDate || delivery.createdAt),
  ]
    .filter(Boolean)
    .join(" - ")
    .replace(/[\\/:*?"<>|]+/g, "")}.pdf`;

  return { doc, fileName };
};
