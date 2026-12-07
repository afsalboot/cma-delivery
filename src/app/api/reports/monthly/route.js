import { NextResponse } from "next/server";

import { getMonthlyReportService } from "@/server/services/reportService";

export const GET = async () => {
  try {
    const report = await getMonthlyReportService();

    return NextResponse.json({
      success: true,
      data: report,
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        message: error?.message || "Internal Server Error",
      },
      {
        status: 500,
      },
    );
  }
};
