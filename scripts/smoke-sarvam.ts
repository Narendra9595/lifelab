/**
 * Opt-in live Sarvam API smoke test (uses minimal credits — ~₹0.05 total).
 * Run with: SARVAM_API_KEY=... npm run smoke:sarvam
 * Never logs or exposes API keys.
 */
import fs from "fs";
import path from "path";
import { getCuratedCompiledScenarios } from "../src/domain/curated-scenarios";
import { createInitialCommerceState } from "../src/domain/reducer";
import { evaluateCommerceState } from "../src/domain/rules";
import { getRuntimeModeStatus, getUsageLedger } from "../src/integrations/sarvam/client";
import { generateCommerceScenarioWith105B } from "../src/integrations/sarvam/llm";
import { triageLearnerWithPrism } from "../src/integrations/sarvam/prism";
import { translateWithSarvam } from "../src/integrations/sarvam/translate";
import { synthesizeWithBulbul } from "../src/integrations/sarvam/tts";
import { transcribeWithSaaras } from "../src/integrations/sarvam/speech";
import { parseDocumentWithSarvamDocAI } from "../src/integrations/sarvam/document";

// Load .env.local manually if running via tsx
const envLocalPath = path.join(process.cwd(), ".env.local");
if (fs.existsSync(envLocalPath)) {
  for (const line of fs.readFileSync(envLocalPath, "utf8").split("\n")) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (match && !process.env[match[1]]) {
      process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, "");
    }
  }
}

async function run() {
  const status = getRuntimeModeStatus();
  console.log("Runtime mode:", status.mode);
  if (status.mode !== "live-sarvam") {
    console.error("Add SARVAM_API_KEY in .env.local before running live smoke tests.");
    process.exit(1);
  }

  console.log("\n1) Testing Sarvam 105B structured scenario compiler...");
  const gen = await generateCommerceScenarioWith105B(
    "Order 1 masala dosa and 1 filter coffee within ₹120",
    "en-IN"
  );
  console.log(
    "   105B result:",
    gen.status,
    gen.status === "compiled"
      ? gen.compiled.manifest.title
      : gen.status === "validation-failed"
        ? JSON.stringify(gen.errors)
        : gen.reason
  );

  console.log("\n2) Testing Sarvam Prism (/v2/systemone)...");
  const dinner = getCuratedCompiledScenarios()[0];
  const initState = createInitialCommerceState(dinner);
  const evaluation = evaluateCommerceState(initState, dinner);
  const prism = await triageLearnerWithPrism({
    scenario: dinner,
    state: initState,
    evaluation,
    userMessage: "Which button shows delivery charges?",
  });
  console.log("   Prism result:", prism.primaryGap, "conf:", prism.primaryGapConfidence);

  console.log("\n3) Testing Sarvam Translate (mayura:v1) en-IN -> te-IN...");
  const tr = await translateWithSarvam({
    text: "Order 1 Masala Dosa and check the ₹20 delivery fee.",
    sourceLocale: "en-IN",
    targetLocale: "te-IN",
  });
  console.log("   Translate result:", tr.translatedText, `(model: ${tr.model}, cached: ${tr.cached})`);

  console.log("\n4) Testing Bulbul TTS (bulbul:v4-flash)...");
  const tts = await synthesizeWithBulbul({
    text: "Check the full bill before confirming your order.",
    locale: "en-IN",
  });
  console.log(
    "   Bulbul result:",
    tts.model,
    "speaker:",
    tts.speaker,
    "audio bytes (b64):",
    tts.audioBase64.length,
    "cached:",
    tts.cached
  );

  console.log("\n5) Testing Saaras v4 STT (/speech-to-text) on synthesized WAV...");
  const wavBuf = Buffer.from(tts.audioBase64, "base64");
  const stt = await transcribeWithSaaras({
    audioBuffer: wavBuf,
    filename: "bulbul-roundtrip.wav",
    mimeType: "audio/wav",
    languageCode: "en-IN",
    mode: "transcribe",
    estimatedSeconds: 4,
  });
  console.log("   Saaras v4 result:", stt.transcript, `(lang: ${stt.detectedLanguage})`);

  console.log("\n6) Testing Sarvam Document AI (/doc-ai/v1/job/parse) on sample scholarship PDF...");
  const samplePdfPath = path.join(process.cwd(), "public", "samples", "sample-scholarship-form.pdf");
  const pdfBuf = fs.readFileSync(samplePdfPath);
  const parsedDoc = await parseDocumentWithSarvamDocAI({
    fileBuffer: pdfBuf,
    filename: "sample-scholarship-form.pdf",
    mimeType: "application/pdf",
    language: "en-IN",
  });
  console.log(
    "   Document AI result:",
    `pages=${parsedDoc.pagesProcessed}`,
    `cached=${parsedDoc.cached}`,
    "snippet:",
    parsedDoc.extractedText.replace(/\s+/g, " ").slice(0, 90)
  );

  const ledger = getUsageLedger();
  console.log("\nEstimated total credits used so far (INR):", ledger.totalEstimatedCreditsInr);
}

run().catch((err) => {
  console.error("Smoke test failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
