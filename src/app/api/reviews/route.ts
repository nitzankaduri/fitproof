import { NextResponse } from "next/server";
import { connection } from "next/server";
import { getProductsAndReviews, readDatabase, updateDatabase } from "@/lib/storage";
import type { FitRating, FitReview } from "@/lib/types";

const VALID_FIT_RATINGS = new Set<FitRating>(["Runs Small", "True to Size", "Runs Large"]);

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

interface CreateReviewPayload {
  productId?: string;
  authorName?: string;
  rating?: number;
  sizeBought?: string;
  fitFeedback?: FitRating;
  heightCm?: number | null;
  weightKg?: number | null;
  comment?: string;
  photoUrl?: string | null;
  visualFitNotes?: string | null;
  source?: "seed" | "widget" | "imported";
}

function sanitizePhotoUrl(url?: string | null): string | null {
  if (!url || !url.trim()) {
    return null;
  }
  const trimmed = url.trim();
  if (
    trimmed.startsWith("/images/") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("http://") ||
    (trimmed.startsWith("data:image/") && trimmed.length <= 2_800_000)
  ) {
    return trimmed;
  }
  return null;
}

export async function GET(request: Request) {
  await connection();
  const { searchParams } = new URL(request.url);
  const productId = searchParams.get("productId") ?? undefined;
  const data = await getProductsAndReviews(productId);
  return NextResponse.json(data, { headers: CORS_HEADERS });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as
      | CreateReviewPayload
      | { reviews: CreateReviewPayload[] };

    const items: CreateReviewPayload[] =
      "reviews" in body && Array.isArray(body.reviews)
        ? body.reviews
        : [body as CreateReviewPayload];

    if (items.length === 0) {
      return NextResponse.json({ error: "No review data provided." }, { status: 400 });
    }

    const dbSnapshot = await readDatabase();
    const productMap = new Map(dbSnapshot.products.map((p) => [p.id, p]));
    const fallbackProduct = dbSnapshot.products[0];

    const created: FitReview[] = [];

    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];

      let heightCm: number | null = null;
      if (item.heightCm !== null && item.heightCm !== undefined && String(item.heightCm) !== "") {
        const parsedH = Number(item.heightCm);
        if (!Number.isFinite(parsedH) || parsedH < 120 || parsedH > 230) {
          return NextResponse.json(
            { error: `Item ${i + 1}: Height must be between 120 and 230 cm.` },
            { status: 400 }
          );
        }
        heightCm = Math.round(parsedH);
      }

      let weightKg: number | null = null;
      if (item.weightKg !== null && item.weightKg !== undefined && String(item.weightKg) !== "") {
        const parsedW = Number(item.weightKg);
        if (!Number.isFinite(parsedW) || parsedW < 35 || parsedW > 220) {
          return NextResponse.json(
            { error: `Item ${i + 1}: Weight must be between 35 and 220 kg.` },
            { status: 400 }
          );
        }
        weightKg = Math.round(parsedW);
      }

      const sizeBought = item.sizeBought?.trim().toUpperCase();
      if (!sizeBought) {
        return NextResponse.json(
          { error: `Item ${i + 1}: sizeBought is required.` },
          { status: 400 }
        );
      }

      const rawRating = Number(item.rating ?? 5);
      const rating = Number.isFinite(rawRating)
        ? Math.min(5, Math.max(1, Math.round(rawRating)))
        : 5;

      const fitFeedback: FitRating =
        item.fitFeedback && VALID_FIT_RATINGS.has(item.fitFeedback)
          ? item.fitFeedback
          : "True to Size";

      const product =
        (item.productId && productMap.get(item.productId)) || fallbackProduct;

      const review: FitReview = {
        id: `rev-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        productId: product.id,
        sku: product.sku,
        authorName: item.authorName?.trim() || "Verified Shopper",
        rating,
        sizeBought,
        fitFeedback,
        heightCm,
        weightKg,
        comment:
          item.comment?.trim() ||
          `Bought size ${sizeBought} — ${fitFeedback.toLowerCase()}.`,
        photoUrl: sanitizePhotoUrl(item.photoUrl),
        visualFitNotes: item.visualFitNotes?.trim() || null,
        verifiedBuyer: true,
        createdAt: new Date().toISOString(),
        source: item.source ?? "widget",
      };

      created.push(review);
    }

    await updateDatabase((db) => {
      db.reviews.unshift(...created);
      if (created.some((r) => r.source === "widget")) {
        db.analytics.widgetInteractions += 1;
      }
    });

    return NextResponse.json(
      created.length === 1
        ? { review: created[0] }
        : { reviews: created, count: created.length },
      { status: 201, headers: CORS_HEADERS }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to save review";
    return NextResponse.json({ error: message }, { status: 500, headers: CORS_HEADERS });
  }
}
