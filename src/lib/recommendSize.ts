import type { FitRating, SizeCode } from "./types";

export const VALID_SIZES_ORDER = ["XS", "S", "M", "L", "XL", "XXL"] as const;
export const EXACT_HEIGHT_TOLERANCE_CM = 5;
export const EXACT_WEIGHT_TOLERANCE_KG = 6;

export type RecommendTier =
  | "Exact Body Match"
  | "Closest Body Match"
  | "Smart Fit Estimate";

export type RecommendConfidence = "High" | "Medium" | "Standard";

export interface RecommendableReview {
  id?: string;
  authorName?: string;
  customerName?: string;
  heightCm?: number | null;
  weightKg?: number | null;
  sizeBought?: string | null;
  sizePurchased?: string | null;
  fitFeedback?: FitRating | string | null;
  fitRating?: FitRating | string | null;
}

export interface RecommendSizeResult {
  recommendedSize: SizeCode;
  tier: RecommendTier;
  confidence: RecommendConfidence;
  matchCount: number;
  explanation: string;
}

function getReviewSize(review: RecommendableReview): string | null {
  const raw = review.sizePurchased ?? review.sizeBought;
  if (!raw || typeof raw !== "string") return null;
  const normalized = raw.trim().toUpperCase();
  return normalized.length > 0 ? normalized : null;
}

function getReviewFit(review: RecommendableReview): FitRating {
  const raw = review.fitFeedback ?? review.fitRating;
  if (raw === "Runs Small" || raw === "Runs Large" || raw === "True to Size") {
    return raw;
  }
  return "True to Size";
}

function getReviewerName(review: RecommendableReview): string {
  return (review.authorName ?? review.customerName ?? "Verified Shopper").trim();
}

function hasValidBodyStats(
  review: RecommendableReview
): review is RecommendableReview & { heightCm: number; weightKg: number } {
  return (
    typeof review.heightCm === "number" &&
    Number.isFinite(review.heightCm) &&
    review.heightCm > 0 &&
    typeof review.weightKg === "number" &&
    Number.isFinite(review.weightKg) &&
    review.weightKg > 0
  );
}

function clampToPool(size: string, availableSizes?: SizeCode[]): string {
  const pool =
    availableSizes && availableSizes.length > 0
      ? availableSizes.map((s) => s.trim().toUpperCase())
      : [...VALID_SIZES_ORDER];

  if (pool.includes(size)) return size;

  const targetIdx = VALID_SIZES_ORDER.indexOf(
    size as (typeof VALID_SIZES_ORDER)[number]
  );
  if (targetIdx === -1) {
    return pool[Math.floor(pool.length / 2)] ?? "M";
  }

  let best = pool[0];
  let bestDiff = Number.POSITIVE_INFINITY;
  for (const s of pool) {
    const idx = VALID_SIZES_ORDER.indexOf(
      s as (typeof VALID_SIZES_ORDER)[number]
    );
    if (idx !== -1) {
      const diff = Math.abs(idx - targetIdx);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = s;
      }
    }
  }
  return best;
}

function shiftSizeOnLadder(
  baseSize: string,
  delta: number,
  availableSizes?: SizeCode[]
): string {
  const normalized = baseSize.trim().toUpperCase();
  const ladderIdx = VALID_SIZES_ORDER.indexOf(
    normalized as (typeof VALID_SIZES_ORDER)[number]
  );

  if (ladderIdx !== -1) {
    const nextIdx = Math.min(
      VALID_SIZES_ORDER.length - 1,
      Math.max(0, ladderIdx + delta)
    );
    return clampToPool(VALID_SIZES_ORDER[nextIdx], availableSizes);
  }

  if (availableSizes && availableSizes.length > 0) {
    const pool = availableSizes.map((s) => s.trim().toUpperCase());
    const idx = pool.indexOf(normalized);
    if (idx !== -1) {
      const nextIdx = Math.min(pool.length - 1, Math.max(0, idx + delta));
      return pool[nextIdx];
    }
  }

  return clampToPool("M", availableSizes);
}

function computeDistance(
  reviewHeight: number,
  reviewWeight: number,
  heightCm: number,
  weightKg: number
): number {
  return Math.sqrt(
    Math.pow((reviewHeight - heightCm) / EXACT_HEIGHT_TOLERANCE_CM, 2) +
      Math.pow((reviewWeight - weightKg) / EXACT_WEIGHT_TOLERANCE_KG, 2)
  );
}

function computeBaselineChartSize(heightCm: number, weightKg: number): string {
  const bmi = weightKg / Math.pow(heightCm / 100, 2);

  const heightBand =
    heightCm < 163
      ? 0
      : heightCm < 171
        ? 1
        : heightCm < 179
          ? 2
          : heightCm < 186
            ? 3
            : heightCm < 193
              ? 4
              : 5;

  const bmiBand =
    bmi < 19
      ? 0
      : bmi < 21.5
        ? 1
        : bmi < 24.5
          ? 2
          : bmi < 27.5
            ? 3
            : bmi < 31
              ? 4
              : 5;

  const combinedIdx = Math.min(
    VALID_SIZES_ORDER.length - 1,
    Math.max(0, Math.round(heightBand * 0.4 + bmiBand * 0.6))
  );
  return VALID_SIZES_ORDER[combinedIdx];
}

export function recommendSize(
  rawHeightCm: number,
  rawWeightKg: number,
  reviews: RecommendableReview[],
  availableSizes?: SizeCode[]
): RecommendSizeResult {
  const heightCm = Number.isFinite(rawHeightCm) && rawHeightCm > 0 ? rawHeightCm : 176;
  const weightKg = Number.isFinite(rawWeightKg) && rawWeightKg > 0 ? rawWeightKg : 73;
  const safeReviews = Array.isArray(reviews) ? reviews : [];

  const bodyReviews = safeReviews
    .filter(hasValidBodyStats)
    .map((r) => ({
      review: r,
      distance: computeDistance(r.heightCm, r.weightKg, heightCm, weightKg),
    }))
    .sort((a, b) => a.distance - b.distance);

  // Tier 1: Exact Body Matches (±5cm and ±6kg)
  const exactMatches = bodyReviews.filter(
    ({ review }) =>
      Math.abs(review.heightCm - heightCm) <= EXACT_HEIGHT_TOLERANCE_CM &&
      Math.abs(review.weightKg - weightKg) <= EXACT_WEIGHT_TOLERANCE_KG
  );

  if (exactMatches.length >= 1) {
    const sizeCounts = new Map<string, number>();
    for (const { review } of exactMatches) {
      const sz = getReviewSize(review);
      if (sz) {
        sizeCounts.set(sz, (sizeCounts.get(sz) ?? 0) + 1);
      }
    }

    let topSize = getReviewSize(exactMatches[0].review) ?? "M";
    let topCount = -1;
    for (const [sz, count] of sizeCounts.entries()) {
      if (count > topCount) {
        topCount = count;
        topSize = sz;
      }
    }

    let runsSmallCount = 0;
    let runsLargeCount = 0;
    for (const { review } of exactMatches) {
      const fit = getReviewFit(review);
      if (fit === "Runs Small") runsSmallCount += 1;
      else if (fit === "Runs Large") runsLargeCount += 1;
    }

    let fitDelta = 0;
    if (runsSmallCount > exactMatches.length / 2) fitDelta = 1;
    else if (runsLargeCount > exactMatches.length / 2) fitDelta = -1;

    const recommendedSize = shiftSizeOnLadder(topSize, fitDelta, availableSizes);
    const matchPct = Math.round(
      (Math.max(1, topCount) / exactMatches.length) * 100
    );

    const explanation =
      fitDelta === 0
        ? `${matchPct}% of ${exactMatches.length} matching ${exactMatches.length === 1 ? "shopper" : "shoppers"} within ±5cm & ±6kg bought Size ${recommendedSize}.`
        : `${matchPct}% of matching shoppers bought ${topSize}, but majority reported ${fitDelta > 0 ? "Runs Small" : "Runs Large"} — adjusted to Size ${recommendedSize}.`;

    return {
      recommendedSize,
      tier: "Exact Body Match",
      confidence: "High",
      matchCount: exactMatches.length,
      explanation,
    };
  }

  // Tier 2: Closest Reviewer Match (Nearest Neighbor)
  if (bodyReviews.length >= 1) {
    const closest = bodyReviews[0].review;
    const baseSize = getReviewSize(closest) ?? "M";
    const heightDiff = heightCm - closest.heightCm;
    const weightDiff = weightKg - closest.weightKg;
    const fit = getReviewFit(closest);

    let delta = 0;
    if (weightDiff > 8 || heightDiff > 7) delta += 1;
    else if (weightDiff < -8 || heightDiff < -7) delta -= 1;

    if (fit === "Runs Small") delta += 1;
    else if (fit === "Runs Large") delta -= 1;

    const clampedDelta = Math.max(-1, Math.min(1, delta));
    const recommendedSize = shiftSizeOnLadder(
      baseSize,
      clampedDelta,
      availableSizes
    );

    return {
      recommendedSize,
      tier: "Closest Body Match",
      confidence: "Medium",
      matchCount: 0,
      explanation: `Based on closest reviewer (${getReviewerName(closest)}, ${closest.heightCm}cm / ${closest.weightKg}kg) and overall fit feedback`,
    };
  }

  // Tier 3: Smart Body Chart + Overall Fit Consensus (0 reviews with body stats)
  const baselineSize = computeBaselineChartSize(heightCm, weightKg);
  let runsSmallTotal = 0;
  let runsLargeTotal = 0;
  for (const r of safeReviews) {
    const fit = getReviewFit(r);
    if (fit === "Runs Small") runsSmallTotal += 1;
    else if (fit === "Runs Large") runsLargeTotal += 1;
  }

  let consensusDelta = 0;
  if (safeReviews.length > 0) {
    if (runsSmallTotal > safeReviews.length / 2) consensusDelta = 1;
    else if (runsLargeTotal > safeReviews.length / 2) consensusDelta = -1;
  }

  const recommendedSize = shiftSizeOnLadder(
    baselineSize,
    consensusDelta,
    availableSizes
  );

  return {
    recommendedSize,
    tier: "Smart Fit Estimate",
    confidence: "Standard",
    matchCount: 0,
    explanation:
      "Calculated from your height/weight profile and overall customer fit consensus",
  };
}
