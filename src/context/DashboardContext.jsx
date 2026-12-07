"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

import { getDashboardBundle } from "@/service/dashboardApi";

const DashboardContext = createContext(null);

const AUTO_REFRESH_INTERVAL_MS = 15000;
// Focus + visibilitychange fire together when the app comes back; one refresh
// inside this window is enough.
const MIN_AUTO_REFRESH_GAP_MS = 4000;

export const DashboardProvider = ({ children }) => {
  const [stats, setStats] = useState(null);

  const [dailyReport, setDailyReport] = useState(null);

  const [monthlyReport, setMonthlyReport] = useState(null);

  const [dailyChart, setDailyChart] = useState([]);

  const [monthlyChart, setMonthlyChart] = useState([]);

  const [todayPending, setTodayPending] = useState([]);

  const [todayCredit, setTodayCredit] = useState([]);

  const [customerCredits, setCustomerCredits] = useState([]);

  const [loading, setLoading] = useState(true);

  const applyDashboardData = ({
    dashboardData,
    dailyData,
    monthlyData,
    dailyChartData,
    monthlyChartData,
  }) => {
    setStats(dashboardData.data.stats);

    setTodayPending(dashboardData.data.todayPending);

    setTodayCredit(dashboardData.data.todayCredit);

    setCustomerCredits(dashboardData.data.customerCredits);

    setDailyReport(dailyData?.data ?? dailyData);

    setMonthlyReport(monthlyData?.data ?? monthlyData);

    setDailyChart(dailyChartData?.data ?? []);

    setMonthlyChart(monthlyChartData?.data ?? []);
  };

  // One request for everything (see /api/dashboard/bundle).
  const fetchDashboardData = async () => {
    const { data } = await getDashboardBundle();

    return {
      dashboardData: { data: data.dashboard },
      dailyData: data.daily,
      monthlyData: data.monthly,
      dailyChartData: { data: data.dailyChart },
      monthlyChartData: { data: data.monthlyChart },
    };
  };

  // Never run two dashboard loads at once: callers share the one in flight.
  const inFlight = useRef(null);
  const lastLoadedAt = useRef(0);

  const loadDashboard = useCallback(async ({
    showLoading = false,
  } = {}) => {
    if (inFlight.current) {
      return inFlight.current;
    }

    inFlight.current = (async () => {
      try {
        if (showLoading) {
          setLoading(true);
        }

        applyDashboardData(await fetchDashboardData());
        lastLoadedAt.current = Date.now();
      } catch (error) {
        console.error("Dashboard load error:", error);
      } finally {
        inFlight.current = null;

        if (showLoading) {
          setLoading(false);
        }
      }
    })();

    return inFlight.current;
  }, []);

  useEffect(() => {
    let mounted = true;

    const fetchDashboard = async () => {
      try {
        const data = await fetchDashboardData();

        if (mounted) {
          applyDashboardData(data);
          lastLoadedAt.current = Date.now();
        }
      } catch (error) {
        console.error("Dashboard load error:", error);
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    fetchDashboard();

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
        loadDashboard();
      }
    };

    const intervalId = window.setInterval(
      refreshIfVisible,
      AUTO_REFRESH_INTERVAL_MS,
    );

    window.addEventListener("focus", refreshIfVisible);
    document.addEventListener("visibilitychange", refreshIfVisible);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", refreshIfVisible);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [loadDashboard]);

  return (
    <DashboardContext.Provider
      value={{
        stats,
        todayPending,
        todayCredit,
        customerCredits,
        dailyReport,
        monthlyReport,
        dailyChart,
        monthlyChart,
        loading,
        loadDashboard,
      }}
    >
      {children}
    </DashboardContext.Provider>
  );
};

export const useDashboard = () => {
  const context = useContext(DashboardContext);

  if (!context) {
    throw new Error("useDashboard must be used within DashboardProvider");
  }

  return context;
};
