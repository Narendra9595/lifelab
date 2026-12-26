import crypto from "crypto";
import { LocaleCode } from "@/domain/locales";
import { buildCacheKey, readCache, writeCache } from "./cache";
import { recordUsage, sarvamFetchGet, sarvamFetchMultipart } from "./client";

interface DocAiStartResponse {
  job_id: string;
  status?: string;
}

interface DocAiStatusResponse {
  job_id: string;
  status: string;
  usage?: {
    pages_total?: number;
  };
  error?: string;
}

interface DocAiBlock {
  text?: string;
  markdown?: string;
  content?: string;
  layout_tag?: string;
}

interface DocAiResultsResponse {
  job_id?: string;
  status?: string;
  type?: string;
  usage?: {
    pages_total?: number;
  };
  markdown?: string;
  text?: string;
  documents?: Array<{
    pages?: Array<{
      page_number?: number;
      markdown?: string;
      text?: string;
      blocks?: DocAiBlock[];
    }>;
  }>;
}

export interface ParsedDocumentOutput {
  jobId: string;
  filename: string;
  pagesProcessed: number;
  extractedText: string;
  cached: boolean;
  model: "sarvam-doc-ai-parse";
}

function flattenResultsText(results: DocAiResultsResponse): string {
  if (typeof results.markdown === "string" && results.markdown.trim()) {
    return results.markdown.trim();
  }
  if (typeof results.text === "string" && results.text.trim()) {
    return results.text.trim();
  }
  const chunks: string[] = [];
  for (const doc of results.documents ?? []) {
    for (const page of doc.pages ?? []) {
      if (typeof page.markdown === "string" && page.markdown.trim()) {
        chunks.push(page.markdown.trim());
      } else if (typeof page.text === "string" && page.text.trim()) {
        chunks.push(page.text.trim());
      } else if (Array.isArray(page.blocks)) {
        for (const b of page.blocks) {
          const piece = (b.markdown ?? b.text ?? b.content ?? "").trim();
          if (piece) chunks.push(piece);
        }
      }
    }
  }
  return chunks.join("\n\n").trim();
}

/**
 * Parses an authorized blank public form, sample menu, or instruction PDF/image via
 * Sarvam Document AI (`POST /doc-ai/v1/job/parse` -> poll status -> fetch results).
 * Enforces file size limit (5 MB), caches identical file hashes (zero duplicate credit spend),
 * and treats all extracted content strictly as untrusted data.
 */
export async function parseDocumentWithSarvamDocAI(input: {
  fileBuffer: Buffer;
  filename: string;
  mimeType: string;
  language?: LocaleCode;
}): Promise<ParsedDocumentOutput> {
  if (input.fileBuffer.byteLength === 0) {
    throw new Error("Uploaded document is empty.");
  }
  if (input.fileBuffer.byteLength > 5 * 1024 * 1024) {
    throw new Error("Document exceeds 5 MB safety limit (upload 1–3 page sample forms or menus).");
  }

  const fileHash = crypto.createHash("sha256").update(input.fileBuffer).digest("hex");
  const cacheKey = buildCacheKey({
    product: "doc-ai-parse",
    fileHash,
    language: input.language ?? "en-IN",
  });

  const cachedJson = readCache("doc-ai", cacheKey);
  if (cachedJson) {
    try {
      const parsed = JSON.parse(cachedJson) as ParsedDocumentOutput;
      recordUsage("doc-ai", { cacheHits: 1 });
      return { ...parsed, cached: true };
    } catch {
      // Proceed live if cache entry corrupt
    }
  }

  const form = new FormData();
  const blob = new Blob([new Uint8Array(input.fileBuffer)], {
    type: input.mimeType || "application/pdf",
  });
  form.append("file", blob, input.filename || "sample.pdf");
  form.append("language", input.language ?? "en-IN");
  form.append("output_format", "md");

  const start = await sarvamFetchMultipart<DocAiStartResponse>("/doc-ai/v1/job/parse", form, {
    timeoutMs: 25_000,
  });

  if (!start.job_id) {
    throw new Error("Sarvam Document AI did not return a job_id.");
  }

  // Poll job status with bounded timeout (~30s max)
  let terminalStatus = start.status ?? "pending";
  let pagesProcessed = 1;
  const maxPolls = 20;

  for (let i = 0; i < maxPolls; i += 1) {
    await new Promise((r) => setTimeout(r, i < 4 ? 1000 : 1500));
    const statusRes = await sarvamFetchGet<DocAiStatusResponse>(
      `/doc-ai/v1/job/${encodeURIComponent(start.job_id)}/status`
    );
    terminalStatus = statusRes.status?.toLowerCase() ?? "running";
    if (statusRes.usage?.pages_total) {
      pagesProcessed = statusRes.usage.pages_total;
    }
    if (
      terminalStatus === "completed" ||
      terminalStatus === "partially_completed" ||
      terminalStatus === "failed" ||
      terminalStatus === "rejected"
    ) {
      break;
    }
  }

  if (terminalStatus !== "completed" && terminalStatus !== "partially_completed") {
    throw new Error(`Sarvam Document AI job ended with status "${terminalStatus}".`);
  }

  const results = await sarvamFetchGet<DocAiResultsResponse>(
    `/doc-ai/v1/job/${encodeURIComponent(start.job_id)}/results?format=json`
  );
  if (results.usage?.pages_total) {
    pagesProcessed = results.usage.pages_total;
  }

  let extractedText = flattenResultsText(results);
  if (!extractedText) {
    // Fallback to md format if json blocks were empty
    const mdResults = await sarvamFetchGet<DocAiResultsResponse>(
      `/doc-ai/v1/job/${encodeURIComponent(start.job_id)}/results?format=md`
    );
    extractedText = flattenResultsText(mdResults);
  }

  // Official rate: ₹0.50 / page for Parse
  recordUsage("doc-ai", {
    calls: 1,
    inputUnits: pagesProcessed,
    estimatedCreditsInr: pagesProcessed * 0.5,
  });

  const output: ParsedDocumentOutput = {
    jobId: start.job_id,
    filename: input.filename,
    pagesProcessed,
    extractedText: extractedText.slice(0, 6000),
    cached: false,
    model: "sarvam-doc-ai-parse",
  };

  if (output.extractedText.length > 0) {
    writeCache("doc-ai", cacheKey, JSON.stringify(output));
  }

  return output;
}
