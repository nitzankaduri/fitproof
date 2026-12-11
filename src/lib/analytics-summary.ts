import { DEFAULT_SIZES } from "./fit-match";
import type { DailyMetric, FitProofDatabase, SizeCode } from "./types";

export interface SkuSizeStat {
  size: SizeCode;
  count: number;
  percentage: number;
}

export interface SkuBreakdown {
  productId: string;
  sku: string;
  productName: string;
  color: string;
  price: number;
  totalReviews: number;
  sizes: SkuSizeStat[];
  fitCounts: {
    "Runs Small": number;
    "True to Size": number;
    "Runs Large": number;
  };
}

export interface WeeklyRoiReport {
  dateRangeLabel: string;
  widgetViews: number;
  sizeFilteredPurchases: number;
  returnsPreventedCount: number;
  returnsPreventedDollars: number;
  subscriptionMonthlyCost: number;
  weeklySubscriptionShare: number;
  netWeeklySavings: number;
  projectedMonthlySavings: number;
  netMonthlySavings: number;
  roiMultiple: number;
  topSkuTitle: string;
  topSkuTrueToSizePct: number;
}

export interface DashboardSummary {
  kpis: {
    widgetInteractions: number;
    widgetCvr: number;
    nonWidgetCvr: number;
    cvrLiftPct: number;
    cvrDeltaPts: number;
    estimatedReturnsPreventedCount: number;
    estimatedReturnsPreventedDollars: number;
    totalVerifiedFitReviews: number;
    importedReviewsCount: number;
  };
  weeklyReport: WeeklyRoiReport;
  dailyTrend: DailyMetric[];
  skuBreakdowns: SkuBreakdown[];
}

export function buildDashboardSummary(db: FitProofDatabase): DashboardSummary {
  const { analytics, products, reviews } = db;

  const widgetCvr =
    analytics.widgetSessions > 0
      ? Number(((analytics.widgetConversions / analytics.widgetSessions) * 100).toFixed(1))
      : 0;
  const nonWidgetCvr =
    analytics.nonWidgetSessions > 0
      ? Number(((analytics.nonWidgetConversions / analytics.nonWidgetSessions) * 100).toFixed(1))
      : 0;
  const cvrLiftPct =
    nonWidgetCvr > 0 ? Number((((widgetCvr - nonWidgetCvr) / nonWidgetCvr) * 100).toFixed(0)) : 0;

  const estimatedReturnsPreventedDollars = Math.round(
    analytics.estimatedReturnsPreventedCount *
      (analytics.avgOrderValue * 0.34 + analytics.avgReturnHandlingCost)
  );

  const skuBreakdowns: SkuBreakdown[] = products.map((product) => {
    const skuReviews = reviews.filter((r) => r.productId === product.id);
    const total = skuReviews.length;
    const sizePool =
      product.availableSizes.length > 0 ? product.availableSizes : DEFAULT_SIZES;

    const sizes = sizePool.map((size) => {
      const count = skuReviews.filter((r) => r.sizeBought === size).length;
      return {
        size,
        count,
        percentage: total > 0 ? Math.round((count / total) * 100) : 0,
      };
    });

    return {
      productId: product.id,
      sku: product.sku,
      productName: product.title,
      color: product.color || "Standard",
      price: product.price,
      totalReviews: total,
      sizes,
      fitCounts: {
        "Runs Small": skuReviews.filter((r) => r.fitFeedback === "Runs Small").length,
        "True to Size": skuReviews.filter((r) => r.fitFeedback === "True to Size").length,
        "Runs Large": skuReviews.filter((r) => r.fitFeedback === "Runs Large").length,
      },
    };
  });

  const last7 = analytics.dailyTrend.slice(-7);
  const weeklyViews = last7.reduce((sum, d) => sum + d.interactions, 0);
  const weeklyReturnsCount = last7.reduce((sum, d) => sum + d.returnsPrevented, 0);
  const perReturnSavings =
    analytics.avgOrderValue * 0.34 + analytics.avgReturnHandlingCost;
  const weeklyReturnsDollars = Math.round(weeklyReturnsCount * perReturnSavings);
  const weeklySizeFilteredPurchases = Math.max(
    weeklyReturnsCount,
    Math.round(weeklyViews * (widgetCvr / 100))
  );
  const subscriptionMonthlyCost = 149;
  const weeklySubscriptionShare = Math.round(subscriptionMonthlyCost / 4.33);
  const netWeeklySavings = weeklyReturnsDollars - weeklySubscriptionShare;
  const projectedMonthlySavings = Math.round(weeklyReturnsDollars * 4.33);
  const netMonthlySavings = projectedMonthlySavings - subscriptionMonthlyCost;
  const roiMultiple = Number(
    (projectedMonthlySavings / subscriptionMonthlyCost).toFixed(1)
  );
  const topSku =
    [...skuBreakdowns].sort((a, b) => b.totalReviews - a.totalReviews)[0] ?? null;
  const topSkuTtsPct =
    topSku && topSku.totalReviews > 0
      ? Math.round(
          (topSku.fitCounts["True to Size"] / topSku.totalReviews) * 100
        )
      : 0;
  const dateRangeLabel =
    last7.length >= 2
      ? `${last7[0].label} – ${last7[last7.length - 1].label}`
      : "Last 7 Days";

  return {
    kpis: {
      widgetInteractions: analytics.widgetInteractions,
      widgetCvr,
      nonWidgetCvr,
      cvrLiftPct,
      cvrDeltaPts: Number((widgetCvr - nonWidgetCvr).toFixed(1)),
      estimatedReturnsPreventedCount: analytics.estimatedReturnsPreventedCount,
      estimatedReturnsPreventedDollars,
      totalVerifiedFitReviews: reviews.length,
      importedReviewsCount: reviews.filter((r) => r.source === "imported").length,
    },
    weeklyReport: {
      dateRangeLabel,
      widgetViews: weeklyViews,
      sizeFilteredPurchases: weeklySizeFilteredPurchases,
      returnsPreventedCount: weeklyReturnsCount,
      returnsPreventedDollars: weeklyReturnsDollars,
      subscriptionMonthlyCost,
      weeklySubscriptionShare,
      netWeeklySavings,
      projectedMonthlySavings,
      netMonthlySavings,
      roiMultiple,
      topSkuTitle: topSku?.productName ?? "Store Catalog",
      topSkuTrueToSizePct: topSkuTtsPct,
    },
    dailyTrend: analytics.dailyTrend,
    skuBreakdowns,
  };
}
