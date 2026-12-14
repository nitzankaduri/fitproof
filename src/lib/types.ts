export type SizeCode = string;

export type FitRating = "Runs Small" | "True to Size" | "Runs Large";

export type FitScore = -1 | 0 | 1;

export interface Product {
  id: string;
  title: string;
  sku: string;
  imageUrl: string;
  availableSizes: SizeCode[];
  price: number;
  subtitle?: string;
  color?: string;
  description?: string;
  highlights?: string[];
  createdAt: string;
}

export interface FitReview {
  id: string;
  productId: string;
  sku: string;
  authorName: string;
  rating: number;
  sizeBought: SizeCode;
  fitFeedback: FitRating;
  heightCm: number | null;
  weightKg: number | null;
  comment: string;
  photoUrl: string | null;
  visualFitNotes?: string | null;
  verifiedBuyer: boolean;
  createdAt: string;
  source: "seed" | "widget" | "imported";
}

export interface DailyMetric {
  date: string;
  label: string;
  interactions: number;
  returnsPrevented: number;
  widgetCvr: number;
  nonWidgetCvr: number;
}

export interface AnalyticsState {
  widgetInteractions: number;
  widgetSessions: number;
  widgetConversions: number;
  nonWidgetSessions: number;
  nonWidgetConversions: number;
  estimatedReturnsPreventedCount: number;
  avgOrderValue: number;
  avgReturnHandlingCost: number;
  dailyTrend: DailyMetric[];
}

export interface FitProofDatabase {
  schemaVersion: number;
  products: Product[];
  reviews: FitReview[];
  analytics: AnalyticsState;
}

export interface ParsedReviewCandidate {
  id: string;
  originalText: string;
  authorName: string;
  rating: number;
  heightCm: number | null;
  weightKg: number | null;
  sizeBought: string | null;
  fitScore: FitScore;
  fitFeedback: FitRating;
  comment: string;
  photoUrl: string | null;
  visualFitNotes?: string | null;
  modelVersion?: string | null;
  confidence: "high" | "medium" | "low";
  warnings: string[];
}
