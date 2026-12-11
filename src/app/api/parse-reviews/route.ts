import { NextResponse } from "next/server";
import { parseReviewsBatch } from "@/lib/review-parser";

interface ParseReviewsRequest {
  rawText?: string;
  isCsv?: boolean;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as ParseReviewsRequest;
    const rawText = typeof body.rawText === "string" ? body.rawText : "";

    if (!rawText.trim()) {
      return NextResponse.json(
        { error: "Please paste review text or upload a CSV file." },
        { status: 400 }
      );
    }

    const result = await parseReviewsBatch(rawText, Boolean(body.isCsv));

    if (result.parsed.length === 0) {
      return NextResponse.json(
        { error: "No non-empty review rows detected." },
        { status: 400 }
      );
    }

    const readyToPublish = result.parsed.filter(
      (item) => item.sizeBought !== null
    ).length;

    return NextResponse.json({
      parserMode: result.parserMode,
      parsed: result.parsed,
      summary: {
        total: result.parsed.length,
        readyToPublish,
        needsReview: result.parsed.length - readyToPublish,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to parse reviews";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
