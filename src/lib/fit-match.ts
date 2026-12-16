import {
  EXACT_HEIGHT_TOLERANCE_CM,
  EXACT_WEIGHT_TOLERANCE_KG,
  recommendSize,
  type RecommendConfidence,
  type RecommendTier,
} from "./recommendSize";
import type { FitReview, SizeCode } from "./types";

export const DEFAULT_SIZES: SizeCode[] = ["XS", "S", "M", "L", "XL"];
export const HEIGHT_TOLERANCE_CM = EXACT_HEIGHT_TOLERANCE_CM;
export const WEIGHT_TOLERANCE_KG = EXACT_WEIGHT_TOLERANCE_KG;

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
  recommendedSize: SizeCode;
  tier: RecommendTier;
  confidence: RecommendConfidence;
  matchCount: number;
  explanation: string;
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
  return Math.sqrt(hNorm * hNorm + wNorm * wNorm);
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
  rawHeightCm: number,
  rawWeightKg: number
): FitMatchResult {
  const heightCm = Number.isFinite(rawHeightCm) ? rawHeightCm : 176;
  const weightKg = Number.isFinite(rawWeightKg) ? rawWeightKg : 73;
  const overallStats = computeProductStats(reviews, availableSizes);
  const sizePool = availableSizes.length > 0 ? availableSizes : DEFAULT_SIZES;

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
        15,
        Math.round((1 - Math.min(dist, 3.0) / 3.2) * 100)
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

  const counts = new Map<SizeCode, number>(sizePool.map((s) => [s, 0]));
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

  const rec = recommendSize(heightCm, weightKg, reviews, availableSizes);

  return {
    matches: exactMatches,
    matchMetaById,
    totalProductReviews: reviews.length,
    bodyTaggedCount: bodyTagged.length,
    recommendedSize: rec.recommendedSize,
    tier: rec.tier,
    confidence: rec.confidence,
    matchCount: rec.matchCount,
    explanation: rec.explanation,
    sizeBreakdown,
    overallStats,
  };
}
