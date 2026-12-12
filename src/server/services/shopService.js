import { db, unwrap } from "../lib/supabase";
import { DEFAULT_SHOP, normalizeShop } from "@/utils/shop";

// Shop details and the delivery boy's pay per order, set in Settings.
// Kept in app_settings (row "shop"); anything not saved yet uses DEFAULT_SHOP.

const ROW_ID = "shop";
const CACHE_MS = 30 * 1000;

let cached = null;

const PHONE = /^\+?\d{10,13}$/;
// name@bank, e.g. 8111949433@okbizicici, cma.stall@ybl
const UPI = /^[a-zA-Z0-9._-]{2,100}@[a-zA-Z][a-zA-Z0-9.-]{1,40}$/;

const bad = (message) => Object.assign(new Error(message), { status: 400 });

export const getShopService = async () => {
  if (cached && Date.now() - cached.at < CACHE_MS) {
    return cached.shop;
  }

  const row = unwrap(await db().from("app_settings").select("value").eq("id", ROW_ID).maybeSingle());
  const shop = normalizeShop(row?.value);
  cached = { at: Date.now(), shop };
  return shop;
};

/** The pay for one order, for new orders. */
export const getPayPerOrder = async () => (await getShopService()).payPerOrder;

const clean = (value) => String(value ?? "").trim().replace(/\s+/g, " ");
const digits = (value) => String(value ?? "").replace(/[^\d+]/g, "");

/** Saves whatever is given: { name, address, phone, gpay, upiIds, defaultUpi, payPerOrder }. */
export const saveShopService = async (patch = {}) => {
  const current = await getShopService();
  const next = { ...current };

  if (patch.name !== undefined) {
    next.name = clean(patch.name);
    if (!next.name) throw bad("Enter the shop name.");
    if (next.name.length > 60) throw bad("Keep the shop name under 60 letters.");
  }

  if (patch.address !== undefined) {
    next.address = clean(patch.address);
    if (next.address.length > 120) throw bad("Keep the address under 120 letters.");
  }

  if (patch.phone !== undefined) {
    next.phone = digits(patch.phone);
    if (next.phone && !PHONE.test(next.phone)) throw bad("Shop phone: enter a 10-digit number.");
  }

  if (patch.gpay !== undefined) {
    next.gpay = digits(patch.gpay);
    if (next.gpay && !PHONE.test(next.gpay)) throw bad("GPay number: enter a 10-digit number.");
  }

  if (patch.upiIds !== undefined) {
    if (!Array.isArray(patch.upiIds) || patch.upiIds.length === 0) throw bad("Add at least one UPI ID.");
    if (patch.upiIds.length > 6) throw bad("Up to 6 UPI IDs.");

    const seen = new Set();
    next.upiIds = patch.upiIds.map((entry, index) => {
      const upi = String(entry?.upi || "").trim().toLowerCase();
      const label = clean(entry?.label) || `UPI ${index + 1}`;

      if (!UPI.test(upi)) throw bad(`"${upi || "(empty)"}" is not a UPI ID. It looks like name@bank, e.g. 8111949433@okbizicici.`);
      if (seen.has(upi)) throw bad(`${upi} is added twice.`);
      if (label.length > 30) throw bad("Keep each UPI name under 30 letters.");
      seen.add(upi);

      return { id: String(entry?.id || `upi-${Date.now()}-${index}`).slice(0, 40), label, upi };
    });
  }

  if (patch.defaultUpi !== undefined) {
    next.defaultUpi = String(patch.defaultUpi);
  }

  if (patch.payPerOrder !== undefined) {
    const pay = Number(patch.payPerOrder);
    if (!Number.isFinite(pay) || pay < 0 || pay > 1000) throw bad("Pay per order must be from ₹0 to ₹1000.");
    next.payPerOrder = Math.round(pay * 100) / 100;
  }

  const shop = normalizeShop(next);
  const { id, ...value } = { id: ROW_ID, ...shop };

  unwrap(
    await db()
      .from("app_settings")
      .upsert({ id, value, updated_at: new Date().toISOString() }, { onConflict: "id" }),
  );

  cached = { at: Date.now(), shop };
  return shop;
};
