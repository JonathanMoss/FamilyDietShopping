import crypto from "crypto";
import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { weightLogs } from "@/db/schema";
import { canEditMember, getActiveMemberId, getSessionMember } from "@/lib/auth";
import { todayISO } from "@/lib/dates";

export const dynamic = "force-dynamic";

const createWeightSchema = z.object({
  memberId: z.string().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default(todayISO()),
  weightKg: z.number().min(8).max(300),
  notes: z.string().max(240).nullable().optional(),
});

export async function GET(req: Request) {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const memberId = searchParams.get("memberId") || (await getActiveMemberId(actor));

  const db = getDb();
  const logs = db
    .select()
    .from(weightLogs)
    .where(eq(weightLogs.memberId, memberId))
    .orderBy(asc(weightLogs.date), asc(weightLogs.createdAt))
    .all();

  return NextResponse.json({ logs });
}

export async function POST(req: Request) {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = createWeightSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid weight entry" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const targetMemberId = d.memberId || (await getActiveMemberId(actor));
  if (!canEditMember(actor, targetMemberId)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const db = getDb();
  const id = crypto.randomUUID();
  const entry = {
    id,
    memberId: targetMemberId,
    date: d.date,
    weightKg: Math.round(d.weightKg * 10) / 10,
    notes: d.notes || null,
    createdAt: Date.now(),
  };
  db.insert(weightLogs).values(entry).run();
  return NextResponse.json({ log: entry }, { status: 201 });
}

export async function DELETE(req: Request) {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const db = getDb();
  const existing = db.select().from(weightLogs).where(eq(weightLogs.id, id)).get();
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!canEditMember(actor, existing.memberId)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  db.delete(weightLogs).where(eq(weightLogs.id, id)).run();
  return NextResponse.json({ ok: true });
}
