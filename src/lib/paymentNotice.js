// Reads a phone notification (GPay, GPay for Business, a bank SMS) and tells
// whether it is money coming in, how much, and who sent it.
//
//   "Received ₹480.00 from MUHAMMED RAHIM K"          → 480, MUHAMMED RAHIM K
//   "Muhammed Rahim paid you ₹480"                     → 480, Muhammed Rahim
//   "Rs.480.00 credited to a/c XX1234 ... VPA rahim@okaxis" → 480, rahim@okaxis
//
// The Android side only captures the text (PaymentListenerService.java); all
// the reading is here, so a change in wording needs no new APK.

export const SOURCES = {
  "com.google.android.apps.nbu.paisa.user": "GPAY",
  "com.google.android.apps.nbu.paisa.merchant": "GPAY_BUSINESS",
  "com.phonepe.app": "PHONEPE",
  "net.one97.paytm": "PAYTM",
};

export const SOURCE_LABELS = {
  GPAY: "GPay",
  GPAY_BUSINESS: "GPay for Business",
  PHONEPE: "PhonePe",
  PAYTM: "Paytm",
  SMS: "Bank SMS",
};

export const sourceOf = (pkg) => SOURCES[pkg] || "SMS";

const AMOUNT = /(?:₹|\brs\.?|\binr)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i;

// Money in. "paid you" and "sent you" are GPay's words for it.
const INCOMING =
  /\b(received|credited|credit(?:ed)? (?:of|with)|paid you|sent you|has sent|deposited|added to your|money in)\b/i;

// Money out, or not a payment at all.
const NOT_INCOMING =
  /\b(debited|debit(?:ed)? (?:of|with)|you paid|paid to|sent to|you sent|spent|withdrawn|withdrawal|requested|requesting|request(?:ed)? (?:money|₹|rs)|collect request|otp|one time password|failed|declined|unsuccessful|reversed|refund(?:ed)?|cashback|reward|offer|due on|bill (?:of|for)|recharge|emi|autopay|mandate|balance is|bal:?\s|avl bal)\b/i;

const NAME_CHARS = "[A-Za-z][A-Za-z .'&-]{0,48}?";
// Words that end a name: "from RAHIM on 12-12", "from RAHIM via GPay", "from RAHIM.".
const NAME_END = "(?=\\s+(?:on|via|to|in|at|for|upi|ref|using|through|with|and|is|has|towards)\\b|\\s*[.,(:;!\\n]|\\s*$|\\s+\\d)";

const HONORIFIC = "(?:(?:mr|mrs|ms|dr)\\.?\\s+)?";
const PAID_YOU = new RegExp(`^\\s*${HONORIFIC}(${NAME_CHARS})\\s+(?:paid you|sent you|has sent you|has paid you)\\b`, "i");

const NAME_PATTERNS = [
  // "from VPA rahim@okaxis", "from rahim@okaxis"
  { re: /\bfrom\s+(?:vpa\s+|upi\s+id\s+)?([\w.-]+@[\w.-]+)/i, vpa: true },
  // "Muhammed Rahim paid you ₹480", "RAHIM K has sent you ₹480", "MR Afsal Rahman C A paid you ₹1.00"
  { re: PAID_YOU },
  // "Received ₹480 from MUHAMMED RAHIM K"
  { re: new RegExp(`\\bfrom\\s+(?:mr\\.?\\s+|mrs\\.?\\s+|ms\\.?\\s+)?(${NAME_CHARS})${NAME_END}`, "i") },
  // "by MUHAMMED RAHIM" (some banks)
  { re: new RegExp(`\\bby\\s+(${NAME_CHARS})${NAME_END}`, "i") },
  // "VPA rahim@okaxis" anywhere
  { re: /\b(?:vpa|upi id|upi)\s*[:-]?\s*([\w.-]+@[\w.-]+)/i, vpa: true },
];

// "from a/c XX1234", "from your account", "from UPI" are not people.
const NOT_A_NAME = /^(a\/?c\b|ac\b|acct|account|your|you\b|upi\b|vpa\b|bank\b|imps|neft|rtgs|xx|\*|the\b|google pay|gpay|phonepe|paytm|customer\b|unknown)/i;

const cleanName = (raw) =>
  String(raw || "")
    .replace(/\s+/g, " ")
    .replace(/[\s.'&-]+$/, "")
    .trim();

const amountOf = (text) => {
  const match = AMOUNT.exec(text);
  if (!match) return 0;
  const value = Number(match[1].replace(/,/g, ""));
  return Number.isFinite(value) && value > 0 ? Math.round(value * 100) / 100 : 0;
};

/** Who sent it: { name, vpa } (either may be ""). */
export const payerOf = (text) => {
  let name = "";
  let vpa = "";

  for (const { re, vpa: isVpa } of NAME_PATTERNS) {
    const match = re.exec(text);
    if (!match) continue;

    const value = cleanName(match[1]);
    if (!value) continue;

    if (isVpa) {
      vpa ||= value.toLowerCase();
    } else if (!name && !NOT_A_NAME.test(value) && (value.match(/[a-z]/gi) || []).length >= 2) {
      // At least two letters, not necessarily together: GPay shows initials like "MR A R C A".
      name = value;
    }
  }

  return { name, vpa };
};

/**
 * @param {{ pkg?: string, title?: string, text?: string, postTime?: number }} notice
 * @returns {{ incoming: boolean, amount: number, payerName: string, payerVpa: string, source: string }}
 */
export const parsePaymentNotice = ({ pkg = "", title = "", text = "" } = {}) => {
  const source = sourceOf(pkg);
  const titleText = String(title || "").trim();
  const bodyText = String(text || "").trim();
  // Body first: GPay puts the sentence there; the title is often just "₹480 received".
  const all = `${titleText}\n${bodyText}`;
  const amount = amountOf(bodyText) || amountOf(titleText);
  const incoming = amount > 0 && INCOMING.test(all) && !NOT_INCOMING.test(all);

  // GPay: title "MR Afsal Rahman C A paid you ₹1.00", text "Payment from slice".
  // The title names the person; "from slice" is only the app they paid with.
  const paidYou = PAID_YOU.exec(titleText);
  const titleName = paidYou ? cleanName(paidYou[1]) : "";

  // The name can be in the body or (GPay) the title alone, e.g. title "Muhammed Rahim", text "Paid you ₹480".
  let { name, vpa } = payerOf(bodyText);
  if (titleName && !NOT_A_NAME.test(titleName)) name = titleName;
  if (!name) {
    const fromTitle = payerOf(titleText);
    name = fromTitle.name;
    vpa ||= fromTitle.vpa;
  }
  if (!name && source !== "SMS" && /^\s*(paid you|sent you)/i.test(bodyText) && !AMOUNT.test(titleText)) {
    name = cleanName(titleText);
  }

  return { incoming, amount, payerName: name, payerVpa: vpa, source };
};

/** Name to show for a payment: the bank name, else the UPI ID, else "Someone". */
export const payerLabel = (payment) => payment?.payerName || payment?.payerVpa || "Someone";
