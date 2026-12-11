"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Code2, Copy, ExternalLink, Sparkles } from "lucide-react";
import type { Product } from "@/lib/types";

interface EmbedStudioClientProps {
  products: Product[];
  initialProductId?: string;
}

declare global {
  interface Window {
    FitProofEmbed?: {
      mount: (el: HTMLElement) => void;
      scan: () => void;
    };
  }
}

export function EmbedStudioClient({
  products,
  initialProductId,
}: EmbedStudioClientProps) {
  const [selectedProductId, setSelectedProductId] = useState(
    (initialProductId &&
      products.some((p) => p.id === initialProductId) &&
      initialProductId) ||
      products[0]?.id ||
      ""
  );
  const [copied, setCopied] = useState(false);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);

  const origin =
    typeof window !== "undefined"
      ? window.location.origin
      : "http://localhost:3000";

  const activeProduct =
    products.find((p) => p.id === selectedProductId) ?? products[0];

  const snippet = `<div id="fitproof-widget" data-product-id="${selectedProductId}"></div>\n<script src="${origin}/embed.js" async></script>`;

  useEffect(() => {
    const container = previewContainerRef.current;
    if (!container || !selectedProductId) return;

    // Reset mount element cleanly when switching products
    container.innerHTML = "";
    const mountDiv = document.createElement("div");
    mountDiv.id = "fitproof-widget";
    mountDiv.setAttribute("data-product-id", selectedProductId);
    container.appendChild(mountDiv);

    const mountNow = () => {
      if (window.FitProofEmbed?.mount) {
        window.FitProofEmbed.mount(mountDiv);
      }
    };

    if (window.FitProofEmbed) {
      mountNow();
      return;
    }

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[data-fitproof-loader="true"]'
    );
    if (existingScript) {
      existingScript.addEventListener("load", mountNow);
      return () => existingScript.removeEventListener("load", mountNow);
    }

    const script = document.createElement("script");
    script.src = "/embed.js";
    script.async = true;
    script.setAttribute("data-fitproof-loader", "true");
    script.onload = mountNow;
    document.body.appendChild(script);
  }, [selectedProductId]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-stone-200 pb-6">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-stone-900 px-3 py-1 text-xs font-medium text-white">
            <Code2 className="h-3.5 w-3.5 text-emerald-400" />
            Shopify Custom Liquid Ready
          </span>
          <h1 className="mt-2.5 text-2xl font-semibold tracking-tight text-stone-900 sm:text-3xl">
            One-Click Embed Snippet & Live Preview
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-stone-600">
            Drop this two-line snippet into any Shopify Custom Liquid block or
            product template. Renders inside an isolated Shadow DOM so your
            store&apos;s theme CSS never conflicts.
          </p>
        </div>

        <a
          href={`/embed-test.html?productId=${encodeURIComponent(selectedProductId)}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50"
        >
          <span>Open Standalone Host Test</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>

      {/* Product Selector + Code Card */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs lg:col-span-5">
          <div>
            <h2 className="text-sm font-semibold text-stone-900">
              1. Choose Product
            </h2>
            <p className="mt-0.5 text-xs text-stone-500">
              Select any product from your catalog to generate its snippet.
            </p>

            <div className="mt-3 space-y-2">
              {products.map((product) => (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => setSelectedProductId(product.id)}
                  className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition ${
                    product.id === selectedProductId
                      ? "border-stone-900 bg-stone-900 text-white"
                      : "border-stone-200 bg-stone-50/70 text-stone-800 hover:border-stone-400"
                  }`}
                >
                  <div>
                    <p className="text-xs font-semibold">{product.title}</p>
                    <p
                      className={`font-mono text-[11px] ${
                        product.id === selectedProductId
                          ? "text-stone-300"
                          : "text-stone-500"
                      }`}
                    >
                      ID: {product.id} · SKU: {product.sku}
                    </p>
                  </div>
                  <span
                    className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold ${
                      product.id === selectedProductId
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-white text-stone-600 ring-1 ring-stone-200"
                    }`}
                  >
                    ${product.price}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Snippet Box */}
          <div className="rounded-xl border border-stone-800 bg-stone-950 p-4 text-stone-100">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-emerald-400">
                Shopify Custom Liquid Snippet
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy Snippet</span>
                  </>
                )}
              </button>
            </div>
            <pre className="mt-3 overflow-x-auto rounded-lg bg-stone-900 p-3 font-mono text-xs leading-relaxed text-stone-200">
              {snippet}
            </pre>
            <p className="mt-2.5 text-[11px] text-stone-400">
              In Shopify Theme Editor: Add section → <strong>Custom Liquid</strong> → paste above snippet right under your Buy Buttons block.
            </p>
          </div>
        </div>

        {/* Live Shadow DOM Preview */}
        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-emerald-600" />
              <h2 className="text-sm font-semibold text-stone-900">
                2. Live Shadow DOM Widget Preview ({activeProduct?.title})
              </h2>
            </div>
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-200">
              Rendered via /embed.js
            </span>
          </div>

          <div
            ref={previewContainerRef}
            className="min-h-40 rounded-xl bg-stone-50/50 p-2"
          />
        </div>
      </div>
    </div>
  );
}
