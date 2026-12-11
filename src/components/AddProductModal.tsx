"use client";

import { useState } from "react";
import { Loader2, PackagePlus, Upload, X } from "lucide-react";
import type { Product } from "@/lib/types";

interface AddProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  onProductCreated: (product: Product) => void;
}

export function AddProductModal({
  isOpen,
  onClose,
  onProductCreated,
}: AddProductModalProps) {
  const [title, setTitle] = useState("");
  const [sku, setSku] = useState("");
  const [price, setPrice] = useState("118");
  const [sizesInput, setSizesInput] = useState("XS, S, M, L, XL");
  const [color, setColor] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [imageUrl, setImageUrl] = useState("/images/product-hoodie.jpg");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_800_000) {
      setError("Please upload an image under 1.8 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setImageUrl(reader.result);
        setError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const response = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          sku,
          price: Number(price) || 98,
          availableSizes: sizesInput,
          color,
          subtitle,
          imageUrl,
        }),
      });

      const payload = (await response.json()) as {
        product?: Product;
        error?: string;
      };

      if (!response.ok || !payload.product) {
        throw new Error(payload.error || "Failed to create product");
      }

      onProductCreated(payload.product);
      setTitle("");
      setSku("");
      setColor("");
      setSubtitle("");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add product");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-product-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-stone-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-stone-100 pb-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-stone-900 px-2.5 py-0.5 text-xs font-medium text-white">
              <PackagePlus className="h-3.5 w-3.5 text-emerald-400" />
              Catalog Manager
            </span>
            <h2
              id="add-product-modal-title"
              className="mt-1.5 text-lg font-semibold text-stone-900"
            >
              Add Real Product
            </h2>
            <p className="text-xs text-stone-500">
              Create a real SKU to attach reviews, body-match sizing, and an
              embeddable widget script.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-stone-700">
                Product Title *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Merino Ribbed Crewneck"
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm text-stone-900 outline-none focus:border-stone-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700">
                SKU *
              </label>
              <input
                type="text"
                required
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="e.g. MRC-014"
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 font-mono text-sm uppercase text-stone-900 outline-none focus:border-stone-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-stone-700">
                Price ($)
              </label>
              <input
                type="number"
                min={1}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 font-mono text-sm text-stone-900 outline-none focus:border-stone-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700">
                Colorway
              </label>
              <input
                type="text"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                placeholder="e.g. Espresso"
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm text-stone-900 outline-none focus:border-stone-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700">
                Subtitle
              </label>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="e.g. 100% Extrafine Merino"
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm text-stone-900 outline-none focus:border-stone-900"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700">
              Available Sizes (comma-separated)
            </label>
            <input
              type="text"
              value={sizesInput}
              onChange={(e) => setSizesInput(e.target.value)}
              placeholder="XS, S, M, L, XL"
              className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 font-mono text-sm text-stone-900 outline-none focus:border-stone-900"
            />
          </div>

          <div className="space-y-2 rounded-xl border border-stone-200 bg-stone-50/70 p-3">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-medium text-stone-700">
                Product Image (URL or Upload)
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100">
                <Upload className="h-3.5 w-3.5" />
                <span>Upload Image</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>
            </div>
            <input
              type="text"
              value={imageUrl.startsWith("data:") ? "Uploaded local image" : imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="https://... or /images/product-hoodie.jpg"
              className="w-full rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs text-stone-700 outline-none focus:border-stone-900"
            />
            <div className="flex gap-2 text-[11px]">
              <button
                type="button"
                onClick={() => setImageUrl("/images/product-hoodie.jpg")}
                className="rounded bg-white px-2 py-0.5 text-stone-600 ring-1 ring-stone-200 hover:bg-stone-100"
              >
                Sample Hoodie
              </button>
              <button
                type="button"
                onClick={() => setImageUrl("/images/product-jeans.jpg")}
                className="rounded bg-white px-2 py-0.5 text-stone-600 ring-1 ring-stone-200 hover:bg-stone-100"
              >
                Sample Jeans
              </button>
            </div>
          </div>

          {error && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-stone-200 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-stone-900 px-5 py-2 text-sm font-semibold text-white hover:bg-stone-800 disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <span>Create Product</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
