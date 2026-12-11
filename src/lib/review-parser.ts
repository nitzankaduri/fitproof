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

interface GeminiParsedItem {
  author_name?: string;
  rating?: number | null;
  height_cm?: number | null;
  weight_kg?: number | null;
  size?: string | null;
  fit_score?: number;
  comment?: string;
}

export async function parseReviewsBatch(
  rawInput: string,
  isCsv = false
): Promise<{ parserMode: "csv-columns" | "gemini" | "regex-fallback"; parsed: ParsedReviewCandidate[] }> {
  if (isCsv) {
    const csvParsed = parseStructuredCsv(rawInput);
    if (csvParsed && csvParsed.length > 0) {
      return {
        parserMode: "csv-columns",
        parsed: csvParsed.slice(0, 100),
      };
    }
  }

  const lines = splitInputIntoReviewLines(rawInput).slice(0, 50);
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (apiKey && lines.length > 0) {
    try {
      const prompt = [
        "Extract structured sizing data from each e-commerce apparel review below.",
        "Return a JSON array with exactly one object per input review in the same order.",
        "Each object must have keys:",
        '- "author_name": string (use name if present, else "Shopper #N")',
        '- "rating": integer 1-5 (default 5 if not stated)',
        '- "height_cm": integer or null (convert feet/inches or meters to cm; null if absent)',
        '- "weight_kg": integer or null (convert lbs to kg; null if absent)',
        '- "size": size string like "XS", "S", "M", "L", "XL", or null',
        '- "fit_score": -1 (Runs Small), 0 (True to Size), or 1 (Runs Large)',
        '- "comment": concise cleaned review text',
        "",
        "Input reviews:",
        ...lines.map((l, idx) => `${idx + 1}. ${l}`),
      ].join("\n");

      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
          apiKey
        )}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: "application/json",
              temperature: 0.1,
            },
          }),
          signal: AbortSignal.timeout(12000),
        }
      );

      if (response.ok) {
        const data = await response.json();
        const rawJson = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (typeof rawJson === "string") {
          const parsedArray = JSON.parse(rawJson) as GeminiParsedItem[];
          if (Array.isArray(parsedArray) && parsedArray.length === lines.length) {
            const mapped = lines.map((originalText, idx): ParsedReviewCandidate => {
              const item = parsedArray[idx] ?? {};
              const fallback = regexParseReviewLine(originalText, idx);
              const heightCm =
                typeof item.height_cm === "number" && Number.isFinite(item.height_cm)
                  ? Math.round(item.height_cm)
                  : fallback.heightCm;
              const weightKg =
                typeof item.weight_kg === "number" && Number.isFinite(item.weight_kg)
                  ? Math.round(item.weight_kg)
                  : fallback.weightKg;
              const sizeBought = normalizeSize(item.size) ?? fallback.sizeBought;
              const fitScore: FitScore =
                item.fit_score === -1 || item.fit_score === 0 || item.fit_score === 1
                  ? item.fit_score
                  : fallback.fitScore;
              const rating =
                typeof item.rating === "number" && item.rating >= 1 && item.rating <= 5
                  ? Math.round(item.rating)
                  : fallback.rating;

              const { confidence, warnings } = buildWarnings(
                heightCm,
                weightKg,
                sizeBought,
                true
              );

              return {
                id: `parsed-${Date.now()}-${idx}`,
                originalText,
                authorName: item.author_name?.trim() || fallback.authorName,
                rating,
                heightCm,
                weightKg,
                sizeBought,
                fitScore,
                fitFeedback: scoreToFitRating(fitScore),
                comment: item.comment?.trim() || fallback.comment,
                photoUrl: null,
                confidence,
                warnings,
              };
            });

            return { parserMode: "gemini", parsed: mapped };
          }
        }
      }
    } catch {
      // Fallback cleanly to deterministic parser
    }
  }

  return {
    parserMode: "regex-fallback",
    parsed: lines.map((line, idx) => regexParseReviewLine(line, idx)),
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
  parserMode: "gemini" | "regex-fallback";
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
  const reviewTexts = dataRows.map((cells) => {
    const body = reviewCol !== -1 ? cells[reviewCol] : "";
    return body || cells.filter(Boolean).join(" ");
  });

  // Extract sizeBought, heightCm, weightKg, and fitFeedback via Gemini (if key set) or regex fallback
  const extracted = await parseReviewsBatch(reviewTexts.join("\n"), false);
  const effectiveMode: "gemini" | "regex-fallback" =
    extracted.parserMode === "gemini" ? "gemini" : "regex-fallback";

  const items: LooxParsedItem[] = dataRows.map((cells, idx) => {
    const parsedText = extracted.parsed[idx] ?? regexParseReviewLine(reviewTexts[idx] ?? "", idx);
    const nickname = (nicknameCol !== -1 ? cells[nicknameCol] : "")?.trim() || parsedText.authorName;
    const rawRating = ratingCol !== -1 ? Number.parseFloat(cells[ratingCol] ?? "") : NaN;
    const rating =
      Number.isFinite(rawRating) && rawRating >= 1 && rawRating <= 5
        ? Math.round(rawRating)
        : parsedText.rating;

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

    return {
      ...parsedText,
      id: `loox-${Date.now()}-${idx}`,
      authorName: nickname,
      rating,
      comment: (reviewCol !== -1 ? cells[reviewCol] : "")?.trim() || parsedText.comment,
      photoUrl,
      productHandle,
      reviewDate: rawDate,
    };
  });

  return { parserMode: effectiveMode, items };
}
