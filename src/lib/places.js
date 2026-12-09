// Delivery places, shared by server and client.
//
// A place has a name ("Mankulam") and short forms typed on the route ("mkm").
// Customers and orders store the place name as text.

/** Lower case, single spaces, trimmed: how places are compared. */
export const placeKey = (value) => String(value || "").trim().toLowerCase().replace(/\s+/g, " ");

/** Short forms: lower case, no blanks or duplicates. */
export const cleanShortNames = (list = []) => [
  ...new Set(
    (Array.isArray(list) ? list : String(list).split(","))
      .map(placeKey)
      .filter(Boolean),
  ),
];

/** The place that `text` names (full name or a short form), or null. */
export const findPlace = (places = [], text) => {
  const key = placeKey(text);

  if (!key) {
    return null;
  }

  return (
    places.find((place) => placeKey(place.name) === key) ||
    places.find((place) => (place.shortNames || []).includes(key)) ||
    null
  );
};

/**
 * Places matching a search, best first: exact short form or name, then names
 * or short forms starting with it, then anything containing it.
 */
export const searchPlaces = (places = [], text) => {
  const key = placeKey(text);

  if (!key) {
    return [...places].sort((a, b) => a.name.localeCompare(b.name));
  }

  const rank = (place) => {
    const name = placeKey(place.name);
    const shorts = place.shortNames || [];

    if (name === key || shorts.includes(key)) return 0;
    if (name.startsWith(key) || shorts.some((short) => short.startsWith(key))) return 1;
    if (name.split(" ").some((word) => word.startsWith(key))) return 2;
    if (name.includes(key) || shorts.some((short) => short.includes(key))) return 3;
    return -1;
  };

  return places
    .map((place) => ({ place, score: rank(place) }))
    .filter(({ score }) => score >= 0)
    .sort((a, b) => a.score - b.score || a.place.name.localeCompare(b.place.name))
    .map(({ place }) => place);
};

/** Tidy a new place name: single spaces, first letter of each word upper case. */
export const tidyPlaceName = (value) =>
  String(value || "")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/(^|\s)(\p{Ll})/gu, (match, space, letter) => space + letter.toUpperCase());

// Used only until the places table exists (same list the migration seeds).
export const DEFAULT_PLACES = [
  ["Pavittappuram", ["ppm"]],
  ["Pavittappuram School", ["ppm school"]],
  ["Pavittappuram Padam", ["ppm padam"]],
  ["Mankulam", ["mkm"]],
  ["Kunnumpuram", ["knprm", "knnprm", "knpuram", "knpurm"]],
  ["Kottayamkunnu", ["ktymkn", "krymkn"]],
  ["Pallikunnu", ["pkn"]],
  ["Valayamkulam", ["vkm"]],
  ["Valayamkulam Assabah Side", ["assabah", "assabah back"]],
  ["Kolikkara", ["klr"]],
  ["Kizhikkara", ["kzr"]],
  ["Kokkur", ["kkr"]],
  ["Othaloor", ["otr"]],
  ["Othaloor Road", ["otr rd"]],
  ["Eravaramkunnu", ["ekn"]],
  ["Lakshamveed", ["lakveed", "lekveed"]],
].map(([name, shortNames]) => ({ _id: `default:${name}`, name, shortNames }));
