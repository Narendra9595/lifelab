import { NextRequest, NextResponse } from "next/server";
import { getSourcesByIds } from "@/domain/sources";
import { getCompiledScenarioById } from "@/server/store";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const entry = getCompiledScenarioById(id);
  if (!entry) {
    return NextResponse.json({ error: "Scenario not found." }, { status: 404 });
  }
  return NextResponse.json({
    scenario: entry.compiled.manifest,
    steps: entry.compiled.steps,
    sources: getSourcesByIds(entry.compiled.manifest.sourceIds),
  });
}
