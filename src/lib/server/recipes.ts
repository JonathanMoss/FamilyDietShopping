import { eq, asc } from "drizzle-orm";
import { getDb } from "@/db";
import { foodPortions, foods, recipeIngredients, recipes } from "@/db/schema";
import { safeParseJsonArray } from "@/lib/auth";
import { calculateRecipeKcalPerServing } from "@/lib/domain/calories";

export interface HydratedFood {
  id: string;
  name: string;
  brand: string | null;
  source: string;
  externalId: string | null;
  baseUnit: "g" | "ml";
  kcalPer100: number;
  defaultPortionLabel: string | null;
  defaultPortionAmount: number | null;
  aisleCategoryId: string | null;
  imageUrl: string | null;
  abvPercent: number | null;
  isPantryStaple: boolean;
  estimatedPriceGbp: number | null;
  packSizeBase: number | null;
  allergenTags: string[];
  notes: string | null;
  portions: {
    id: string;
    label: string;
    amountInBaseUnit: number;
    isDefault: boolean;
  }[];
}

export function listHydratedFoods(): HydratedFood[] {
  const db = getDb();
  const allFoods = db.select().from(foods).orderBy(asc(foods.name)).all();
  const allPortions = db.select().from(foodPortions).all();

  const portionsByFood = new Map<string, HydratedFood["portions"]>();
  for (const p of allPortions) {
    const arr = portionsByFood.get(p.foodId) ?? [];
    arr.push({
      id: p.id,
      label: p.label,
      amountInBaseUnit: p.amountInBaseUnit,
      isDefault: Boolean(p.isDefault),
    });
    portionsByFood.set(p.foodId, arr);
  }

  return allFoods.map((f) => ({
    id: f.id,
    name: f.name,
    brand: f.brand,
    source: f.source,
    externalId: f.externalId,
    baseUnit: (f.baseUnit === "ml" ? "ml" : "g") as "g" | "ml",
    kcalPer100: f.kcalPer100,
    defaultPortionLabel: f.defaultPortionLabel,
    defaultPortionAmount: f.defaultPortionAmount,
    aisleCategoryId: f.aisleCategoryId,
    imageUrl: f.imageUrl || null,
    abvPercent: f.abvPercent ?? null,
    isPantryStaple: Boolean(f.isPantryStaple),
    estimatedPriceGbp: f.estimatedPriceGbp ?? null,
    packSizeBase: f.packSizeBase ?? null,
    allergenTags: safeParseJsonArray<string>(f.allergenTagsJson, []),
    notes: f.notes,
    portions: portionsByFood.get(f.id) ?? [],
  }));
}

export function recalculateRecipeKcal(recipeId: string): number {
  const db = getDb();
  const recipe = db.select().from(recipes).where(eq(recipes.id, recipeId)).get();
  if (!recipe) return 0;

  const ings = db
    .select({
      quantity: recipeIngredients.quantity,
      unit: recipeIngredients.unit,
      kcalPer100: foods.kcalPer100,
      defaultPortionAmount: foods.defaultPortionAmount,
      customPortionAmount: foodPortions.amountInBaseUnit,
    })
    .from(recipeIngredients)
    .innerJoin(foods, eq(recipeIngredients.foodId, foods.id))
    .leftJoin(foodPortions, eq(recipeIngredients.foodPortionId, foodPortions.id))
    .where(eq(recipeIngredients.recipeId, recipeId))
    .all();

  const { kcalPerServing } = calculateRecipeKcalPerServing(ings, recipe.servings);
  db.update(recipes)
    .set({ cachedKcalPerServing: kcalPerServing, updatedAt: Date.now() })
    .where(eq(recipes.id, recipeId))
    .run();

  return kcalPerServing;
}

export function recalculateRecipesUsingFood(foodId: string): void {
  const db = getDb();
  const affected = db
    .select({ recipeId: recipeIngredients.recipeId })
    .from(recipeIngredients)
    .where(eq(recipeIngredients.foodId, foodId))
    .all();

  const uniqueIds = new Set(affected.map((r) => r.recipeId));
  for (const rid of uniqueIds) {
    recalculateRecipeKcal(rid);
  }
}

export type RecipeKind = "MEAL" | "SNACK" | "BEVERAGE" | "ALCOHOL";

export interface HydratedRecipe {
  id: string;
  kind: RecipeKind;
  title: string;
  description: string | null;
  instructions: string | null;
  servings: number;
  prepMinutes: number;
  cookMinutes: number;
  tags: string[];
  dietTags: string[];
  kcalPerServing: number;
  ingredients: {
    id: string;
    foodId: string;
    foodName: string;
    foodBrand: string | null;
    baseUnit: "g" | "ml";
    kcalPer100: number;
    abvPercent: number | null;
    defaultPortionAmount: number | null;
    allergenTags: string[];
    quantity: number;
    unit: string;
    foodPortionId: string | null;
    portionLabel: string | null;
    portionAmountInBaseUnit: number | null;
    notes: string | null;
  }[];
}

export function listHydratedRecipes(): HydratedRecipe[] {
  const db = getDb();
  const allRecipes = db.select().from(recipes).orderBy(asc(recipes.title)).all();
  const allIngs = db
    .select({
      id: recipeIngredients.id,
      recipeId: recipeIngredients.recipeId,
      foodId: recipeIngredients.foodId,
      quantity: recipeIngredients.quantity,
      unit: recipeIngredients.unit,
      foodPortionId: recipeIngredients.foodPortionId,
      notes: recipeIngredients.notes,
      sortOrder: recipeIngredients.sortOrder,
      foodName: foods.name,
      foodBrand: foods.brand,
      baseUnit: foods.baseUnit,
      kcalPer100: foods.kcalPer100,
      abvPercent: foods.abvPercent,
      defaultPortionAmount: foods.defaultPortionAmount,
      allergenTagsJson: foods.allergenTagsJson,
      portionLabel: foodPortions.label,
      portionAmountInBaseUnit: foodPortions.amountInBaseUnit,
    })
    .from(recipeIngredients)
    .innerJoin(foods, eq(recipeIngredients.foodId, foods.id))
    .leftJoin(foodPortions, eq(recipeIngredients.foodPortionId, foodPortions.id))
    .orderBy(asc(recipeIngredients.sortOrder))
    .all();

  const ingsByRecipe = new Map<string, HydratedRecipe["ingredients"]>();
  for (const row of allIngs) {
    const arr = ingsByRecipe.get(row.recipeId) ?? [];
    arr.push({
      id: row.id,
      foodId: row.foodId,
      foodName: row.foodName,
      foodBrand: row.foodBrand,
      baseUnit: (row.baseUnit === "ml" ? "ml" : "g") as "g" | "ml",
      kcalPer100: row.kcalPer100,
      abvPercent: row.abvPercent ?? null,
      defaultPortionAmount: row.defaultPortionAmount,
      allergenTags: safeParseJsonArray<string>(row.allergenTagsJson, []),
      quantity: row.quantity,
      unit: row.unit,
      foodPortionId: row.foodPortionId,
      portionLabel: row.portionLabel,
      portionAmountInBaseUnit: row.portionAmountInBaseUnit,
      notes: row.notes,
    });
    ingsByRecipe.set(row.recipeId, arr);
  }

  return allRecipes.map((r) => ({
    id: r.id,
    kind: (r.kind || "MEAL") as RecipeKind,
    title: r.title,
    description: r.description,
    instructions: r.instructions,
    servings: r.servings,
    prepMinutes: r.prepMinutes,
    cookMinutes: r.cookMinutes,
    tags: safeParseJsonArray<string>(r.tagsJson, []),
    dietTags: safeParseJsonArray<string>(r.dietTagsJson, []),
    kcalPerServing: Math.round(r.cachedKcalPerServing),
    ingredients: ingsByRecipe.get(r.id) ?? [],
  }));
}
