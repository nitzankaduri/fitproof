import type { FitRating, FitReview, SizeCode } from "./types";

export const DEFAULT_SIZES: SizeCode[] = ["XS", "S", "M", "L", "XL"];
export const FULL_SIZE_LADDER: SizeCode[] = ["XS", "S", "M", "L", "XL", "XXL"];
export const HEIGHT_TOLERANCE_CM = 5;
export const WEIGHT_TOLERANCE_KG = 6;

export type RecommendationTier = "exact" | "nearest" | "estimate";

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

export interface NearestNeighborInfo {
  authorName: string;
  heightCm: number;
  weightKg: number;
  sizeBought: SizeCode;
  fitFeedback: FitRating;
  similarityScore: number;
}

export interface FitMatchResult {
  matches: Array<FitReview & { matchMeta: BodyMatchMeta }>;
  matchMetaById: Record<string, BodyMatchMeta>;
  totalProductReviews: number;
  bodyTaggedCount: number;
  tier: RecommendationTier;
  tierLabel: "Exact Body Match" | "Closest Build Match" | "Smart Fit Estimate";
  confidenceLevel: string;
  recommendedSize: SizeCode;
  recommendedPercentage: number;
  dominantFitRating: FitRating;
  recommendationNote: string;
  nearestNeighbor: NearestNeighborInfo | null;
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

function pickDominantFit(reviews: FitReview[]): FitRating {
  if (reviews.length === 0) return "True to Size";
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

function mapSizeToAvailable(
  targetSize: SizeCode,
  availableSizes: SizeCode[]
): SizeCode {
  const pool = availableSizes.length > 0 ? availableSizes : DEFAULT_SIZES;
  const normalizedTarget = String(targetSize || "M").trim().toUpperCase();
  const exactPoolMatch = pool.find((s) => s.toUpperCase() === normalizedTarget);
  if (exactPoolMatch) return exactPoolMatch;

  const targetIdx = FULL_SIZE_LADDER.indexOf(normalizedTarget);
  if (targetIdx === -1) {
    return pool[Math.floor(pool.length / 2)] ?? normalizedTarget;
  }

  let best: SizeCode | null = null;
  let bestDiff = Number.POSITIVE_INFINITY;
  for (const s of pool) {
    const idx = FULL_SIZE_LADDER.indexOf(s.toUpperCase());
    if (idx !== -1) {
      const diff = Math.abs(idx - targetIdx);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = s;
      }
    }
  }
  if (best) return best;

  const proportionalIdx = Math.min(
    pool.length - 1,
    Math.max(0, Math.round((targetIdx / (FULL_SIZE_LADDER.length - 1)) * (pool.length - 1)))
  );
  return pool[proportionalIdx] ?? pool[0];
}

function shiftSize(
  baseSize: SizeCode,
  delta: number,
  availableSizes: SizeCode[]
): SizeCode {
  if (delta === 0) return mapSizeToAvailable(baseSize, availableSizes);
  const pool = availableSizes.length > 0 ? availableSizes : FULL_SIZE_LADDER;

  const poolIdx = pool.indexOf(baseSize);
  if (poolIdx !== -1) {
    const nextIdx = Math.min(pool.length - 1, Math.max(0, poolIdx + delta));
    return pool[nextIdx];
  }

  const ladderIdx = FULL_SIZE_LADDER.indexOf(baseSize.toUpperCase());
  if (ladderIdx !== -1) {
    const nextLadderIdx = Math.min(
      FULL_SIZE_LADDER.length - 1,
      Math.max(0, ladderIdx + delta)
    );
    return mapSizeToAvailable(FULL_SIZE_LADDER[nextLadderIdx], pool);
  }

  return mapSizeToAvailable(baseSize, pool);
}

function computeBaselineBodyChartSize(
  heightCm: number,
  weightKg: number
): SizeCode {
  const frameIndex = (heightCm - 155) / 8 + (weightKg - 52) / 10;
  if (frameIndex < 1.0) return "XS";
  if (frameIndex < 2.2) return "S";
  if (frameIndex < 3.4) return "M";
  if (frameIndex < 4.7) return "L";
  if (frameIndex < 6.0) return "XL";
  return "XXL";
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

  // TIER 1: Exact Body Match (within ±5cm & ±6kg)
  if (totalMatches > 0) {
    let topVotedSize: SizeCode = exactMatches[0].sizeBought;
    let maxCount = -1;
    for (const item of sizeBreakdown) {
      if (item.count > maxCount) {
        maxCount = item.count;
        topVotedSize = item.size;
      }
    }

    const topSizeReviews = exactMatches.filter(
      (m) => m.sizeBought === topVotedSize
    );
    const dominantFitRating = pickDominantFit(topSizeReviews);
    const recommendedPercentage = Math.round((maxCount / totalMatches) * 100);

    let fitDelta = 0;
    if (dominantFitRating === "Runs Small") fitDelta = 1;
    else if (dominantFitRating === "Runs Large") fitDelta = -1;

    const recommendedSize = shiftSize(topVotedSize, fitDelta, sizePool);
    const confidenceLevel =
      recommendedPercentage >= 75 && totalMatches >= 2 ? "High Confidence" : "Body-Matched";

    const recommendationNote =
      recommendedSize !== topVotedSize
        ? `${recommendedPercentage}% of shoppers with your build bought ${topVotedSize}, noting it ${dominantFitRating} — we recommend Size ${recommendedSize}.`
        : `${recommendedPercentage}% of shoppers with your build bought Size ${recommendedSize} — ${dominantFitRating} (${totalMatches} exact ${totalMatches === 1 ? "match" : "matches"} within ±${HEIGHT_TOLERANCE_CM}cm & ±${WEIGHT_TOLERANCE_KG}kg).`;

    return {
      matches: exactMatches,
      matchMetaById,
      totalProductReviews: reviews.length,
      bodyTaggedCount: bodyTagged.length,
      tier: "exact",
      tierLabel: "Exact Body Match",
      confidenceLevel,
      recommendedSize,
      recommendedPercentage,
      dominantFitRating,
      recommendationNote,
      nearestNeighbor: null,
      sizeBreakdown,
      overallStats,
    };
  }

  // TIER 2: Nearest Neighbor Match (when Tier 1 has 0 matches, >=1 review has body stats)
  if (withDistance.length > 0) {
    const closest = withDistance[0];
    const nearest = closest.review;
    const hDiff = heightCm - nearest.heightCm;
    const wDiff = weightKg - nearest.weightKg;

    let sizeShift = 0;
    if (wDiff >= 8 || (wDiff >= 5 && hDiff >= 6) || hDiff >= 10) {
      sizeShift += 1;
    } else if (wDiff <= -8 || (wDiff <= -5 && hDiff <= -6) || hDiff <= -10) {
      sizeShift -= 1;
    }

    if (nearest.fitFeedback === "Runs Small") {
      sizeShift += 1;
    } else if (nearest.fitFeedback === "Runs Large") {
      sizeShift -= 1;
    }

    const clampedShift = Math.max(-1, Math.min(1, sizeShift));
    const recommendedSize = shiftSize(nearest.sizeBought, clampedShift, sizePool);
    const dominantFitRating = pickDominantFit(reviews);
    const confidenceLevel =
      closest.dist <= 2.2 ? "Good Match" : "Closest Fit Match";

    const recommendationNote = `Based on closest fit: ${nearest.authorName} (${nearest.heightCm}cm / ${nearest.weightKg}kg) wore ${nearest.sizeBought} (${nearest.fitFeedback}), plus overall fit feedback.`;

    return {
      matches: [],
      matchMetaById,
      totalProductReviews: reviews.length,
      bodyTaggedCount: bodyTagged.length,
      tier: "nearest",
      tierLabel: "Closest Build Match",
      confidenceLevel,
      recommendedSize,
      recommendedPercentage: closest.meta.similarityScore,
      dominantFitRating,
      recommendationNote,
      nearestNeighbor: {
        authorName: nearest.authorName,
        heightCm: nearest.heightCm,
        weightKg: nearest.weightKg,
        sizeBought: nearest.sizeBought,
        fitFeedback: nearest.fitFeedback,
        similarityScore: closest.meta.similarityScore,
      },
      sizeBreakdown,
      overallStats,
    };
  }

  // TIER 3: Baseline Body Chart + Product Fit Consensus (0 reviews have body stats)
  const baselineChartSize = computeBaselineBodyChartSize(heightCm, weightKg);
  const { runsSmall, trueToSize, runsLarge } = overallStats.fitBreakdown;

  let consensusDelta = 0;
  let dominantFitRating: FitRating = "True to Size";
  if (
    runsSmall.count > trueToSize.count &&
    runsSmall.count > runsLarge.count
  ) {
    consensusDelta = 1;
    dominantFitRating = "Runs Small";
  } else if (
    runsLarge.count > trueToSize.count &&
    runsLarge.count > runsSmall.count
  ) {
    consensusDelta = -1;
    dominantFitRating = "Runs Large";
  }

  const shifted = shiftSize(baselineChartSize, consensusDelta, FULL_SIZE_LADDER);
  const recommendedSize = mapSizeToAvailable(shifted, sizePool);
  const dominantPct =
    dominantFitRating === "Runs Small"
      ? runsSmall.percentage
      : dominantFitRating === "Runs Large"
        ? runsLarge.percentage
        : trueToSize.percentage;

  const fitConsensusText =
    overallStats.totalReviews > 0
      ? `product fit consensus (${dominantPct}% ${dominantFitRating} across ${overallStats.totalReviews} ${overallStats.totalReviews === 1 ? "review" : "reviews"})`
      : "standard garment sizing chart";

  return {
    matches: [],
    matchMetaById,
    totalProductReviews: reviews.length,
    bodyTaggedCount: 0,
    tier: "estimate",
    tierLabel: "Smart Fit Estimate",
    confidenceLevel: "Estimated Fit",
    recommendedSize,
    recommendedPercentage: 80,
    dominantFitRating,
    recommendationNote: `Estimated from your ${heightCm}cm / ${weightKg}kg build profile and ${fitConsensusText}.`,
    nearestNeighbor: null,
    sizeBreakdown,
    overallStats,
  };
}
