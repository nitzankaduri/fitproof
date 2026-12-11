import { NextResponse } from "next/server";
import { connection } from "next/server";
import { computeProductStats } from "@/lib/fit-match";
import { readDatabase } from "@/lib/storage";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(request: Request) {
  await connection();
  const { searchParams } = new URL(request.url);
  const productId = searchParams.get("productId")?.trim();
  const sku = searchParams.get("sku")?.trim().toUpperCase();

  const db = await readDatabase();

  let product = db.products[0];
  if (productId) {
    const found = db.products.find((p) => p.id === productId);
    if (!found) {
      return NextResponse.json(
        { error: `Product "${productId}" not found.` },
        { status: 404, headers: CORS_HEADERS }
      );
    }
    product = found;
  } else if (sku) {
    const found = db.products.find((p) => p.sku.toUpperCase() === sku);
    if (!found) {
      return NextResponse.json(
        { error: `SKU "${sku}" not found.` },
        { status: 404, headers: CORS_HEADERS }
      );
    }
    product = found;
  }

  if (!product) {
    return NextResponse.json(
      { error: "No products available." },
      { status: 404, headers: CORS_HEADERS }
    );
  }

  const productReviews = db.reviews
    .filter((r) => r.productId === product.id)
    .sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

  const stats = computeProductStats(productReviews, product.availableSizes);

  return NextResponse.json(
    {
      product: {
        id: product.id,
        title: product.title,
        sku: product.sku,
        imageUrl: product.imageUrl,
        availableSizes: product.availableSizes,
        price: product.price,
      },
      stats,
      reviews: productReviews,
    },
    { status: 200, headers: CORS_HEADERS }
  );
}
