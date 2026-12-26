import crypto from "crypto";
import { NextResponse } from "next/server";
import { and, eq, gte, lte } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { dietTemplateItems, dietTemplates, scheduledMeals } from "@/db/schema";
import { canEditMember, getActiveMemberId, getSessionMember } from "@/lib/auth";
import { addDaysISO } from "@/lib/dates";

const applySchema = z.object({
  memberId: z.string().optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  replaceExisting: z.boolean().default(false),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const parsed = applySchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const targetMemberId = parsed.data.memberId || (await getActiveMemberId(actor));
  if (!canEditMember(actor, targetMemberId)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const db = getDb();
  const tpl = db.select().from(dietTemplates).where(eq(dietTemplates.id, id)).get();
  if (!tpl) return NextResponse.json({ error: "Template not found" }, { status: 404 });

  const items = db
    .select()
    .from(dietTemplateItems)
    .where(eq(dietTemplateItems.templateId, id))
    .all();

  const endDate = addDaysISO(parsed.data.startDate, Math.max(0, tpl.durationDays - 1));
  if (parsed.data.replaceExisting) {
    db.delete(scheduledMeals)
      .where(
        and(
          eq(scheduledMeals.memberId, targetMemberId),
          gte(scheduledMeals.date, parsed.data.startDate),
          lte(scheduledMeals.date, endDate)
        )
      )
      .run();
  }

  const now = Date.now();
  for (const item of items) {
    const targetDate = addDaysISO(parsed.data.startDate, item.dayOffset);
    db.insert(scheduledMeals)
      .values({
        id: crypto.randomUUID(),
        memberId: targetMemberId,
        date: targetDate,
        mealTime: item.mealTime,
        slotLabel: item.slotLabel,
        sharedMealId: null,
        recipeId: item.recipeId,
        foodId: item.foodId,
        foodPortionId: item.foodPortionId,
        portionAmount: item.portionAmount,
        portionUnit: item.portionUnit,
        portionMultiplier: item.portionMultiplier,
        customTitle: item.customTitle,
        customKcal: item.customKcal,
        isCompleted: 0,
        notes: null,
        createdAt: now,
      })
      .run();
  }

  return NextResponse.json({ applied: items.length, startDate: parsed.data.startDate, endDate });
}
