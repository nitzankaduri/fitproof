import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  isPostgresConfigured,
  readPostgresDatabase,
  syncPostgresDatabase,
} from "./db";
import { CURRENT_SCHEMA_VERSION, INITIAL_SEED_DATA } from "./seed";
import type { FitProofDatabase, FitReview, Product } from "./types";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "fitproof-db.json");

let writeQueue: Promise<void> = Promise.resolve();

async function ensureSeeded(): Promise<FitProofDatabase> {
  try {
    await mkdir(DATA_DIR, { recursive: true });
    const raw = await readFile(DB_PATH, "utf-8");
    const parsed = JSON.parse(raw) as FitProofDatabase;
    if (
      parsed.schemaVersion === CURRENT_SCHEMA_VERSION &&
      Array.isArray(parsed.products) &&
      Array.isArray(parsed.reviews) &&
      parsed.analytics
    ) {
      return parsed;
    }
  } catch {
    // Seed fresh database if missing or schema upgraded
  }

  const seeded = structuredClone(INITIAL_SEED_DATA);
  try {
    await atomicWrite(seeded);
  } catch {
    // Serverless read-only filesystem fallback
  }
  return seeded;
}

async function atomicWrite(db: FitProofDatabase): Promise<void> {
  await mkdir(DATA_DIR, { recursive: true });
  const tmpPath = `${DB_PATH}.${Date.now()}-${Math.random().toString(36).slice(2, 6)}.tmp`;
  await writeFile(tmpPath, JSON.stringify(db, null, 2), "utf-8");
  await rename(tmpPath, DB_PATH);
}

export async function readDatabase(): Promise<FitProofDatabase> {
  if (isPostgresConfigured()) {
    return readPostgresDatabase();
  }
  return ensureSeeded();
}

export async function updateDatabase<T>(
  mutator: (db: FitProofDatabase) => T | Promise<T>
): Promise<T> {
  if (isPostgresConfigured()) {
    let result!: T;
    writeQueue = writeQueue.then(async () => {
      const prev = await readPostgresDatabase();
      const next = structuredClone(prev);
      result = await mutator(next);
      await syncPostgresDatabase(prev, next);
    });
    await writeQueue;
    return result;
  }

  let result!: T;
  writeQueue = writeQueue.then(async () => {
    const db = await ensureSeeded();
    result = await mutator(db);
    await atomicWrite(db);
  });
  await writeQueue;
  return result;
}

export async function getProductsAndReviews(productId?: string): Promise<{
  products: Product[];
  reviews: FitReview[];
}> {
  const db = await readDatabase();
  const reviews = productId
    ? db.reviews.filter((r) => r.productId === productId)
    : db.reviews;
  return {
    products: db.products,
    reviews: [...reviews].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    ),
  };
}
