import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { members } from "@/db/schema";
import { getSessionMember, hashPassword, serializeMember } from "@/lib/auth";
import { calculateTdee } from "@/lib/domain/calories";

export const dynamic = "force-dynamic";

const createMemberSchema = z.object({
  name: z.string().trim().min(1).max(60),
  avatarColor: z.string().trim().default("#0284c7"),
  role: z.enum(["ADMIN", "MEMBER", "MANAGED"]).default("MEMBER"),
  username: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9._-]+$/, "Invalid username characters")
    .optional()
    .nullable(),
  password: z.string().min(6).max(128).optional().nullable(),
  sex: z.enum(["MALE", "FEMALE", "OTHER"]).default("OTHER"),
  birthYear: z.number().int().min(1920).max(2026).default(1995),
  heightCm: z.number().min(50).max(250).default(165),
  weightKg: z.number().min(8).max(300).default(65),
  activityLevel: z
    .enum(["SEDENTARY", "LIGHT", "MODERATE", "ACTIVE", "VERY_ACTIVE"])
    .default("MODERATE"),
  goalType: z.enum(["LOSE", "MAINTAIN", "GAIN"]).default("MAINTAIN"),
  goalDeltaKcal: z.number().int().min(-1500).max(1500).default(0),
  dietType: z.string().trim().default("OMNIVORE"),
  allergies: z.array(z.string()).default([]),
  dislikes: z.array(z.string()).default([]),
});

export async function GET() {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = getDb();
  const rows = db.select().from(members).all();
  return NextResponse.json({ members: rows.map(serializeMember) });
}

export async function POST(req: Request) {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (actor.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  try {
    const body = await req.json();
    const parsed = createMemberSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid member details" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    if (d.role !== "MANAGED") {
      if (!d.username || !d.password) {
        return NextResponse.json(
          { error: "Username and password are required for non-managed accounts." },
          { status: 400 }
        );
      }
    }

    const db = getDb();
    const normalizedUsername = d.role === "MANAGED" ? null : d.username?.toLowerCase() || null;
    if (normalizedUsername) {
      const existing = db
        .select({ id: members.id })
        .from(members)
        .where(eq(members.username, normalizedUsername))
        .get();
      if (existing) {
        return NextResponse.json({ error: "Username is already taken." }, { status: 409 });
      }
    }

    const tdee = calculateTdee({
      sex: d.sex,
      birthYear: d.birthYear,
      heightCm: d.heightCm,
      weightKg: d.weightKg,
      activityLevel: d.activityLevel,
      goalType: d.goalType,
      goalDeltaKcal: d.goalDeltaKcal,
    });

    const now = Date.now();
    const id = crypto.randomUUID();
    db.insert(members)
      .values({
        id,
        name: d.name,
        avatarColor: d.avatarColor,
        role: d.role,
        username: normalizedUsername,
        passwordHash: d.role === "MANAGED" || !d.password ? null : hashPassword(d.password),
        sex: d.sex,
        birthYear: d.birthYear,
        heightCm: d.heightCm,
        weightKg: d.weightKg,
        activityLevel: d.activityLevel,
        goalType: d.goalType,
        goalDeltaKcal: d.goalDeltaKcal,
        dailyKcalTarget: tdee.recommendedTarget,
        manualTargetOverride: 0,
        dietType: d.dietType,
        allergiesJson: JSON.stringify(d.allergies),
        dislikesJson: JSON.stringify(d.dislikes),
        createdAt: now,
        updatedAt: now,
      })
      .run();

    const created = db.select().from(members).where(eq(members.id, id)).get()!;
    return NextResponse.json({ member: serializeMember(created) }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create member" },
      { status: 500 }
    );
  }
}
