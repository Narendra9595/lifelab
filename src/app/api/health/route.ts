import { NextResponse } from "next/server";
import { TEMPLATE_REGISTRY } from "@/domain/template-registry";
import { getRuntimeModeStatus, getUsageLedger } from "@/integrations/sarvam/client";

export async function GET() {
  const runtime = getRuntimeModeStatus();
  const ledger = getUsageLedger();

  return NextResponse.json({
    ok: true,
    runtime,
    usage: {
      totalEstimatedCreditsInr: ledger.totalEstimatedCreditsInr,
      softCap: ledger.softCap,
      hardCap: ledger.hardCap,
      byProduct: ledger.byProduct,
      updatedAt: ledger.updatedAt,
    },
    templates: TEMPLATE_REGISTRY,
  });
}
