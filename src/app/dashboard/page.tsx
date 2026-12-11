import { Suspense } from "react";
import { connection } from "next/server";
import { DashboardClient } from "@/components/DashboardClient";
import { buildDashboardSummary } from "@/lib/analytics-summary";
import { readDatabase } from "@/lib/storage";

async function DashboardLoader() {
  await connection();
  const db = await readDatabase();
  const summary = buildDashboardSummary(db);
  return <DashboardClient initialSummary={summary} />;
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="h-96 animate-pulse rounded-2xl bg-stone-200" />
        </div>
      }
    >
      <DashboardLoader />
    </Suspense>
  );
}
