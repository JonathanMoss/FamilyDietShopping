import crypto from "crypto";
import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { aisleCategories } from "@/db/schema";
import { getSessionMember } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = getDb();
  const aisles = db.select().from(aisleCategories).orderBy(asc(aisleCategories.sortOrder)).all();
  return NextResponse.json({ aisles });
}

const reorderSchema = z.object({
  aisles: z.array(
    z.object({
      id: z.string().optional(),
      name: z.string().trim().min(1).max(60),
      sortOrder: z.number().int(),
      icon: z.string().default("shopping-basket"),
    })
  ),
});

export async function PUT(req: Request) {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (actor.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const body = await req.json();
  const parsed = reorderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid aisle list" }, { status: 400 });
  }

  const db = getDb();
  for (const item of parsed.data.aisles) {
    if (item.id) {
      db.update(aisleCategories)
        .set({ name: item.name, sortOrder: item.sortOrder, icon: item.icon })
        .where(eq(aisleCategories.id, item.id))
        .run();
    } else {
      db.insert(aisleCategories)
        .values({
          id: `aisle-${crypto.randomUUID().slice(0, 8)}`,
          name: item.name,
          sortOrder: item.sortOrder,
          icon: item.icon,
        })
        .run();
    }
  }

  const updated = db.select().from(aisleCategories).orderBy(asc(aisleCategories.sortOrder)).all();
  return NextResponse.json({ aisles: updated });
}
