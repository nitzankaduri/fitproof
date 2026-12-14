"use client";

import Link from "next/link";
import { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Code2,
  Cpu,
  FileSpreadsheet,
  Layers,
  Loader2,
  PackagePlus,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { DEFAULT_SIZES } from "@/lib/fit-match";
import type { LooxParsedItem } from "@/lib/review-parser";
import type {
  FitRating,
  FitScore,
  ParsedReviewCandidate,
  Product,
} from "@/lib/types";
import { AddProductModal } from "./AddProductModal";

interface ImporterClientProps {
  initialProducts: Product[];
  initialProductId?: string;
}

interface LooxGroupSummary {
  productHandle: string;
  suggestedTitle: string;
  exists: boolean;
  existingProductId: string | null;
  reviewCount: number;
  readyCount: number;
}

const SAMPLE_LOOX_CSV = [
  `nickname,rating,review,photo_url,product_handle,date`,
  `Hannah K.,5,"I'm 166cm 59kg, ordered S and it fits true to size. Drop shoulder cut sits nicely.",/images/reviews/fit-2.jpg,essential-heavyweight-hoodie,2026-12-01`,
  `Liam P.,5,"5'7"" 143lbs, bought small and it runs slightly large with room to layer over a tee.",/images/reviews/fit-4.jpg,essential-heavyweight-hoodie,2026-12-02`,
  `Devon J.,5,"188cm and 93kg—went with XL and the chest/shoulders are spot on.",/images/reviews/fit-6.jpg,essential-heavyweight-hoodie,2026-12-04`,
  `Maya L.,5,"156cm 50kg, ordered XS in the Merino Crewneck and it fits true to size—super soft yarn.",/images/reviews/fit-1.jpg,merino-crewneck-sweater,2026-12-05`,
  `Ethan W.,4,"I'm 178cm 75kg, bought M. Slightly snug around the forearms so consider sizing up if muscular.",/images/reviews/fit-3.jpg,merino-crewneck-sweater,2026-12-06`,
  `Nora T.,5,"Bought size L as a birthday gift—thick knit and clean ribbed collar.",/images/reviews/fit-5.jpg,merino-crewneck-sweater,2026-12-08`,
].join("\n");

const SAMPLE_RAW_REVIEWS = [
  `Claire D: I'm 164cm and 57kg, ordered S and it fits true to size — super plush fabric.`,
  `Ben K - 178cm 74kg, ordered L and it fits slightly loose around the shoulders.`,
  `5'11" 172lbs, went with medium and the fit is spot on for layering.`,
  `Nina P: Bought M, great quality cotton and comfortable drape.`,
].join("\n");

const SAMPLE_STANDARD_CSV = [
  `author,rating,size,height,weight,fit,comment,photo_url`,
  `Hannah K.,5,S,166cm,59kg,True to Size,"Drop shoulder cut fits effortlessly, zero shrinkage.",/images/reviews/fit-2.jpg`,
  `Liam P.,4,S,170,65,Runs Large,"Usually wear M, S gives a clean tailored look.",/images/reviews/fit-4.jpg`,
  `Devon J.,5,XL,188cm,93kg,True to Size,"Broad shoulders — XL has great chest room.",/images/reviews/fit-6.jpg`,
  `Nora T.,5,M,,,True to Size,"Bought as a gift, recipient loves the heavyweight feel.",`,
].join("\n");

function scoreLabel(score: FitScore): FitRating {
  if (score === -1) return "Runs Small";
  if (score === 1) return "Runs Large";
  return "True to Size";
}

export function ImporterClient({
  initialProducts,
  initialProductId,
}: ImporterClientProps) {
  const [importTab, setImportTab] = useState<"loox" | "standard">("loox");
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [targetProductId, setTargetProductId] = useState(
    (initialProductId &&
      initialProducts.some((p) => p.id === initialProductId) &&
      initialProductId) ||
      initialProducts[0]?.id ||
      ""
  );

  // Loox state
  const [looxCsvText, setLooxCsvText] = useState(SAMPLE_LOOX_CSV);
  const [looxFileName, setLooxFileName] = useState<string | null>(null);
  const [looxItems, setLooxItems] = useState<LooxParsedItem[]>([]);
  const [looxGroups, setLooxGroups] = useState<LooxGroupSummary[]>([]);
  const [looxParserMode, setLooxParserMode] = useState<string | null>(null);
  const [looxResult, setLooxResult] = useState<{
    importedReviewsCount: number;
    createdProducts: Product[];
  } | null>(null);

  // Standard CSV / raw text state
  const [rawText, setRawText] = useState(SAMPLE_STANDARD_CSV);
  const [isCsv, setIsCsv] = useState(true);
  const [fileName, setFileName] = useState<string | null>(null);
  const [parserMode, setParserMode] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<ParsedReviewCandidate[]>([]);
  const [publishedCount, setPublishedCount] = useState<number | null>(null);

  const [parsing, setParsing] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isAddProductOpen, setIsAddProductOpen] = useState(false);

  const selectedProduct =
    products.find((p) => p.id === targetProductId) ?? products[0];
  const availableSizes = selectedProduct?.availableSizes ?? DEFAULT_SIZES;

  const handleLooxFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLooxFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setLooxCsvText(reader.result);
        setLooxResult(null);
      }
    };
    reader.readAsText(file);
  };

  const handleParseLoox = async () => {
    setError(null);
    setLooxResult(null);
    setParsing(true);
    try {
      const response = await fetch("/api/import-loox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "preview", csvText: looxCsvText }),
      });

      const payload = (await response.json()) as {
        parserMode?: string;
        items?: LooxParsedItem[];
        groups?: LooxGroupSummary[];
        error?: string;
      };

      if (!response.ok || !payload.items) {
        throw new Error(payload.error || "Failed to parse Loox CSV");
      }

      setLooxParserMode(payload.parserMode ?? "regex-fallback");
      setLooxItems(payload.items);
      setLooxGroups(payload.groups ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Loox CSV parsing failed");
    } finally {
      setParsing(false);
    }
  };

  const updateLooxItem = (id: string, patch: Partial<LooxParsedItem>) => {
    setLooxItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const removeLooxItem = (id: string) => {
    setLooxItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleCommitLoox = async () => {
    if (looxItems.length === 0) return;
    setError(null);
    setPublishing(true);
    try {
      const response = await fetch("/api/import-loox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "commit", items: looxItems }),
      });

      const payload = (await response.json()) as {
        importedReviewsCount?: number;
        createdProducts?: Product[];
        error?: string;
      };

      if (!response.ok) {
        throw new Error(payload.error || "Failed to commit Loox reviews");
      }

      if (payload.createdProducts && payload.createdProducts.length > 0) {
        setProducts((prev) => [...prev, ...payload.createdProducts!]);
      }

      setLooxResult({
        importedReviewsCount: payload.importedReviewsCount ?? looxItems.length,
        createdProducts: payload.createdProducts ?? [],
      });
      setLooxItems([]);
      setLooxGroups([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Loox import failed");
    } finally {
      setPublishing(false);
    }
  };

  const handleStandardFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setIsCsv(file.name.toLowerCase().endsWith(".csv"));
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setRawText(reader.result);
        setPublishedCount(null);
      }
    };
    reader.readAsText(file);
  };

  const handleStandardParse = async () => {
    setError(null);
    setPublishedCount(null);
    setParsing(true);
    try {
      const response = await fetch("/api/parse-reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rawText, isCsv }),
      });

      const payload = (await response.json()) as {
        parserMode?: string;
        parsed?: ParsedReviewCandidate[];
        error?: string;
      };

      if (!response.ok || !payload.parsed) {
        throw new Error(payload.error || "Failed to parse reviews");
      }

      setParserMode(payload.parserMode ?? "regex-fallback");
      setCandidates(payload.parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Parsing failed");
    } finally {
      setParsing(false);
    }
  };

  const updateCandidate = (
    id: string,
    patch: Partial<ParsedReviewCandidate>
  ) => {
    setCandidates((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const next = { ...item, ...patch };
        const warnings: string[] = [];
        if (!next.sizeBought) warnings.push("Size not detected");
        if (next.heightCm === null) warnings.push("Height optional");
        if (next.weightKg === null) warnings.push("Weight optional");
        next.warnings = warnings;
        const bodyCount = [
          next.heightCm !== null,
          next.weightKg !== null,
        ].filter(Boolean).length;
        next.confidence =
          next.sizeBought && bodyCount === 2
            ? "high"
            : next.sizeBought
              ? "medium"
              : "low";
        return next;
      })
    );
  };

  const removeCandidate = (id: string) => {
    setCandidates((prev) => prev.filter((item) => item.id !== id));
  };

  const readyRows = candidates.filter((c) => Boolean(c.sizeBought));

  const handleStandardPublish = async () => {
    if (readyRows.length === 0) return;
    setError(null);
    setPublishing(true);
    try {
      const payloadReviews = readyRows.map((row) => ({
        productId: targetProductId,
        authorName: row.authorName,
        rating: row.rating,
        heightCm: row.heightCm,
        weightKg: row.weightKg,
        sizeBought: row.sizeBought,
        fitFeedback: row.fitFeedback,
        comment: row.comment,
        photoUrl: row.photoUrl,
        visualFitNotes: row.visualFitNotes ?? null,
        source: "imported" as const,
      }));

      const response = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reviews: payloadReviews }),
      });

      const data = (await response.json()) as { count?: number; error?: string };
      if (!response.ok) {
        throw new Error(data.error || "Failed to publish imported reviews");
      }

      setPublishedCount(data.count ?? readyRows.length);
      setCandidates([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to publish");
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-stone-200 pb-6">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-stone-900 px-3 py-1 text-xs font-medium text-white">
            <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
            Cold Start & Migration Engine
          </span>
          <h1 className="mt-2.5 text-2xl font-semibold tracking-tight text-stone-900 sm:text-3xl">
            AI Review & Loox CSV Importer
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-stone-600">
            Migrate existing Loox exports across multiple{" "}
            <code className="rounded bg-stone-100 px-1.5 py-0.5 text-xs">
              product_handle
            </code>
            s (auto-creating missing SKUs) or paste unstructured text & CSVs.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs text-stone-600">
          <Cpu className="h-4 w-4 text-emerald-600" />
          <span>
            Supports <strong className="text-stone-900">GEMINI_API_KEY</strong>{" "}
            + Smart Regex/Unit Extractor
          </span>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-2xl border border-stone-200 bg-white p-1 shadow-xs">
          <button
            type="button"
            onClick={() => {
              setImportTab("loox");
              setError(null);
            }}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition sm:text-sm ${
              importTab === "loox"
                ? "bg-stone-900 text-white shadow-xs"
                : "text-stone-600 hover:text-stone-900"
            }`}
          >
            <Layers className="h-4 w-4" />
            <span>Import from Loox CSV</span>
            <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
              Auto-SKU
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setImportTab("standard");
              setError(null);
            }}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition sm:text-sm ${
              importTab === "standard"
                ? "bg-stone-900 text-white shadow-xs"
                : "text-stone-600 hover:text-stone-900"
            }`}
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>Single-Product CSV / Raw Text</span>
          </button>
        </div>
      </div>

      {importTab === "loox" ? (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Loox Input */}
          <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-stone-900">
                1. Loox Export CSV
              </h2>
              <button
                type="button"
                onClick={() => {
                  setLooxCsvText(SAMPLE_LOOX_CSV);
                  setLooxFileName(null);
                  setLooxResult(null);
                }}
                className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-100"
              >
                Load Sample Loox CSV
              </button>
            </div>

            <p className="mt-2 text-xs text-stone-500">
              Expected columns:{" "}
              <code className="rounded bg-stone-100 px-1">nickname</code>,{" "}
              <code className="rounded bg-stone-100 px-1">rating</code>,{" "}
              <code className="rounded bg-stone-100 px-1">review</code>,{" "}
              <code className="rounded bg-stone-100 px-1">photo_url</code>,{" "}
              <code className="rounded bg-stone-100 px-1">product_handle</code>,{" "}
              <code className="rounded bg-stone-100 px-1">date</code>.
            </p>

            <div className="mt-4">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-medium text-stone-700">
                  Paste Loox CSV or Upload Export
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{looxFileName || "Upload Loox .csv"}</span>
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleLooxFileChange}
                    className="hidden"
                  />
                </label>
              </div>

              <textarea
                rows={10}
                value={looxCsvText}
                onChange={(e) => setLooxCsvText(e.target.value)}
                className="mt-2 w-full rounded-xl border border-stone-200 bg-stone-50/50 p-3 font-mono text-xs leading-relaxed text-stone-800 outline-none focus:border-stone-900 focus:bg-white"
              />
            </div>

            {error && (
              <div className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={handleParseLoox}
              disabled={parsing || !looxCsvText.trim()}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-stone-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-stone-800 disabled:opacity-50"
            >
              {parsing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Extracting Fit Data from Loox CSV...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4 text-emerald-400" />
                  <span>Parse Loox CSV & Group by Handle</span>
                </>
              )}
            </button>
          </div>

          {/* Right: Grouped Loox Preview */}
          <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3.5">
              <div>
                <h2 className="text-sm font-semibold text-stone-900">
                  2. Extracted Sizing & Auto-SKU Grouping
                </h2>
                <p className="text-xs text-stone-500">
                  Missing products are automatically created from{" "}
                  <code>product_handle</code> on import.
                </p>
              </div>
              {looxParserMode && (
                <span className="rounded-full bg-stone-100 px-2.5 py-1 text-[11px] font-semibold text-stone-700 ring-1 ring-stone-200">
                  Extractor:{" "}
                  {looxParserMode === "regex-fallback"
                    ? "Smart Regex + Unit Converter"
                    : `Gemini Multimodal (${looxParserMode})`}
                </span>
              )}
            </div>

            {looxResult && (
              <div className="mt-4 space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                    <div>
                      <p className="text-sm font-semibold text-emerald-950">
                        Imported {looxResult.importedReviewsCount} Loox reviews!
                      </p>
                      <p className="text-xs text-emerald-800">
                        {looxResult.createdProducts.length > 0
                          ? `Auto-created ${looxResult.createdProducts.length} new product(s): ${looxResult.createdProducts
                              .map((p) => p.title)
                              .join(", ")}`
                          : "Attached to existing catalog products."}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link
                      href="/embed"
                      className="inline-flex items-center gap-1 rounded-xl border border-emerald-700 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                    >
                      <Code2 className="h-3.5 w-3.5" />
                      <span>Get Embed Code</span>
                    </Link>
                    <Link
                      href="/"
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                    >
                      <span>View Storefront</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            )}

            {looxGroups.length > 0 && (
              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {looxGroups.map((group) => (
                  <div
                    key={group.productHandle}
                    className="flex items-center justify-between rounded-xl border border-stone-200 bg-stone-50/70 p-3"
                  >
                    <div>
                      <p className="text-xs font-semibold text-stone-900">
                        {group.suggestedTitle}
                      </p>
                      <p className="font-mono text-[11px] text-stone-500">
                        {group.productHandle} · {group.reviewCount} reviews
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        group.exists
                          ? "bg-stone-200 text-stone-700"
                          : "bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      {group.exists ? "Existing SKU" : "+ Auto-Create"}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {looxItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-14 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-stone-100 text-stone-400">
                  <Layers className="h-6 w-6" />
                </div>
                <p className="mt-3 text-sm font-medium text-stone-700">
                  Ready to parse Loox CSV
                </p>
                <p className="mt-1 max-w-sm text-xs text-stone-500">
                  Click <strong>Load Sample Loox CSV</strong> (6 rows across 2
                  products) then <strong>Parse Loox CSV & Group by Handle</strong>.
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-stone-200 text-[11px] uppercase tracking-wider text-stone-500">
                        <th className="pb-2 pr-2">Reviewer & Handle</th>
                        <th className="pb-2 pr-2">★</th>
                        <th className="pb-2 pr-2">Size</th>
                        <th className="pb-2 pr-2">H (cm)</th>
                        <th className="pb-2 pr-2">W (kg)</th>
                        <th className="pb-2 pr-2">Fit</th>
                        <th className="pb-2 text-right">Del</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {looxItems.map((row) => (
                        <tr key={row.id} className="align-top">
                          <td className="py-2.5 pr-2 max-w-[230px]">
                            <div className="flex items-center gap-1.5">
                              <span className="font-semibold text-stone-900">
                                {row.authorName}
                              </span>
                              <span className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-[10px] text-stone-600">
                                {row.productHandle}
                              </span>
                            </div>
                            <p className="mt-1 line-clamp-2 text-[11px] text-stone-500">
                              {row.comment}
                            </p>
                            {row.visualFitNotes && (
                              <p className="mt-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] text-emerald-800">
                                AI Fit Note: {row.visualFitNotes}
                              </p>
                            )}
                          </td>
                          <td className="py-2.5 pr-2 font-mono text-xs">
                            {row.rating}★
                          </td>
                          <td className="py-2.5 pr-2">
                            <input
                              type="text"
                              value={row.sizeBought ?? ""}
                              placeholder="M"
                              onChange={(e) =>
                                updateLooxItem(row.id, {
                                  sizeBought: e.target.value.toUpperCase() || null,
                                })
                              }
                              className="w-12 rounded-lg border border-stone-200 px-1.5 py-1 font-mono text-xs"
                            />
                          </td>
                          <td className="py-2.5 pr-2">
                            <input
                              type="number"
                              value={row.heightCm ?? ""}
                              placeholder="—"
                              onChange={(e) =>
                                updateLooxItem(row.id, {
                                  heightCm: e.target.value
                                    ? Number(e.target.value)
                                    : null,
                                })
                              }
                              className="w-14 rounded-lg border border-stone-200 px-1.5 py-1 font-mono text-xs"
                            />
                          </td>
                          <td className="py-2.5 pr-2">
                            <input
                              type="number"
                              value={row.weightKg ?? ""}
                              placeholder="—"
                              onChange={(e) =>
                                updateLooxItem(row.id, {
                                  weightKg: e.target.value
                                    ? Number(e.target.value)
                                    : null,
                                })
                              }
                              className="w-14 rounded-lg border border-stone-200 px-1.5 py-1 font-mono text-xs"
                            />
                          </td>
                          <td className="py-2.5 pr-2">
                            <select
                              value={row.fitFeedback}
                              onChange={(e) =>
                                updateLooxItem(row.id, {
                                  fitFeedback: e.target.value as FitRating,
                                })
                              }
                              className="rounded-lg border border-stone-200 bg-white px-1.5 py-1 text-xs"
                            >
                              <option value="Runs Small">Runs Small</option>
                              <option value="True to Size">True to Size</option>
                              <option value="Runs Large">Runs Large</option>
                            </select>
                          </td>
                          <td className="py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => removeLooxItem(row.id)}
                              className="rounded-lg p-1 text-stone-400 hover:bg-red-50 hover:text-red-600"
                              aria-label="Remove row"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-4">
                  <p className="text-xs text-stone-600">
                    <strong className="text-stone-900">{looxItems.length}</strong>{" "}
                    Loox reviews across{" "}
                    <strong className="text-stone-900">{looxGroups.length}</strong>{" "}
                    product handles
                  </p>
                  <button
                    type="button"
                    onClick={handleCommitLoox}
                    disabled={publishing}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-50"
                  >
                    {publishing ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Importing...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        <span>
                          Auto-Create Products & Import {looxItems.length} Reviews
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Standard Single-Product CSV / Raw Text Tab */
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-stone-900">
                1. Target Product & Review Source
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setRawText(SAMPLE_STANDARD_CSV);
                    setIsCsv(true);
                    setFileName(null);
                  }}
                  className="text-xs font-medium text-emerald-700 hover:underline"
                >
                  Sample CSV
                </button>
                <span className="text-stone-300">|</span>
                <button
                  type="button"
                  onClick={() => {
                    setRawText(SAMPLE_RAW_REVIEWS);
                    setIsCsv(false);
                    setFileName(null);
                  }}
                  className="text-xs font-medium text-stone-700 hover:underline"
                >
                  Sample Text
                </button>
              </div>
            </div>

            <div className="mt-4">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-medium text-stone-700">
                  Target Product
                </label>
                <button
                  type="button"
                  onClick={() => setIsAddProductOpen(true)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                >
                  <PackagePlus className="h-3.5 w-3.5" />
                  <span>+ New Product</span>
                </button>
              </div>
              <select
                value={targetProductId}
                onChange={(e) => setTargetProductId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-stone-900 outline-none focus:border-stone-900"
              >
                {products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.title} ({product.sku})
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-4">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-medium text-stone-700">
                  Paste CSV / Text or Upload File
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{fileName ? fileName : "Upload .csv / .txt"}</span>
                  <input
                    type="file"
                    accept=".csv,.txt,text/csv,text/plain"
                    onChange={handleStandardFileChange}
                    className="hidden"
                  />
                </label>
              </div>

              <textarea
                rows={9}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                className="mt-2 w-full rounded-xl border border-stone-200 bg-stone-50/50 p-3 font-mono text-xs leading-relaxed text-stone-800 outline-none focus:border-stone-900 focus:bg-white"
              />

              <label className="mt-2 inline-flex items-center gap-2 text-xs text-stone-600">
                <input
                  type="checkbox"
                  checked={isCsv}
                  onChange={(e) => setIsCsv(e.target.checked)}
                  className="rounded border-stone-300"
                />
                <span>Parse as structured CSV</span>
              </label>
            </div>

            {error && (
              <div className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={handleStandardParse}
              disabled={parsing || !rawText.trim()}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-stone-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-stone-800 disabled:opacity-50"
            >
              {parsing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Parsing Reviews...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4 text-emerald-400" />
                  <span>Parse & Preview Reviews</span>
                </>
              )}
            </button>
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3.5">
              <div>
                <h2 className="text-sm font-semibold text-stone-900">
                  2. Review & Publish to{" "}
                  <span className="text-emerald-700">
                    {selectedProduct?.title}
                  </span>
                </h2>
                <p className="text-xs text-stone-500">
                  Size is required; height, weight, and photo URL are optional.
                </p>
              </div>
              {parserMode && (
                <span className="rounded-full bg-stone-100 px-2.5 py-1 text-[11px] font-semibold text-stone-700 ring-1 ring-stone-200">
                  Engine: {parserMode}
                </span>
              )}
            </div>

            {publishedCount !== null && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                  <p className="text-sm font-semibold text-emerald-950">
                    Saved {publishedCount} reviews to {selectedProduct?.title}!
                  </p>
                </div>
                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                >
                  <span>View on Storefront</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            )}

            {candidates.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <FileSpreadsheet className="h-10 w-10 text-stone-300" />
                <p className="mt-3 text-sm font-medium text-stone-700">
                  No parsed rows yet
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-stone-200 text-[11px] uppercase tracking-wider text-stone-500">
                        <th className="pb-2 pr-3">Author & Comment</th>
                        <th className="pb-2 pr-2">★</th>
                        <th className="pb-2 pr-2">Height</th>
                        <th className="pb-2 pr-2">Weight</th>
                        <th className="pb-2 pr-2">Size</th>
                        <th className="pb-2 pr-2">Fit</th>
                        <th className="pb-2 text-right">Del</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {candidates.map((row) => (
                        <tr key={row.id} className="align-top">
                          <td className="py-3 pr-3 max-w-[230px]">
                            <input
                              type="text"
                              value={row.authorName}
                              onChange={(e) =>
                                updateCandidate(row.id, {
                                  authorName: e.target.value,
                                })
                              }
                              className="w-full font-semibold text-stone-900 outline-none focus:underline"
                            />
                            <p className="mt-1 line-clamp-2 text-[11px] text-stone-500">
                              {row.comment}
                            </p>
                            {row.visualFitNotes && (
                              <p className="mt-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] text-emerald-800">
                                AI Fit Note: {row.visualFitNotes}
                              </p>
                            )}
                            {!row.sizeBought && (
                              <span className="mt-1 inline-flex items-center gap-1 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                                <AlertTriangle className="h-3 w-3" />
                                Select size
                              </span>
                            )}
                          </td>
                          <td className="py-3 pr-2 font-mono">{row.rating}★</td>
                          <td className="py-3 pr-2">
                            <input
                              type="number"
                              value={row.heightCm ?? ""}
                              placeholder="opt"
                              onChange={(e) =>
                                updateCandidate(row.id, {
                                  heightCm: e.target.value
                                    ? Number(e.target.value)
                                    : null,
                                })
                              }
                              className="w-15 rounded-lg border border-stone-200 px-2 py-1 font-mono text-xs"
                            />
                          </td>
                          <td className="py-3 pr-2">
                            <input
                              type="number"
                              value={row.weightKg ?? ""}
                              placeholder="opt"
                              onChange={(e) =>
                                updateCandidate(row.id, {
                                  weightKg: e.target.value
                                    ? Number(e.target.value)
                                    : null,
                                })
                              }
                              className="w-15 rounded-lg border border-stone-200 px-2 py-1 font-mono text-xs"
                            />
                          </td>
                          <td className="py-3 pr-2">
                            <select
                              value={row.sizeBought ?? ""}
                              onChange={(e) =>
                                updateCandidate(row.id, {
                                  sizeBought: e.target.value || null,
                                })
                              }
                              className="rounded-lg border border-stone-200 bg-white px-2 py-1 font-mono text-xs"
                            >
                              <option value="">—</option>
                              {availableSizes.map((s) => (
                                <option key={s} value={s}>
                                  {s}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-3 pr-2">
                            <select
                              value={String(row.fitScore)}
                              onChange={(e) => {
                                const nextScore = Number(e.target.value) as FitScore;
                                updateCandidate(row.id, {
                                  fitScore: nextScore,
                                  fitFeedback: scoreLabel(nextScore),
                                });
                              }}
                              className="rounded-lg border border-stone-200 bg-white px-2 py-1 text-xs"
                            >
                              <option value="-1">Runs Small</option>
                              <option value="0">True to Size</option>
                              <option value="1">Runs Large</option>
                            </select>
                          </td>
                          <td className="py-3 text-right">
                            <button
                              type="button"
                              onClick={() => removeCandidate(row.id)}
                              className="rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600"
                              aria-label="Remove row"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-4">
                  <p className="text-xs text-stone-600">
                    <strong className="text-stone-900">{readyRows.length}</strong>{" "}
                    of {candidates.length} rows ready to publish
                  </p>
                  <button
                    type="button"
                    onClick={handleStandardPublish}
                    disabled={publishing || readyRows.length === 0}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Publish {readyRows.length} Reviews</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <AddProductModal
        isOpen={isAddProductOpen}
        onClose={() => setIsAddProductOpen(false)}
        onProductCreated={(newProd) => {
          setProducts((prev) => [...prev, newProd]);
          setTargetProductId(newProd.id);
        }}
      />
    </div>
  );
}
