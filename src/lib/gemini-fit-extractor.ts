import { readFile } from "node:fs/promises";
import path from "node:path";
import { GoogleGenAI, Type, type Part } from "@google/genai";
import type { FitRating } from "./types";

export const DEFAULT_GEMINI_MODEL = "gemini-4-hydrogen";
export const FALLBACK_GEMINI_MODELS = [
  "gemini-3.8-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
] as const;

export interface GeminiFitExtraction {
  heightCm: number | null;
  weightKg: number | null;
  sizePurchased: string | null;
  fitFeedback: FitRating;
  visualFitNotes: string | null;
  modelUsed: string;
  modelVersion: string;
}

const VALID_FIT_FEEDBACK = new Set<FitRating>([
  "Runs Small",
  "True to Size",
  "Runs Large",
]);

function getModelCandidates(): string[] {
  const primary = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  return Array.from(new Set([primary, ...FALLBACK_GEMINI_MODELS]));
}

function shouldFallbackModel(error: unknown): boolean {
  const msg =
    error instanceof Error
      ? error.message.toLowerCase()
      : String(error).toLowerCase();
  const status =
    typeof error === "object" && error !== null && "status" in error
      ? Number((error as { status?: unknown }).status)
      : NaN;

  if (status === 429 || status === 404 || status === 503) {
    return true;
  }

  return [
    "429",
    "rate",
    "quota",
    "resource_exhausted",
    "not found",
    "unavailable",
    "overloaded",
    "unsupported",
    "deadline",
    "504",
    "503",
    "timeout",
    "aborted",
    "abort",
    "model",
  ].some((token) => msg.includes(token));
}

function inferMimeFromPath(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  if (ext === ".gif") return "image/gif";
  return "image/jpeg";
}

async function loadReviewImagePart(photoUrl?: string | null): Promise<Part | null> {
  if (!photoUrl || !photoUrl.trim()) return null;
  const trimmed = photoUrl.trim();

  // 1) Base64 data URL
  const dataMatch = trimmed.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (dataMatch) {
    return {
      inlineData: {
        mimeType: dataMatch[1],
        data: dataMatch[2],
      },
    };
  }

  // 2) Local public/images/... asset
  if (trimmed.startsWith("/images/")) {
    try {
      const publicRoot = path.resolve(process.cwd(), "public");
      const resolved = path.resolve(publicRoot, trimmed.slice(1));
      if (!resolved.startsWith(publicRoot + path.sep)) return null;
      const bytes = await readFile(resolved);
      if (bytes.byteLength > 4_000_000) return null;
      return {
        inlineData: {
          mimeType: inferMimeFromPath(resolved),
          data: bytes.toString("base64"),
        },
      };
    } catch {
      return null;
    }
  }

  // 3) External HTTP(S) customer photo URL
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    try {
      const res = await fetch(trimmed, {
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) return null;
      const contentType = res.headers.get("content-type") || "image/jpeg";
      if (!contentType.startsWith("image/")) return null;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.byteLength === 0 || buf.byteLength > 4_000_000) return null;
      return {
        inlineData: {
          mimeType: contentType.split(";")[0],
          data: buf.toString("base64"),
        },
      };
    } catch {
      return null;
    }
  }

  return null;
}

function sanitizeSize(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().toUpperCase();
  if (!cleaned || cleaned === "NULL" || cleaned === "NONE" || cleaned === "UNKNOWN") {
    return null;
  }
  const map: Record<string, string> = {
    "EXTRA SMALL": "XS",
    "X-SMALL": "XS",
    SMALL: "S",
    MEDIUM: "M",
    MED: "M",
    LARGE: "L",
    "EXTRA LARGE": "XL",
    "X-LARGE": "XL",
  };
  return map[cleaned] ?? (cleaned.length <= 8 ? cleaned : null);
}

export async function extractFitWithGemini(input: {
  reviewText: string;
  photoUrl?: string | null;
}): Promise<GeminiFitExtraction | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { timeout: 15000 },
  });
  const imagePart = await loadReviewImagePart(input.photoUrl);

  const instruction = [
    "You are an apparel sizing and fit analyst for an e-commerce store.",
    "Extract structured sizing details from the customer review text and (if provided) customer fit photo.",
    "- Convert feet/inches or meters to integer heightCm (null if not stated).",
    "- Convert lbs/pounds to integer weightKg (null if not stated).",
    '- Normalize sizePurchased (e.g. "XS", "S", "M", "L", "XL", or numeric waist/shoe size; null if unknown).',
    '- Choose fitFeedback strictly from: "Runs Small", "True to Size", "Runs Large".',
    "- Provide concise visualFitNotes (1 sentence observing garment drape, sleeve/hem length, or fit from the photo and text; null if no meaningful visual/fit note).",
    "",
    `Customer review text: "${input.reviewText}"`,
  ].join("\n");

  const contents: Part[] = imagePart
    ? [{ text: instruction }, imagePart]
    : [{ text: instruction }];

  const models = getModelCandidates();

  for (let i = 0; i < models.length; i += 1) {
    const model = models[i];
    try {
      const response = await ai.models.generateContent({
        model,
        contents,
        config: {
          abortSignal: AbortSignal.timeout(15000),
          responseMimeType: "application/json",
          temperature: 0.1,
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              heightCm: { type: Type.INTEGER, nullable: true },
              weightKg: { type: Type.INTEGER, nullable: true },
              sizePurchased: { type: Type.STRING, nullable: true },
              fitFeedback: {
                type: Type.STRING,
                enum: ["Runs Small", "True to Size", "Runs Large"],
              },
              visualFitNotes: { type: Type.STRING, nullable: true },
            },
            required: ["fitFeedback"],
          },
        },
      });

      const rawText = response.text;
      if (!rawText) continue;

      const parsed = JSON.parse(rawText) as {
        heightCm?: number | null;
        weightKg?: number | null;
        sizePurchased?: string | null;
        fitFeedback?: string;
        visualFitNotes?: string | null;
      };

      const heightCm =
        typeof parsed.heightCm === "number" &&
        Number.isFinite(parsed.heightCm) &&
        parsed.heightCm >= 120 &&
        parsed.heightCm <= 230
          ? Math.round(parsed.heightCm)
          : null;

      const weightKg =
        typeof parsed.weightKg === "number" &&
        Number.isFinite(parsed.weightKg) &&
        parsed.weightKg >= 35 &&
        parsed.weightKg <= 220
          ? Math.round(parsed.weightKg)
          : null;

      const fitFeedback: FitRating =
        parsed.fitFeedback &&
        VALID_FIT_FEEDBACK.has(parsed.fitFeedback as FitRating)
          ? (parsed.fitFeedback as FitRating)
          : "True to Size";

      const modelVersion = response.modelVersion?.trim() || model;
      console.info(`[FitProof Gemini] Extracted fit data using model=${model} modelVersion=${modelVersion}`);

      return {
        heightCm,
        weightKg,
        sizePurchased: sanitizeSize(parsed.sizePurchased),
        fitFeedback,
        visualFitNotes: parsed.visualFitNotes?.trim() || null,
        modelUsed: model,
        modelVersion,
      };
    } catch (error) {
      const hasMore = i < models.length - 1;
      if (hasMore && shouldFallbackModel(error)) {
        continue;
      }
      if (!hasMore) {
        return null;
      }
    }
  }

  return null;
}
