"use client";

import { useState } from "react";
import { Camera, CheckCircle2, Loader2, Star, Upload, X } from "lucide-react";
import type { FitRating, FitReview, SizeCode } from "@/lib/types";

interface AddFitReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  productId: string;
  productTitle: string;
  availableSizes: SizeCode[];
  initialHeightCm: number;
  initialWeightKg: number;
  initialSize: SizeCode;
  onReviewCreated: (review: FitReview) => void;
}

const FIT_OPTIONS: FitRating[] = ["Runs Small", "True to Size", "Runs Large"];

export function AddFitReviewModal({
  isOpen,
  onClose,
  productId,
  productTitle,
  availableSizes,
  initialHeightCm,
  initialWeightKg,
  initialSize,
  onReviewCreated,
}: AddFitReviewModalProps) {
  const [authorName, setAuthorName] = useState("");
  const [rating, setRating] = useState<number>(5);
  const [includeBodyStats, setIncludeBodyStats] = useState(true);
  const [heightCm, setHeightCm] = useState<string>(String(initialHeightCm));
  const [weightKg, setWeightKg] = useState<string>(String(initialWeightKg));
  const [sizeBought, setSizeBought] = useState<SizeCode>(
    availableSizes.includes(initialSize) ? initialSize : (availableSizes[0] ?? "M")
  );
  const [fitFeedback, setFitFeedback] = useState<FitRating>("True to Size");
  const [comment, setComment] = useState("");
  const [photoUrl, setPhotoUrl] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 1_800_000) {
      setError("Please choose an image smaller than 1.8 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setPhotoUrl(reader.result);
        setError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const response = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId,
          authorName: authorName.trim() || "Verified Shopper",
          rating,
          heightCm:
            includeBodyStats && heightCm.trim() !== ""
              ? Number(heightCm)
              : null,
          weightKg:
            includeBodyStats && weightKg.trim() !== ""
              ? Number(weightKg)
              : null,
          sizeBought,
          fitFeedback,
          comment:
            comment.trim() ||
            `Ordered size ${sizeBought} — ${fitFeedback.toLowerCase()}.`,
          photoUrl: photoUrl.trim() || null,
          source: "widget",
        }),
      });

      const payload = (await response.json()) as {
        review?: FitReview;
        error?: string;
      };
      if (!response.ok || !payload.review) {
        throw new Error(payload.error || "Could not submit review");
      }

      onReviewCreated(payload.review);
      setAuthorName("");
      setComment("");
      setPhotoUrl("");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save fit review.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-fit-review-title"
    >
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-stone-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-stone-100 pb-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
              <Camera className="h-3.5 w-3.5" />
              Verified Customer Review
            </span>
            <h2
              id="add-fit-review-title"
              className="mt-1.5 text-lg font-semibold text-stone-900"
            >
              Add Review for {productTitle}
            </h2>
            <p className="text-xs text-stone-500">
              Height & weight are optional — your review still appears for all
              shoppers.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-400 transition hover:bg-stone-100 hover:text-stone-700"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-stone-700">
                Your Name *
              </label>
              <input
                type="text"
                required
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder="e.g. Taylor M."
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm text-stone-900 outline-none focus:border-stone-900"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700">
                Star Rating
              </label>
              <div className="mt-2 flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    className="p-0.5 transition hover:scale-110"
                    aria-label={`${star} stars`}
                  >
                    <Star
                      className={`h-5 w-5 ${
                        star <= rating
                          ? "fill-amber-400 text-amber-400"
                          : "text-stone-300"
                      }`}
                    />
                  </button>
                ))}
                <span className="ml-2 font-mono text-xs text-stone-500">
                  {rating}/5
                </span>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700">
              Size Bought
            </label>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {availableSizes.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setSizeBought(item)}
                  className={`min-w-12 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                    sizeBought === item
                      ? "border-stone-900 bg-stone-900 text-white"
                      : "border-stone-200 bg-white text-stone-700 hover:border-stone-400"
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700">
              Fit Feedback
            </label>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {FIT_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setFitFeedback(option)}
                  className={`rounded-xl border px-2 py-2 text-xs font-medium transition ${
                    fitFeedback === option
                      ? "border-emerald-700 bg-emerald-50 text-emerald-900"
                      : "border-stone-200 bg-white text-stone-700 hover:border-stone-400"
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>

          {/* Optional Body Stats */}
          <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-3">
            <label className="flex cursor-pointer items-center justify-between text-xs font-medium text-stone-700">
              <span>Include Height & Weight (optional, powers body-match)</span>
              <input
                type="checkbox"
                checked={includeBodyStats}
                onChange={(e) => setIncludeBodyStats(e.target.checked)}
                className="rounded border-stone-300"
              />
            </label>

            {includeBodyStats && (
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-stone-500">
                    Height (cm)
                  </label>
                  <input
                    type="number"
                    min={120}
                    max={230}
                    value={heightCm}
                    onChange={(e) => setHeightCm(e.target.value)}
                    placeholder="Optional"
                    className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-1.5 font-mono text-sm text-stone-900 outline-none focus:border-stone-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-stone-500">
                    Weight (kg)
                  </label>
                  <input
                    type="number"
                    min={35}
                    max={220}
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                    placeholder="Optional"
                    className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-1.5 font-mono text-sm text-stone-900 outline-none focus:border-stone-900"
                  />
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700">
              Review Comment *
            </label>
            <textarea
              rows={3}
              required
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="How's the fit, fabric weight, and drape?"
              className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm text-stone-900 outline-none focus:border-stone-900"
            />
          </div>

          <div className="space-y-2 rounded-xl border border-stone-200 bg-stone-50/70 p-3">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-medium text-stone-700">
                Fit Photo (optional — URL or Upload)
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100">
                <Upload className="h-3.5 w-3.5" />
                <span>Upload Photo</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>
            <input
              type="text"
              value={photoUrl.startsWith("data:") ? "Uploaded local photo" : photoUrl}
              onChange={(e) => setPhotoUrl(e.target.value)}
              placeholder="Leave blank for text-only review, or paste https://..."
              className="w-full rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs text-stone-700 outline-none focus:border-stone-900"
            />
          </div>

          {error && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-stone-200 px-4 py-2.5 text-sm font-medium text-stone-700 hover:bg-stone-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-stone-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-stone-800 disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Publishing...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Publish Review</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
