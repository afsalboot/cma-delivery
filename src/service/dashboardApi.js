import api from "@/utils/api";

export const getDashboardData =
  async () => {
    const res = await api.get(
      "/dashboard"
    );

    return res.data;
  };

export const getDailyReport =
  async () => {
    const res = await api.get(
      "/reports/daily"
    );

    return res.data;
  };

export const getMonthlyReport =
  async () => {
    const res = await api.get(
      "/reports/monthly"
    );

    return res.data;
  };

export const getDailyRevenueChart =
  async () => {
    const res = await api.get(
      "/charts/revenue/daily"
    );

    return res.data;
  };

export const getMonthlyRevenueChart =
  async () => {
    const res = await api.get(
      "/charts/revenue/monthly"
    );

    return res.data;
  };

// amount: optional. Omit to pay every unpaid order; send for a partial payout.
export const takeDeliveryBoyPayout =
  async ({ period, amount } = {}) => {
    const res = await api.post(
      "/reports/delivery-boy-payout",
      {
        period,
        amount,
      },
    );

    return res.data;
  };

// Stats, today/month reports and both charts in one request.
export const getDashboardBundle = async () => {
  const res = await api.get("/dashboard/bundle");

  return res.data;
};

// Reports → insights. pick: { mode, month | year | from + to } (see /api/reports/insights).
export const getReportInsights = async (pick) => {
  const res = await api.get("/reports/insights", { params: pick });

  return res.data.data;
};

// Reports for an IST date range (inclusive "YYYY-MM-DD" keys).
export const getPeriodReport = async ({ from, to }) => {
  const res = await api.get("/reports/period", { params: { from, to } });

  return res.data.data;
};
