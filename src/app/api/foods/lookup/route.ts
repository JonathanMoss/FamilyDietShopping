import { NextResponse } from "next/server";
import { getSessionMember } from "@/lib/auth";
import {
  searchOpenFoodFactsSmart,
  searchUsdaFoods,
  type LookupRegion,
} from "@/lib/nutrition-api";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim();
  const brand = (searchParams.get("brand") || "").trim();
  const rawKeywords = (searchParams.get("keywords") || "").trim();
  const keywords = rawKeywords
    ? rawKeywords
        .split(",")
        .map((k) => k.trim())
        .filter(Boolean)
    : [];

  const provider = searchParams.get("provider") || "both";
  const rawRegion = searchParams.get("region") || "uk_first";
  const region: LookupRegion =
    rawRegion === "uk_only" || rawRegion === "global" ? rawRegion : "uk_first";

  if (q.length < 2 && brand.length < 2 && keywords.length === 0) {
    return NextResponse.json({
      results: [],
      appliedBrand: null,
      appliedKeywords: [],
      exactBrandMatches: 0,
      usdaConfigured: Boolean(process.env.USDA_API_KEY),
    });
  }

  const offResult =
    provider === "off" || provider === "both"
      ? await searchOpenFoodFactsSmart({
          query: q,
          keywords,
          brandOrStore: brand,
          region,
        })
      : { results: [], appliedBrand: brand || null, appliedKeywords: keywords, exactBrandMatches: 0 };

  const usdaResults =
    (provider === "usda" || provider === "both") &&
    region !== "uk_only" &&
    process.env.USDA_API_KEY
      ? await searchUsdaFoods([brand, ...keywords, q].filter(Boolean).join(" "))
      : [];

  return NextResponse.json({
    results: [...offResult.results, ...usdaResults],
    region,
    appliedBrand: offResult.appliedBrand,
    appliedKeywords: offResult.appliedKeywords,
    exactBrandMatches: offResult.exactBrandMatches,
    usdaConfigured: Boolean(process.env.USDA_API_KEY),
  });
}
