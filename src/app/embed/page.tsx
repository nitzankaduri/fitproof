import { Suspense } from "react";
import { connection } from "next/server";
import { EmbedStudioClient } from "@/components/EmbedStudioClient";
import { getProductsAndReviews } from "@/lib/storage";

interface EmbedPageProps {
  searchParams: Promise<{ productId?: string }>;
}

async function EmbedLoader({
  searchParams,
}: {
  searchParams: Promise<{ productId?: string }>;
}) {
  await connection();
  const [{ products }, params] = await Promise.all([
    getProductsAndReviews(),
    searchParams,
  ]);
  return (
    <EmbedStudioClient
      products={products}
      initialProductId={params.productId}
    />
  );
}

export default function EmbedPage({ searchParams }: EmbedPageProps) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="h-96 animate-pulse rounded-2xl bg-stone-200" />
        </div>
      }
    >
      <EmbedLoader searchParams={searchParams} />
    </Suspense>
  );
}
