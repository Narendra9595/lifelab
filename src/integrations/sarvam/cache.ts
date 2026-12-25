import crypto from "crypto";
import fs from "fs";
import path from "path";

const CACHE_ROOT = path.join(process.cwd(), ".lifelab-data", "cache");
const memoryCache = new Map<string, string>();

function ensureDir(dir: string) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function buildCacheKey(parts: Record<string, string | number | boolean | undefined>): string {
  const canonical = Object.keys(parts)
    .sort()
    .map((k) => `${k}=${String(parts[k] ?? "")}`)
    .join("|");
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

export function readCache(namespace: string, key: string): string | null {
  const memKey = `${namespace}:${key}`;
  const inMem = memoryCache.get(memKey);
  if (inMem !== undefined) return inMem;

  const filePath = path.join(CACHE_ROOT, namespace, `${key}.json`);
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw) as { value: string };
    if (typeof parsed.value === "string") {
      memoryCache.set(memKey, parsed.value);
      return parsed.value;
    }
  } catch {
    return null;
  }
  return null;
}

export function writeCache(namespace: string, key: string, value: string): void {
  const memKey = `${namespace}:${key}`;
  memoryCache.set(memKey, value);
  try {
    const dir = path.join(CACHE_ROOT, namespace);
    ensureDir(dir);
    fs.writeFileSync(
      path.join(dir, `${key}.json`),
      JSON.stringify({ createdAt: new Date().toISOString(), value }),
      "utf8"
    );
  } catch {
    // Non-fatal in read-only serverless environments; memory cache remains active
  }
}
