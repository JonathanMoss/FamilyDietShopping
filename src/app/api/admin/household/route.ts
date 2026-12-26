import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { householdSettings } from "@/db/schema";
import { getSessionMember } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function PATCH(req: Request) {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (actor.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const parsed = z
    .object({ householdName: z.string().trim().min(1).max(80) })
    .safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid household name" }, { status: 400 });
  }

  const db = getDb();
  db.update(householdSettings)
    .set({ householdName: parsed.data.householdName, updatedAt: Date.now() })
    .where(eq(householdSettings.id, 1))
    .run();

  return NextResponse.json({ householdName: parsed.data.householdName });
}
