import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { foodPortions, foods } from "@/db/schema";
import { getSessionMember } from "@/lib/auth";
import { deriveKcalPer100 } from "@/lib/domain/calories";
import { listHydratedFoods } from "@/lib/server/recipes";

export const dynamic = "force-dynamic";

const portionInputSchema = z.object({
  id: z.string().optional(),
  label: z.string().trim().min(1).max(60),
  amountInBaseUnit: z.number().positive(),
  isDefault: z.boolean().default(false),
});

const createFoodSchema = z.object({
  name: z.string().trim().min(1).max(120),
  brand: z.string().trim().max(80).nullable().optional(),
  source: z.enum(["CUSTOM", "OPEN_FOOD_FACTS", "USDA"]).default("CUSTOM"),
  externalId: z.string().trim().nullable().optional(),
  baseUnit: z.enum(["g", "ml"]).default("g"),
  calorieInputMode: z.enum(["per100", "perServing"]).default("per100"),
  kcalValue: z.number().min(0).max(10000),
  defaultPortionLabel: z.string().trim().max(60).nullable().optional(),
  defaultPortionAmount: z.number().positive().nullable().optional(),
  aisleCategoryId: z.string().trim().nullable().optional(),
  imageUrl: z.string().trim().url().nullable().optional().or(z.literal("")),
  abvPercent: z.number().min(0).max(100).nullable().optional(),
  isPantryStaple: z.boolean().default(false),
  estimatedPriceGbp: z.number().min(0).max(500).nullable().optional(),
  packSizeBase: z.number().positive().max(50000).nullable().optional(),
  allergenTags: z.array(z.string()).default([]),
  notes: z.string().max(500).nullable().optional(),
  portions: z.array(portionInputSchema).optional(),
});

export async function GET(req: Request) {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim().toLowerCase();
  const aisleId = searchParams.get("aisleId") || "";

  let list = listHydratedFoods();
  if (q) {
    list = list.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        (f.brand && f.brand.toLowerCase().includes(q))
    );
  }
  if (aisleId) {
    list = list.filter((f) => f.aisleCategoryId === aisleId);
  }

  return NextResponse.json({ foods: list });
}

export async function POST(req: Request) {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const parsed = createFoodSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid food data" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const portionsList =
      d.portions && d.portions.length > 0
        ? d.portions
        : d.defaultPortionLabel && d.defaultPortionAmount
          ? [
              {
                label: d.defaultPortionLabel,
                amountInBaseUnit: d.defaultPortionAmount,
                isDefault: true,
              },
            ]
          : [];

    const primaryPortion =
      portionsList.find((p) => p.isDefault) || portionsList[0] || null;
    const effectiveDefaultLabel =
      d.defaultPortionLabel || primaryPortion?.label || null;
    const effectiveDefaultAmount =
      d.defaultPortionAmount || primaryPortion?.amountInBaseUnit || null;

    if (d.calorieInputMode === "perServing" && !effectiveDefaultAmount) {
      return NextResponse.json(
        { error: "Please set a portion size (in g or ml) when entering calories per serving." },
        { status: 400 }
      );
    }

    const kcalPer100 = deriveKcalPer100({
      mode: d.calorieInputMode,
      kcalValue: d.kcalValue,
      servingAmountInBaseUnit: effectiveDefaultAmount,
    });

    const db = getDb();
    const id = crypto.randomUUID();
    const now = Date.now();

    db.insert(foods)
      .values({
        id,
        name: d.name,
        brand: d.brand || null,
        source: d.source,
        externalId: d.externalId || null,
        baseUnit: d.baseUnit,
        kcalPer100,
        defaultPortionLabel: effectiveDefaultLabel,
        defaultPortionAmount: effectiveDefaultAmount,
        aisleCategoryId: d.aisleCategoryId || "aisle-other",
        imageUrl: d.imageUrl || null,
        abvPercent: d.abvPercent ?? null,
        isPantryStaple: d.isPantryStaple ? 1 : 0,
        estimatedPriceGbp: d.estimatedPriceGbp ?? null,
        packSizeBase: d.packSizeBase ?? null,
        allergenTagsJson: JSON.stringify(
          d.allergenTags.map((t) => t.trim().toLowerCase()).filter(Boolean)
        ),
        notes: d.notes || null,
        createdByMemberId: actor.id,
        createdAt: now,
      })
      .run();

    for (let i = 0; i < portionsList.length; i++) {
      const p = portionsList[i];
      db.insert(foodPortions)
        .values({
          id: crypto.randomUUID(),
          foodId: id,
          label: p.label,
          amountInBaseUnit: p.amountInBaseUnit,
          isDefault: p.isDefault || i === 0 ? 1 : 0,
        })
        .run();
    }

    const hydrated = listHydratedFoods().find((f) => f.id === id);
    return NextResponse.json({ food: hydrated }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save food" },
      { status: 500 }
    );
  }
}
