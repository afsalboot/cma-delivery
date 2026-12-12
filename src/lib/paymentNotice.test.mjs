import { test } from "node:test";
import assert from "node:assert/strict";

import { parsePaymentNotice } from "./paymentNotice.js";
import { isSureMatch, planPayment, rankPayers } from "./paymentMatch.js";

const GPAY = "com.google.android.apps.nbu.paisa.user";
const BIZ = "com.google.android.apps.nbu.paisa.merchant";
const SMS = "com.google.android.apps.messaging";

test("GPay for Business: received from", () => {
  const p = parsePaymentNotice({ pkg: BIZ, title: "Payment received", text: "Received ₹480.00 from MUHAMMED RAHIM K" });
  assert.equal(p.incoming, true);
  assert.equal(p.amount, 480);
  assert.equal(p.payerName, "MUHAMMED RAHIM K");
  assert.equal(p.source, "GPAY_BUSINESS");
});

test("GPay for Business live notification: initials name in the title", () => {
  const p = parsePaymentNotice({
    pkg: BIZ,
    title: "₹1 received from MR A R C A at 12:38 am",
    text: "See live notifications here when you receive customer payments",
  });
  assert.equal(p.incoming, true);
  assert.equal(p.amount, 1);
  assert.equal(p.payerName, "A R C A");
});

test("GPay: 'paid you' in title wins over 'Payment from slice' in body", () => {
  const p = parsePaymentNotice({ pkg: GPAY, title: "MR Afsal Rahman C A paid you ₹1.00", text: "Payment from slice" });
  assert.equal(p.incoming, true);
  assert.equal(p.amount, 1);
  assert.equal(p.payerName, "Afsal Rahman C A");
});

test("Federal Bank IMPS credit SMS", () => {
  const p = parsePaymentNotice({
    pkg: SMS,
    title: "AX-FEDBNK-S",
    text: "Rs 1 credited to your A/c XX7084 via IMPS on 13DEC2026 00:39:09 IMPS Ref no 634700949065 Bal:Rs 1013.75 -Federal Bank",
  });
  assert.equal(p.amount, 1);
});

test("GPay: name paid you", () => {
  const p = parsePaymentNotice({ pkg: GPAY, title: "₹1,250 received", text: "Shafeeq P paid you ₹1,250" });
  assert.equal(p.incoming, true);
  assert.equal(p.amount, 1250);
  assert.equal(p.payerName, "Shafeeq P");
});

test("GPay: name in title, paid you in text", () => {
  const p = parsePaymentNotice({ pkg: GPAY, title: "Anas Kv", text: "Paid you ₹300" });
  assert.equal(p.incoming, true);
  assert.equal(p.amount, 300);
  assert.equal(p.payerName, "Anas Kv");
});

test("Bank SMS with VPA", () => {
  const p = parsePaymentNotice({
    pkg: SMS,
    title: "AD-HDFCBK",
    text: "Rs.480.00 credited to a/c XX1234 on 12-12-26 by a/c linked to VPA rahim.k@okaxis (UPI Ref No 434512345678).",
  });
  assert.equal(p.incoming, true);
  assert.equal(p.amount, 480);
  assert.equal(p.payerVpa, "rahim.k@okaxis");
  assert.equal(p.source, "SMS");
});

test("Bank SMS with name", () => {
  const p = parsePaymentNotice({
    pkg: SMS,
    title: "VM-SBIUPI",
    text: "Dear UPI user A/C X5678 credited by Rs 250.00 on 12Dec26 from MUHAMMED RAHIM (UPI Ref 434500012345) -SBI",
  });
  assert.equal(p.incoming, true);
  assert.equal(p.amount, 250);
  assert.equal(p.payerName, "MUHAMMED RAHIM");
});

test("money out and other notices are ignored", () => {
  for (const text of [
    "You paid ₹200 to Ammu Stores",
    "Rs 500.00 debited from a/c XX1234 to VPA shop@okhdfc",
    "Rahim requested ₹480 from you",
    "₹50 cashback received on your payment",
    "Your OTP for payment of Rs 480 is 123456",
    "Payment of ₹480 failed",
  ]) {
    assert.equal(parsePaymentNotice({ pkg: GPAY, title: "", text }).incoming, false, text);
  }
});

test("from a/c is not a name", () => {
  const p = parsePaymentNotice({ pkg: SMS, title: "", text: "INR 900 credited to your account from A/c XX9911 via IMPS" });
  assert.equal(p.incoming, true);
  assert.equal(p.payerName, "");
});

const payers = [
  { id: "r", name: "Rahim", gpayNames: [], due: 480, orders: [{ id: "o1", due: 480, gpayLater: true, date: "2026-12-10" }] },
  { id: "s", name: "Suresh", gpayNames: [], due: 480, orders: [{ id: "o2", due: 480, gpayLater: false, date: "2026-12-11" }] },
  { id: "a", name: "Anas", gpayNames: ["SHAFEEQ P"], due: 900, orders: [{ id: "o3", due: 300, date: "2026-12-01" }, { id: "o4", due: 600, date: "2026-12-05" }] },
];

test("GPay later order of the amount comes first; bank name helps", () => {
  const ranked = rankPayers({ amount: 480, payerName: "MUHAMMED RAHIM K" }, payers);
  assert.equal(ranked[0].payer.id, "r");
  assert.equal(ranked[1].payer.id, "s");
  assert.equal(isSureMatch(ranked), false);
});

test("unknown sender: amount alone still lists both", () => {
  const ranked = rankPayers({ amount: 480, payerName: "SOMEONE NEW" }, payers);
  assert.deepEqual(ranked.map((r) => r.payer.id), ["r", "s"]);
});

test("saved GPay name is a sure match even with a different amount", () => {
  const ranked = rankPayers({ amount: 500, payerName: "Shafeeq P" }, payers);
  assert.equal(ranked[0].payer.id, "a");
  assert.equal(isSureMatch(ranked), true);
});

test("plan: exact order alone, else oldest first, capped at what is owed", () => {
  assert.deepEqual(planPayment(payers[2], 600).deliveryIds, ["o4"]);
  const part = planPayment(payers[2], 500);
  assert.deepEqual(part.deliveryIds, ["o3", "o4"]);
  assert.equal(part.amount, 500);
  const over = planPayment(payers[2], 1000);
  assert.equal(over.amount, 900);
  assert.equal(over.extra, 100);
});
