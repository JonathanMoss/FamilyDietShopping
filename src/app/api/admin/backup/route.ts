import fs from "fs";
import os from "os";
import path from "path";
import { NextResponse } from "next/server";
import { getSqlite } from "@/db";
import { getSessionMember } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (actor.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const tmpFile = path.join(os.tmpdir(), `family-diet-backup-${Date.now()}.db`);
  try {
    const sqlite = getSqlite();
    await sqlite.backup(tmpFile);
    const buf = fs.readFileSync(tmpFile);
    const stamp = new Date().toISOString().slice(0, 10);
    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": "application/x-sqlite3",
        "Content-Disposition": `attachment; filename="family-diet-${stamp}.db"`,
      },
    });
  } finally {
    if (fs.existsSync(tmpFile)) {
      fs.unlinkSync(tmpFile);
    }
  }
}
