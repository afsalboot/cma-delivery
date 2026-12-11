import { test } from "node:test";
import assert from "node:assert/strict";

import { isClearMatch, matchCustomers, nameScore, parseVoiceOrder, pickBestHearing } from "./voiceOrder.js";

const places = [{ name: "Mankulam", shortNames: ["mkm"] }, { name: "Kunnamangalam", shortNames: [] }];
const customers = [
  { _id: "1", name: "Ummer Chayakada" },
  { _id: "2", name: "Umar Hotel" },
  { _id: "3", name: "Shareef" },
  { _id: "4", name: "Arafath" },
  { _id: "5", name: "Biju" },
];

test("name, kilo, chickens and place", () => {
  const order = parseVoiceOrder("Ummer chayakada 2 kilo 3 chicken Mankulam", places);
  assert.equal(order.name, "Ummer Chayakada");
  assert.equal(order.kg, 2);
  assert.equal(order.chickens, 3);
  assert.equal(order.place?.name, "Mankulam");
});

test("number words: hundreds, tens and Malayalam", () => {
  assert.equal(parseVoiceOrder("Arafath three hundred twenty rupees").amount, 320);
  assert.equal(parseVoiceOrder("Arafath one thousand two hundred").amount, 1200);
  assert.equal(parseVoiceOrder("Biju twenty five rupees").amount, 25);
  assert.equal(parseVoiceOrder("Biju randu kilo moonnu kozhi").kg, 2);
  assert.equal(parseVoiceOrder("Biju randu kilo moonnu kozhi").chickens, 3);
  assert.equal(parseVoiceOrder("Biju one and a half kilo").kg, 1.5);
});

test("common mishearings of units and numbers", () => {
  const order = parseVoiceOrder("Shareef to kilo 2 kitchen");
  assert.equal(order.kg, 2);
  assert.equal(order.chickens, 2);
  assert.equal(order.name, "Shareef");
  assert.equal(parseVoiceOrder("Biju 3 keylo").kg, 3);
});

test("names that sound the same match", () => {
  assert.ok(nameScore("Umar chaya kada", "Ummer Chayakada") >= 0.8);
  assert.ok(nameScore("Sharif", "Shareef") >= 0.8);
  assert.ok(nameScore("Ummer", "Ummer Chayakada") >= 0.8);
  assert.ok(nameScore("Biju", "Arafath") < 0.5);
});

test("a clear match is picked; a close call is not", () => {
  const sure = matchCustomers("umar chaya kada", customers);
  assert.equal(sure[0].customer._id, "1");
  assert.ok(isClearMatch(sure));

  // "Umar" alone fits both Ummer Chayakada and Umar Hotel: ask instead.
  assert.equal(isClearMatch(matchCustomers("Umar", customers)), false);
});

test("the guess that fits a saved customer wins over the first guess", () => {
  const best = pickBestHearing(["you more chai kadai 2 kilo", "Ummer chayakada 2 kilo"], { places, customers });
  assert.equal(best.text, "Ummer chayakada 2 kilo");
  assert.equal(best.matches[0].customer._id, "1");
  assert.equal(best.order.kg, 2);
});
