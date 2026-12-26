import crypto from "crypto";
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { dailyHydration } from "@/db/schema";
import { canEditMember, getActiveMemberId, getSessionMember } from "@/lib/auth";
import { todayISO } from "@/lib/dates";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const memberId = searchParams.get("memberId") || (await getActiveMemberId(actor));
  const date = searchParams.get("date") || todayISO();

  const db = getDb();
  const row = db
    .select()
    .from(dailyHydration)
    .where(and(eq(dailyHydration.memberId, memberId), eq(dailyHydration.date, date)))
    .get();

  return NextResponse.json({
    waterGlasses: row?.waterGlasses ?? 0,
    waterGoal: row?.waterGoal ?? 8,
    date,
  });
}

const putSchema = z.object({
  memberId: z.string().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default(todayISO()),
  waterGlasses: z.number().int().min(0).max(40),
  waterGoal: z.number().int().min(1).max(30).optional(),
});

export async function PUT(req: Request) {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = putSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid hydration update" }, { status: 400 });
  }

  const d = parsed.data;
  const targetMemberId = d.memberId || (await getActiveMemberId(actor));
  if (!canEditMember(actor, targetMemberId)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const db = getDb();
  const existing = db
    .select()
    .from(dailyHydration)
    .where(and(eq(dailyHydration.memberId, targetMemberId), eq(dailyHydration.date, d.date)))
    .get();

  const now = Date.now();
  if (existing) {
    db.update(dailyHydration)
      .set({
        waterGlasses: d.waterGlasses,
        waterGoal: d.waterGoal ?? existing.waterGoal,
        updatedAt: now,
      })
      .where(eq(dailyHydration.id, existing.id))
      .run();
    return NextResponse.json({
      waterGlasses: d.waterGlasses,
      waterGoal: d.waterGoal ?? existing.waterGoal,
      date: d.date,
    });
  }

  const goal = d.waterGoal ?? 8;
  db.insert(dailyHydration)
    .values({
      id: crypto.randomUUID(),
      memberId: targetMemberId,
      date: d.date,
      waterGlasses: d.waterGlasses,
      waterGoal: goal,
      updatedAt: now,
    })
    .run();

  return NextResponse.json({ waterGlasses: d.waterGlasses, waterGoal: goal, date: d.date });
}
