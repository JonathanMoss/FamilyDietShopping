import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionMember } from "@/lib/auth";
import { extractRecipeFromHtml } from "@/lib/recipe-importer";
import { listHydratedFoods } from "@/lib/server/recipes";

const bodySchema = z.object({
  url: z.string().trim().url("Please enter a valid recipe URL (https://...)"),
});

function isSafeExternalUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== "http:" && u.protocol !== "https:") return false;
    const host = u.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host.startsWith("169.254.") ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host.endsWith(".local")
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function matchFoodId(
  query: string,
  foods: ReturnType<typeof listHydratedFoods>
): { foodId: string | null; matchedName: string | null } {
  const q = query.toLowerCase().replace(/[^a-z0-9\s]/g, " ");
  const qWords = q.split(/\s+/).filter((w) => w.length >= 3);
  if (qWords.length === 0) return { foodId: null, matchedName: null };

  let bestScore = 0;
  let bestFood: (typeof foods)[number] | null = null;

  for (const f of foods) {
    const fname = `${f.name} ${f.brand || ""}`.toLowerCase();
    let score = 0;
    for (const w of qWords) {
      if (fname.includes(w)) score += 2;
      else if (w.endsWith("s") && fname.includes(w.slice(0, -1))) score += 1.5;
    }
    if (fname.includes(q.trim())) score += 4;
    if (score > bestScore) {
      bestScore = score;
      bestFood = f;
    }
  }

  if (bestFood && bestScore >= 2) {
    return { foodId: bestFood.id, matchedName: bestFood.name };
  }
  return { foodId: null, matchedName: null };
}

export async function POST(req: Request) {
  const actor = await getSessionMember();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = bodySchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid URL" },
      { status: 400 }
    );
  }

  if (!isSafeExternalUrl(parsed.data.url)) {
    return NextResponse.json(
      { error: "Only public http/https recipe URLs are supported." },
      { status: 400 }
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);

  try {
    const res = await fetch(parsed.data.url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; FamilyDietShopping/1.0; +https://localhost)",
        Accept: "text/html,application/xhtml+xml",
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      return NextResponse.json(
        { error: `Recipe site responded with status ${res.status}.` },
        { status: 422 }
      );
    }
    const html = await res.text();
    const extracted = extractRecipeFromHtml(html);
    if (!extracted) {
      return NextResponse.json(
        {
          error:
            "No structured recipe data (schema.org/Recipe) was found on that page. Try BBC Good Food, Pinch of Nom, Tesco Real Food, or enter manually.",
        },
        { status: 422 }
      );
    }

    const catalog = listHydratedFoods();
    const matchedIngredients = extracted.ingredients.map((ing) => {
      const m = matchFoodId(ing.ingredientQuery, catalog);
      return {
        ...ing,
        matchedFoodId: m.foodId,
        matchedFoodName: m.matchedName,
      };
    });

    return NextResponse.json({
      recipe: {
        ...extracted,
        ingredients: matchedIngredients,
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error && err.name === "AbortError"
            ? "Timed out fetching that recipe URL."
            : "Could not fetch that recipe URL.",
      },
      { status: 502 }
    );
  } finally {
    clearTimeout(timeout);
  }
}
