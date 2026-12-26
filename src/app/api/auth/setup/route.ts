import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { householdSettings, members } from "@/db/schema";
import { createSession, hashPassword, hasAnyUsers } from "@/lib/auth";
import { calculateTdee } from "@/lib/domain/calories";

const setupSchema = z.object({
  householdName: z.string().trim().min(1).max(80).default("Our Family"),
  name: z.string().trim().min(1).max(60),
  username: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(/^[a-zA-Z0-9._-]+$/, "Letters, numbers, ., _, - only"),
  password: z.string().min(6).max(128),
  sex: z.enum(["MALE", "FEMALE", "OTHER"]).default("OTHER"),
  birthYear: z.number().int().min(1920).max(2025).default(1990),
  heightCm: z.number().min(50).max(250).default(175),
  weightKg: z.number().min(10).max(300).default(75),
  activityLevel: z
    .enum(["SEDENTARY", "LIGHT", "MODERATE", "ACTIVE", "VERY_ACTIVE"])
    .default("MODERATE"),
  goalType: z.enum(["LOSE", "MAINTAIN", "GAIN"]).default("MAINTAIN"),
});

export async function GET() {
  return NextResponse.json({ needsSetup: !hasAnyUsers() });
}

export async function POST(req: Request) {
  if (hasAnyUsers()) {
    return NextResponse.json({ error: "Setup has already been completed." }, { status: 400 });
  }

  try {
    const body = await req.json();
    const parsed = setupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const now = Date.now();
    const id = crypto.randomUUID();
    const tdee = calculateTdee({
      sex: data.sex,
      birthYear: data.birthYear,
      heightCm: data.heightCm,
      weightKg: data.weightKg,
      activityLevel: data.activityLevel,
      goalType: data.goalType,
    });

    const db = getDb();
    db.update(householdSettings)
      .set({ householdName: data.householdName, updatedAt: now })
      .where(eq(householdSettings.id, 1))
      .run();

    db.insert(members)
      .values({
        id,
        name: data.name,
        avatarColor: "#0f766e",
        role: "ADMIN",
        username: data.username.toLowerCase(),
        passwordHash: hashPassword(data.password),
        sex: data.sex,
        birthYear: data.birthYear,
        heightCm: data.heightCm,
        weightKg: data.weightKg,
        activityLevel: data.activityLevel,
        goalType: data.goalType,
        goalDeltaKcal: data.goalType === "LOSE" ? -400 : data.goalType === "GAIN" ? 300 : 0,
        dailyKcalTarget: tdee.recommendedTarget,
        manualTargetOverride: 0,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    await createSession(id);
    return NextResponse.json({ ok: true, memberId: id });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to initialize household" },
      { status: 500 }
    );
  }
}
