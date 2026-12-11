import { NextResponse } from "next/server";
import { connection } from "next/server";
import { DEFAULT_SIZES } from "@/lib/fit-match";
import { readDatabase, updateDatabase } from "@/lib/storage";
import type { Product } from "@/lib/types";

interface CreateProductPayload {
  title?: string;
  sku?: string;
  imageUrl?: string;
  availableSizes?: string[] | string;
  price?: number;
  subtitle?: string;
  color?: string;
  description?: string;
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

function sanitizeProductImage(url?: string): string {
  if (!url || !url.trim()) {
    return "/images/product-hoodie.jpg";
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
  return "/images/product-hoodie.jpg";
}

function normalizeSizes(input?: string[] | string): string[] {
  const list = Array.isArray(input)
    ? input
    : typeof input === "string"
      ? input.split(",")
      : [];

  const cleaned = Array.from(
    new Set(
      list
        .map((s) => s.trim().toUpperCase())
        .filter((s) => s.length > 0 && s.length <= 12)
    )
  );

  return cleaned.length > 0 ? cleaned : DEFAULT_SIZES;
}

export async function GET() {
  await connection();
  const db = await readDatabase();
  return NextResponse.json({ products: db.products });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as CreateProductPayload;
    const title = body.title?.trim();
    const sku = body.sku?.trim().toUpperCase();

    if (!title) {
      return NextResponse.json({ error: "Product title is required." }, { status: 400 });
    }
    if (!sku) {
      return NextResponse.json({ error: "Product SKU is required." }, { status: 400 });
    }

    const price =
      typeof body.price === "number" && Number.isFinite(body.price) && body.price > 0
        ? Math.round(body.price)
        : 98;

    const product = await updateDatabase((db) => {
      const baseId = slugify(title) || `product-${Date.now()}`;
      let uniqueId = baseId;
      let counter = 2;
      while (db.products.some((p) => p.id === uniqueId)) {
        uniqueId = `${baseId}-${counter}`;
        counter += 1;
      }

      const created: Product = {
        id: uniqueId,
        title,
        sku,
        imageUrl: sanitizeProductImage(body.imageUrl),
        availableSizes: normalizeSizes(body.availableSizes),
        price,
        subtitle: body.subtitle?.trim() || "Verified FitProof Catalog Item",
        color: body.color?.trim() || "Standard",
        description:
          body.description?.trim() ||
          `Verified sizing & body-match fit feedback for ${title} (${sku}).`,
        highlights: [
          `SKU: ${sku}`,
          `Available sizes: ${normalizeSizes(body.availableSizes).join(", ")}`,
          "Live customer fit verification enabled",
        ],
        createdAt: new Date().toISOString(),
      };

      db.products.push(created);
      return created;
    });

    return NextResponse.json({ product }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to create product";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
