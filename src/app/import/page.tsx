import { Suspense } from "react";
import { connection } from "next/server";
import { ImporterClient } from "@/components/ImporterClient";
import { getProductsAndReviews } from "@/lib/storage";

interface ImportPageProps {
  searchParams: Promise<{ productId?: string }>;
}

async function ImporterLoader({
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
    <ImporterClient
      initialProducts={products}
      initialProductId={params.productId}
    />
  );
}

export default function ImportPage({ searchParams }: ImportPageProps) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="h-96 animate-pulse rounded-2xl bg-stone-200" />
        </div>
      }
    >
      <ImporterLoader searchParams={searchParams} />
    </Suspense>
  );
}
