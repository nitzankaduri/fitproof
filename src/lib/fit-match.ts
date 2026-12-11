import type { FitRating, FitReview, SizeCode } from "./types";

export const DEFAULT_SIZES: SizeCode[] = ["XS", "S", "M", "L", "XL"];
export const HEIGHT_TOLERANCE_CM = 5;
export const WEIGHT_TOLERANCE_KG = 6;

export interface BodyMatchMeta {
  isExactMatch: boolean;
  heightDelta: number;
  weightDelta: number;
  similarityScore: number;
}

export interface SizeMatchBreakdown {
  size: SizeCode;
  count: number;
  percentage: number;
}

export interface ProductAggregateStats {
  totalReviews: number;
  bodyTaggedReviews: number;
  averageRating: number;
  fitBreakdown: {
    runsSmall: { count: number; percentage: number };
    trueToSize: { count: number; percentage: number };
    runsLarge: { count: number; percentage: number };
  };
  sizeDistribution: SizeMatchBreakdown[];
}

export interface FitMatchResult {
  matches: Array<FitReview & { matchMeta: BodyMatchMeta }>;
  matchMetaById: Record<string, BodyMatchMeta>;
  totalProductReviews: number;
  bodyTaggedCount: number;
  recommendedSize: SizeCode | null;
  recommendedPercentage: number;
  dominantFitRating: FitRating | null;
  sizeBreakdown: SizeMatchBreakdown[];
  overallStats: ProductAggregateStats;
}

function getDistance(
  reviewHeight: number,
  reviewWeight: number,
  heightCm: number,
  weightKg: number
): number {
  const hNorm = (reviewHeight - heightCm) / HEIGHT_TOLERANCE_CM;
  const wNorm = (reviewWeight - weightKg) / WEIGHT_TOLERANCE_KG;
  return Math.hypot(hNorm, wNorm);
}

function pickDominantFit(reviews: FitReview[]): FitRating | null {
  if (reviews.length === 0) return null;
  const counts: Record<FitRating, number> = {
    "Runs Small": 0,
    "True to Size": 0,
    "Runs Large": 0,
  };
  for (const r of reviews) {
    counts[r.fitFeedback] += 1;
  }
  const order: FitRating[] = ["True to Size", "Runs Small", "Runs Large"];
  return order.sort((a, b) => counts[b] - counts[a])[0];
}

export function computeProductStats(
  reviews: FitReview[],
  availableSizes: SizeCode[]
): ProductAggregateStats {
  const totalReviews = reviews.length;
  const bodyTaggedReviews = reviews.filter(
    (r) => r.heightCm !== null && r.weightKg !== null
  ).length;
  const averageRating =
    totalReviews > 0
      ? Number(
          (
            reviews.reduce((sum, r) => sum + (Number(r.rating) || 5), 0) /
            totalReviews
          ).toFixed(1)
        )
      : 0;

  const runsSmallCount = reviews.filter((r) => r.fitFeedback === "Runs Small").length;
  const trueToSizeCount = reviews.filter((r) => r.fitFeedback === "True to Size").length;
  const runsLargeCount = reviews.filter((r) => r.fitFeedback === "Runs Large").length;

  const pct = (count: number) =>
    totalReviews > 0 ? Math.round((count / totalReviews) * 100) : 0;

  const allSizes = Array.from(
    new Set([...availableSizes, ...reviews.map((r) => r.sizeBought).filter(Boolean)])
  );

  const sizeDistribution: SizeMatchBreakdown[] = allSizes.map((size) => {
    const count = reviews.filter((r) => r.sizeBought === size).length;
    return { size, count, percentage: pct(count) };
  });

  return {
    totalReviews,
    bodyTaggedReviews,
    averageRating,
    fitBreakdown: {
      runsSmall: { count: runsSmallCount, percentage: pct(runsSmallCount) },
      trueToSize: { count: trueToSizeCount, percentage: pct(trueToSizeCount) },
      runsLarge: { count: runsLargeCount, percentage: pct(runsLargeCount) },
    },
    sizeDistribution,
  };
}

export function calculateFitMatch(
  reviews: FitReview[],
  availableSizes: SizeCode[],
  heightCm: number,
  weightKg: number
): FitMatchResult {
  const overallStats = computeProductStats(reviews, availableSizes);

  const bodyTagged = reviews.filter(
    (r): r is FitReview & { heightCm: number; weightKg: number } =>
      typeof r.heightCm === "number" &&
      Number.isFinite(r.heightCm) &&
      typeof r.weightKg === "number" &&
      Number.isFinite(r.weightKg)
  );

  const matchMetaById: Record<string, BodyMatchMeta> = {};

  const withDistance = bodyTagged
    .map((review) => {
      const dist = getDistance(review.heightCm, review.weightKg, heightCm, weightKg);
      const isExactMatch =
        Math.abs(review.heightCm - heightCm) <= HEIGHT_TOLERANCE_CM &&
        Math.abs(review.weightKg - weightKg) <= WEIGHT_TOLERANCE_KG;
      const similarityScore = Math.max(
        0,
        Math.round((1 - Math.min(dist, 1.5) / 1.5) * 100)
      );
      const meta: BodyMatchMeta = {
        isExactMatch,
        heightDelta: review.heightCm - heightCm,
        weightDelta: review.weightKg - weightKg,
        similarityScore,
      };
      matchMetaById[review.id] = meta;
      return { review, dist, meta };
    })
    .sort((a, b) => a.dist - b.dist);

  const exactMatches = withDistance
    .filter(({ meta }) => meta.isExactMatch)
    .map(({ review, meta }) => ({ ...review, matchMeta: meta }));

  const sizeList = availableSizes.length > 0 ? availableSizes : DEFAULT_SIZES;
  const counts = new Map<SizeCode, number>(sizeList.map((s) => [s, 0]));
  for (const m of exactMatches) {
    counts.set(m.sizeBought, (counts.get(m.sizeBought) ?? 0) + 1);
  }

  const totalMatches = exactMatches.length;
  const sizeBreakdown: SizeMatchBreakdown[] = Array.from(counts.entries()).map(
    ([size, count]) => ({
      size,
      count,
      percentage: totalMatches > 0 ? Math.round((count / totalMatches) * 100) : 0,
    })
  );

  if (totalMatches === 0) {
    return {
      matches: [],
      matchMetaById,
      totalProductReviews: reviews.length,
      bodyTaggedCount: bodyTagged.length,
      recommendedSize: null,
      recommendedPercentage: 0,
      dominantFitRating: null,
      sizeBreakdown,
      overallStats,
    };
  }

  let recommendedSize: SizeCode = exactMatches[0].sizeBought;
  let maxCount = -1;
  for (const item of sizeBreakdown) {
    if (item.count > maxCount) {
      maxCount = item.count;
      recommendedSize = item.size;
    }
  }

  const recommendedReviews = exactMatches.filter(
    (m) => m.sizeBought === recommendedSize
  );

  return {
    matches: exactMatches,
    matchMetaById,
    totalProductReviews: reviews.length,
    bodyTaggedCount: bodyTagged.length,
    recommendedSize,
    recommendedPercentage: Math.round((maxCount / totalMatches) * 100),
    dominantFitRating: pickDominantFit(recommendedReviews),
    sizeBreakdown,
    overallStats,
  };
}
