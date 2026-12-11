import { NextResponse } from "next/server";
import { connection } from "next/server";
import { buildDashboardSummary } from "@/lib/analytics-summary";
import { readDatabase, updateDatabase } from "@/lib/storage";

export async function GET() {
  await connection();
  const db = await readDatabase();
  return NextResponse.json(buildDashboardSummary(db));
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      event?: "slider_change" | "review_open" | "size_select" | "add_to_bag";
    };

    const updated = await updateDatabase((db) => {
      db.analytics.widgetInteractions += 1;
      const latestDay = db.analytics.dailyTrend[db.analytics.dailyTrend.length - 1];
      if (latestDay) {
        latestDay.interactions += 1;
      }
      if (body.event === "add_to_bag") {
        db.analytics.widgetConversions += 1;
        db.analytics.estimatedReturnsPreventedCount += 1;
        if (latestDay) {
          latestDay.returnsPrevented += 1;
        }
      }
      return db.analytics.widgetInteractions;
    });

    return NextResponse.json({ widgetInteractions: updated });
  } catch {
    return NextResponse.json({ error: "Invalid analytics payload" }, { status: 400 });
  }
}
