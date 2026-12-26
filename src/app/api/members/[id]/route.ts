import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { members } from "@/db/schema";
import { canEditMember, getSessionMember, hashPassword, serializeMember } from "@/lib/auth";
import { calculateTdee } from "@/lib/domain/calories";

const updateMemberSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  avatarColor: z.string().trim().optional(),
  role: z.enum(["ADMIN", "MEMBER", "MANAGED"]).optional(),
  username: z.string().trim().min(2).max(40).nullable().optional(),
  newPassword: z.string().min(6).max(128).optional(),
  sex: z.enum(["MALE", "FEMALE", "OTHER"]).optional(),
  birthYear: z.number().int().min(1920).max(2026).optional(),
  heightCm: z.number().min(50).max(250).optional(),
  weightKg: z.number().min(8).max(300).optional(),
  activityLevel: z
    .enum(["SEDENTARY", "LIGHT", "MODERATE", "ACTIVE", "VERY_ACTIVE"])
    .optional(),
  goalType: z.enum(["LOSE", "MAINTAIN", "GAIN"]).optional(),
  goalDeltaKcal: z.number().int().min(-1500).max(1500).optional(),
  dailyKcalTarget: z.number().int().min(600).max(8000).optional(),
  manualTargetOverride: z.boolean().optional(),
  dietType: z.string().trim().optional(),
  allergies: z.array(z.string()).optional(),
  dislikes: z.array(z.string()).optional(),
  dietaryNotes: z.string().max(1000).optional(),
  fastingEnabled: z.boolean().optional(),
  fastingPreset: z.string().trim().optional(),
  eatingWindowStart: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  eatingWindowEnd: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  defaultMealSlots: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(40),
        time: z.string().regex(/^\d{2}:\d{2}$/),
      })
    )
    .optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  if (!canEditMember(actor, id)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const db = getDb();
  const existing = db.select().from(members).where(eq(members.id, id)).get();
  if (!existing) {
    return NextResponse.json({ error: "Member not found" }, { status: 404 });
  }

  const body = await req.json();
  const parsed = updateMemberSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid update" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const nextSex = (d.sex ?? existing.sex) as "MALE" | "FEMALE" | "OTHER";
  const nextBirthYear = d.birthYear ?? existing.birthYear;
  const nextHeightCm = d.heightCm ?? existing.heightCm;
  const nextWeightKg = d.weightKg ?? existing.weightKg;
  const nextActivity = (d.activityLevel ?? existing.activityLevel) as
    | "SEDENTARY"
    | "LIGHT"
    | "MODERATE"
    | "ACTIVE"
    | "VERY_ACTIVE";
  const nextGoalType = (d.goalType ?? existing.goalType) as "LOSE" | "MAINTAIN" | "GAIN";
  const nextGoalDelta = d.goalDeltaKcal ?? existing.goalDeltaKcal;
  const nextManualOverride =
    d.manualTargetOverride !== undefined
      ? d.manualTargetOverride
      : Boolean(existing.manualTargetOverride);

  const computedTdee = calculateTdee({
    sex: nextSex,
    birthYear: nextBirthYear,
    heightCm: nextHeightCm,
    weightKg: nextWeightKg,
    activityLevel: nextActivity,
    goalType: nextGoalType,
    goalDeltaKcal: nextGoalDelta,
  });

  const nextDailyTarget = nextManualOverride
    ? d.dailyKcalTarget ?? existing.dailyKcalTarget
    : computedTdee.recommendedTarget;

  const updates: Partial<typeof members.$inferInsert> = {
    name: d.name ?? existing.name,
    avatarColor: d.avatarColor ?? existing.avatarColor,
    sex: nextSex,
    birthYear: nextBirthYear,
    heightCm: nextHeightCm,
    weightKg: nextWeightKg,
    activityLevel: nextActivity,
    goalType: nextGoalType,
    goalDeltaKcal: nextGoalDelta,
    dailyKcalTarget: nextDailyTarget,
    manualTargetOverride: nextManualOverride ? 1 : 0,
    dietType: d.dietType ?? existing.dietType,
    allergiesJson: d.allergies ? JSON.stringify(d.allergies) : existing.allergiesJson,
    dislikesJson: d.dislikes ? JSON.stringify(d.dislikes) : existing.dislikesJson,
    dietaryNotes: d.dietaryNotes !== undefined ? d.dietaryNotes : existing.dietaryNotes,
    fastingEnabled:
      d.fastingEnabled !== undefined ? (d.fastingEnabled ? 1 : 0) : existing.fastingEnabled,
    fastingPreset: d.fastingPreset ?? existing.fastingPreset,
    eatingWindowStart: d.eatingWindowStart ?? existing.eatingWindowStart,
    eatingWindowEnd: d.eatingWindowEnd ?? existing.eatingWindowEnd,
    defaultMealSlotsJson: d.defaultMealSlots
      ? JSON.stringify(d.defaultMealSlots)
      : existing.defaultMealSlotsJson,
    updatedAt: Date.now(),
  };

  if (actor.role === "ADMIN" && d.role) {
    updates.role = d.role;
    if (d.role === "MANAGED") {
      updates.username = null;
      updates.passwordHash = null;
    }
  }
  if (actor.role === "ADMIN" && d.username !== undefined && updates.role !== "MANAGED") {
    updates.username = d.username ? d.username.toLowerCase() : null;
  }
  if (d.newPassword) {
    updates.passwordHash = hashPassword(d.newPassword);
  }

  db.update(members).set(updates).where(eq(members.id, id)).run();
  const updated = db.select().from(members).where(eq(members.id, id)).get()!;
  return NextResponse.json({ member: serializeMember(updated), tdee: computedTdee });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (actor.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const { id } = await context.params;
  if (id === actor.id) {
    return NextResponse.json({ error: "You cannot delete your own admin account." }, { status: 400 });
  }

  const db = getDb();
  db.delete(members).where(eq(members.id, id)).run();
  return NextResponse.json({ ok: true });
}
