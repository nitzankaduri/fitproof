import { Suspense } from "react";
import { connection } from "next/server";
import { StorefrontClient } from "@/components/StorefrontClient";
import { getProductsAndReviews } from "@/lib/storage";

async function StorefrontLoader() {
  await connection();
  const { products, reviews } = await getProductsAndReviews();
  return <StorefrontClient initialProducts={products} initialReviews={reviews} />;
}

function StorefrontSkeleton() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="aspect-[4/4.6] animate-pulse rounded-3xl bg-stone-200 lg:col-span-5" />
        <div className="space-y-4 lg:col-span-7">
          <div className="h-8 w-2/3 animate-pulse rounded-xl bg-stone-200" />
          <div className="h-24 animate-pulse rounded-xl bg-stone-200" />
          <div className="h-72 animate-pulse rounded-2xl bg-stone-200" />
        </div>
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<StorefrontSkeleton />}>
      <StorefrontLoader />
    </Suspense>
  );
}
