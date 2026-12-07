import { NextResponse } from "next/server";

import { getDashboardBundleService } from "@/server/services/dashboardService";

// Dashboard stats, today/month reports and both charts in one response.
export const GET = async () => {
  try {
    return NextResponse.json({ success: true, data: await getDashboardBundleService() });
  } catch (error) {
    return NextResponse.json(
      { success: false, message: error?.message || "Internal Server Error" },
      { status: 500 },
    );
  }
};
