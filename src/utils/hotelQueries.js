"use client";

import { getHotel, getHotels } from "@/service/hotelApi";
import { invalidateQueries, useQuery } from "@/utils/queryCache";

// Hotels data, cached between visits: the cached list shows at once and is
// refreshed in the background when older than 30 s. Any hotel payment, bill
// or adjustment calls invalidateHotels().

const STALE_MS = 30000;

export const useHotelsList = () => useQuery("hotels", getHotels, { staleTime: STALE_MS });

export const useHotelDetail = (id, { from, to } = {}) =>
  useQuery(id ? `hotels:${id}:${from || ""}:${to || ""}` : null, () => getHotel(id, { from, to }), {
    staleTime: STALE_MS,
  });

/** After any hotel change: list, Home card and every open hotel refetch. */
export const invalidateHotels = () => invalidateQueries("hotels");
