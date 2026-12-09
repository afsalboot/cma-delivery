// Turns a spoken order into form values.
// "Ummer chayakada 2 kilo 3 chicken Mankulam" → name, kg, chickens, place.
// "Arafath 320 rupees" → name and amount.

const NUMBER_WORDS = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50,
  a: 1, an: 1, single: 1, double: 2,
};

const KG_WORDS = "kg|kgs|kilo|kilos|kilogram|kilograms|kilogramme|kilo gram";
const CHICKEN_WORDS = "chicken|chickens|chickan|kozhi|bird|birds|piece|pieces";
const RUPEE_WORDS = "rupees|rupee|rs|inr|rupaye";
const FILLER = new Set(["for", "to", "and", "of", "the", "order", "delivery", "at", "in", "from", "only", "total", "amount", "is", "new"]);

// Digits for number words, and "one and a half" / "2 and half" / "1 point 5".
const normaliseNumbers = (text) => {
  let out = ` ${text} `;

  const word = Object.keys(NUMBER_WORDS).join("|");
  out = out.replace(new RegExp(`\\b(${word}|\\d+)\\s+and\\s+(?:a\\s+)?half\\b`, "g"), (_, n) =>
    String((/^\d+$/.test(n) ? Number(n) : NUMBER_WORDS[n]) + 0.5),
  );
  out = out.replace(/\b(?:a\s+)?half\b/g, "0.5");
  out = out.replace(/\b(\d+)\s+point\s+(\d+)\b/g, "$1.$2");
  // "a"/"an" only count as one before a unit: "a kilo", not "a chicken stall".
  out = out.replace(
    new RegExp(`\\b(${Object.keys(NUMBER_WORDS).filter((w) => w !== "a" && w !== "an").join("|")})\\b`, "g"),
    (w) => String(NUMBER_WORDS[w]),
  );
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
