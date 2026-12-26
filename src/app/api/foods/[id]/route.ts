import crypto from "crypto";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { foodPortions, foods } from "@/db/schema";
import { getSessionMember } from "@/lib/auth";
import { deriveKcalPer100 } from "@/lib/domain/calories";
import { listHydratedFoods, recalculateRecipesUsingFood } from "@/lib/server/recipes";

const portionInputSchema = z.object({
  id: z.string().optional(),
  label: z.string().trim().min(1).max(60),
  amountInBaseUnit: z.number().positive(),
  isDefault: z.boolean().default(false),
});

const updateFoodSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  brand: z.string().trim().max(80).nullable().optional(),
  baseUnit: z.enum(["g", "ml"]).optional(),
  calorieInputMode: z.enum(["per100", "perServing"]).optional(),
  kcalValue: z.number().min(0).max(10000).optional(),
  defaultPortionLabel: z.string().trim().max(60).nullable().optional(),
  defaultPortionAmount: z.number().positive().nullable().optional(),
  aisleCategoryId: z.string().trim().nullable().optional(),
  imageUrl: z.string().trim().url().nullable().optional().or(z.literal("")),
  abvPercent: z.number().min(0).max(100).nullable().optional(),
  isPantryStaple: z.boolean().optional(),
  estimatedPriceGbp: z.number().min(0).max(500).nullable().optional(),
  packSizeBase: z.number().positive().max(50000).nullable().optional(),
  allergenTags: z.array(z.string()).optional(),
  notes: z.string().max(500).nullable().optional(),
  portions: z.array(portionInputSchema).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const db = getDb();
  const existing = db.select().from(foods).where(eq(foods.id, id)).get();
  if (!existing) {
    return NextResponse.json({ error: "Food not found" }, { status: 404 });
  }

  const body = await req.json();
  const parsed = updateFoodSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid food update" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  let defaultLabel =
    d.defaultPortionLabel !== undefined ? d.defaultPortionLabel : existing.defaultPortionLabel;
  let defaultAmount =
    d.defaultPortionAmount !== undefined
      ? d.defaultPortionAmount
      : existing.defaultPortionAmount;

  if (d.portions) {
    const primary = d.portions.find((p) => p.isDefault) || d.portions[0] || null;
    if (primary) {
      defaultLabel = d.defaultPortionLabel || primary.label;
      defaultAmount = d.defaultPortionAmount || primary.amountInBaseUnit;
    }
  }

  let nextKcalPer100 = existing.kcalPer100;
  if (d.kcalValue !== undefined) {
    nextKcalPer100 = deriveKcalPer100({
      mode: d.calorieInputMode || "per100",
      kcalValue: d.kcalValue,
      servingAmountInBaseUnit: defaultAmount,
    });
  }

  db.update(foods)
    .set({
      name: d.name ?? existing.name,
      brand: d.brand !== undefined ? d.brand || null : existing.brand,
      baseUnit: d.baseUnit ?? existing.baseUnit,
      kcalPer100: nextKcalPer100,
      defaultPortionLabel: defaultLabel,
      defaultPortionAmount: defaultAmount,
      aisleCategoryId:
        d.aisleCategoryId !== undefined ? d.aisleCategoryId : existing.aisleCategoryId,
      imageUrl:
        d.imageUrl !== undefined ? d.imageUrl || null : existing.imageUrl,
      abvPercent: d.abvPercent !== undefined ? d.abvPercent : existing.abvPercent,
      isPantryStaple:
        d.isPantryStaple !== undefined ? (d.isPantryStaple ? 1 : 0) : existing.isPantryStaple,
      estimatedPriceGbp:
        d.estimatedPriceGbp !== undefined
          ? d.estimatedPriceGbp
          : existing.estimatedPriceGbp,
      packSizeBase:
        d.packSizeBase !== undefined ? d.packSizeBase : existing.packSizeBase,
      allergenTagsJson: d.allergenTags
        ? JSON.stringify(d.allergenTags.map((t) => t.trim().toLowerCase()).filter(Boolean))
        : existing.allergenTagsJson,
      notes: d.notes !== undefined ? d.notes : existing.notes,
    })
    .where(eq(foods.id, id))
    .run();

  if (d.portions) {
    db.delete(foodPortions).where(eq(foodPortions.foodId, id)).run();
    for (let i = 0; i < d.portions.length; i++) {
      const p = d.portions[i];
      db.insert(foodPortions)
        .values({
          id: p.id || crypto.randomUUID(),
          foodId: id,
          label: p.label,
          amountInBaseUnit: p.amountInBaseUnit,
          isDefault: p.isDefault || i === 0 ? 1 : 0,
        })
        .run();
    }
  }

  recalculateRecipesUsingFood(id);
  const updated = listHydratedFoods().find((f) => f.id === id);
  return NextResponse.json({ food: updated });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const db = getDb();
  db.delete(foods).where(eq(foods.id, id)).run();
  return NextResponse.json({ ok: true });
}
