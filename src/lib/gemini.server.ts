import { GoogleGenAI } from "@google/genai";

function apiKey(): string {
  return process.env["GEMINI_API_KEY"]?.trim() || process.env["API_KEY"]?.trim() || "";
}

export function requireGeminiApiKey(): string {
  const key = apiKey();
  if (!key) {
    throw new Error("GEMINI_API_KEY is missing from the server environment.");
  }
  return key;
}

let _ai: GoogleGenAI | undefined;
let _aiKey: string | undefined;
export function getGeminiClient(): GoogleGenAI {
  const key = requireGeminiApiKey();
  if (!_ai || _aiKey !== key) {
    _ai = new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
    _aiKey = key;
  }
  return _ai;
}

// Live API (BidiGenerateContent) requires v1beta on @google/genai >= 3.0.0.
let _liveAi: GoogleGenAI | undefined;
let _liveAiKey: string | undefined;
export function getGeminiLiveClient(): GoogleGenAI {
  const key = requireGeminiApiKey();
  if (!_liveAi || _liveAiKey !== key) {
    _liveAi = new GoogleGenAI({
      apiKey: key,
      apiVersion: "v1beta",
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
    _liveAiKey = key;
  }
  return _liveAi;
}

export function extractErrorStatus(error: unknown): number | undefined {
  if (!error || typeof error !== "object") return undefined;
  const candidate = error as { status?: unknown; statusCode?: unknown; code?: unknown };
  if (typeof candidate.status === "number") return candidate.status;
  if (typeof candidate.statusCode === "number") return candidate.statusCode;
  if (typeof candidate.code === "number") return candidate.code;
  return undefined;
}

export function extractErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (
    error &&
    typeof error === "object" &&
    "message" in error &&
    typeof (error as { message?: unknown }).message === "string"
  ) {
    return (error as { message: string }).message;
  }
  return "";
}

export function isRateLimitError(error: unknown): boolean {
  const status = extractErrorStatus(error);
  const message = extractErrorMessage(error);
  return (
    status === 429 ||
    message.includes("RESOURCE_EXHAUSTED") ||
    message.includes("429") ||
    /rate.?limit|quota/i.test(message)
  );
}

export function isRetryableGeminiError(error: unknown): boolean {
  const status = extractErrorStatus(error);
  const message = extractErrorMessage(error);
  return (
    isRateLimitError(error) ||
    status === 503 ||
    status === 502 ||
    status === 504 ||
    message.includes("UNAVAILABLE") ||
    /overloaded|temporarily unavailable/i.test(message)
  );
}

export async function withGeminiRetry<T>(
  operation: () => Promise<T>,
  options: { maxRetries?: number; baseDelayMs?: number } = {},
): Promise<T> {
  const maxRetries = options.maxRetries ?? 2;
  const baseDelayMs = options.baseDelayMs ?? 900;
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (attempt >= maxRetries || !isRetryableGeminiError(error)) {
        throw error;
      }
      const jitter = Math.floor(Math.random() * 350);
      const delayMs = baseDelayMs * 2 ** attempt + jitter;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}
