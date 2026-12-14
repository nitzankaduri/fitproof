import { Pool } from "pg";
import { INITIAL_SEED_DATA } from "./seed";
import type { AnalyticsState, FitProofDatabase, FitReview, Product } from "./types";

declare global {
  var __neonPool: Pool | undefined;
  var __neonInitPromise: Promise<void> | undefined;
}

export function isPostgresConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

export function getPool(): Pool {
  if (!globalThis.__neonPool) {
    const connectionString = process.env.DATABASE_URL?.trim();
    if (!connectionString) {
      throw new Error("DATABASE_URL is not configured.");
    }
    globalThis.__neonPool = new Pool({
      connectionString,
      max: 10,
      idleTimeoutMillis: 30_000,
    });
  }
  return globalThis.__neonPool;
}

async function initSchemaAndSeed(): Promise<void> {
  const migrationUrl =
    process.env.DATABASE_URL_UNPOOLED?.trim() || process.env.DATABASE_URL?.trim();
  if (!migrationUrl) return;

  const clientPool = new Pool({ connectionString: migrationUrl, max: 1 });
  try {
    await clientPool.query(`
      CREATE TABLE IF NOT EXISTS products (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        sku TEXT NOT NULL,
        image_url TEXT NOT NULL,
        available_sizes JSONB NOT NULL,
        price INTEGER NOT NULL,
        subtitle TEXT,
        color TEXT,
        description TEXT,
        highlights JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS reviews (
        id TEXT PRIMARY KEY,
        product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        sku TEXT NOT NULL,
        author_name TEXT NOT NULL,
        rating INTEGER NOT NULL,
        size_bought TEXT NOT NULL,
        fit_feedback TEXT NOT NULL,
        height_cm INTEGER,
        weight_kg INTEGER,
        comment TEXT NOT NULL,
        photo_url TEXT,
        visual_fit_notes TEXT,
        verified_buyer BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        source TEXT NOT NULL DEFAULT 'widget'
      );

      ALTER TABLE reviews ADD COLUMN IF NOT EXISTS visual_fit_notes TEXT;

      CREATE INDEX IF NOT EXISTS idx_reviews_product_id ON reviews(product_id);

      CREATE TABLE IF NOT EXISTS analytics_state (
        id INTEGER PRIMARY KEY,
        payload JSONB NOT NULL
      );
    `);

    const countRes = await clientPool.query<{ count: string }>(
      "SELECT COUNT(*)::text AS count FROM products"
    );
    const productCount = Number.parseInt(countRes.rows[0]?.count ?? "0", 10);

    if (productCount === 0) {
      for (const p of INITIAL_SEED_DATA.products) {
        await clientPool.query(
          `INSERT INTO products (id, title, sku, image_url, available_sizes, price, subtitle, color, description, highlights, created_at)
           VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9, $10::jsonb, $11)
           ON CONFLICT (id) DO NOTHING`,
          [
            p.id,
            p.title,
            p.sku,
            p.imageUrl,
            JSON.stringify(p.availableSizes),
            p.price,
            p.subtitle ?? null,
            p.color ?? null,
            p.description ?? null,
            JSON.stringify(p.highlights ?? []),
            p.createdAt,
          ]
        );
      }

      for (const r of INITIAL_SEED_DATA.reviews) {
        await clientPool.query(
          `INSERT INTO reviews (id, product_id, sku, author_name, rating, size_bought, fit_feedback, height_cm, weight_kg, comment, photo_url, verified_buyer, created_at, source)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
           ON CONFLICT (id) DO NOTHING`,
          [
            r.id,
            r.productId,
            r.sku,
            r.authorName,
            r.rating,
            r.sizeBought,
            r.fitFeedback,
            r.heightCm,
            r.weightKg,
            r.comment,
            r.photoUrl,
            r.verifiedBuyer,
            r.createdAt,
            r.source,
          ]
        );
      }
    }

    await clientPool.query(
      `INSERT INTO analytics_state (id, payload) VALUES (1, $1::jsonb) ON CONFLICT (id) DO NOTHING`,
      [JSON.stringify(INITIAL_SEED_DATA.analytics)]
    );
  } finally {
    await clientPool.end();
  }
}

export async function ensurePostgresReady(): Promise<void> {
  if (!globalThis.__neonInitPromise) {
    globalThis.__neonInitPromise = initSchemaAndSeed().catch((err) => {
      globalThis.__neonInitPromise = undefined;
      throw err;
    });
  }
  await globalThis.__neonInitPromise;
}

export async function readPostgresDatabase(): Promise<FitProofDatabase> {
  await ensurePostgresReady();
  const pool = getPool();

  const [prodRes, revRes, anaRes] = await Promise.all([
    pool.query(
      `SELECT id, title, sku, image_url, available_sizes, price, subtitle, color, description, highlights, created_at
       FROM products ORDER BY created_at ASC`
    ),
    pool.query(
      `SELECT id, product_id, sku, author_name, rating, size_bought, fit_feedback, height_cm, weight_kg, comment, photo_url, visual_fit_notes, verified_buyer, created_at, source
       FROM reviews ORDER BY created_at DESC`
    ),
    pool.query<{ payload: AnalyticsState }>(
      `SELECT payload FROM analytics_state WHERE id = 1`
    ),
  ]);

  const products: Product[] = prodRes.rows.map((row) => ({
    id: row.id,
    title: row.title,
    sku: row.sku,
    imageUrl: row.image_url,
    availableSizes: Array.isArray(row.available_sizes) ? row.available_sizes : [],
    price: Number(row.price),
    subtitle: row.subtitle ?? undefined,
    color: row.color ?? undefined,
    description: row.description ?? undefined,
    highlights: Array.isArray(row.highlights) ? row.highlights : undefined,
    createdAt: new Date(row.created_at).toISOString(),
  }));

  const reviews: FitReview[] = revRes.rows.map((row) => ({
    id: row.id,
    productId: row.product_id,
    sku: row.sku,
    authorName: row.author_name,
    rating: Number(row.rating),
    sizeBought: row.size_bought,
    fitFeedback: row.fit_feedback,
    heightCm: row.height_cm === null ? null : Number(row.height_cm),
    weightKg: row.weight_kg === null ? null : Number(row.weight_kg),
    comment: row.comment,
    photoUrl: row.photo_url ?? null,
    visualFitNotes: row.visual_fit_notes ?? null,
    verifiedBuyer: Boolean(row.verified_buyer),
    createdAt: new Date(row.created_at).toISOString(),
    source: row.source,
  }));

  const analytics =
    anaRes.rows[0]?.payload ?? structuredClone(INITIAL_SEED_DATA.analytics);

  return {
    schemaVersion: INITIAL_SEED_DATA.schemaVersion,
    products,
    reviews,
    analytics,
  };
}

export async function syncPostgresDatabase(
  prev: FitProofDatabase,
  next: FitProofDatabase
): Promise<void> {
  await ensurePostgresReady();
  const pool = getPool();

  const prevProdIds = new Set(prev.products.map((p) => p.id));
  for (const p of next.products) {
    if (!prevProdIds.has(p.id)) {
      await pool.query(
        `INSERT INTO products (id, title, sku, image_url, available_sizes, price, subtitle, color, description, highlights, created_at)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9, $10::jsonb, $11)
         ON CONFLICT (id) DO UPDATE SET available_sizes = EXCLUDED.available_sizes`,
        [
          p.id,
          p.title,
          p.sku,
          p.imageUrl,
          JSON.stringify(p.availableSizes),
          p.price,
          p.subtitle ?? null,
          p.color ?? null,
          p.description ?? null,
          JSON.stringify(p.highlights ?? []),
          p.createdAt,
        ]
      );
    } else {
      await pool.query(
        `UPDATE products SET available_sizes = $2::jsonb WHERE id = $1`,
        [p.id, JSON.stringify(p.availableSizes)]
      );
    }
  }

  const prevRevIds = new Set(prev.reviews.map((r) => r.id));
  for (const r of next.reviews) {
    if (!prevRevIds.has(r.id)) {
      await pool.query(
        `INSERT INTO reviews (id, product_id, sku, author_name, rating, size_bought, fit_feedback, height_cm, weight_kg, comment, photo_url, visual_fit_notes, verified_buyer, created_at, source)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
         ON CONFLICT (id) DO NOTHING`,
        [
          r.id,
          r.productId,
          r.sku,
          r.authorName,
          r.rating,
          r.sizeBought,
          r.fitFeedback,
          r.heightCm,
          r.weightKg,
          r.comment,
          r.photoUrl,
          r.visualFitNotes ?? null,
          r.verifiedBuyer,
          r.createdAt,
          r.source,
        ]
      );
    }
  }

  await pool.query(
    `UPDATE analytics_state SET payload = $1::jsonb WHERE id = 1`,
    [JSON.stringify(next.analytics)]
  );
}
