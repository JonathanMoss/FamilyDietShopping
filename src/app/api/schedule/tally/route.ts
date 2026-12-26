import crypto from "crypto";
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { recipes, scheduledMeals } from "@/db/schema";
import { canEditMember, getActiveMemberId, getSessionMember } from "@/lib/auth";
import { todayISO } from "@/lib/dates";

const tallySchema = z.object({
  memberId: z.string().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default(todayISO()),
  recipeId: z.string().min(1),
  delta: z.number().int().refine((v) => v === 1 || v === -1, "delta must be 1 or -1"),
});

export async function POST(req: Request) {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = tallySchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid tally request" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const targetMemberId = d.memberId || (await getActiveMemberId(actor));
  if (!canEditMember(actor, targetMemberId)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const db = getDb();
  const recipe = db.select().from(recipes).where(eq(recipes.id, d.recipeId)).get();
  if (!recipe) {
    return NextResponse.json({ error: "Drink/snack item not found" }, { status: 404 });
  }

  const existing = db
    .select()
    .from(scheduledMeals)
    .where(
      and(
        eq(scheduledMeals.memberId, targetMemberId),
        eq(scheduledMeals.date, d.date),
        eq(scheduledMeals.recipeId, d.recipeId),
        eq(scheduledMeals.isCounterTally, 1)
      )
    )
    .get();

  if (existing) {
    const nextCount = Math.round(existing.portionMultiplier + d.delta);
    if (nextCount <= 0) {
      db.delete(scheduledMeals).where(eq(scheduledMeals.id, existing.id)).run();
      return NextResponse.json({ count: 0 });
    }
    db.update(scheduledMeals)
      .set({ portionMultiplier: nextCount })
      .where(eq(scheduledMeals.id, existing.id))
      .run();
    return NextResponse.json({ count: nextCount, id: existing.id });
  }

  if (d.delta < 0) {
    return NextResponse.json({ count: 0 });
  }

  const id = crypto.randomUUID();
  const slotLabel =
    recipe.kind === "SNACK" ? "Snack" : recipe.kind === "ALCOHOL" ? "Drink" : "Brew / Drink";
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");

  db.insert(scheduledMeals)
    .values({
      id,
      memberId: targetMemberId,
      date: d.date,
      mealTime: `${hh}:${mm}`,
      slotLabel,
      sharedMealId: null,
      recipeId: recipe.id,
      foodId: null,
      foodPortionId: null,
      portionAmount: null,
      portionUnit: null,
      portionMultiplier: 1,
      customTitle: null,
      customKcal: null,
      isCompleted: 1,
      isLeftover: 0,
      extraCookServings: 0,
      isCounterTally: 1,
      isAdHoc: 0,
      notes: null,
      createdAt: Date.now(),
    })
    .run();

  return NextResponse.json({ count: 1, id }, { status: 201 });
}
