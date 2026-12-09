import { db } from "./supabase";
import { deliveries } from "../db";

// Payments saved offline are uploaded later and may be sent twice (the reply
// to the first try got lost). Each carries a `requestId`; the first request
// claims it, a repeat just returns the order as it is now.

const VALID_ID = /^[A-Za-z0-9-]{8,80}$/;

/**
 * Run `handler` once per requestId. Without an id, or before the
 * client_requests table exists, it simply runs.
 * @returns handler's result, or the current order for a repeat.
 */
export const onceForRequest = async (requestId, deliveryId, handler) => {
  if (!requestId || !VALID_ID.test(String(requestId))) {
    return handler();
  }

  const { error } = await db().from("client_requests").insert({ id: String(requestId) });

  if (error?.code === "23505") {
    // Already done: return the order so the app can show it.
    return deliveryId ? deliveries.findById(deliveryId, { withCustomer: true }) : null;
  }

  if (error) {
    // Table missing or not reachable: don't block the payment.
    console.warn("client_requests not used:", error.message);
    return handler();
  }

  try {
    return await handler();
  } catch (handlerError) {
    // Not applied: let a retry run it.
    await db().from("client_requests").delete().eq("id", String(requestId));
    throw handlerError;
  }
};
