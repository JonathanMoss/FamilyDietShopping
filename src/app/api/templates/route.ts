import crypto from "crypto";
import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { dietTemplateItems, dietTemplates, foodPortions, foods, recipes } from "@/db/schema";
import { getSessionMember } from "@/lib/auth";
import { calculateFoodKcal } from "@/lib/domain/calories";

export const dynamic = "force-dynamic";

const templateItemSchema = z.object({
  dayOffset: z.number().int().min(0).max(6).default(0),
  mealTime: z.string().regex(/^\d{2}:\d{2}$/),
  slotLabel: z.string().trim().min(1).max(40),
  recipeId: z.string().nullable().optional(),
  foodId: z.string().nullable().optional(),
  foodPortionId: z.string().nullable().optional(),
  portionAmount: z.number().positive().nullable().optional(),
  portionUnit: z.string().nullable().optional(),
  portionMultiplier: z.number().positive().default(1),
  customTitle: z.string().nullable().optional(),
  customKcal: z.number().min(0).nullable().optional(),
});

const createTemplateSchema = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().max(400).nullable().optional(),
  durationDays: z.number().int().min(1).max(7).default(1),
  dietType: z.string().trim().nullable().optional(),
  items: z.array(templateItemSchema).min(1, "Add at least one meal to the template"),
});

export async function GET() {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = getDb();
  const allTemplates = db.select().from(dietTemplates).orderBy(asc(dietTemplates.name)).all();
  const allItems = db
    .select()
    .from(dietTemplateItems)
    .orderBy(asc(dietTemplateItems.dayOffset), asc(dietTemplateItems.mealTime))
    .all();

  const recipeMap = new Map(db.select().from(recipes).all().map((r) => [r.id, r]));
  const foodMap = new Map(db.select().from(foods).all().map((f) => [f.id, f]));
  const portionMap = new Map(db.select().from(foodPortions).all().map((p) => [p.id, p]));

  const itemsByTpl = new Map<string, Array<Record<string, unknown>>>();
  for (const item of allItems) {
    let title = item.customTitle || "Meal";
    let kcal = Math.round(item.customKcal ?? 0);
    if (item.recipeId && recipeMap.has(item.recipeId)) {
      const r = recipeMap.get(item.recipeId)!;
      title = r.title;
      kcal = Math.round(r.cachedKcalPerServing * item.portionMultiplier);
    } else if (item.foodId && foodMap.has(item.foodId)) {
      const f = foodMap.get(item.foodId)!;
      const p = item.foodPortionId ? portionMap.get(item.foodPortionId) : null;
      title = f.brand ? `${f.name} (${f.brand})` : f.name;
      kcal = calculateFoodKcal({
        kcalPer100: f.kcalPer100,
        quantity: item.portionAmount ?? f.defaultPortionAmount ?? 100,
        unit: item.portionUnit || (p ? "portion" : f.baseUnit),
        defaultPortionAmount: f.defaultPortionAmount,
        customPortionAmount: p?.amountInBaseUnit ?? null,
      });
    }

    const list = itemsByTpl.get(item.templateId) ?? [];
    list.push({
      ...item,
      title,
      kcal,
    });
    itemsByTpl.set(item.templateId, list);
  }

  const hydrated = allTemplates.map((t) => {
    const items = itemsByTpl.get(t.id) ?? [];
    const totalKcal = items.reduce((sum, i) => sum + Number(i.kcal || 0), 0);
    const avgDailyKcal = Math.round(totalKcal / Math.max(1, t.durationDays));
    return {
      ...t,
      avgDailyKcal,
      items,
    };
  });

  return NextResponse.json({ templates: hydrated });
}

export async function POST(req: Request) {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = createTemplateSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid template" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const db = getDb();
  const id = crypto.randomUUID();
  const now = Date.now();

  db.insert(dietTemplates)
    .values({
      id,
      name: d.name,
      description: d.description || null,
      durationDays: d.durationDays,
      dietType: d.dietType || null,
      targetKcal: null,
      createdByMemberId: actor.id,
      createdAt: now,
    })
    .run();

  for (const item of d.items) {
    db.insert(dietTemplateItems)
      .values({
        id: crypto.randomUUID(),
        templateId: id,
        dayOffset: Math.min(item.dayOffset, d.durationDays - 1),
        mealTime: item.mealTime,
        slotLabel: item.slotLabel,
        recipeId: item.recipeId || null,
        foodId: item.foodId || null,
        foodPortionId: item.foodPortionId || null,
        portionAmount: item.portionAmount ?? null,
        portionUnit: item.portionUnit ?? null,
        portionMultiplier: item.portionMultiplier,
        customTitle: item.customTitle || null,
        customKcal: item.customKcal ?? null,
      })
      .run();
  }

  const created = db.select().from(dietTemplates).where(eq(dietTemplates.id, id)).get();
  return NextResponse.json({ template: created }, { status: 201 });
}
