import crypto from "crypto";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { recipeIngredients, recipes } from "@/db/schema";
import { getSessionMember } from "@/lib/auth";
import { listHydratedRecipes, recalculateRecipeKcal } from "@/lib/server/recipes";

const ingredientSchema = z.object({
  foodId: z.string().min(1),
  quantity: z.number().positive(),
  unit: z.enum(["g", "kg", "ml", "L", "tsp", "tbsp", "piece", "portion"]),
  foodPortionId: z.string().nullable().optional(),
  notes: z.string().max(120).nullable().optional(),
});

const updateRecipeSchema = z.object({
  kind: z.enum(["MEAL", "SNACK", "BEVERAGE", "ALCOHOL"]).optional(),
  title: z.string().trim().min(1).max(120).optional(),
  description: z.string().max(500).nullable().optional(),
  instructions: z.string().max(5000).nullable().optional(),
  servings: z.number().positive().max(100).optional(),
  prepMinutes: z.number().int().min(0).max(600).optional(),
  cookMinutes: z.number().int().min(0).max(600).optional(),
  tags: z.array(z.string()).optional(),
  dietTags: z.array(z.string()).optional(),
  ingredients: z.array(ingredientSchema).min(1).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const db = getDb();
  const existing = db.select().from(recipes).where(eq(recipes.id, id)).get();
  if (!existing) {
    return NextResponse.json({ error: "Recipe not found" }, { status: 404 });
  }

  const body = await req.json();
  const parsed = updateRecipeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid recipe update" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  db.update(recipes)
    .set({
      kind: d.kind ?? existing.kind,
      title: d.title ?? existing.title,
      description: d.description !== undefined ? d.description : existing.description,
      instructions: d.instructions !== undefined ? d.instructions : existing.instructions,
      servings: d.servings ?? existing.servings,
      prepMinutes: d.prepMinutes ?? existing.prepMinutes,
      cookMinutes: d.cookMinutes ?? existing.cookMinutes,
      tagsJson: d.tags
        ? JSON.stringify(d.tags.map((t) => t.trim()).filter(Boolean))
        : existing.tagsJson,
      dietTagsJson: d.dietTags
        ? JSON.stringify(d.dietTags.map((t) => t.trim()).filter(Boolean))
        : existing.dietTagsJson,
      updatedAt: Date.now(),
    })
    .where(eq(recipes.id, id))
    .run();

  if (d.ingredients) {
    db.delete(recipeIngredients).where(eq(recipeIngredients.recipeId, id)).run();
    for (let i = 0; i < d.ingredients.length; i++) {
      const ing = d.ingredients[i];
      db.insert(recipeIngredients)
        .values({
          id: crypto.randomUUID(),
          recipeId: id,
          foodId: ing.foodId,
          quantity: ing.quantity,
          unit: ing.unit,
          foodPortionId: ing.foodPortionId || null,
          notes: ing.notes || null,
          sortOrder: i,
        })
        .run();
    }
  }

  recalculateRecipeKcal(id);
  const updated = listHydratedRecipes().find((r) => r.id === id);
  return NextResponse.json({ recipe: updated });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const db = getDb();
  db.delete(recipes).where(eq(recipes.id, id)).run();
  return NextResponse.json({ ok: true });
}
