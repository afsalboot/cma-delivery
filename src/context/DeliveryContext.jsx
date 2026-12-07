"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  getDeliveries,
  getDelivery,
  createDelivery,
  updateDelivery,
  deleteDelivery,
} from "@/service/deliveryApi";

const DeliveryContext = createContext();

const AUTO_REFRESH_INTERVAL_MS = 15000;
// Focus + visibilitychange fire together when the app comes back; one refresh
// inside this window is enough.
const MIN_AUTO_REFRESH_GAP_MS = 4000;

const orderTime = (order) => new Date(order.deliveryDate || order.createdAt || 0).getTime();

// Server replies without the customer join carry only the customer id; keep
// the full customer object we already have in that case.
const mergeOrder = (current, updated) => ({
  ...current,
  ...updated,
  customer:
    updated.customer && typeof updated.customer === "object"
      ? updated.customer
      : current?.customer ?? updated.customer,
});

export const DeliveryProvider = ({ children }) => {
  const [deliveries, setDeliveries] = useState([]);
  const [loading, setLoading] = useState(true);

  const inFlight = useRef(null);
  const lastLoadedAt = useRef(0);
  // Bumped on every local change. A load that started before a change may
  // carry old data, so its result is dropped and the list is fetched again.
  const changeVersion = useRef(0);

  const loadDeliveries = useCallback(async ({ showLoading = false } = {}) => {
    if (inFlight.current) {
      return inFlight.current;
    }

    inFlight.current = (async () => {
      try {
        if (showLoading) {
          setLoading(true);
        }

        // If something changed while loading, that result may be old: fetch
        // again (at most a few times) so local changes are never overwritten.
        for (let attempt = 0; attempt < 3; attempt += 1) {
          const startedAt = changeVersion.current;
          const data = await getDeliveries();

          if (startedAt === changeVersion.current) {
            setDeliveries(data.data || []);
            lastLoadedAt.current = Date.now();
            break;
          }
        }
      } catch (error) {
        console.error(error);
      } finally {
        inFlight.current = null;

        if (showLoading) {
          setLoading(false);
        }
      }
    })();

    return inFlight.current;
  }, []);

  /** Apply orders returned by the server right away (payments, edits). */
  const patchDeliveries = useCallback((updated = []) => {
    const list = updated.filter((order) => order?._id);

    if (list.length === 0) {
      return;
    }

    changeVersion.current += 1;
    setDeliveries((current) => {
      const byId = new Map(list.map((order) => [order._id, order]));

      return current.map((order) => (byId.has(order._id) ? mergeOrder(order, byId.get(order._id)) : order));
    });
  }, []);

  /** Refresh in the background; never makes a button wait. */
  const refreshInBackground = useCallback(() => {
    loadDeliveries();
  }, [loadDeliveries]);

  const getDeliveryById = async (id) => {
    const data = await getDelivery(id);

    return data.data;
  };

  const addDelivery = async (payload) => {
    const data = await createDelivery(payload);
    const created = data.data;

    if (created?._id) {
      changeVersion.current += 1;
      setDeliveries((current) =>
        [created, ...current.filter((order) => order._id !== created._id)].sort(
          (a, b) => orderTime(b) - orderTime(a),
        ),
      );
    }

    refreshInBackground();

    return created;
  };

  const editDelivery = async (id, payload) => {
    const data = await updateDelivery(id, payload);

    patchDeliveries([data.data]);
    refreshInBackground();

    return data.data;
  };

  const removeDelivery = async (id) => {
    await deleteDelivery(id);

    changeVersion.current += 1;
    setDeliveries((current) => current.filter((order) => order._id !== id));
    refreshInBackground();
  };

  useEffect(() => {
    let mounted = true;

    getDeliveries()
      .then((data) => {
        if (mounted) {
          setDeliveries(data.data || []);
          lastLoadedAt.current = Date.now();
        }
      })
      .catch((error) => console.error(error))
      .finally(() => {
        if (mounted) {
          setLoading(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const refreshIfVisible = () => {
      if (
        document.visibilityState === "visible" &&
        Date.now() - lastLoadedAt.current > MIN_AUTO_REFRESH_GAP_MS
      ) {
        loadDeliveries();
      }
    };

    const intervalId = window.setInterval(refreshIfVisible, AUTO_REFRESH_INTERVAL_MS);

    window.addEventListener("focus", refreshIfVisible);
    document.addEventListener("visibilitychange", refreshIfVisible);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", refreshIfVisible);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [loadDeliveries]);

  return (
    <DeliveryContext.Provider
      value={{
        deliveries,
        loading,
        loadDeliveries,
        patchDeliveries,
        getDeliveryById,
        addDelivery,
        editDelivery,
        removeDelivery,
      }}
    >
      {children}
    </DeliveryContext.Provider>
  );
};

export const useDeliveries = () => {
  const context = useContext(DeliveryContext);

  if (!context) {
    throw new Error("useDeliveries must be used within DeliveryProvider");
  }

  return context;
};
