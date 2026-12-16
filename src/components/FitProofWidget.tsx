"use client";

import { useMemo, useRef, useState } from "react";
import {
  BadgeCheck,
  Code2,
  Copy,
  Check,
  Filter,
  Plus,
  Ruler,
  Scale,
  Sparkles,
  Star,
  Users,
  X,
} from "lucide-react";
import {
  calculateFitMatch,
  HEIGHT_TOLERANCE_CM,
  WEIGHT_TOLERANCE_KG,
  type BodyMatchMeta,
} from "@/lib/fit-match";
import type { FitRating, FitReview, SizeCode } from "@/lib/types";
import { AddFitReviewModal } from "./AddFitReviewModal";

interface FitProofWidgetProps {
  productId: string;
  productTitle: string;
  availableSizes: SizeCode[];
  reviews: FitReview[];
  selectedSize: SizeCode;
  onSelectSize: (size: SizeCode) => void;
  onRecommendedSizeChange?: (size: SizeCode) => void;
  onReviewAdded: (review: FitReview) => void;
}

function cmToFeetInches(cm: number): string {
  const totalInches = Math.round(cm / 2.54);
  const feet = Math.floor(totalInches / 12);
  const inches = totalInches % 12;
  return `${feet}'${inches}"`;
}

function kgToLbs(kg: number): number {
  return Math.round(kg * 2.20462);
}

function getFitBadgeClasses(fitFeedback: FitRating): string {
  if (fitFeedback === "Runs Small") {
    return "bg-amber-50 text-amber-800 ring-1 ring-amber-200";
  }
  if (fitFeedback === "Runs Large") {
    return "bg-sky-50 text-sky-800 ring-1 ring-sky-200";
  }
  return "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200";
}

export function FitProofWidget({
  productId,
  productTitle,
  availableSizes,
  reviews,
  selectedSize,
  onSelectSize,
  onRecommendedSizeChange,
  onReviewAdded,
}: FitProofWidgetProps) {
  const [heightCm, setHeightCm] = useState(176);
  const [weightKg, setWeightKg] = useState(73);
  const [onlyBodyMatches, setOnlyBodyMatches] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [showEmbedCode, setShowEmbedCode] = useState(false);
  const [copiedEmbed, setCopiedEmbed] = useState(false);
  const [activeReview, setActiveReview] = useState<{
    review: FitReview;
    meta?: BodyMatchMeta;
  } | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const lastPingRef = useRef<number>(0);

  const trackInteraction = (event: "slider_change" | "review_open") => {
    const now = Date.now();
    if (event === "slider_change" && now - lastPingRef.current < 1500) {
      return;
    }
    lastPingRef.current = now;
    void fetch("/api/analytics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event }),
    }).catch(() => {});
  };

  const matchResult = useMemo(
    () => calculateFitMatch(reviews, availableSizes, heightCm, weightKg),
    [reviews, availableSizes, heightCm, weightKg]
  );

  // Show ALL reviews by default (highlighting matches first), or strictly filter when toggle is ON
  const displayedReviews = useMemo(() => {
    if (onlyBodyMatches) {
      if (matchResult.matches.length > 0) {
        return matchResult.matches;
      }
      const bodyTagged = reviews
        .filter((r) => Boolean(matchResult.matchMetaById[r.id]))
        .sort(
          (a, b) =>
            (matchResult.matchMetaById[b.id]?.similarityScore ?? 0) -
            (matchResult.matchMetaById[a.id]?.similarityScore ?? 0)
        );
      return bodyTagged.length > 0 ? bodyTagged : reviews;
    }
    const exactIds = new Set(matchResult.matches.map((m) => m.id));
    const exactOrdered = matchResult.matches;
    const rest = reviews.filter((r) => !exactIds.has(r.id));
    return [...exactOrdered, ...rest];
  }, [onlyBodyMatches, matchResult.matches, matchResult.matchMetaById, reviews]);

  const handleHeightChange = (next: number) => {
    const clamped = Math.min(205, Math.max(145, next));
    setHeightCm(clamped);
    const updated = calculateFitMatch(reviews, availableSizes, clamped, weightKg);
    onRecommendedSizeChange?.(updated.recommendedSize);
    trackInteraction("slider_change");
  };

  const handleWeightChange = (next: number) => {
    const clamped = Math.min(125, Math.max(42, next));
    setWeightKg(clamped);
    const updated = calculateFitMatch(reviews, availableSizes, heightCm, clamped);
    onRecommendedSizeChange?.(updated.recommendedSize);
    trackInteraction("slider_change");
  };

  const handleReviewCreated = (review: FitReview) => {
    const nextReviews = [review, ...reviews];
    onReviewAdded(review);
    const nextH = review.heightCm ?? heightCm;
    const nextW = review.weightKg ?? weightKg;
    if (review.heightCm && review.weightKg) {
      setHeightCm(review.heightCm);
      setWeightKg(review.weightKg);
    }
    const updated = calculateFitMatch(nextReviews, availableSizes, nextH, nextW);
    onRecommendedSizeChange?.(updated.recommendedSize);
    setToastMessage("Review saved and live across Storefront & Embed API!");
    setTimeout(() => setToastMessage(null), 4000);
  };

  const origin =
    typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
  const embedSnippet = `<div id="fitproof-widget" data-product-id="${productId}"></div>\n<script src="${origin}/embed.js" async></script>`;

  const handleCopyEmbed = async () => {
    try {
      await navigator.clipboard.writeText(embedSnippet);
      setCopiedEmbed(true);
      setTimeout(() => setCopiedEmbed(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <section
      aria-label="FitProof Body-Match Sizing Widget"
      className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs sm:p-5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3.5">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-600 text-white">
            <Users className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-stone-900">
                FitProof Size & Review Hub
              </h2>
              <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-600">
                {reviews.length} {reviews.length === 1 ? "review" : "reviews"}
              </span>
            </div>
            <p className="text-xs text-stone-500">
              See all customer reviews or match your build (±{HEIGHT_TOLERANCE_CM}cm · ±
              {WEIGHT_TOLERANCE_KG}kg)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowEmbedCode((v) => !v)}
            className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 transition hover:border-stone-400"
          >
            <Code2 className="h-3.5 w-3.5" />
            <span>Embed</span>
          </button>
          <button
            type="button"
            onClick={() => setIsAddModalOpen(true)}
            className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-stone-800"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Review</span>
          </button>
        </div>
      </div>

      {showEmbedCode && (
        <div className="mt-3 rounded-xl border border-stone-200 bg-stone-900 p-3 text-xs text-stone-100">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-emerald-400">
              Embed this product&apos;s live FitProof widget on any storefront:
            </span>
            <div className="flex items-center gap-2">
              <a
                href={`/embed-test.html?productId=${encodeURIComponent(productId)}`}
                target="_blank"
                rel="noreferrer"
                className="rounded-md bg-stone-800 px-2 py-1 text-[11px] text-stone-200 hover:bg-stone-700"
              >
                Open Standalone Test ↗
              </a>
              <button
                type="button"
                onClick={handleCopyEmbed}
                className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
              >
                {copiedEmbed ? (
                  <>
                    <Check className="h-3 w-3" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          </div>
          <pre className="mt-2 overflow-x-auto rounded-lg bg-stone-950 p-2 font-mono text-[11px] text-stone-200">
            {embedSnippet}
          </pre>
        </div>
      )}

      {toastMessage && (
        <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
          {toastMessage}
        </div>
      )}

      {/* Overall Fit Breakdown Bar (from ALL reviews) */}
      {reviews.length > 0 && (
        <div className="mt-4 rounded-xl border border-stone-100 bg-stone-50/70 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-stone-800">
              Overall Fit Consensus ({matchResult.overallStats.averageRating} ★ across{" "}
              {reviews.length} reviews)
            </span>
            <div className="flex items-center gap-3 text-[11px] text-stone-600">
              <span>
                Runs Small:{" "}
                <strong className="font-mono">
                  {matchResult.overallStats.fitBreakdown.runsSmall.percentage}%
                </strong>
              </span>
              <span>
                True to Size:{" "}
                <strong className="font-mono text-emerald-700">
                  {matchResult.overallStats.fitBreakdown.trueToSize.percentage}%
                </strong>
              </span>
              <span>
                Runs Large:{" "}
                <strong className="font-mono">
                  {matchResult.overallStats.fitBreakdown.runsLarge.percentage}%
                </strong>
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Height & Weight Sliders */}
      <div className="mt-3 grid grid-cols-1 gap-4 rounded-xl bg-stone-50/80 p-3.5 sm:grid-cols-2">
        <div>
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="fitproof-height-slider"
              className="flex items-center gap-1.5 text-xs font-medium text-stone-700"
            >
              <Ruler className="h-3.5 w-3.5 text-stone-500" />
              <span>Your Height</span>
            </label>
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-stone-400">
                {cmToFeetInches(heightCm)}
              </span>
              <input
                type="number"
                min={145}
                max={205}
                value={heightCm}
                onChange={(e) => handleHeightChange(Number(e.target.value) || 176)}
                aria-label="Height in centimeters"
                className="w-15 rounded-lg border border-stone-200 bg-white px-2 py-0.5 text-right font-mono text-xs font-semibold text-stone-900 outline-none focus:border-stone-900"
              />
              <span className="text-xs text-stone-500">cm</span>
            </div>
          </div>
          <input
            id="fitproof-height-slider"
            type="range"
            min={150}
            max={200}
            value={heightCm}
            onChange={(e) => handleHeightChange(Number(e.target.value))}
            className="fitproof-slider mt-2.5 w-full"
          />
        </div>

        <div>
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="fitproof-weight-slider"
              className="flex items-center gap-1.5 text-xs font-medium text-stone-700"
            >
              <Scale className="h-3.5 w-3.5 text-stone-500" />
              <span>Your Weight</span>
            </label>
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-stone-400">
                {kgToLbs(weightKg)} lbs
              </span>
              <input
                type="number"
                min={42}
                max={125}
                value={weightKg}
                onChange={(e) => handleWeightChange(Number(e.target.value) || 73)}
                aria-label="Weight in kilograms"
                className="w-15 rounded-lg border border-stone-200 bg-white px-2 py-0.5 text-right font-mono text-xs font-semibold text-stone-900 outline-none focus:border-stone-900"
              />
              <span className="text-xs text-stone-500">kg</span>
            </div>
          </div>
          <input
            id="fitproof-weight-slider"
            type="range"
            min={45}
            max={115}
            value={weightKg}
            onChange={(e) => handleWeightChange(Number(e.target.value))}
            className="fitproof-slider mt-2.5 w-full"
          />
        </div>
      </div>

      {/* Prominent Recommended Size Card directly beneath sliders & above review cards */}
      <div
        className={`mt-3 rounded-xl border p-4 shadow-xs ${
          matchResult.tier === "Exact Body Match"
            ? "border-emerald-300 bg-emerald-50/85"
            : matchResult.tier === "Closest Body Match"
              ? "border-teal-300 bg-teal-50/75"
              : "border-stone-300 bg-stone-100/80"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-stone-900 font-mono text-lg font-bold text-white shadow-xs">
              {matchResult.recommendedSize}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="text-sm font-bold text-stone-900">
                  Recommended Size:{" "}
                  <span className="text-emerald-800">
                    {matchResult.recommendedSize}
                  </span>
                </p>
                <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-200">
                  <Sparkles className="h-3 w-3" />
                  {matchResult.tier}
                </span>
                <span className="rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-semibold text-stone-600 ring-1 ring-stone-200">
                  {matchResult.confidence} Confidence
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-stone-700">
                {matchResult.explanation}
              </p>
            </div>
          </div>

          {selectedSize !== matchResult.recommendedSize ? (
            <button
              type="button"
              onClick={() => onSelectSize(matchResult.recommendedSize)}
              className="rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-800"
            >
              Select Size {matchResult.recommendedSize}
            </button>
          ) : (
            <span className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200">
              Size {selectedSize} Selected ✓
            </span>
          )}
        </div>
      </div>

      {/* Filter Bar + Reviews Grid */}
      <div className="mt-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 rounded-xl bg-stone-100 p-1">
            <button
              type="button"
              onClick={() => setOnlyBodyMatches(false)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                !onlyBodyMatches
                  ? "bg-white text-stone-900 shadow-xs"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              All Reviews ({reviews.length})
            </button>
            <button
              type="button"
              onClick={() => setOnlyBodyMatches(true)}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                onlyBodyMatches
                  ? "bg-white text-emerald-800 shadow-xs"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              <Filter className="h-3 w-3" />
              <span>Body Matches ({matchResult.matches.length})</span>
            </button>
          </div>
          <span className="text-xs text-stone-400">
            Exact body matches are highlighted in green
          </span>
        </div>

        {displayedReviews.length === 0 ? (
          <div className="rounded-xl border border-dashed border-stone-200 py-10 text-center">
            <p className="text-sm font-medium text-stone-700">
              Be the first to share a verified fit review for this product.
            </p>
            <p className="mt-1 text-xs text-stone-500">
              Use the Smart Fit Estimate above or add your own review to help future shoppers.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {displayedReviews.map((review) => {
              const meta = matchResult.matchMetaById[review.id];
              const isExactMatch = Boolean(meta?.isExactMatch);

              return (
                <button
                  key={review.id}
                  type="button"
                  onClick={() => {
                    setActiveReview({ review, meta });
                    trackInteraction("review_open");
                  }}
                  className={`group flex flex-col overflow-hidden rounded-xl border bg-white text-left transition hover:-translate-y-0.5 hover:shadow-md ${
                    isExactMatch
                      ? "border-emerald-300 ring-1 ring-emerald-200/80"
                      : "border-stone-200 hover:border-stone-400"
                  }`}
                >
                  {review.photoUrl ? (
                    <div className="relative aspect-[4/4] w-full overflow-hidden bg-stone-100">
                      <img
                        src={review.photoUrl}
                        alt={`${review.authorName} wearing size ${review.sizeBought}`}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                      <div className="absolute inset-x-2 top-2 flex items-center justify-between gap-1">
                        <span className="rounded-md bg-stone-900/85 px-2 py-0.5 font-mono text-[11px] font-semibold text-white backdrop-blur-xs">
                          Size {review.sizeBought}
                        </span>
                        {isExactMatch && meta && (
                          <span className="rounded-md bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold text-white shadow-xs">
                            {meta.similarityScore}% match
                          </span>
                        )}
                      </div>
                      <div className="absolute inset-x-2 bottom-2">
                        <span
                          className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold shadow-xs ${getFitBadgeClasses(
                            review.fitFeedback
                          )}`}
                        >
                          {review.fitFeedback}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between border-b border-stone-100 bg-stone-50 px-3 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded-md bg-stone-900 px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                          Size {review.sizeBought}
                        </span>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${getFitBadgeClasses(
                            review.fitFeedback
                          )}`}
                        >
                          {review.fitFeedback}
                        </span>
                      </div>
                      {isExactMatch && meta && (
                        <span className="rounded-md bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                          {meta.similarityScore}% match
                        </span>
                      )}
                    </div>
                  )}

                  <div className="flex flex-1 flex-col justify-between p-3">
                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="flex items-center gap-1 text-xs font-semibold text-stone-900">
                          {review.authorName}
                          {review.verifiedBuyer && (
                            <BadgeCheck className="h-3.5 w-3.5 text-emerald-600" />
                          )}
                        </span>
                        <div className="flex items-center gap-0.5 text-amber-500">
                          {Array.from({ length: review.rating }).map((_, idx) => (
                            <Star key={idx} className="h-3 w-3 fill-current" />
                          ))}
                        </div>
                      </div>

                      <p className="mt-1 font-mono text-[11px] text-stone-500">
                        {review.heightCm && review.weightKg
                          ? `${review.heightCm}cm · ${review.weightKg}kg`
                          : "Body stats not provided"}
                      </p>

                      <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-stone-600">
                        “{review.comment}”
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Add Fit Review Modal */}
      <AddFitReviewModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        productId={productId}
        productTitle={productTitle}
        availableSizes={availableSizes}
        initialHeightCm={heightCm}
        initialWeightKg={weightKg}
        initialSize={matchResult.recommendedSize}
        onReviewCreated={handleReviewCreated}
      />

      {/* Review Inspection Lightbox */}
      {activeReview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/65 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={() => setActiveReview(null)}
        >
          <div
            className={`grid w-full overflow-hidden rounded-2xl bg-white shadow-2xl ${
              activeReview.review.photoUrl
                ? "max-w-2xl sm:grid-cols-2"
                : "max-w-md grid-cols-1"
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {activeReview.review.photoUrl && (
              <div className="relative aspect-[4/5] bg-stone-100 sm:aspect-auto">
                <img
                  src={activeReview.review.photoUrl}
                  alt={`${activeReview.review.authorName} wearing size ${activeReview.review.sizeBought}`}
                  className="h-full w-full object-cover"
                />
              </div>
            )}
            <div className="flex flex-col justify-between p-5">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-base font-semibold text-stone-900">
                        {activeReview.review.authorName}
                      </h3>
                      <BadgeCheck className="h-4 w-4 text-emerald-600" />
                    </div>
                    <div className="mt-1 flex items-center gap-1 text-amber-500">
                      {Array.from({ length: activeReview.review.rating }).map(
                        (_, i) => (
                          <Star key={i} className="h-3.5 w-3.5 fill-current" />
                        )
                      )}
                      {activeReview.meta?.isExactMatch && (
                        <span className="ml-2 text-xs font-medium text-emerald-700">
                          {activeReview.meta.similarityScore}% body match
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveReview(null)}
                    className="rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
                    aria-label="Close review details"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-stone-50 p-3 text-center">
                  <div>
                    <p className="text-[10px] uppercase text-stone-400">Height</p>
                    <p className="font-mono text-sm font-semibold text-stone-900">
                      {activeReview.review.heightCm
                        ? `${activeReview.review.heightCm} cm`
                        : "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-stone-400">Weight</p>
                    <p className="font-mono text-sm font-semibold text-stone-900">
                      {activeReview.review.weightKg
                        ? `${activeReview.review.weightKg} kg`
                        : "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-stone-400">Bought</p>
                    <p className="font-mono text-sm font-semibold text-stone-900">
                      Size {activeReview.review.sizeBought}
                    </p>
                  </div>
                </div>

                <div className="mt-3">
                  <span
                    className={`inline-flex rounded-lg px-2.5 py-1 text-xs font-semibold ${getFitBadgeClasses(
                      activeReview.review.fitFeedback
                    )}`}
                  >
                    {activeReview.review.fitFeedback}
                  </span>
                </div>

                <p className="mt-4 text-sm leading-relaxed text-stone-700">
                  “{activeReview.review.comment}”
                </p>
              </div>

              <div className="mt-6 flex items-center justify-between border-t border-stone-100 pt-4">
                <span className="text-xs text-stone-400">
                  Source: {activeReview.review.source}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onSelectSize(activeReview.review.sizeBought);
                    setActiveReview(null);
                  }}
                  className="rounded-xl bg-stone-900 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800"
                >
                  Select Size {activeReview.review.sizeBought}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
