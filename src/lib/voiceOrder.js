// Turns a spoken order into form values.
// "Ummer chayakada 2 kilo 3 chicken Mankulam" → name, kg, chickens, place.
// "Arafath 320 rupees" → name and amount.

const NUMBER_WORDS = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  // Common mishearings, and Malayalam numbers said in English letters.
  to: null, too: null, for: null,
  onnu: 1, randu: 2, rand: 2, moonu: 3, moonnu: 3, munnu: 3, naalu: 4, nalu: 4, anju: 5, anchu: 5, aaru: 6, aru: 6,
  ezhu: 7, eyu: 7, ettu: 8, ombathu: 9, onpathu: 9, pathu: 10,
  a: 1, an: 1, single: 1, double: 2,
};

// What the speech app often writes instead of the unit.
const KG_WORDS = "kg|kgs|kilo|kilos|kilogram|kilograms|kilogramme|kilo gram|k g|kelo|kilow|keylo|kilu";
const CHICKEN_WORDS = "chicken|chickens|chickan|chiken|kitchen|kitchens|kozhi|kozhikal|bird|birds|piece|pieces|nos|number";
const RUPEE_WORDS = "rupees|rupee|rs|inr|rupaye|roopa|rupa|bucks";
const FILLER = new Set(["for", "to", "and", "of", "the", "order", "delivery", "at", "in", "from", "only", "total", "amount", "is", "new"]);

// Digits for number words, and "one and a half" / "2 and half" / "1 point 5".
const normaliseNumbers = (text) => {
  let out = ` ${text} `;

  const word = Object.keys(NUMBER_WORDS).filter((w) => NUMBER_WORDS[w] !== null).join("|");
  out = out.replace(new RegExp(`\\b(${word}|\\d+)\\s+and\\s+(?:a\\s+)?half\\b`, "g"), (_, n) =>
    String((/^\d+$/.test(n) ? Number(n) : NUMBER_WORDS[n]) + 0.5),
  );
  out = out.replace(/\b(?:a\s+)?half\b/g, "0.5");
  out = out.replace(/\b(\d+)\s+point\s+(\d+)\b/g, "$1.$2");
  // "to" / "for" said before a unit mean 2 / 4 ("to kilo" = 2 kilo).
  out = out.replace(new RegExp(`\\b(to|too)\\s+(?=(?:${KG_WORDS}|${CHICKEN_WORDS})\\b)`, "g"), "2 ");
  out = out.replace(new RegExp(`\\bfor\\s+(?=(?:${KG_WORDS}|${CHICKEN_WORDS})\\b)`, "g"), "4 ");
  // "a"/"an" only count as one before a unit: "a kilo", not "a chicken stall".
  out = out.replace(
    new RegExp(`\\b(${Object.keys(NUMBER_WORDS).filter((w) => NUMBER_WORDS[w] !== null && w !== "a" && w !== "an").join("|")})\\b`, "g"),
    (w) => String(NUMBER_WORDS[w]),
  );
  // "3 hundred 20" → 320, "1 thousand 2 hundred" → 1200, "twenty five" → 25.
  out = out.replace(/\b(\d+)\s+thousand(?:\s+(?:and\s+)?(\d+)\s+hundred)?(?:\s+(?:and\s+)?(\d{1,2}))?\b/g, (_, t, h, r) =>
    String(Number(t) * 1000 + Number(h || 0) * 100 + Number(r || 0)),
  );
  out = out.replace(/\b(\d+)\s+hundred(?:\s+(?:and\s+)?(\d{1,2}))?\b/g, (_, h, r) => String(Number(h) * 100 + Number(r || 0)));
  out = out.replace(/\b([2-9]0)\s+([1-9])\b/g, (_, tens, ones) => String(Number(tens) + Number(ones)));
  out = out.replace(new RegExp(`\\b(?:a|an)\\s+(?=(?:${KG_WORDS}|${CHICKEN_WORDS})\\b)`, "g"), "1 ");
  // "₹320" and "1,200".
  out = out.replace(/₹\s*/g, " rs ").replace(/(\d),(\d{3})\b/g, "$1$2");

  return out.replace(/\s+/g, " ").trim();
};

const editDistance = (a, b) => {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const keep = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = keep;
    }
  }
  return row[b.length];
};

const squash = (value) => String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");

// A place spoken in the text: exact name or short form, or a close spelling
// of the name ("man kulam", "mankulum"). Returns { place, words } or null.
const findSpokenPlace = (words, places) => {
  let best = null;

  for (let size = Math.min(3, words.length); size >= 1; size -= 1) {
    for (let start = 0; start + size <= words.length; start += 1) {
      const said = squash(words.slice(start, start + size).join(""));
      if (said.length < 3) continue;

      for (const place of places) {
        const names = [place.name, ...(place.shortNames || [])].map(squash);
        const exact = names.includes(said);
        const name = squash(place.name);
        const close = !exact && said.length >= 6 && editDistance(said, name) <= (name.length >= 10 ? 2 : 1);

        if ((exact || close) && (!best || (exact && !best.exact) || (exact === best.exact && size > best.size))) {
          best = { place, start, size, exact };
        }
      }
    }
    if (best?.exact) break;
  }

  return best ? { place: best.place, start: best.start, size: best.size } : null;
};

/**
 * @param {string} transcript what was said
 * @param {{ name: string, shortNames?: string[] }[]} places
 * @returns {{ name: string, place: object|null, kg: number|null, chickens: number|null, amount: number|null }}
 */
export const parseVoiceOrder = (transcript, places = []) => {
  let text = normaliseNumbers(String(transcript || "").toLowerCase().replace(/[^\p{L}\p{N}₹.,\s]/gu, " "));
  const result = { name: "", place: null, kg: null, chickens: null, amount: null };

  const take = (pattern, apply) => {
    const match = pattern.exec(text);
    if (match) {
      apply(match);
      text = `${text.slice(0, match.index)} ${text.slice(match.index + match[0].length)}`.replace(/\s+/g, " ").trim();
    }
  };

  take(new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(?:${KG_WORDS})\\b`), (m) => (result.kg = Number(m[1])));
  take(new RegExp(`(\\d+)\\s*(?:${CHICKEN_WORDS})\\b`), (m) => (result.chickens = Number(m[1])));
  take(new RegExp(`(?:${RUPEE_WORDS})\\.?\\s*(\\d+(?:\\.\\d+)?)\\b`), (m) => (result.amount = Number(m[1])));
  if (result.amount === null) {
    take(new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(?:${RUPEE_WORDS})\\b`), (m) => (result.amount = Number(m[1])));
  }
  // A plain number left over is the amount when no weight was said ("Arafath 320").
  if (result.amount === null && result.kg === null) {
    take(/\b(\d{2,5})\b/, (m) => (result.amount = Number(m[1])));
  }

  let words = text.split(" ").filter(Boolean);
  const spoken = findSpokenPlace(words, places);
  if (spoken) {
    result.place = spoken.place;
    words = [...words.slice(0, spoken.start), ...words.slice(spoken.start + spoken.size)];
  }

  result.name = words
    .filter((w) => !FILLER.has(w) && !/^\d+(\.\d+)?$/.test(w))
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ")
    .trim();

  return result;
};

// --- Matching a heard name to a saved customer ------------------------------
// The speech app spells Malayalam names its own way ("Umar chaya kada" for
// "Ummer Chayakada"), so names are compared by how they sound.

/** Rough sound of a name: spelling variants written the same way. */
export const soundKey = (value) =>
  String(value || "")
    .toLowerCase()
    .replace(/[^a-z]/g, "")
    .replace(/zh/g, "l")
    .replace(/([tdbpkgs])h/g, "$1")
    .replace(/ph/g, "f")
    .replace(/[cq]/g, "k")
    .replace(/w/g, "v")
    .replace(/z/g, "s")
    .replace(/y/g, "i")
    .replace(/ee|ie|ei|ey/g, "i")
    .replace(/oo|ou|ow/g, "u")
    .replace(/(.)\1+/g, "$1")
    // Unstressed vowels drift (Ummer / Umar / Umer): keep the first one only.
    .replace(/(?!^)[aeiou]/g, "");

const similarity = (a, b) => {
  if (!a || !b) return 0;
  return 1 - editDistance(a, b) / Math.max(a.length, b.length);
};

/** 0..1: how well a heard name fits a customer's name (first name alone counts too). */
export const nameScore = (heard, customerName) => {
  const said = soundKey(heard);
  const full = soundKey(customerName);
  if (!said || !full) return 0;

  const whole = similarity(said, full);
  // Only part of the name said ("Ummer" for "Ummer Chayakada").
  const start = full.length > said.length ? similarity(said, full.slice(0, said.length)) * 0.92 : 0;
  // Each word said against each word of the name.
  const heardWords = String(heard).split(/\s+/).map(soundKey).filter(Boolean);
  const nameWords = String(customerName).split(/\s+/).map(soundKey).filter(Boolean);
  const perWord =
    heardWords.length && nameWords.length
      ? (heardWords.reduce((sum, word) => sum + Math.max(...nameWords.map((n) => similarity(word, n))), 0) / heardWords.length) *
        (heardWords.length >= nameWords.length ? 1 : 0.9)
      : 0;

  return Math.max(whole, start, perWord);
};

/** Customers sorted by how well they fit the heard name: [{ customer, score }]. */
export const matchCustomers = (heard, customers = [], limit = 6) =>
  customers
    .map((customer) => ({ customer, score: nameScore(heard, customer.name) }))
    .filter((row) => row.score >= 0.5)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

/** Sure enough to pick this customer without asking? */
export const isClearMatch = (matches) =>
  matches.length > 0 && matches[0].score >= 0.8 && (matches.length === 1 || matches[0].score - matches[1].score >= 0.08);

/**
 * The speech app gives up to five guesses. Pick the one that makes the most
 * sense here: a saved customer's name, a known place, a weight or amount.
 * @returns {{ text: string, order: ReturnType<typeof parseVoiceOrder>, matches: {customer, score}[] }}
 */
export const pickBestHearing = (texts = [], { places = [], customers = [] } = {}) => {
  let best = null;

  texts.filter(Boolean).forEach((text, index) => {
    const order = parseVoiceOrder(text, places);
    const matches = order.name ? matchCustomers(order.name, customers) : [];
    const score =
      (matches[0]?.score || 0) * 2 +
      (order.place ? 0.5 : 0) +
      (order.kg || order.amount ? 0.5 : 0) -
      index * 0.05; // the speech app's own order breaks ties

    if (!best || score > best.score) best = { text, order, matches, score };
  });

  return best ? { text: best.text, order: best.order, matches: best.matches } : null;
};
