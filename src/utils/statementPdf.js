import { GREEN, INK, LINE, M, MUTED, RED, SOFT, WIDTH, drawShopHeader, heartIcon, loadImages, money } from "./billPdf";
import { entryLabel, formatDay, todayKey } from "./hotels";

// Hotel account statement as a PDF: same receipt width and header as bills.
// Opening balance for the period, every entry with a running balance, and
// the closing balance. Built from the passbook the server computed.

const COLS = { date: M, details: M + 15, debit: 66, credit: 82, balance: WIDTH - M };

const draw = (doc, { hotel, passbook, range }, images) => {
  const W = WIDTH;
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
  const short = (value) => money(value).replace("Rs. ", "");
  const balanceText = (value) => (value < 0 ? `Adv ${short(-value)}` : short(value));

  let y = drawShopHeader(doc, images, W);

  // Title
  y += 5;
  color(INK);
  font("bold", 10);
  text("Account statement", M, y);
  color(MUTED);
  font("normal", 7.5);
  const period = range.from || range.to ? `${formatDay(range.from || passbook.opening.date)} – ${formatDay(range.to || todayKey())}` : "All entries";
  text(period, right, y, { align: "right" });

  y += 6;
  color(INK);
  font("bold", 10);
  text(hotel.name, M, y);
  const contact = [hotel.phone, hotel.place].filter(Boolean).join("  ·  ");
  if (contact) {
    color(MUTED);
    font("normal", 7.5);
    text(contact, M, y + 4);
    y += 4;
  }

  // Table header
  y += 4;
  doc.setFillColor(...SOFT);
  doc.rect(M, y, W - M * 2, 6, "F");
  color(MUTED);
  font("bold", 6.5);
  text("DATE", COLS.date + 1, y + 4);
  text("DETAILS", COLS.details, y + 4);
  text("+CHICKEN", COLS.debit, y + 4, { align: "right" });
  text("-PAID", COLS.credit, y + 4, { align: "right" });
  text("DUE", COLS.balance - 1, y + 4, { align: "right" });
  y += 6;

  const row = ({ date, label, sub, debit, credit, balance, bold }) => {
    const h = sub ? 8.5 : 6;
    color(MUTED);
    font("normal", 7);
    text(date, COLS.date + 1, y + 4);
    color(INK);
    font(bold ? "bold" : "normal", 7.5);
    text(doc.splitTextToSize(label, COLS.debit - 15 - COLS.details)[0], COLS.details, y + 4);
    if (sub) {
      color(MUTED);
      font("normal", 6.5);
      text(doc.splitTextToSize(sub, COLS.debit - 15 - COLS.details)[0], COLS.details, y + 7.3);
    }
    font("normal", 7.5);
    color(INK);
    if (debit) text(short(debit), COLS.debit, y + 4, { align: "right" });
    color(GREEN);
    if (credit) text(short(credit), COLS.credit, y + 4, { align: "right" });
    color(balance < 0 ? GREEN : INK);
    font("bold", 7.5);
    text(balanceText(balance), COLS.balance - 1, y + 4, { align: "right" });
    y += h;
    rule(y);
  };

  const dayShort = (key) => formatDay(key).replace(/ \d{4}$/, "");

  row({
    date: passbook.opening.date ? dayShort(passbook.opening.date) : "",
    label: range.from ? "Due at start of period" : "Due at start",
    balance: passbook.opening.balance,
    bold: true,
  });

  passbook.rows.forEach((entry) => {
    row({
      date: dayShort(entry.date),
      label: entry.type === "payment" ? `Received (${entry.mode === "upi" ? "UPI" : "Cash"})` : entryLabel(entry),
      sub: entry.source === "bill" && entry.type === "payment" ? `On bill ${entry.billNumber || ""}` : entry.note,
      debit: entry.debit,
      credit: entry.credit,
      balance: entry.balance,
    });
  });

  if (passbook.rows.length === 0) {
    color(MUTED);
    font("normal", 7.5);
    text("No entries in this period.", W / 2, y + 5, { align: "center" });
    y += 8;
    rule(y);
  }

  // Totals for the period
  const supplied = passbook.rows.reduce((sum, entry) => sum + (entry.type === "supply" ? entry.debit : 0), 0);
  const otherAdded = passbook.rows.reduce((sum, entry) => sum + (entry.type === "supply" ? 0 : entry.debit), 0);
  const received = passbook.rows.reduce((sum, entry) => sum + entry.credit, 0);

  y += 5;
  const labelX = W * 0.45;
  const total = (label, value, valueColor = INK, bold = false) => {
    font(bold ? "bold" : "normal", 8.5);
    color(bold ? valueColor : MUTED);
    text(label, labelX, y);
    color(valueColor);
    text(value, right - 2, y, { align: "right" });
    y += 4.8;
  };

  total("Chicken given", money(supplied));
  if (otherAdded > 0) total("Earlier due / due corrected", money(otherAdded));
  total("Paid + food taken", money(received), GREEN);
  y += 1.5;
  doc.setFillColor(...SOFT);
  doc.roundedRect(labelX - 2, y - 4.2, right - labelX + 2, 7, 1.5, 1.5, "F");
  const closing = passbook.closing;
  font("bold", 10.5);
  color(closing < 0 ? GREEN : closing > 0 ? RED : INK);
  text(closing < 0 ? "Advance (paid extra)" : "Due now", labelX, y + 0.5);
  text(money(Math.abs(closing)), right - 2, y + 0.5, { align: "right" });
  y += 8;

  // Footer
  rule(y);
  y += 5;
  const thanks = "Thanks for your business";
  color(MUTED);
  font("normal", 8.5);
  const thanksW = doc.getTextWidth(thanks);
  const thanksX = (W - thanksW - 4) / 2;
  text(thanks, thanksX, y);
  heartIcon(doc, thanksX + thanksW + 1.6, y - 2.6);

  return y + 4;
};

/**
 * @param {{ hotel, passbook, range: { from?: string, to?: string } }} input
 * @returns {Promise<{ doc: import("jspdf").jsPDF, fileName: string }>}
 */
export const buildStatementPdf = async (input) => {
  const [{ jsPDF }, images] = await Promise.all([import("jspdf"), loadImages()]);
  const height = draw(new jsPDF({ unit: "mm", format: [WIDTH, 5000] }), input, images);
  const pageHeight = Math.max(height + 2, 60);
  const doc = new jsPDF({ unit: "mm", format: [WIDTH, pageHeight], orientation: pageHeight >= WIDTH ? "portrait" : "landscape" });
  const end = draw(doc, input, images);

  doc.setFillColor(...RED);
  doc.rect(0, end + 0.5, WIDTH, 1.5, "F");

  const period = input.range.from ? ` - ${formatDay(input.range.from)} to ${formatDay(input.range.to)}` : "";
  const fileName = `${`Statement - ${input.hotel.name}${period}`.replace(/[\\/:*?"<>|]+/g, "")}.pdf`;

  return { doc, fileName };
};
