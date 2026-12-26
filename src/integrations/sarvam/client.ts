import fs from "fs";
import path from "path";

export type SarvamProductKey =
  | "sarvam-105b"
  | "saaras"
  | "bulbul"
  | "sarvam-prism"
  | "translate"
  | "doc-ai"
  | "dictate";

export interface ProductUsageBucket {
  calls: number;
  cacheHits: number;
  inputUnits: number;
  outputUnits: number;
  estimatedCreditsInr: number;
}

export interface UsageLedger {
  updatedAt: string;
  totalEstimatedCreditsInr: number;
  softCap: number;
  hardCap: number;
  byProduct: Record<SarvamProductKey, ProductUsageBucket>;
}

const DATA_DIR = path.join(process.cwd(), ".lifelab-data");
const USAGE_FILE = path.join(DATA_DIR, "usage.json");

function defaultLedger(): UsageLedger {
  const empty = (): ProductUsageBucket => ({
    calls: 0,
    cacheHits: 0,
    inputUnits: 0,
    outputUnits: 0,
    estimatedCreditsInr: 0,
  });
  return {
    updatedAt: new Date().toISOString(),
    totalEstimatedCreditsInr: 0,
    softCap: Number(process.env.LIFELAB_CREDIT_SOFT_CAP ?? 600),
    hardCap: Number(process.env.LIFELAB_CREDIT_HARD_CAP ?? 800),
    byProduct: {
      "sarvam-105b": empty(),
      saaras: empty(),
      bulbul: empty(),
      "sarvam-prism": empty(),
      translate: empty(),
      "doc-ai": empty(),
      dictate: empty(),
    },
  };
}

let cachedLedger: UsageLedger | null = null;

export function getUsageLedger(): UsageLedger {
  if (cachedLedger) return cachedLedger;
  try {
    if (fs.existsSync(USAGE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(USAGE_FILE, "utf8")) as UsageLedger;
      const base = defaultLedger();
      cachedLedger = {
        ...base,
        ...parsed,
        byProduct: {
          ...base.byProduct,
          ...(parsed.byProduct ?? {}),
        },
      };
      return cachedLedger;
    }
  } catch {
    // Fallback to clean ledger
  }
  cachedLedger = defaultLedger();
  return cachedLedger;
}

export function recordUsage(
  product: SarvamProductKey,
  delta: {
    calls?: number;
    cacheHits?: number;
    inputUnits?: number;
    outputUnits?: number;
    estimatedCreditsInr?: number;
  }
): UsageLedger {
  const ledger = getUsageLedger();
  const bucket = ledger.byProduct[product];
  bucket.calls += delta.calls ?? 0;
  bucket.cacheHits += delta.cacheHits ?? 0;
  bucket.inputUnits += delta.inputUnits ?? 0;
  bucket.outputUnits += delta.outputUnits ?? 0;
  bucket.estimatedCreditsInr = Number(
    (bucket.estimatedCreditsInr + (delta.estimatedCreditsInr ?? 0)).toFixed(4)
  );
  ledger.totalEstimatedCreditsInr = Number(
    Object.values(ledger.byProduct)
      .reduce((sum, b) => sum + b.estimatedCreditsInr, 0)
      .toFixed(4)
  );
  ledger.updatedAt = new Date().toISOString();
  cachedLedger = ledger;

  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(USAGE_FILE, JSON.stringify(ledger, null, 2), "utf8");
  } catch {
    // Ignore disk write failure on read-only hosts
  }
  return ledger;
}

export function getSarvamApiKey(): string | null {
  const key = process.env.SARVAM_API_KEY?.trim();
  return key && key.length > 8 ? key : null;
}

export function getSarvamBaseUrl(): string {
  return (process.env.SARVAM_API_BASE_URL?.trim() || "https://api.sarvam.ai").replace(/\/+$/, "");
}

export interface RuntimeModeStatus {
  mode: "live-sarvam" | "curated-offline" | "quota-protected";
  label: string;
  sarvamConfigured: boolean;
  estimatedCreditsUsed: number;
  softCap: number;
  hardCap: number;
}

export function getRuntimeModeStatus(): RuntimeModeStatus {
  const ledger = getUsageLedger();
  const configured = Boolean(getSarvamApiKey());

  if (!configured) {
    return {
      mode: "curated-offline",
      label: "Curated Offline Mode (add SARVAM_API_KEY in .env.local for live Sarvam AI)",
      sarvamConfigured: false,
      estimatedCreditsUsed: ledger.totalEstimatedCreditsInr,
      softCap: ledger.softCap,
      hardCap: ledger.hardCap,
    };
  }

  if (ledger.totalEstimatedCreditsInr >= ledger.hardCap) {
    return {
      mode: "quota-protected",
      label: "Curated Cache Mode (credit reserve active for judging)",
      sarvamConfigured: true,
      estimatedCreditsUsed: ledger.totalEstimatedCreditsInr,
      softCap: ledger.softCap,
      hardCap: ledger.hardCap,
    };
  }

  return {
    mode: "live-sarvam",
    label: "Live Sarvam AI Connected",
    sarvamConfigured: true,
    estimatedCreditsUsed: ledger.totalEstimatedCreditsInr,
    softCap: ledger.softCap,
    hardCap: ledger.hardCap,
  };
}

export class SarvamApiError extends Error {
  status: number;
  code: string;
  retryable: boolean;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = "SarvamApiError";
    this.status = status;
    this.code = code;
    this.retryable = status === 429 || status >= 500;
  }
}

export function assertSarvamReady(): string {
  const key = getSarvamApiKey();
  if (!key) {
    throw new SarvamApiError(
      "SARVAM_API_KEY is not configured on the server.",
      503,
      "SARVAM_NOT_CONFIGURED"
    );
  }
  const ledger = getUsageLedger();
  if (ledger.totalEstimatedCreditsInr >= ledger.hardCap) {
    throw new SarvamApiError(
      "Hard credit reserve cap reached to protect hackathon judging budget.",
      402,
      "CREDIT_RESERVE_ACTIVE"
    );
  }
  return key;
}

export async function sarvamFetchJson<TResponse>(
  endpointPath: string,
  body: unknown,
  options?: {
    timeoutMs?: number;
    maxRetries?: number;
    extraHeaders?: Record<string, string>;
  }
): Promise<TResponse> {
  const apiKey = assertSarvamReady();
  const url = `${getSarvamBaseUrl()}${endpointPath}`;
  const timeoutMs = options?.timeoutMs ?? 18_000;
  const maxRetries = options?.maxRetries ?? 1;

  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "api-subscription-key": apiKey,
          ...(options?.extraHeaders ?? {}),
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      clearTimeout(timer);

      if (!response.ok) {
        const text = await response.text().catch(() => "");
        const err = new SarvamApiError(
          `Sarvam ${endpointPath} failed (${response.status}): ${text.slice(0, 240)}`,
          response.status,
          response.status === 401
            ? "AUTH_FAILED"
            : response.status === 402
              ? "INSUFFICIENT_CREDITS"
              : response.status === 429
                ? "RATE_LIMITED"
                : "API_ERROR"
        );
        if (err.retryable && attempt < maxRetries) {
          await new Promise((r) => setTimeout(r, 450 * (attempt + 1)));
          lastError = err;
          continue;
        }
        throw err;
      }

      return (await response.json()) as TResponse;
    } catch (err) {
      clearTimeout(timer);
      if (err instanceof SarvamApiError) throw err;
      const isAbort = err instanceof Error && err.name === "AbortError";
      lastError = new SarvamApiError(
        isAbort
          ? `Sarvam ${endpointPath} timed out after ${timeoutMs}ms.`
          : `Network error calling Sarvam ${endpointPath}.`,
        isAbort ? 504 : 502,
        isAbort ? "TIMEOUT" : "NETWORK_ERROR"
      );
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 400));
        continue;
      }
      throw lastError;
    }
  }

  throw lastError instanceof Error ? lastError : new SarvamApiError("Unknown error", 500, "UNKNOWN");
}

export async function sarvamFetchGet<TResponse>(
  endpointPath: string,
  options?: { timeoutMs?: number }
): Promise<TResponse> {
  const apiKey = assertSarvamReady();
  const url = `${getSarvamBaseUrl()}${endpointPath}`;
  const timeoutMs = options?.timeoutMs ?? 15_000;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: "GET",
      headers: {
        "api-subscription-key": apiKey,
      },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw new SarvamApiError(
        `Sarvam GET ${endpointPath} failed (${response.status}): ${text.slice(0, 240)}`,
        response.status,
        response.status === 401 ? "AUTH_FAILED" : "API_ERROR"
      );
    }

    return (await response.json()) as TResponse;
  } catch (err) {
    clearTimeout(timer);
    if (err instanceof SarvamApiError) throw err;
    const isAbort = err instanceof Error && err.name === "AbortError";
    throw new SarvamApiError(
      isAbort ? `Sarvam GET ${endpointPath} timed out.` : `Network error calling Sarvam ${endpointPath}.`,
      isAbort ? 504 : 502,
      isAbort ? "TIMEOUT" : "NETWORK_ERROR"
    );
  }
}

export async function sarvamFetchMultipart<TResponse>(
  endpointPath: string,
  formData: FormData,
  options?: { timeoutMs?: number }
): Promise<TResponse> {
  const apiKey = assertSarvamReady();
  const url = `${getSarvamBaseUrl()}${endpointPath}`;
  const timeoutMs = options?.timeoutMs ?? 20_000;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    // Do NOT auto-retry audio uploads so we never double-charge STT
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "api-subscription-key": apiKey,
      },
      body: formData,
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw new SarvamApiError(
        `Sarvam ${endpointPath} failed (${response.status}): ${text.slice(0, 240)}`,
        response.status,
        response.status === 401 ? "AUTH_FAILED" : "API_ERROR"
      );
    }

    return (await response.json()) as TResponse;
  } catch (err) {
    clearTimeout(timer);
    if (err instanceof SarvamApiError) throw err;
    const isAbort = err instanceof Error && err.name === "AbortError";
    throw new SarvamApiError(
      isAbort ? `Sarvam ${endpointPath} timed out.` : `Network error calling Sarvam ${endpointPath}.`,
      isAbort ? 504 : 502,
      isAbort ? "TIMEOUT" : "NETWORK_ERROR"
    );
  }
}
