import { test } from "node:test";
import assert from "node:assert/strict";

import { customerDues, customerOwed, orderDue, totalOwed } from "./dues.js";
import { addDaysToKey, istDateKey, istDayStart, istDaysBetween, istStartOfMonth } from "./ist.js";

const order = (over) => ({ _id: Math.random().toString(36), paymentStatus: "PENDING", totalAmount: 0, paidAmount: 0, creditAmount: 0, customerCredit: 0, ...over });

test("unpaid order with no credit amount owes its total", () => {
  assert.equal(orderDue(order({ totalAmount: 380 })), 380);
});

test("part-paid order owes the rest; paid order owes nothing", () => {
  assert.equal(orderDue(order({ paymentStatus: "PARTIAL", totalAmount: 400, paidAmount: 150 })), 250);
  assert.equal(orderDue(order({ paymentStatus: "PAID", totalAmount: 400, paidAmount: 0 })), 0);
});

test("stored credit amount wins over total - paid", () => {
  assert.equal(orderDue(order({ totalAmount: 400, creditAmount: 390 })), 390);
});

test("customer dues match the /dues example: Afsal 380 + TEST Claude 320 = 700", () => {
  const rows = customerDues([
    order({ customer: { _id: "a", name: "Afsal" }, totalAmount: 380 }),
    order({ customer: { _id: "t", name: "TEST Claude" }, totalAmount: 320 }),
    order({ customer: { _id: "t", name: "TEST Claude" }, paymentStatus: "PAID", totalAmount: 500, paidAmount: 500 }),
  ]);
  assert.deepEqual(rows.map((row) => [row.name, row.due, row.orders]), [["Afsal", 380, 1], ["TEST Claude", 320, 1]]);
  assert.equal(totalOwed(rows), 700);
});

test("money held for a customer is taken off what they owe", () => {
  const orders = [
    order({ customer: "c1", totalAmount: 300 }),
    order({ customer: "c1", paymentStatus: "PAID", totalAmount: 200, paidAmount: 200, customerCredit: 50 }),
  ];
  assert.equal(customerDues(orders)[0].due, 250);
  assert.equal(customerOwed(orders), 250);
});

test("credit larger than dues leaves nothing owed", () => {
  const orders = [order({ customer: "c1", totalAmount: 30 }), order({ customer: "c1", paymentStatus: "PAID", customerCredit: 50 })];
  assert.equal(customerDues(orders).length, 0);
  assert.equal(customerOwed(orders), 0);
});

test("IST day keys and boundaries", () => {
  // 20:00 UTC on 8 Dec is 01:30 on 9 Dec in India.
  assert.equal(istDateKey("2026-12-08T20:00:00Z"), "2026-12-09");
  assert.equal(istDayStart("2026-12-09").toISOString(), "2026-12-08T18:30:00.000Z");
  assert.equal(istStartOfMonth(new Date("2026-11-30T19:00:00Z")).toISOString(), "2026-11-30T18:30:00.000Z");
  assert.equal(addDaysToKey("2026-12-01", -1), "2026-11-30");
  assert.equal(istDaysBetween("2026-12-06T19:00:00Z", "2026-12-09T05:00:00Z"), 2);
});
