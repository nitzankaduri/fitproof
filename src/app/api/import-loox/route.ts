import { NextResponse } from "next/server";
import { DEFAULT_SIZES } from "@/lib/fit-match";
import {
  type LooxParsedItem,
  normalizeProductHandle,
  parseLooxCsv,
} from "@/lib/review-parser";
import { readDatabase, updateDatabase } from "@/lib/storage";
import type { FitRating, FitReview, Product } from "@/lib/types";

interface ImportLooxRequest {
  action?: "preview" | "commit";
  csvText?: string;
  autoCommit?: boolean;
  items?: LooxParsedItem[];
}

function titleFromHandle(handle: string): string {
  return handle
    .split("-")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function skuFromHandle(handle: string): string {
  const tokens = handle.split("-").filter(Boolean);
  const code = tokens.map((t) => t.slice(0, 3).toUpperCase()).join("-");
  return (code || "IMP").slice(0, 14);
}

function sanitizePhoto(url?: string | null): string | null {
  if (!url || !url.trim()) return null;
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

function groupByHandle(items: LooxParsedItem[], existingProducts: Product[]) {
  const existingMap = new Map(existingProducts.map((p) => [p.id, p]));
  const grouped = new Map<string, LooxParsedItem[]>();

  for (const item of items) {
    const handle = normalizeProductHandle(item.productHandle);
    const list = grouped.get(handle) ?? [];
    list.push({ ...item, productHandle: handle });
    grouped.set(handle, list);
  }

  return Array.from(grouped.entries()).map(([handle, groupItems]) => {
    const existing = existingMap.get(handle);
    return {
      productHandle: handle,
      suggestedTitle: existing?.title ?? titleFromHandle(handle),
      exists: Boolean(existing),
      existingProductId: existing?.id ?? null,
      reviewCount: groupItems.length,
      readyCount: groupItems.filter((r) => Boolean(r.sizeBought)).length,
    };
  });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as ImportLooxRequest;
    const dbSnapshot = await readDatabase();

    let parserMode = "regex-fallback";
    let items: LooxParsedItem[] = Array.isArray(body.items) ? body.items : [];

    if (items.length === 0) {
      const csvText = typeof body.csvText === "string" ? body.csvText : "";
      if (!csvText.trim()) {
        return NextResponse.json(
          { error: "Please paste Loox CSV text or upload a Loox .csv export." },
          { status: 400 }
        );
      }

      const parsed = await parseLooxCsv(csvText);
      parserMode = parsed.parserMode;
      items = parsed.items;

      if (items.length === 0) {
        return NextResponse.json(
          { error: "No Loox review rows found. Include a header row and at least 1 review row." },
          { status: 400 }
        );
      }
    }

    const shouldCommit = body.action === "commit" || body.autoCommit === true;
    if (!shouldCommit) {
      return NextResponse.json({
        parserMode,
        items,
        groups: groupByHandle(items, dbSnapshot.products),
      });
    }

    // Commit grouped items, auto-creating missing products by product_handle
    const commitResult = await updateDatabase((db) => {
      const productById = new Map(db.products.map((p) => [p.id, p]));
      const createdProducts: Product[] = [];
      const createdReviews: FitReview[] = [];

      const byHandle = new Map<string, LooxParsedItem[]>();
      for (const item of items) {
        const handle = normalizeProductHandle(item.productHandle);
        const list = byHandle.get(handle) ?? [];
        list.push(item);
        byHandle.set(handle, list);
      }

      for (const [handle, groupItems] of byHandle.entries()) {
        let product = productById.get(handle);
        if (!product) {
          const detectedSizes = Array.from(
            new Set([
              ...DEFAULT_SIZES,
              ...groupItems
                .map((r) => r.sizeBought?.trim().toUpperCase())
                .filter((s): s is string => Boolean(s)),
            ])
          );
          const firstPhoto = groupItems
            .map((r) => sanitizePhoto(r.photoUrl))
            .find((p): p is string => Boolean(p));

          product = {
            id: handle,
            title: titleFromHandle(handle),
            sku: skuFromHandle(handle),
            imageUrl: firstPhoto || "/images/product-hoodie.jpg",
            availableSizes: detectedSizes,
            price: 118,
            subtitle: "Auto-created from Loox CSV Import",
            color: "Standard",
            description: `Imported from Loox review feed (${handle}) with FitProof body-match sizing.`,
            highlights: [
              `Product handle: ${handle}`,
              "Auto-imported from Loox CSV",
              "Verified customer fit feedback enabled",
            ],
            createdAt: new Date().toISOString(),
          };
          db.products.push(product);
          productById.set(product.id, product);
          createdProducts.push(product);
        }

        for (const item of groupItems) {
          const sizeBought = item.sizeBought?.trim().toUpperCase() || "M";
          if (!product.availableSizes.includes(sizeBought)) {
            product.availableSizes.push(sizeBought);
          }

          const fitFeedback: FitRating =
            item.fitFeedback === "Runs Small" ||
            item.fitFeedback === "Runs Large" ||
            item.fitFeedback === "True to Size"
              ? item.fitFeedback
              : "True to Size";

          let createdAt = new Date().toISOString();
          if (item.reviewDate) {
            const parsedDate = new Date(item.reviewDate);
            if (!Number.isNaN(parsedDate.getTime())) {
              createdAt = parsedDate.toISOString();
            }
          }

          const review: FitReview = {
            id: `rev-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            productId: product.id,
            sku: product.sku,
            authorName: item.authorName?.trim() || "Loox Buyer",
            rating: Math.min(5, Math.max(1, Math.round(Number(item.rating) || 5))),
            sizeBought,
            fitFeedback,
            heightCm:
              typeof item.heightCm === "number" && Number.isFinite(item.heightCm)
                ? Math.round(item.heightCm)
                : null,
            weightKg:
              typeof item.weightKg === "number" && Number.isFinite(item.weightKg)
                ? Math.round(item.weightKg)
                : null,
            comment: item.comment?.trim() || `Bought size ${sizeBought}.`,
            photoUrl: sanitizePhoto(item.photoUrl),
            visualFitNotes: item.visualFitNotes?.trim() || null,
            verifiedBuyer: true,
            createdAt,
            source: "imported",
          };

          db.reviews.unshift(review);
          createdReviews.push(review);
        }
      }

      return {
        createdProducts,
        importedReviewsCount: createdReviews.length,
      };
    });

    return NextResponse.json(
      {
        parserMode,
        ...commitResult,
      },
      { status: 201 }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Loox CSV import failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
