// Run: npm test   (Node's built-in test runner, no extra packages)
import assert from "node:assert/strict";
import { describe, it, test } from "node:test";

import { allocate, buildPassbook, computeBalance, oldestDueDays } from "./allocate.js";

const supply = (id, date, amount, billNumber) => ({ id: `s-${id}`, type: "supply", billId: id, billNumber, date, amount });
const payment = (id, date, amount, allocatedTo = []) => ({ id, type: "payment", mode: "cash", date, amount, allocatedTo });
const food = (id, date, amount) => ({ id, type: "food", date, amount });
const adjust = (id, date, amount, direction) => ({ id, type: "adjust", date, amount, direction });

const byNumber = (result) => Object.fromEntries(result.bills.map((bill) => [bill.billNumber || bill.id, bill]));

describe("Hotel Saravana acceptance example", () => {
  const account = {
    openingBalance: 8000,
    openingDate: "2026-12-01",
    entries: [
      supply("b401", "2026-12-02", 2640, "INV-401"),
      payment("p1", "2026-12-03", 3000),
      supply("b415", "2026-12-04", 3300, "INV-415"),
      food("f1", "2026-12-05", 810),
      supply("b428", "2026-12-06", 2320, "INV-428"),
    ],
    asOf: "2026-12-08T12:00:00",
  };

  it("running balance matches each step", () => {
    const { rows, closing, opening } = buildPassbook(account);
    assert.equal(opening.balance, 8000);
    assert.deepEqual(
      rows.map((row) => row.balance),
      [10640, 7640, 10940, 10130, 12450],
    );
    assert.equal(closing, 12450);
  });

  it("bills: opening partly paid, the rest fully due", () => {
    const result = allocate(account);
    const bills = byNumber(result);

    assert.deepEqual(
      { paid: bills.opening.paidAmount, due: bills.opening.dueAmount, status: bills.opening.status },
      { paid: 3810, due: 4190, status: "partly" },
    );
    for (const number of ["INV-401", "INV-415", "INV-428"]) {
      assert.equal(bills[number].status, "due");
      assert.equal(bills[number].paidAmount, 0);
    }
  });

  it("ledger total and bills total are both 12,450", () => {
    const result = allocate(account);
    assert.equal(computeBalance(account), 12450);
    assert.equal(result.totalDue, 12450);
    assert.equal(result.balance, 12450);
    assert.equal(result.advance, 0);
  });
});

describe("allocate", () => {
  it("settles the oldest bills first (FIFO)", () => {
    const result = allocate({
      entries: [supply("a", "2026-12-01", 100, "H-0001"), supply("b", "2026-12-02", 100, "H-0002"), payment("p", "2026-12-03", 150)],
    });
    const bills = byNumber(result);
    assert.equal(bills["H-0001"].status, "paid");
    assert.deepEqual([bills["H-0002"].paidAmount, bills["H-0002"].status], [50, "partly"]);
    assert.equal(result.totalDue, 50);
  });

  it("orders same-day bills by bill number (numerically)", () => {
    const result = allocate({
      entries: [supply("b", "2026-12-01", 100, "H-0010"), supply("a", "2026-12-01", 100, "H-0009"), payment("p", "2026-12-02", 100)],
    });
    assert.equal(byNumber(result)["H-0009"].status, "paid");
    assert.equal(byNumber(result)["H-0010"].status, "due");
  });

  it("partial payment leaves a due on that bill", () => {
    const result = allocate({ entries: [supply("a", "2026-12-01", 500, "H-0001"), payment("p", "2026-12-01", 200)] });
    const bill = byNumber(result)["H-0001"];
    assert.deepEqual([bill.paidAmount, bill.dueAmount, bill.status], [200, 300, "partly"]);
  });

  it("manual allocation pays the chosen bill first, remainder FIFO", () => {
    const result = allocate({
      entries: [
        supply("a", "2026-12-01", 100, "H-0001"),
        supply("b", "2026-12-02", 100, "H-0002"),
        payment("p", "2026-12-03", 150, ["b"]),
      ],
    });
    const bills = byNumber(result);
    assert.equal(bills["H-0002"].status, "paid");
    assert.deepEqual([bills["H-0001"].paidAmount, bills["H-0001"].status], [50, "partly"]);
  });

  it("manual allocation to a deleted bill falls back to FIFO", () => {
    const result = allocate({ entries: [supply("a", "2026-12-01", 100, "H-0001"), payment("p", "2026-12-02", 100, ["gone"])] });
    assert.equal(byNumber(result)["H-0001"].status, "paid");
  });

  it("overpayment becomes an advance (negative balance)", () => {
    const account = { entries: [supply("a", "2026-12-01", 100, "H-0001"), payment("p", "2026-12-02", 250)] };
    const result = allocate(account);
    assert.equal(result.totalDue, 0);
    assert.equal(result.advance, 150);
    assert.equal(result.balance, -150);
    assert.equal(computeBalance(account), -150);
  });

  it("food or minus-adjust larger than pending becomes an advance", () => {
    const result = allocate({
      openingBalance: 100,
      entries: [food("f", "2026-12-02", 80), adjust("x", "2026-12-03", 70, "minus")],
    });
    assert.equal(result.advance, 50);
    assert.equal(result.balance, -50);
  });

  it("an advance is used up by later bills", () => {
    const result = allocate({
      entries: [payment("p", "2026-12-01", 300), supply("a", "2026-12-02", 200, "H-0001"), supply("b", "2026-12-03", 200, "H-0002")],
    });
    const bills = byNumber(result);
    assert.equal(bills["H-0001"].status, "paid");
    assert.deepEqual([bills["H-0002"].paidAmount, bills["H-0002"].dueAmount], [100, 100]);
  });

  it("plus-adjust is a debit settled like a bill", () => {
    const result = allocate({ entries: [adjust("x", "2026-12-01", 40, "plus"), payment("p", "2026-12-02", 40)] });
    assert.equal(result.bills[0].kind, "adjust");
    assert.equal(result.bills[0].status, "paid");
    assert.equal(result.balance, 0);
  });

  it("negative opening balance starts as an advance", () => {
    const result = allocate({ openingBalance: -100, entries: [supply("a", "2026-12-01", 150, "H-0001")] });
    assert.equal(result.bills.length, 1);
    assert.equal(result.totalDue, 50);
  });

  it("days outstanding counts from the bill date; oldest due wins", () => {
    const result = allocate({
      openingBalance: 0,
      entries: [supply("a", "2026-11-20", 100, "H-0001"), supply("b", "2026-12-05", 100, "H-0002")],
      asOf: "2026-12-08T10:00:00",
    });
    assert.equal(byNumber(result)["H-0001"].daysOutstanding, 18);
    assert.equal(oldestDueDays(result), 18);
  });

  it("no floating-point drift on paise amounts", () => {
    const entries = Array.from({ length: 10 }, (_, index) => supply(`b${index}`, "2026-12-01", 0.1, `H-${index}`));
    entries.push(payment("p", "2026-12-02", 0.3));
    const result = allocate({ entries });
    assert.equal(result.totalDue, 0.7);
    assert.equal(computeBalance({ entries }), 0.7);
  });
});

describe("buildPassbook", () => {
  const entries = [
    supply("a", "2026-11-28", 1000, "H-0001"),
    payment("p", "2026-12-02", 400),
    supply("b", "2026-12-10", 500, "H-0002"),
  ];

  it("backdated entries land in date order and the running balance recomputes", () => {
    const backdated = [...entries, food("f", "2026-11-30", 100)];
    const { rows } = buildPassbook({ openingBalance: 0, entries: backdated });
    assert.deepEqual(
      rows.map((row) => [row.date, row.balance]),
      [
        ["2026-11-28", 1000],
        ["2026-11-30", 900],
        ["2026-12-02", 500],
        ["2026-12-10", 1000],
      ],
    );
  });

  it("a date range folds earlier entries into the period opening", () => {
    const { opening, rows, closing } = buildPassbook({ openingBalance: 200, entries, from: "2026-12-01", to: "2026-12-31" });
    assert.equal(opening.balance, 1200);
    assert.deepEqual(rows.map((row) => row.balance), [800, 1300]);
    assert.equal(closing, 1300);
  });

  it("entries after `to` are left out", () => {
    const { closing, rows } = buildPassbook({ openingBalance: 0, entries, to: "2026-12-05" });
    assert.equal(rows.length, 2);
    assert.equal(closing, 600);
  });
});

test("opening balance dated inside the period is a row on its date, not the period opening", () => {
  const book = buildPassbook({
    openingBalance: 500,
    openingDate: "2026-12-06",
    entries: [
      { id: "s1", type: "supply", amount: 200, date: "2026-12-08" },
      { id: "p0", type: "payment", amount: 100, date: "2026-12-06" },
    ],
    from: "2026-12-01",
    to: "2026-12-31",
  });

  assert.equal(book.opening.balance, 0);
  assert.deepEqual(
    book.rows.map((row) => [row.type, row.date, row.debit, row.credit, row.balance]),
    [
      ["opening", "2026-12-06", 500, 0, 500],
      ["payment", "2026-12-06", 0, 100, 400],
      ["supply", "2026-12-08", 200, 0, 600],
    ],
  );
  assert.equal(book.closing, 600);
});

test("opening balance dated before the period stays in the period opening", () => {
  const book = buildPassbook({
    openingBalance: 500,
    openingDate: "2026-11-20",
    entries: [{ id: "s1", type: "supply", amount: 200, date: "2026-11-25" }],
    from: "2026-12-01",
    to: "2026-12-31",
  });

  assert.equal(book.opening.balance, 700);
  assert.equal(book.rows.length, 0);
});

test("days outstanding count IST calendar days", () => {
  // 6 Dec bill; at 9 Dec 00:30 IST (8 Dec 19:00 UTC) it is 3 days old in India.
  const { bills } = allocate({ entries: [{ id: "s1", type: "supply", amount: 100, date: "2026-12-06", billId: "b1" }], asOf: "2026-12-08T19:00:00Z" });
  assert.equal(bills[0].daysOutstanding, 3);
});
