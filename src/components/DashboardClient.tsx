"use client";

import { useState } from "react";
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  Check,
  CheckCircle2,
  Copy,
  DollarSign,
  Mail,
  PackageCheck,
  RefreshCw,
  TrendingUp,
} from "lucide-react";
import type { DashboardSummary } from "@/lib/analytics-summary";

interface DashboardClientProps {
  initialSummary: DashboardSummary;
}

export function DashboardClient({ initialSummary }: DashboardClientProps) {
  const [summary, setSummary] = useState<DashboardSummary>(initialSummary);
  const [selectedSkuId, setSelectedSkuId] = useState<string>(
    initialSummary.skuBreakdowns[0]?.productId ?? ""
  );
  const [refreshing, setRefreshing] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/analytics", { cache: "no-store" });
      if (res.ok) {
        const next = (await res.json()) as DashboardSummary;
        setSummary(next);
      }
    } finally {
      setRefreshing(false);
    }
  };

  const { kpis, weeklyReport, dailyTrend, skuBreakdowns } = summary;
  const activeSku =
    skuBreakdowns.find((s) => s.productId === selectedSkuId) ??
    skuBreakdowns[0];

  const handleCopyWeeklyDigest = async () => {
    const text = [
      `Subject: FitProof Weekly ROI (${weeklyReport.dateRangeLabel}) — $${weeklyReport.returnsPreventedDollars.toLocaleString()} Saved`,
      `Widget Views: ${weeklyReport.widgetViews.toLocaleString()}`,
      `Size-Filtered Purchases: ${weeklyReport.sizeFilteredPurchases}`,
      `Estimated Returns Prevented: ${weeklyReport.returnsPreventedCount} ($${weeklyReport.returnsPreventedDollars.toLocaleString()})`,
      `Net Monthly Savings vs. $${weeklyReport.subscriptionMonthlyCost}/mo Plan: $${weeklyReport.netMonthlySavings.toLocaleString()} (${weeklyReport.roiMultiple}x ROI)`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const maxInteractions = Math.max(
    ...dailyTrend.map((d) => d.interactions),
    1
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-stone-200 pb-6">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200">
            <BarChart3 className="h-3.5 w-3.5" />
            Merchant ROI Console
          </span>
          <h1 className="mt-2.5 text-2xl font-semibold tracking-tight text-stone-900 sm:text-3xl">
            FitProof Performance & Return Savings
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Real-time attribution across widget interactions, conversion lift,
            and per-SKU sizing intelligence.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={refreshing}
          className="inline-flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-semibold text-stone-800 transition hover:bg-stone-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
          />
          <span>Refresh Live Telemetry</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-stone-500">
              Widget Interactions
            </span>
            <span className="rounded-lg bg-stone-100 p-2 text-stone-700">
              <Activity className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-mono text-3xl font-semibold text-stone-900">
            {kpis.widgetInteractions.toLocaleString()}
          </p>
          <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-emerald-700">
            <ArrowUpRight className="h-3.5 w-3.5" />
            <span>Updates live as shoppers slide H/W</span>
          </p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-stone-500">
              Conversion Rate Lift
            </span>
            <span className="rounded-lg bg-emerald-50 p-2 text-emerald-700">
              <TrendingUp className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-mono text-3xl font-semibold text-stone-900">
            +{kpis.cvrLiftPct}%
          </p>
          <p className="mt-1.5 text-xs text-stone-600">
            <strong className="font-mono text-emerald-700">
              {kpis.widgetCvr}%
            </strong>{" "}
            Widget Users vs{" "}
            <strong className="font-mono text-stone-700">
              {kpis.nonWidgetCvr}%
            </strong>{" "}
            Non-Users
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-emerald-900">
              Est. Returns Prevented
            </span>
            <span className="rounded-lg bg-emerald-600 p-2 text-white">
              <DollarSign className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-mono text-3xl font-semibold text-emerald-950">
            ${kpis.estimatedReturnsPreventedDollars.toLocaleString()}
          </p>
          <p className="mt-1.5 text-xs font-medium text-emerald-800">
            {kpis.estimatedReturnsPreventedCount} avoided fit-related returns
          </p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-stone-500">
              Verified Fit Reviews
            </span>
            <span className="rounded-lg bg-stone-100 p-2 text-stone-700">
              <PackageCheck className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-mono text-3xl font-semibold text-stone-900">
            {kpis.totalVerifiedFitReviews}
          </p>
          <p className="mt-1.5 text-xs text-stone-600">
            Across {skuBreakdowns.length} active SKUs ·{" "}
            <span className="font-medium text-stone-800">
              {kpis.importedReviewsCount} AI-imported
            </span>
          </p>
        </div>
      </div>

      {/* Conversion Comparison + 14-Day Activity Chart */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Conversion Comparison */}
        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs lg:col-span-5">
          <h2 className="text-sm font-semibold text-stone-900">
            Conversion Rate: Widget Users vs. Non-Users
          </h2>
          <p className="mt-1 text-xs text-stone-500">
            Shoppers who check body-match photos convert +{kpis.cvrDeltaPts}{" "}
            percentage points higher.
          </p>

          <div className="mt-6 space-y-5">
            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-stone-900">
                  FitProof Widget Users
                </span>
                <span className="font-mono font-semibold text-emerald-700">
                  {kpis.widgetCvr}% CVR
                </span>
              </div>
              <div className="mt-2 h-4 w-full overflow-hidden rounded-full bg-stone-100">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all"
                  style={{ width: `${Math.min(100, kpis.widgetCvr * 6)}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-stone-600">
                  Non-Widget Shoppers (Baseline)
                </span>
                <span className="font-mono font-semibold text-stone-700">
                  {kpis.nonWidgetCvr}% CVR
                </span>
              </div>
              <div className="mt-2 h-4 w-full overflow-hidden rounded-full bg-stone-100">
                <div
                  className="h-full rounded-full bg-stone-400 transition-all"
                  style={{ width: `${Math.min(100, kpis.nonWidgetCvr * 6)}%` }}
                />
              </div>
            </div>
          </div>

          <div className="mt-6 rounded-xl border border-stone-100 bg-stone-50 p-3.5 text-xs text-stone-600">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <p>
                <strong>Bracketed ordering drops 41%</strong> when shoppers see
                at least 3 verified body-match photos within ±5cm and ±6kg.
              </p>
            </div>
          </div>
        </div>

        {/* 14-Day Trend */}
        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-stone-900">
                14-Day Widget Interactions & Prevented Returns
              </h2>
              <p className="mt-0.5 text-xs text-stone-500">
                Daily body-match slider sessions & attributed avoided returns
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-stone-500">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-stone-900" />
                Interactions
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" />
                Returns Saved
              </span>
            </div>
          </div>

          <div className="mt-6 flex h-44 items-end gap-1.5 sm:gap-2">
            {dailyTrend.map((day) => {
              const barHeightPct = Math.max(
                10,
                Math.round((day.interactions / maxInteractions) * 100)
              );
              return (
                <div
                  key={day.date}
                  className="group flex flex-1 flex-col items-center gap-1.5"
                >
                  <div className="relative flex h-36 w-full items-end justify-center">
                    <div
                      className="w-full max-w-[26px] rounded-t-md bg-stone-900 transition-all group-hover:bg-emerald-600"
                      style={{ height: `${barHeightPct}%` }}
                      title={`${day.label}: ${day.interactions} interactions · ${day.returnsPrevented} returns prevented`}
                    />
                  </div>
                  <span className="text-[10px] text-stone-400">
                    {day.label.split(" ")[1]}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Size Distribution Breakdown per SKU */}
      <div className="mt-6 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-4">
          <div>
            <h2 className="text-sm font-semibold text-stone-900">
              Size Distribution & Fit Sentiment per SKU
            </h2>
            <p className="mt-0.5 text-xs text-stone-500">
              Computed live from persisted FitProof customer reviews — spot
              grading drift before returns spike.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-stone-100 p-1">
            {skuBreakdowns.map((sku) => (
              <button
                key={sku.productId}
                type="button"
                onClick={() => setSelectedSkuId(sku.productId)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  sku.productId === activeSku?.productId
                    ? "bg-white text-stone-900 shadow-xs"
                    : "text-stone-600 hover:text-stone-900"
                }`}
              >
                {sku.productName}{" "}
                <span className="ml-1 font-mono text-[10px] text-stone-400">
                  ({sku.sku})
                </span>
              </button>
            ))}
          </div>
        </div>

        {activeSku && (
          <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Size Bars */}
            <div className="space-y-3 lg:col-span-7">
              <div className="flex items-center justify-between text-xs text-stone-500">
                <span>
                  Purchase Size Share ·{" "}
                  <strong className="text-stone-900">
                    {activeSku.totalReviews} verified reviews
                  </strong>
                </span>
                <span>{activeSku.color}</span>
              </div>

              {activeSku.sizes.map((item) => (
                <div key={item.size} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-stone-900">
                      Size {item.size}
                    </span>
                    <span className="font-mono text-stone-600">
                      {item.count} orders ({item.percentage}%)
                    </span>
                  </div>
                  <div className="h-3 w-full overflow-hidden rounded-full bg-stone-100">
                    <div
                      className="h-full rounded-full bg-stone-900 transition-all"
                      style={{ width: `${item.percentage}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Fit Sentiment Panel */}
            <div className="rounded-xl border border-stone-200/80 bg-stone-50/70 p-4 lg:col-span-5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                Fit Feedback Breakdown ({activeSku.sku})
              </h3>

              <div className="mt-4 space-y-3">
                {(
                  [
                    {
                      label: "True to Size",
                      count: activeSku.fitCounts["True to Size"],
                      color: "bg-emerald-600",
                      pill: "bg-emerald-50 text-emerald-800 ring-emerald-200",
                    },
                    {
                      label: "Runs Small",
                      count: activeSku.fitCounts["Runs Small"],
                      color: "bg-amber-500",
                      pill: "bg-amber-50 text-amber-800 ring-amber-200",
                    },
                    {
                      label: "Runs Large",
                      count: activeSku.fitCounts["Runs Large"],
                      color: "bg-sky-500",
                      pill: "bg-sky-50 text-sky-800 ring-sky-200",
                    },
                  ] as const
                ).map((bucket) => {
                  const pct =
                    activeSku.totalReviews > 0
                      ? Math.round((bucket.count / activeSku.totalReviews) * 100)
                      : 0;
                  return (
                    <div key={bucket.label}>
                      <div className="flex items-center justify-between text-xs">
                        <span
                          className={`rounded-md px-2 py-0.5 font-medium ring-1 ${bucket.pill}`}
                        >
                          {bucket.label}
                        </span>
                        <span className="font-mono text-stone-700">
                          {bucket.count} ({pct}%)
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-stone-200">
                        <div
                          className={`h-full rounded-full ${bucket.color}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Weekly Merchant ROI Email Preview */}
      <div className="mt-6 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-stone-900 text-white">
              <Mail className="h-4 w-4 text-emerald-400" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-stone-900">
                Weekly Merchant ROI Email Preview
              </h2>
              <p className="text-xs text-stone-500">
                Automated Monday digest delivered to founders & merchandising leads
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCopyWeeklyDigest}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-100"
          >
            {copiedEmail ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                <span>Copied Digest</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy Email Summary</span>
              </>
            )}
          </button>
        </div>

        <div className="mt-4 overflow-hidden rounded-2xl border border-stone-200 bg-[#faf9f6]">
          {/* Email Envelope Header */}
          <div className="border-b border-stone-200 bg-white px-5 py-3 text-xs text-stone-600">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong className="text-stone-900">From:</strong> FitProof
                Insights &lt;reports@fitproof.ai&gt;
              </span>
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-200">
                {weeklyReport.dateRangeLabel}
              </span>
            </div>
            <p className="mt-1 text-sm font-semibold text-stone-900">
              Subject: ATELIER NOIR saved $
              {weeklyReport.returnsPreventedDollars.toLocaleString()} this week
              ({weeklyReport.roiMultiple}x ROI on FitProof)
            </p>
          </div>

          {/* Email Body */}
          <div className="p-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-stone-200 bg-white p-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wider text-stone-500">
                  Widget Views
                </p>
                <p className="mt-1.5 font-mono text-2xl font-semibold text-stone-900">
                  {weeklyReport.widgetViews.toLocaleString()}
                </p>
                <p className="mt-1 text-[11px] text-stone-500">
                  7-day body-match sessions
                </p>
              </div>

              <div className="rounded-xl border border-stone-200 bg-white p-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wider text-stone-500">
                  Size-Filtered Purchases
                </p>
                <p className="mt-1.5 font-mono text-2xl font-semibold text-stone-900">
                  {weeklyReport.sizeFilteredPurchases}
                </p>
                <p className="mt-1 text-[11px] text-stone-500">
                  Orders guided by FitProof
                </p>
              </div>

              <div className="rounded-xl border border-stone-200 bg-white p-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wider text-stone-500">
                  Est. Returns Prevented
                </p>
                <p className="mt-1.5 font-mono text-2xl font-semibold text-emerald-700">
                  ${weeklyReport.returnsPreventedDollars.toLocaleString()}
                </p>
                <p className="mt-1 text-[11px] text-stone-500">
                  {weeklyReport.returnsPreventedCount} avoided returns this week
                </p>
              </div>

              <div className="rounded-xl border border-emerald-300 bg-emerald-50/80 p-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wider text-emerald-900">
                  Net Savings vs. $149/mo
                </p>
                <p className="mt-1.5 font-mono text-2xl font-semibold text-emerald-950">
                  ${weeklyReport.netMonthlySavings.toLocaleString()}
                  <span className="text-xs font-normal text-emerald-800">
                    /mo
                  </span>
                </p>
                <p className="mt-1 text-[11px] font-semibold text-emerald-800">
                  ${weeklyReport.projectedMonthlySavings.toLocaleString()} run-rate − $149 plan ({weeklyReport.roiMultiple}x ROI)
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-white px-4 py-3 text-xs text-stone-600">
              <span>
                <strong>Top Performing SKU:</strong> {weeklyReport.topSkuTitle} (
                {weeklyReport.topSkuTrueToSizePct}% True to Size consensus)
              </span>
              <span className="font-mono text-emerald-700 font-semibold">
                Weekly Net Value: +${weeklyReport.netWeeklySavings.toLocaleString()} (after ~${weeklyReport.weeklySubscriptionShare}/wk plan cost)
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
