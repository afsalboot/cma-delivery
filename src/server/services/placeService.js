import { db, selectAll, unwrap } from "../lib/supabase";
import { DEFAULT_PLACES, cleanShortNames, placeKey, tidyPlaceName } from "@/lib/places";

// Places list + keeping customers' and orders' place text in step with it.

const SETUP_MESSAGE =
  "The places list isn't set up on the server yet. Ask the app maker to finish setup.";

// The table is missing until the migration has been run.
const isMissingTable = (error) =>
  error?.code === "42P01" ||
  error?.code === "PGRST205" ||
  (/places/.test(error?.message || "") && /does not exist|schema cache/.test(error?.message || ""));

const toPlace = (row) => ({
  _id: row.id,
  name: row.name,
  shortNames: row.short_names || [],
  createdAt: row.created_at,
});

const loadPlaceRows = async () => {
  const { data, error } = await db().from("places").select("*").order("name", { ascending: true });

  if (error) {
    if (isMissingTable(error)) {
      return null;
    }
    throw new Error(error.message);
  }

  return data;
};

const loadCustomerPlaces = () =>
  selectAll(() => db().from("customers").select("id, place").order("id", { ascending: true }));

// Escape LIKE wildcards so ilike works as a case-insensitive "equals".
const likeExact = (value) => String(value).replace(/[\\%_]/g, (char) => `\\${char}`);

/** Set `to` as the place of every customer and order whose place is `from` (any case). */
const movePlaceText = async (from, to) => {
  const pattern = likeExact(String(from).trim());

  if (!pattern) {
    return 0;
  }

  const moved = unwrap(
    await db()
      .from("customers")
      .update({ place: to, normalized_place: placeKey(to) })
      .ilike("place", pattern)
      .select("id"),
  );

  unwrap(await db().from("deliveries").update({ place: to }).ilike("place", pattern).select("id"));

  return moved.length;
};

/**
 * { places: [{ _id, name, shortNames, customers }], unsorted: [{ text, customers }], setupNeeded }
 * unsorted: place texts on customers that match no place (old spellings).
 */
export const listPlacesService = async () => {
  const [rows, customerRows] = await Promise.all([loadPlaceRows(), loadCustomerPlaces()]);
  // Until the migration runs, offer the built-in list so the app still works.
  const places = rows === null ? DEFAULT_PLACES : rows.map(toPlace);

  const counts = new Map();
  const unsorted = new Map();
  let noPlace = 0;

  const byKey = new Map();
  places.forEach((place) => {
    byKey.set(placeKey(place.name), place);
    place.shortNames.forEach((short) => {
      if (!byKey.has(short)) byKey.set(short, place);
    });
  });

  customerRows.forEach(({ place: text }) => {
    const key = placeKey(text);

    if (!key) {
      noPlace += 1;
      return;
    }

    const place = byKey.get(key);

    // Exact name: counted on the place. A short form still on a customer is
    // listed as unsorted so it can be cleaned up.
    if (place && placeKey(place.name) === key) {
      counts.set(place._id, (counts.get(place._id) || 0) + 1);
      return;
    }

    const entry = unsorted.get(key) || { text: String(text).trim(), customers: 0, suggested: place?.name || null };
    entry.customers += 1;
    unsorted.set(key, entry);
  });

  return {
    places: places.map((place) => ({ ...place, customers: counts.get(place._id) || 0 })),
    unsorted: [...unsorted.values()].sort((a, b) => b.customers - a.customers),
    noPlace,
    setupNeeded: rows === null,
  };
};

const requireTable = async () => {
  if ((await loadPlaceRows()) === null) {
    throw new Error(SETUP_MESSAGE);
  }
};

const assertUniqueName = async (name, exceptId) => {
  const rows = unwrap(await db().from("places").select("id, name").ilike("name", likeExact(name)));

  if (rows.some((row) => row.id !== exceptId)) {
    throw new Error(`"${name}" is already in the places list.`);
  }
};

export const createPlaceService = async ({ name, shortNames } = {}) => {
  const clean = tidyPlaceName(name);

  if (!clean) {
    throw new Error("Enter the place name.");
  }

  await requireTable();
  await assertUniqueName(clean);

  const row = unwrap(
    await db()
      .from("places")
      .insert({ name: clean, short_names: cleanShortNames(shortNames) })
      .select("*")
      .single(),
  );

  return toPlace(row);
};

/** Rename and/or change short forms. A rename moves every customer and order too. */
export const updatePlaceService = async (id, { name, shortNames } = {}) => {
  await requireTable();

  const current = unwrap(await db().from("places").select("*").eq("id", id).maybeSingle());

  if (!current) {
    throw new Error("This place was deleted. Pull down to refresh.");
  }

  const patch = {};

  if (name !== undefined) {
    const clean = tidyPlaceName(name);

    if (!clean) {
      throw new Error("Enter the place name.");
    }

    if (clean !== current.name) {
      await assertUniqueName(clean, id);
      patch.name = clean;
    }
  }

  if (shortNames !== undefined) {
    patch.short_names = cleanShortNames(shortNames);
  }

  const row = Object.keys(patch).length
    ? unwrap(await db().from("places").update(patch).eq("id", id).select("*").single())
    : current;

  if (patch.name) {
    await movePlaceText(current.name, patch.name);
  }

  return toPlace(row);
};

/**
 * Delete a place. Its customers move to `moveTo` (a place name); without one,
 * a place that still has customers can't be deleted.
 */
export const deletePlaceService = async (id, { moveTo } = {}) => {
  await requireTable();

  const current = unwrap(await db().from("places").select("*").eq("id", id).maybeSingle());

  if (!current) {
    return { moved: 0 };
  }

  let moved = 0;

  if (moveTo) {
    const target = unwrap(await db().from("places").select("*").ilike("name", likeExact(moveTo)).maybeSingle());

    if (!target || target.id === id) {
      throw new Error("Choose a different place to move the customers to.");
    }

    moved = await movePlaceText(current.name, target.name);

    // Keep the old name and short forms working when typing.
    unwrap(
      await db()
        .from("places")
        .update({ short_names: cleanShortNames([...(target.short_names || []), placeKey(current.name), ...(current.short_names || [])]) })
        .eq("id", target.id),
    );
  } else {
    const { count } = await db().from("customers").select("id", { count: "exact", head: true }).ilike("place", likeExact(current.name));

    if (count > 0) {
      throw new Error(`${count} customer${count === 1 ? "" : "s"} still use this place. Move them to another place first.`);
    }
  }

  unwrap(await db().from("places").delete().eq("id", id));

  return { moved };
};

/**
 * Move customers whose place text is `text` (an old spelling) to the place
 * named `to`, and remember `text` as one of its short forms.
 */
export const assignPlaceTextService = async ({ text, to } = {}) => {
  await requireTable();

  if (!placeKey(text) || !placeKey(to)) {
    throw new Error("Choose the place to move them to.");
  }

  const target = unwrap(await db().from("places").select("*").ilike("name", likeExact(String(to).trim())).maybeSingle());

  if (!target) {
    throw new Error("This place was deleted. Pull down to refresh.");
  }

  const moved = await movePlaceText(text, target.name);
  const key = placeKey(text);

  if (key !== placeKey(target.name)) {
    unwrap(
      await db()
        .from("places")
        .update({ short_names: cleanShortNames([...(target.short_names || []), key]) })
        .eq("id", target.id),
    );
  }

  return { moved, place: target.name };
};
