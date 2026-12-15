"use client";

import { istDateKey } from "@/lib/ist";
import { getDashboardBundle } from "@/service/dashboardApi";
import { invalidateQueries, useQuery } from "@/utils/queryCache";

// Home + Reports numbers (one request: /api/dashboard/bundle). Loaded only on
// the screens that show them. Data from another IST day is never shown: it
// counts as not loaded, so the screen shows a placeholder until fresh data
// arrives. Saving an order or a payment marks it stale (see
// markOrderTotalsStale), so the next view refetches.

export const DASHBOARD_KEY = "dashboard";

const AUTO_REFRESH_INTERVAL_MS = 15000;

const fetchBundle = async () => (await getDashboardBundle()).data;

/** Refresh Home/Reports numbers (now if on screen, otherwise on next visit). */
export const loadDashboard = () => invalidateQueries(DASHBOARD_KEY);

// Kept so the app tree stays the same.
export const DashboardProvider = ({ children }) => children;

export const useDashboard = () => {
  const { data, error, refetch } = useQuery(DASHBOARD_KEY, fetchBundle, {
    staleTime: 15000,
    refetchInterval: AUTO_REFRESH_INTERVAL_MS,
  });

  const today = istDateKey();
  // Older server builds didn't send dateKey; accept those as today's.
  const fresh = data && (!data.dateKey || data.dateKey === today) ? data : null;

  return {
    stats: fresh?.dashboard.stats ?? null,
    todayPending: fresh?.dashboard.todayPending ?? [],
    todayCredit: fresh?.dashboard.todayCredit ?? [],
    customerCredits: fresh?.dashboard.customerCredits ?? [],
    sales: fresh?.dashboard.sales ?? null,
    dailyReport: fresh?.daily ?? null,
    monthlyReport: fresh?.monthly ?? null,
    dailyChart: fresh?.dailyChart ?? [],
    monthlyChart: fresh?.monthlyChart ?? [],
    loading: !fresh && !error,
    error: fresh ? null : error,
    loadDashboard: refetch,
  };
};
