// Shop details printed on bills and used for payments, and the delivery boy's
// pay per order. Set in Settings (saved on the server, app_settings row
// "shop"); these are the values until something is saved.
//
// SHOP is live: the app fills it from Settings at start (applyShop), so code
// that reads SHOP.name / SHOP.upi at the moment it runs gets the saved values.
// SHOP.upi is the default UPI ID; SHOP.upiIds lists them all.

export const DEFAULT_SHOP = {
  name: "CMA Chicken Stall",
  address: "Pavittappuram, Near Thrissur Bus Stop",
  phone: "9846344129",
  gpay: "8111949433",
  upiIds: [{ id: "main", label: "GPay for Business", upi: "8111949433@okbizicici" }],
  defaultUpi: "main",
  payPerOrder: 10,
};

/** Fills gaps with defaults and makes sure one UPI ID is the default. */
export const normalizeShop = (value = {}) => {
  const shop = { ...DEFAULT_SHOP, ...(value || {}) };
  const upiIds = Array.isArray(shop.upiIds) && shop.upiIds.length > 0 ? shop.upiIds : DEFAULT_SHOP.upiIds;
  const defaultUpi = upiIds.some((entry) => entry.id === shop.defaultUpi) ? shop.defaultUpi : upiIds[0].id;
  const pay = Number(shop.payPerOrder);

  return {
    name: shop.name || DEFAULT_SHOP.name,
    address: shop.address ?? "",
    phone: shop.phone ?? "",
    gpay: shop.gpay ?? "",
    upiIds,
    defaultUpi,
    payPerOrder: Number.isFinite(pay) && pay >= 0 ? pay : DEFAULT_SHOP.payPerOrder,
  };
};

const withUpi = (shop) => ({
  ...shop,
  upi: (shop.upiIds.find((entry) => entry.id === shop.defaultUpi) || shop.upiIds[0]).upi,
});

export const SHOP = withUpi(normalizeShop());

// Browser: keep the last copy so bills and QR codes are right even offline.
const CACHE_KEY = "cma.shop";
const listeners = new Set();
let version = 0;

export const applyShop = (value) => {
  Object.assign(SHOP, withUpi(normalizeShop(value)));
  version += 1;

  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(normalizeShop(value)));
    } catch {
      // Storage full or blocked: still fine for this session.
    }
  }

  listeners.forEach((listener) => listener());
};

/** The copy saved on this phone, used until the server answers (and offline). */
export const applyCachedShop = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
    if (saved) applyShop(saved);
  } catch {
    // Ignore a broken copy.
  }
};

export const subscribeShop = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const shopVersion = () => version;
