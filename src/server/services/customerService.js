import { customers, deliveries, joinGpayNames, transactions } from "../db";
import {
  recalculateAllCustomerBalances,
  recalculateCustomerBalances,
} from "./customerBalanceService";

const normalizeText = (value) =>
  String(value || "").trim().toLowerCase().replace(/\s+/g, " ");

export const findExistingCustomer = ({ phone, normalizedName, normalizedPlace }) =>
  phone
    ? customers.findByPhone(phone)
    : customers.findByNameAndPlaceWithoutPhone(normalizedName, normalizedPlace);

export const createCustomerService = async (payload) => {
  const phone = payload.phone?.trim();
  const name = payload.name?.trim();
  const normalizedName = normalizeText(payload.name);
  const normalizedPlace = normalizeText(payload.place);
  const existingCustomer = await findExistingCustomer({
    phone,
    normalizedName,
    normalizedPlace,
  });

  if (existingCustomer) {
    throw new Error("This customer is already saved (same phone number, or same name and place).");
  }

  if (!name) {
    throw new Error("Enter the customer's name.");
  }

  return await customers.create({
    name,
    phone: phone || null,
    place: payload.place || "",
    normalizedName,
    normalizedPlace,
  });
};

export const getCustomersService = async () => recalculateAllCustomerBalances();

export const getCustomerByIdService = async (id) => {
  const customer = await recalculateCustomerBalances(id);

  if (!customer) {
    throw new Error("This customer was deleted. Pull down to refresh.");
  }

  return customer;
};

// Only the fields sent are changed (sending just { place } keeps the phone).
// A new place also moves the customer's orders that were at the old place,
// so the orders list, route and dues by area show where they live now.
export const updateCustomerService = async (id, payload) => {
  const has = (key) => Object.prototype.hasOwnProperty.call(payload, key);
  const name = payload.name?.trim();
  const phone = payload.phone?.trim();
  const place = String(payload.place || "").trim();
  const before = has("place") ? await customers.findById(id) : null;

  const updated = await customers.update(id, {
    ...(name
      ? {
          name,
          normalizedName: normalizeText(name),
        }
      : {}),
    ...(has("place") ? { place, normalizedPlace: normalizeText(place) } : {}),
    ...(has("phone") ? { phone: phone || null } : {}),
    ...(Array.isArray(payload.gpayNames) ? { gpayNamesText: joinGpayNames(payload.gpayNames) } : {}),
  });

  const oldPlace = normalizeText(before?.place);

  if (before && place && oldPlace !== normalizeText(place)) {
    const orderIds = (
      await deliveries.find({
        columns: "id, place",
        filter: (query) => query.eq("customer_id", id),
      })
    )
      .filter((order) => {
        const orderPlace = normalizeText(order.place);
        return !orderPlace || orderPlace === oldPlace;
      })
      .map((order) => String(order._id));

    if (orderIds.length > 0) {
      await deliveries.updateWhere({ place }, (query) => query.in("id", orderIds));
    }

    return { ...updated, movedOrders: orderIds.length };
  }

  return updated;
};

/** Adds one GPay name (from a matched payment) without touching anything else. */
export const addGpayNameService = async (id, name) => {
  const clean = String(name || "").trim();

  if (!clean) {
    throw new Error("No name to save.");
  }

  const customer = await customers.findById(id);

  if (!customer) {
    throw new Error("This customer was deleted. Pull down to refresh.");
  }

  return await customers.update(id, {
    gpayNamesText: joinGpayNames([...(customer.gpayNames || []), clean]),
  });
};

export const deleteCustomerService = async (id) => {
  const customer = await customers.findById(id);

  if (!customer) {
    return null;
  }

  const customerDeliveries = await deliveries.find({
    columns: "id",
    filter: (query) => query.eq("customer_id", id),
  });

  // Deliveries and transactions are removed by ON DELETE CASCADE.
  await customers.remove(id);

  return {
    customer,
    deletedDeliveries: customerDeliveries.length,
  };
};

export const mergeDuplicateCustomersService = async () => {
  const allCustomers = await customers.list({ ascending: true });
  const groups = new Map();

  allCustomers.forEach((customer) => {
    customer.storedNormalizedName = customer.normalizedName;
    customer.storedNormalizedPlace = customer.normalizedPlace;
    customer.normalizedName = normalizeText(customer.name);
    customer.normalizedPlace = normalizeText(customer.place);

    const hasPhone = Boolean(customer.phone?.trim());
    const key = hasPhone
      ? `phone:${customer.phone.trim()}`
      : `name-place:${customer.normalizedName}:${customer.normalizedPlace}`;

    if (!groups.has(key)) {
      groups.set(key, []);
    }

    groups.get(key).push(customer);
  });

  let merged = 0;

  // Store normalised names only where they actually changed (was: one write per
  // customer on every run), in parallel.
  await Promise.all(
    [...groups.values()]
      .map(([primary]) => primary)
      .filter(
        (primary) =>
          primary.normalizedName !== primary.storedNormalizedName ||
          primary.normalizedPlace !== primary.storedNormalizedPlace,
      )
      .map((primary) =>
        customers.update(primary._id, {
          normalizedName: primary.normalizedName,
          normalizedPlace: primary.normalizedPlace,
        }),
      ),
  );

  for (const [primary, ...duplicates] of groups.values()) {
    for (const duplicate of duplicates) {
      await deliveries.updateCustomer(duplicate._id, primary._id);
      await transactions.updateWhere({ customer: primary._id }, (query) =>
        query.eq("customer_id", duplicate._id),
      );
      await customers.remove(duplicate._id);
      merged += 1;
    }

    if (duplicates.length > 0) {
      await recalculateCustomerBalances(primary._id);
    }
  }

  return { merged };
};
