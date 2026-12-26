import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { recipeIngredients, recipes } from "@/db/schema";
import { getSessionMember } from "@/lib/auth";
import { listHydratedRecipes, recalculateRecipeKcal } from "@/lib/server/recipes";

export const dynamic = "force-dynamic";

const ingredientSchema = z.object({
  foodId: z.string().min(1),
  quantity: z.number().positive(),
  unit: z.enum(["g", "kg", "ml", "L", "tsp", "tbsp", "piece", "portion"]),
  foodPortionId: z.string().nullable().optional(),
  notes: z.string().max(120).nullable().optional(),
});

const createRecipeSchema = z.object({
  kind: z.enum(["MEAL", "SNACK", "BEVERAGE", "ALCOHOL"]).default("MEAL"),
  title: z.string().trim().min(1).max(120),
  description: z.string().max(500).nullable().optional(),
  instructions: z.string().max(5000).nullable().optional(),
  servings: z.number().positive().max(100).default(2),
  prepMinutes: z.number().int().min(0).max(600).default(10),
  cookMinutes: z.number().int().min(0).max(600).default(20),
  tags: z.array(z.string()).default([]),
  dietTags: z.array(z.string()).default([]),
  ingredients: z.array(ingredientSchema).min(1, "Add at least one ingredient"),
});

export async function GET(req: Request) {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim().toLowerCase();
  const dietTag = (searchParams.get("diet") || "").trim().toLowerCase();

  let list = listHydratedRecipes();
  if (q) {
    list = list.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        (r.description && r.description.toLowerCase().includes(q)) ||
        r.ingredients.some(
          (i) =>
            i.foodName.toLowerCase().includes(q) ||
            (i.foodBrand && i.foodBrand.toLowerCase().includes(q))
        )
    );
  }
  if (dietTag) {
    list = list.filter((r) =>
      r.dietTags.some((t) => t.toLowerCase() === dietTag)
    );
  }

  return NextResponse.json({ recipes: list });
}

export async function POST(req: Request) {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const parsed = createRecipeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid recipe data" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const db = getDb();
    const id = crypto.randomUUID();
    const now = Date.now();

    db.insert(recipes)
      .values({
        id,
        kind: d.kind,
        title: d.title,
        description: d.description || null,
        instructions: d.instructions || null,
        servings: d.servings,
        prepMinutes: d.prepMinutes,
        cookMinutes: d.cookMinutes,
        tagsJson: JSON.stringify(d.tags.map((t) => t.trim()).filter(Boolean)),
        dietTagsJson: JSON.stringify(d.dietTags.map((t) => t.trim()).filter(Boolean)),
        cachedKcalPerServing: 0,
        createdByMemberId: actor.id,
        createdAt: now,
        updatedAt: now,
      })
      .run();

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

    recalculateRecipeKcal(id);
    const created = listHydratedRecipes().find((r) => r.id === id);
    return NextResponse.json({ recipe: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save recipe" },
      { status: 500 }
    );
  }
}
