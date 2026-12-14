import { extractFitWithGemini } from "./gemini-fit-extractor";
import type { FitRating, FitScore, ParsedReviewCandidate, SizeCode } from "./types";

const SIZE_WORD_MAP: Record<string, string> = {
  "extra small": "XS",
  "x-small": "XS",
  xsmall: "XS",
  xs: "XS",
  small: "S",
  sm: "S",
  s: "S",
  medium: "M",
  med: "M",
  m: "M",
  large: "L",
  lg: "L",
  l: "L",
  "extra large": "XL",
  "x-large": "XL",
  xlarge: "XL",
  xl: "XL",
  xxl: "XXL",
  "2xl": "XXL",
};

export function scoreToFitRating(score: FitScore): FitRating {
  if (score === -1) return "Runs Small";
  if (score === 1) return "Runs Large";
  return "True to Size";
}

export function fitRatingToScore(rating: FitRating): FitScore {
  if (rating === "Runs Small") return -1;
  if (rating === "Runs Large") return 1;
  return 0;
}

function normalizeSize(raw?: string | null): SizeCode | null {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase();
  if (SIZE_WORD_MAP[cleaned]) return SIZE_WORD_MAP[cleaned];
  if (/^\d{2,3}$/.test(cleaned)) return cleaned.toUpperCase();
  return null;
}

function extractHeightCm(text: string): number | null {
  const cmMatch = text.match(/\b(1[3-9]\d|2[0-2]\d)\s?cm\b/i);
  if (cmMatch) {
    return Number.parseInt(cmMatch[1], 10);
  }

  const mMatch = text.match(/\b(1\.[4-9]\d?|2\.[0-2]\d?)\s?m\b/i);
  if (mMatch) {
    return Math.round(Number.parseFloat(mMatch[1]) * 100);
  }

  const ftInMatch = text.match(/\b([4-7])\s*(?:'|ft|feet)\s*(1[0-1]|[0-9])?\s*(?:"|in|inches)?\b/i);
  if (ftInMatch) {
    const feet = Number.parseInt(ftInMatch[1], 10);
    const inches = ftInMatch[2] ? Number.parseInt(ftInMatch[2], 10) : 0;
    return Math.round((feet * 12 + inches) * 2.54);
  }

  return null;
}

function extractWeightKg(text: string): number | null {
  const kgMatch = text.match(/\b([4-9]\d|1\d\d)\s?kgs?\b/i);
  if (kgMatch) {
    return Number.parseInt(kgMatch[1], 10);
  }

  const lbsMatch = text.match(/\b([8-9]\d|[1-3]\d\d)\s*(?:lbs?|pounds?)\b/i);
  if (lbsMatch) {
    return Math.round(Number.parseInt(lbsMatch[1], 10) * 0.453592);
  }

  return null;
}

function extractSize(text: string): SizeCode | null {
  const contextualPatterns = [
    /\b(?:size|ordered|bought|got|took|went\s+with|wearing|wore|picked)\s+(?:a|an|size)?\s*(extra\s+small|x-small|xsmall|extra\s+large|x-large|xlarge|small|medium|large|xs|xl|xxl|2xl|sm|md|lg|s|m|l|\d{2})\b/i,
    /\b(extra\s+small|x-small|extra\s+large|x-large|xs|xl|xxl|2xl)\b/i,
    /\b(?:in|a)\s+(small|medium|large|xs|s|m|l|xl)\b/i,
  ];

  for (const pattern of contextualPatterns) {
    const match = text.match(pattern);
    if (match?.[1]) {
      const normalized = normalizeSize(match[1]);
      if (normalized) return normalized;
    }
  }

  return null;
}

function extractFitScore(text: string): { score: FitScore; rating: FitRating; matchedSignal: boolean } {
  const lower = text.toLowerCase();

  const runsLargePatterns = [
    /\b(slightly\s+loose|a\s+bit\s+loose|little\s+loose|runs?\s+large|runs?\s+big|oversized|baggy|roomy|too\s+big|too\s+loose|size\s+down|sized\s+down|loose\s+fit)\b/,
    /\b(loose)\b/,
  ];
  const runsSmallPatterns = [
    /\b(runs?\s+small|runs?\s+tight|slightly\s+tight|a\s+bit\s+tight|little\s+snug|too\s+tight|too\s+small|size\s+up|sized\s+up|snug\s+fit|tight\s+around|short\s+in\s+the)\b/,
    /\b(tight|snug|cramped)\b/,
  ];
  const trueToSizePatterns = [
    /\b(true\s+to\s+size|tts|spot\s+on|perfect\s+fit|fits?\s+perfectly|just\s+right|fits?\s+great|great\s+fit|expected\s+fit)\b/,
  ];

  for (const p of trueToSizePatterns) {
    if (p.test(lower)) {
      return { score: 0, rating: "True to Size", matchedSignal: true };
    }
  }
  for (const p of runsLargePatterns) {
    if (p.test(lower)) {
      return { score: 1, rating: "Runs Large", matchedSignal: true };
    }
  }
  for (const p of runsSmallPatterns) {
    if (p.test(lower)) {
      return { score: -1, rating: "Runs Small", matchedSignal: true };
    }
  }

  return { score: 0, rating: "True to Size", matchedSignal: false };
}

function extractRating(text: string): number {
  const starMatch = text.match(/\b([1-5])(?:\.0)?\s*(?:\/\s*5|stars?|★)\b/i);
  if (starMatch) {
    return Number.parseInt(starMatch[1], 10);
  }
  return 5;
}

function extractNameAndComment(line: string, index: number): { authorName: string; comment: string } {
  const prefixMatch = line.match(/^([A-Z][a-z]+(?:\s+[A-Z]\.?)?)\s*[:\-|]\s*(.+)$/);
  if (prefixMatch) {
    return {
      authorName: prefixMatch[1].trim(),
      comment: prefixMatch[2].trim(),
    };
  }
  return {
    authorName: `Shopper #${index + 1}`,
    comment: line.trim(),
  };
}

function buildWarnings(
  heightCm: number | null,
  weightKg: number | null,
  sizeBought: string | null,
  matchedFitSignal: boolean
): { confidence: ParsedReviewCandidate["confidence"]; warnings: string[] } {
  const warnings: string[] = [];
  if (sizeBought === null) warnings.push("Size not detected");
  if (heightCm === null) warnings.push("Height optional (not detected)");
  if (weightKg === null) warnings.push("Weight optional (not detected)");
  if (!matchedFitSignal) warnings.push("Defaulted fit to True to Size");

  const coreReady = sizeBought !== null;
  const bodyCount = [heightCm !== null, weightKg !== null].filter(Boolean).length;
  const confidence: ParsedReviewCandidate["confidence"] =
    coreReady && bodyCount === 2 ? "high" : coreReady ? "medium" : "low";

  return { confidence, warnings };
}

export function regexParseReviewLine(line: string, index: number): ParsedReviewCandidate {
  const { authorName, comment } = extractNameAndComment(line, index);
  const heightCm = extractHeightCm(line);
  const weightKg = extractWeightKg(line);
  const sizeBought = extractSize(line);
  const fit = extractFitScore(line);
  const rating = extractRating(line);
  const { confidence, warnings } = buildWarnings(
    heightCm,
    weightKg,
    sizeBought,
    fit.matchedSignal
  );

  return {
    id: `parsed-${Date.now()}-${index}`,
    originalText: line.trim(),
    authorName,
    rating,
    heightCm,
    weightKg,
    sizeBought,
    fitScore: fit.score,
    fitFeedback: fit.rating,
    comment,
    photoUrl: null,
    confidence,
    warnings,
  };
}

function parseCsvTable(csvText: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = "";
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i += 1) {
    const ch = csvText[i];
    if (ch === '"') {
      if (inQuotes && csvText[i + 1] === '"') {
        currentCell += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      currentRow.push(currentCell.trim());
      currentCell = "";
    } else if ((ch === "\n" || ch === "\r") && !inQuotes) {
      if (ch === "\r" && csvText[i + 1] === "\n") {
        i += 1;
      }
      currentRow.push(currentCell.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = "";
    } else {
      currentCell += ch;
    }
  }

  currentRow.push(currentCell.trim());
  if (currentRow.some((cell) => cell.length > 0)) {
    rows.push(currentRow);
  }

  return rows;
}

function splitCsvRow(row: string): string[] {
  return parseCsvTable(row)[0] ?? [];
}

function findColumnIndex(headers: string[], candidates: string[]): number {
  for (const cand of candidates) {
    const idx = headers.findIndex((h) => h === cand || h.includes(cand));
    if (idx !== -1) return idx;
  }
  return -1;
}

function parseNumericHeight(raw: string): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/^\d{2,3}(\.\d+)?$/.test(trimmed)) {
    const num = Math.round(Number.parseFloat(trimmed));
    return num >= 120 && num <= 230 ? num : null;
  }
  return extractHeightCm(trimmed);
}

function parseNumericWeight(raw: string): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/^\d{2,3}(\.\d+)?$/.test(trimmed)) {
    const num = Math.round(Number.parseFloat(trimmed));
    return num >= 35 && num <= 220 ? num : null;
  }
  return extractWeightKg(trimmed);
}

export function parseStructuredCsv(rawInput: string): ParsedReviewCandidate[] | null {
  const rawLines = rawInput
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (rawLines.length < 2) return null;

  const headers = splitCsvRow(rawLines[0]).map((h) =>
    h.toLowerCase().replace(/[^a-z0-9_]/g, "")
  );

  const authorCol = findColumnIndex(headers, ["author", "authorname", "name", "customer", "reviewer"]);
  const ratingCol = findColumnIndex(headers, ["rating", "stars", "score"]);
  const commentCol = findColumnIndex(headers, ["comment", "review", "body", "text", "feedback"]);
  const sizeCol = findColumnIndex(headers, ["sizebought", "size", "variant"]);
  const heightCol = findColumnIndex(headers, ["heightcm", "height_cm", "height"]);
  const weightCol = findColumnIndex(headers, ["weightkg", "weight_kg", "weight"]);
  const fitCol = findColumnIndex(headers, ["fitfeedback", "fit_feedback", "fit", "fitrating"]);
  const photoCol = findColumnIndex(headers, ["photourl", "photo_url", "photo", "image", "imageurl"]);

  const hasRecognizedHeader =
    [authorCol, ratingCol, commentCol, sizeCol, heightCol, weightCol, fitCol, photoCol].filter(
      (idx) => idx !== -1
    ).length >= 2;

  if (!hasRecognizedHeader) return null;

  const dataRows = rawLines.slice(1);
  return dataRows.map((rowText, idx) => {
    const cells = splitCsvRow(rowText);
    const joined = cells.filter(Boolean).join(" ");

    const rawComment = (commentCol !== -1 ? cells[commentCol] : "") || joined;
    const rawAuthor = (authorCol !== -1 ? cells[authorCol] : "") || `Shopper #${idx + 1}`;
    const rawRating = ratingCol !== -1 ? Number.parseFloat(cells[ratingCol] ?? "") : NaN;
    const rating =
      Number.isFinite(rawRating) && rawRating >= 1 && rawRating <= 5
        ? Math.round(rawRating)
        : extractRating(joined);

    const rawSize = sizeCol !== -1 ? cells[sizeCol] : "";
    const sizeBought = normalizeSize(rawSize) ?? extractSize(rawComment) ?? extractSize(joined);

    const heightCm =
      heightCol !== -1 && cells[heightCol]
        ? parseNumericHeight(cells[heightCol])
        : extractHeightCm(rawComment);

    const weightKg =
      weightCol !== -1 && cells[weightCol]
        ? parseNumericWeight(cells[weightCol])
        : extractWeightKg(rawComment);

    const fitSource = (fitCol !== -1 ? cells[fitCol] : "") || rawComment;
    const fit = extractFitScore(fitSource);

    const rawPhoto = photoCol !== -1 ? cells[photoCol]?.trim() : "";
    const photoUrl =
      rawPhoto &&
      (rawPhoto.startsWith("http://") ||
        rawPhoto.startsWith("https://") ||
        rawPhoto.startsWith("/"))
        ? rawPhoto
        : null;

    const { confidence, warnings } = buildWarnings(
      heightCm,
      weightKg,
      sizeBought,
      fit.matchedSignal
    );

    return {
      id: `parsed-${Date.now()}-${idx}`,
      originalText: rowText,
      authorName: rawAuthor,
      rating,
      heightCm,
      weightKg,
      sizeBought,
      fitScore: fit.score,
      fitFeedback: fit.rating,
      comment: rawComment,
      photoUrl,
      confidence,
      warnings,
    };
  });
}

export function splitInputIntoReviewLines(rawInput: string): string[] {
  return rawInput
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;

  async function runWorker() {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      results[idx] = await worker(items[idx], idx);
    }
  }

  const workers = Array.from(
    { length: Math.min(limit, Math.max(1, items.length)) },
    () => runWorker()
  );
  await Promise.all(workers);
  return results;
}

async function enrichCandidate(
  candidate: ParsedReviewCandidate,
  rawTextForAi: string
): Promise<{ candidate: ParsedReviewCandidate; modelUsed: string | null }> {
  const hasPhoto = Boolean(candidate.photoUrl);
  const missingStructuredFields =
    candidate.sizeBought === null ||
    candidate.heightCm === null ||
    candidate.weightKg === null ||
    candidate.warnings.some((w) => w.includes("Defaulted fit"));

  // Deterministic regex/field parsing suffices for structured reviews without images
  if (!hasPhoto && !missingStructuredFields) {
    return { candidate, modelUsed: null };
  }

  const geminiResult = await extractFitWithGemini({
    reviewText: rawTextForAi,
    photoUrl: candidate.photoUrl,
  });

  if (!geminiResult) {
    return { candidate, modelUsed: null };
  }

  const heightCm = candidate.heightCm ?? geminiResult.heightCm;
  const weightKg = candidate.weightKg ?? geminiResult.weightKg;
  const sizeBought =
    candidate.sizeBought ??
    normalizeSize(geminiResult.sizePurchased) ??
    geminiResult.sizePurchased;
  const fitFeedback =
    candidate.warnings.some((w) => w.includes("Defaulted fit")) || hasPhoto
      ? geminiResult.fitFeedback
      : candidate.fitFeedback;
  const fitScore = fitRatingToScore(fitFeedback);

  const { confidence, warnings } = buildWarnings(
    heightCm,
    weightKg,
    sizeBought,
    true
  );

  return {
    modelUsed: geminiResult.modelVersion || geminiResult.modelUsed,
    candidate: {
      ...candidate,
      heightCm,
      weightKg,
      sizeBought,
      fitScore,
      fitFeedback,
      visualFitNotes: geminiResult.visualFitNotes,
      modelVersion: geminiResult.modelVersion,
      confidence,
      warnings,
    },
  };
}

export async function parseReviewsBatch(
  rawInput: string,
  isCsv = false
): Promise<{ parserMode: string; parsed: ParsedReviewCandidate[] }> {
  let baseCandidates: ParsedReviewCandidate[];
  let baseMode = "regex-fallback";

  if (isCsv) {
    const csvParsed = parseStructuredCsv(rawInput);
    if (csvParsed && csvParsed.length > 0) {
      baseCandidates = csvParsed.slice(0, 100);
      baseMode = "csv-columns";
    } else {
      const lines = splitInputIntoReviewLines(rawInput).slice(0, 50);
      baseCandidates = lines.map((line, idx) => regexParseReviewLine(line, idx));
    }
  } else {
    const lines = splitInputIntoReviewLines(rawInput).slice(0, 50);
    baseCandidates = lines.map((line, idx) => regexParseReviewLine(line, idx));
  }

  const enriched = await mapWithConcurrency(
    baseCandidates,
    4,
    async (candidate) => enrichCandidate(candidate, candidate.originalText)
  );

  const modelsUsed = Array.from(
    new Set(
      enriched
        .map((e) => e.modelUsed)
        .filter((m): m is string => Boolean(m))
    )
  );

  return {
    parserMode: modelsUsed.length > 0 ? modelsUsed.join(" + ") : baseMode,
    parsed: enriched.map((e) => e.candidate),
  };
}

export interface LooxParsedItem extends ParsedReviewCandidate {
  productHandle: string;
  reviewDate: string | null;
}

export function normalizeProductHandle(raw?: string | null): string {
  const cleaned = (raw ?? "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || "imported-apparel-item";
}

export async function parseLooxCsv(csvText: string): Promise<{
  parserMode: string;
  items: LooxParsedItem[];
}> {
  const rows = parseCsvTable(csvText);
  if (rows.length < 2) {
    return { parserMode: "regex-fallback", items: [] };
  }

  const headers = rows[0].map((h) => h.toLowerCase().replace(/[^a-z0-9_]/g, ""));
  const nicknameCol = findColumnIndex(headers, ["nickname", "author", "name", "reviewer"]);
  const ratingCol = findColumnIndex(headers, ["rating", "stars", "score"]);
  const reviewCol = findColumnIndex(headers, ["review", "body", "comment", "text"]);
  const photoCol = findColumnIndex(headers, ["photo_url", "photourl", "img", "image", "image_url"]);
  const handleCol = findColumnIndex(headers, ["product_handle", "handle", "product_id", "sku"]);
  const dateCol = findColumnIndex(headers, ["date", "created_at", "timestamp"]);

  const dataRows = rows.slice(1, 101);

  const preParsed = dataRows.map((cells, idx) => {
    const body = reviewCol !== -1 ? cells[reviewCol] : "";
    const textForExtract = body || cells.filter(Boolean).join(" ");
    const deterministic = regexParseReviewLine(textForExtract, idx);

    const nickname =
      (nicknameCol !== -1 ? cells[nicknameCol] : "")?.trim() ||
      deterministic.authorName;
    const rawRating =
      ratingCol !== -1 ? Number.parseFloat(cells[ratingCol] ?? "") : NaN;
    const rating =
      Number.isFinite(rawRating) && rawRating >= 1 && rawRating <= 5
        ? Math.round(rawRating)
        : deterministic.rating;

    const rawPhoto = (photoCol !== -1 ? cells[photoCol] : "")?.trim() ?? "";
    const photoUrl =
      rawPhoto.startsWith("http://") ||
      rawPhoto.startsWith("https://") ||
      rawPhoto.startsWith("/")
        ? rawPhoto
        : null;

    const rawHandle = handleCol !== -1 ? cells[handleCol] : "";
    const productHandle = normalizeProductHandle(rawHandle);
    const rawDate = (dateCol !== -1 ? cells[dateCol] : "")?.trim() || null;

    const base: LooxParsedItem = {
      ...deterministic,
      id: `loox-${Date.now()}-${idx}`,
      authorName: nickname,
      rating,
      comment: body?.trim() || deterministic.comment,
      photoUrl,
      productHandle,
      reviewDate: rawDate,
    };

    return { base, textForExtract };
  });

  const enriched = await mapWithConcurrency(
    preParsed,
    4,
    async ({ base, textForExtract }) => {
      const res = await enrichCandidate(base, textForExtract);
      return {
        modelUsed: res.modelUsed,
        item: {
          ...base,
          ...res.candidate,
          productHandle: base.productHandle,
          reviewDate: base.reviewDate,
        } satisfies LooxParsedItem,
      };
    }
  );

  const modelsUsed = Array.from(
    new Set(
      enriched
        .map((e) => e.modelUsed)
        .filter((m): m is string => Boolean(m))
    )
  );

  return {
    parserMode: modelsUsed.length > 0 ? modelsUsed.join(" + ") : "regex-fallback",
    items: enriched.map((e) => e.item),
  };
}
