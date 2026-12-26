import crypto from "crypto";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { recipes, scheduledMeals, sharedMeals } from "@/db/schema";
import { getSessionMember } from "@/lib/auth";

const createSharedMealSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  mealTime: z.string().regex(/^\d{2}:\d{2}$/),
  slotLabel: z.string().trim().min(1).max(40).default("Dinner"),
  recipeId: z.string().min(1),
  titleOverride: z.string().trim().max(120).nullable().optional(),
  notes: z.string().max(400).nullable().optional(),
  participants: z
    .array(
      z.object({
        memberId: z.string().min(1),
        portionMultiplier: z.number().positive().max(10).default(1),
      })
    )
    .min(1, "Select at least one family member"),
});

export async function POST(req: Request) {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const parsed = createSharedMealSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid shared meal" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const db = getDb();
  const recipe = db.select().from(recipes).where(eq(recipes.id, d.recipeId)).get();
  if (!recipe) {
    return NextResponse.json({ error: "Recipe not found" }, { status: 404 });
  }

  const sharedId = crypto.randomUUID();
  const now = Date.now();

  db.insert(sharedMeals)
    .values({
      id: sharedId,
      date: d.date,
      mealTime: d.mealTime,
      slotLabel: d.slotLabel,
      recipeId: recipe.id,
      title: d.titleOverride || recipe.title,
      notes: d.notes || null,
      createdByMemberId: actor.id,
      createdAt: now,
    })
    .run();

  for (const p of d.participants) {
    db.insert(scheduledMeals)
      .values({
        id: crypto.randomUUID(),
        memberId: p.memberId,
        date: d.date,
        mealTime: d.mealTime,
        slotLabel: d.slotLabel,
        sharedMealId: sharedId,
        recipeId: recipe.id,
        foodId: null,
        foodPortionId: null,
        portionAmount: null,
        portionUnit: null,
        portionMultiplier: p.portionMultiplier,
        customTitle: d.titleOverride || null,
        customKcal: null,
        isCompleted: 0,
        notes: d.notes || null,
        createdAt: now,
      })
      .run();
  }

  return NextResponse.json({ sharedMealId: sharedId }, { status: 201 });
}
