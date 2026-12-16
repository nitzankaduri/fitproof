"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Check,
  PackagePlus,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Truck,
} from "lucide-react";
import { recommendSize } from "@/lib/recommendSize";
import type { FitReview, Product, SizeCode } from "@/lib/types";
import { AddProductModal } from "./AddProductModal";
import { FitProofWidget } from "./FitProofWidget";

interface StorefrontClientProps {
  initialProducts: Product[];
  initialReviews: FitReview[];
}

export function StorefrontClient({
  initialProducts,
  initialReviews,
}: StorefrontClientProps) {
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [selectedProductId, setSelectedProductId] = useState<string>(
    initialProducts[0]?.id ?? ""
  );
  const [reviews, setReviews] = useState<FitReview[]>(initialReviews);
  const initialProduct = initialProducts[0];
  const initialProductReviews = initialReviews.filter(
    (r) => r.productId === initialProduct?.id
  );
  const initialRec = recommendSize(
    176,
    73,
    initialProductReviews,
    initialProduct?.availableSizes
  ).recommendedSize;

  const [selectedSize, setSelectedSize] = useState<SizeCode>(initialRec);
  const [recommendedSize, setRecommendedSize] = useState<SizeCode>(initialRec);
  const [addedToBag, setAddedToBag] = useState(false);
  const [isAddProductOpen, setIsAddProductOpen] = useState(false);

  const activeProduct = useMemo(
    () =>
      products.find((p) => p.id === selectedProductId) ?? products[0],
    [products, selectedProductId]
  );

  const productReviews = useMemo(
    () => reviews.filter((r) => r.productId === activeProduct?.id),
    [reviews, activeProduct?.id]
  );

  const averageRating = useMemo(() => {
    if (productReviews.length === 0) return "New";
    const sum = productReviews.reduce((acc, r) => acc + r.rating, 0);
    return (sum / productReviews.length).toFixed(1);
  }, [productReviews]);

  const photoReviews = useMemo(
    () => productReviews.filter((r) => Boolean(r.photoUrl)),
    [productReviews]
  );

  const handleSelectProduct = (product: Product) => {
    setSelectedProductId(product.id);
    const nextReviews = reviews.filter((r) => r.productId === product.id);
    const nextRec = recommendSize(
      176,
      73,
      nextReviews,
      product.availableSizes
    ).recommendedSize;
    setRecommendedSize(nextRec);
    setSelectedSize(nextRec);
    setAddedToBag(false);
  };

  const handleProductCreated = (newProduct: Product) => {
    setProducts((prev) => [...prev, newProduct]);
    handleSelectProduct(newProduct);
  };

  const handleSizeClick = (size: SizeCode) => {
    setSelectedSize(size);
    setAddedToBag(false);
    void fetch("/api/analytics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event: "size_select" }),
    }).catch(() => {});
  };

  const handleAddToBag = () => {
    setAddedToBag(true);
    void fetch("/api/analytics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event: "add_to_bag" }),
    }).catch(() => {});
    setTimeout(() => setAddedToBag(false), 3500);
  };

  if (!activeProduct) return null;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-10">
      {/* Top Catalog Switcher + Quick Actions */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200/80 bg-white p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-stone-400 px-1">
            Catalog ({products.length}):
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {products.map((product) => (
              <button
                key={product.id}
                type="button"
                onClick={() => handleSelectProduct(product)}
                className={`rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                  product.id === activeProduct.id
                    ? "bg-stone-900 text-white shadow-xs"
                    : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                }`}
              >
                {product.title}{" "}
                <span className="ml-1 font-mono text-[10px] opacity-70">
                  {product.sku}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsAddProductOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-800 transition hover:border-stone-900 hover:bg-stone-900 hover:text-white"
          >
            <PackagePlus className="h-3.5 w-3.5" />
            <span>+ Add Real Product</span>
          </button>
          <Link
            href={`/import?productId=${encodeURIComponent(activeProduct.id)}`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-800"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>+ Import Real Reviews</span>
          </Link>
        </div>
      </div>

      {/* Main 2-Column Product Layout */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-12">
        {/* Left: Product Gallery */}
        <div className="lg:col-span-5">
          <div className="lg:sticky lg:top-24">
            <div className="relative aspect-[4/4.6] overflow-hidden rounded-3xl border border-stone-200/80 bg-[#f4f3ef]">
              <img
                src={activeProduct.imageUrl}
                alt={activeProduct.title}
                className="h-full w-full object-cover"
              />
              <div className="absolute left-4 top-4 flex items-center gap-2">
                <span className="rounded-full bg-stone-900/85 px-3 py-1 font-mono text-xs font-medium text-white backdrop-blur-xs">
                  {activeProduct.sku}
                </span>
              </div>
            </div>

            {photoReviews.length > 0 && (
              <div className="mt-4">
                <div className="mb-2 flex items-center justify-between text-xs text-stone-500">
                  <span className="font-medium text-stone-700">
                    Customer Fit Gallery
                  </span>
                  <span>{photoReviews.length} photos</span>
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {photoReviews.slice(0, 5).map((rev) => (
                    <div
                      key={rev.id}
                      className="relative aspect-square overflow-hidden rounded-xl border border-stone-200 bg-stone-100"
                    >
                      <img
                        src={rev.photoUrl!}
                        alt={`${rev.authorName} fit check`}
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute bottom-1 right-1 rounded bg-stone-900/80 px-1 py-0.5 font-mono text-[9px] font-semibold text-white">
                        {rev.sizeBought}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Product Info, Size Selector, FitProof Widget, Add to Bag */}
        <div className="space-y-6 lg:col-span-7">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-widest text-stone-500">
                {activeProduct.subtitle || "Verified FitProof Product"}
              </span>
              <div className="flex items-center gap-1.5 text-xs font-medium text-stone-700">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                <span>{averageRating}</span>
                <span className="text-stone-400">
                  ({productReviews.length}{" "}
                  {productReviews.length === 1 ? "Review" : "Reviews"})
                </span>
              </div>
            </div>

            <div className="mt-2 flex items-baseline justify-between gap-4">
              <h1 className="text-2xl font-semibold tracking-tight text-stone-900 sm:text-3xl">
                {activeProduct.title}
              </h1>
              <span className="font-mono text-2xl font-semibold text-stone-900">
                ${activeProduct.price}
              </span>
            </div>

            {activeProduct.description && (
              <p className="mt-3 text-sm leading-relaxed text-stone-600">
                {activeProduct.description}
              </p>
            )}
          </div>

          {activeProduct.color && (
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                Color:
              </span>
              <span className="inline-flex items-center gap-2 rounded-full border border-stone-200 bg-white px-3 py-1 text-xs font-medium text-stone-800">
                <span className="h-3 w-3 rounded-full bg-stone-700" />
                {activeProduct.color}
              </span>
            </div>
          )}

          {/* Size Selector */}
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-stone-700">
                Select Size:{" "}
                <span className="font-mono text-stone-900">{selectedSize}</span>
              </span>
              <span className="text-xs font-medium text-emerald-700">
                Real fit data powered by FitProof ↓
              </span>
            </div>

            <div className="mt-2.5 flex flex-wrap gap-2.5">
              {activeProduct.availableSizes.map((size) => {
                const isSelected = selectedSize === size;
                const isRecommended = recommendedSize === size;
                return (
                  <button
                    key={size}
                    type="button"
                    onClick={() => handleSizeClick(size)}
                    className={`relative min-w-16 flex-1 rounded-xl border py-3 font-mono text-sm font-semibold transition ${
                      isSelected
                        ? "border-stone-900 bg-stone-900 text-white shadow-sm"
                        : isRecommended
                          ? "border-emerald-500 bg-emerald-50/70 text-emerald-950 ring-1 ring-emerald-300"
                          : "border-stone-200 bg-white text-stone-800 hover:border-stone-400"
                    }`}
                  >
                    <span>{size}</span>
                    {isRecommended && (
                      <span
                        className={`block text-[9px] font-sans font-semibold tracking-tight ${
                          isSelected ? "text-emerald-300" : "text-emerald-700"
                        }`}
                      >
                        FitProof Pick
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* FitProof Widget directly below Size Selector */}
          <FitProofWidget
            productId={activeProduct.id}
            productTitle={activeProduct.title}
            availableSizes={activeProduct.availableSizes}
            reviews={productReviews}
            selectedSize={selectedSize}
            onSelectSize={handleSizeClick}
            onRecommendedSizeChange={(nextRec) => {
              setRecommendedSize(nextRec);
              setSelectedSize(nextRec);
              setAddedToBag(false);
            }}
            onReviewAdded={(newReview) =>
              setReviews((prev) => [newReview, ...prev])
            }
          />

          {/* Add to Bag CTA */}
          <div className="space-y-3 pt-1">
            <button
              type="button"
              onClick={handleAddToBag}
              className={`flex w-full items-center justify-center gap-2 rounded-2xl px-6 py-4 text-sm font-semibold transition ${
                addedToBag
                  ? "bg-emerald-700 text-white"
                  : "bg-stone-900 text-white hover:bg-stone-800"
              }`}
            >
              {addedToBag ? (
                <>
                  <Check className="h-4 w-4" />
                  <span>
                    Added Size {selectedSize} to Bag · FitProof Verified
                  </span>
                </>
              ) : (
                <>
                  <ShoppingBag className="h-4 w-4" />
                  <span>
                    Add to Bag — Size {selectedSize} (${activeProduct.price})
                  </span>
                </>
              )}
            </button>

            <div className="grid grid-cols-2 gap-3 text-xs text-stone-600">
              <div className="flex items-center gap-2 rounded-xl border border-stone-200/80 bg-white px-3 py-2.5">
                <Truck className="h-4 w-4 text-stone-500" />
                <span>Free Express Shipping over $100</span>
              </div>
              <div className="flex items-center gap-2 rounded-xl border border-stone-200/80 bg-white px-3 py-2.5">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                <span>30-Day Free Size Exchange</span>
              </div>
            </div>
          </div>

          {activeProduct.highlights && activeProduct.highlights.length > 0 && (
            <div className="rounded-2xl border border-stone-200/80 bg-white p-5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                Product Details
              </h3>
              <ul className="mt-3 space-y-2">
                {activeProduct.highlights.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2 text-sm text-stone-700"
                  >
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      <AddProductModal
        isOpen={isAddProductOpen}
        onClose={() => setIsAddProductOpen(false)}
        onProductCreated={handleProductCreated}
      />
    </div>
  );
}
