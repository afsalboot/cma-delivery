import { formatPaymentMethod } from "./paymentLabels";

// Customer bill as a PDF (A5, one page per ~18 items). The delivery charge is
// never shown as its own line: it stays inside the item amount, so Total, Paid
// and Balance match what the app records.

const SHOP = "CMA Delivery";
const RED = [227, 38, 45];
const INK = [24, 24, 27];
const MUTED = [113, 113, 122];
const LINE = [228, 228, 231];
const SOFT = [250, 250, 250];
const GREEN = [5, 150, 105];
const AMBER = [217, 119, 6];

// Built-in PDF fonts have no ₹ glyph, so amounts use "Rs.".
const money = (value) =>
  `Rs. ${Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

const dateText = (value) =>
  value
    ? new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
    : "";

const timeText = (value) =>
  value ? new Date(value).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }) : "";

const itemDetails = (item) =>
  [
    Number(item.kg || 0) > 0 ? `${item.kg} kg` : null,
    Number(item.pricePerKg || 0) > 0 ? `@ ${money(item.pricePerKg)}/kg` : null,
    Number(item.quantity || 0) > 1 ? `Qty ${item.quantity}` : null,
  ]
    .filter(Boolean)
    .join("  ");

/** The logo SVG drawn to a PNG data URL; null if the browser can't. */
const loadLogo = () =>
  new Promise((resolve) => {
    try {
      const image = new Image();
      image.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = 160;
        canvas.height = 160;
        canvas.getContext("2d").drawImage(image, 0, 0, 160, 160);
        resolve(canvas.toDataURL("image/png"));
      };
      image.onerror = () => resolve(null);
      image.src = "/logo.svg";
    } catch {
      resolve(null);
    }
  });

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

/** @returns {Promise<{ doc: import("jspdf").jsPDF, fileName: string }>} */
export const buildBillPdf = async (delivery) => {
  const [{ jsPDF }, logo] = await Promise.all([import("jspdf"), loadLogo()]);

  const doc = new jsPDF({ unit: "mm", format: "a5" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 10;
  const right = W - M;

  const total = Number(delivery.totalAmount || 0);
  const paid = Number(delivery.paidAmount || 0);
  const due = Math.max(total - paid, 0);
  const change = Number(delivery.changeGiven || 0);
  const customerCredit = Number(delivery.customerCredit || 0);
  const customer = delivery.customer && typeof delivery.customer === "object" ? delivery.customer : {};

  const items =
    delivery.items?.length > 0
      ? delivery.items
      : [{ name: "Delivery order", amount: total }];
  const itemsSum = items.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const roundOff = total - itemsSum;

  const setColor = (rgb) => doc.setTextColor(...rgb);
  const text = (value, x, y, options) => doc.text(String(value ?? ""), x, y, options);

  // Header band
  doc.setFillColor(...RED);
  doc.rect(0, 0, W, 30, "F");

  if (logo) {
    doc.addImage(logo, "PNG", M, 7, 16, 16);
  }

  const titleX = logo ? M + 20 : M;
  setColor([255, 255, 255]);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  text(SHOP, titleX, 14);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  text("Fresh chicken, delivered", titleX, 20);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  text("BILL", right, 13, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  text(delivery.invoiceNumber || "", right, 19, { align: "right" });
  text(`${dateText(delivery.deliveryDate || delivery.createdAt)}  ${timeText(delivery.deliveryDate || delivery.createdAt)}`, right, 24, {
    align: "right",
  });

  // Billed to + status stamp
  let y = 40;
  setColor(MUTED);
  doc.setFontSize(8);
  text("BILLED TO", M, y);
  setColor(INK);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  text(customer.name || "Customer", M, y + 6);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  setColor(MUTED);
  const contact = [customer.phone, delivery.place || customer.place].filter(Boolean).join("  ·  ");
  if (contact) {
    text(contact, M, y + 11);
  }

  const status = statusOf(delivery, due);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  const stampW = doc.getTextWidth(status.label) + 8;
  doc.setDrawColor(...status.color);
  doc.setLineWidth(0.5);
  doc.roundedRect(right - stampW, y - 1, stampW, 8, 2, 2, "S");
  setColor(status.color);
  text(status.label, right - stampW / 2, y + 4.4, { align: "center" });

  // Items table
  y += 20;
  doc.setFillColor(...SOFT);
  doc.rect(M, y, W - M * 2, 8, "F");
  setColor(MUTED);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  text("#", M + 3, y + 5.3);
  text("ITEM", M + 10, y + 5.3);
  text("AMOUNT", right - 3, y + 5.3, { align: "right" });
  y += 8;

  items.forEach((item, index) => {
    const details = itemDetails(item);
    const rowH = details ? 12 : 8;

    if (y + rowH > H - 60) {
      doc.addPage();
      y = M;
    }

    setColor(MUTED);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    text(index + 1, M + 3, y + 5.5);
    setColor(INK);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    text(item.name || "Item", M + 10, y + 5.5);
    text(money(item.amount), right - 3, y + 5.5, { align: "right" });

    if (details) {
      setColor(MUTED);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      text(details, M + 10, y + 10);
    }

    y += rowH;
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.2);
    doc.line(M, y, right, y);
  });

  // Totals
  y += 6;
  const labelX = W / 2;
  const row = (label, value, { bold = false, color = INK, size = 9.5 } = {}) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(size);
    setColor(bold ? color : MUTED);
    text(label, labelX, y);
    setColor(color);
    text(value, right - 3, y, { align: "right" });
    y += size >= 12 ? 8 : 6;
  };

  if (Math.abs(roundOff) >= 0.01) {
    row("Subtotal", money(itemsSum));
    row("Round off", `${roundOff > 0 ? "+" : "-"} ${money(Math.abs(roundOff))}`);
  }

  y += 2;
  doc.setFillColor(...SOFT);
  doc.roundedRect(labelX - 3, y - 5.5, right - labelX + 3, 10, 2, 2, "F");
  y += 1;
  row("Total", money(total), { bold: true, size: 12 });

  if (paid > 0) {
    const method = formatPaymentMethod(delivery.paymentMethod, "");
    row(method ? `Paid (${method})` : "Paid", money(paid), { color: GREEN });
  }

  if (due > 0) {
    row(delivery.paymentStatus === "CREDIT" ? "On credit" : "Balance due", money(due), { bold: true, color: RED });
  }

  if (change > 0) {
    row("Change given", money(change));
  }

  if (customerCredit > 0) {
    row("Your credit with us", money(customerCredit), { color: GREEN });
  }

  // Footer
  setColor(MUTED);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  text("Thank you for your order!", W / 2, H - 14, { align: "center" });
  doc.setFontSize(7.5);
  text(`${SHOP}  ·  ${delivery.invoiceNumber || ""}`, W / 2, H - 9, { align: "center" });
  doc.setFillColor(...RED);
  doc.rect(0, H - 3, W, 3, "F");

  const safeName = String(customer.name || "customer").replace(/[^\w-]+/g, "_").slice(0, 30);
  const fileName = `Bill_${delivery.invoiceNumber || delivery._id}_${safeName}.pdf`;

  return { doc, fileName };
};
