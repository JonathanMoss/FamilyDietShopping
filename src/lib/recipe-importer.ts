export interface ParsedIngredientLine {
  raw: string;
  quantity: number;
  unit: "g" | "kg" | "ml" | "L" | "tsp" | "tbsp" | "piece";
  ingredientQuery: string;
}

export interface ImportedRecipeData {
  title: string;
  description: string | null;
  servings: number;
  prepMinutes: number;
  cookMinutes: number;
  instructions: string;
  ingredients: ParsedIngredientLine[];
}

function parseIsoDurationMinutes(raw?: string | null): number {
  if (!raw || typeof raw !== "string") return 0;
  const hMatch = /(\d+)\s*H/i.exec(raw);
  const mMatch = /(\d+)\s*M/i.exec(raw);
  return (hMatch ? Number(hMatch[1]) * 60 : 0) + (mMatch ? Number(mMatch[1]) : 0);
}

function parseServings(raw: unknown): number {
  if (typeof raw === "number" && raw > 0) return raw;
  const str = Array.isArray(raw) ? String(raw[0] || "") : String(raw || "");
  const match = /(\d+(?:\.\d+)?)/.exec(str);
  return match ? Math.max(1, Number(match[1])) : 2;
}

function parseInstructions(raw: unknown): string {
  if (!raw) return "";
  if (typeof raw === "string") return raw.trim();
  if (Array.isArray(raw)) {
    return raw
      .map((step, idx) => {
        if (typeof step === "string") return `${idx + 1}. ${step.trim()}`;
        if (step && typeof step === "object") {
          const obj = step as { text?: string; name?: string; itemListElement?: unknown[] };
          if (obj.text) return `${idx + 1}. ${obj.text.trim()}`;
          if (Array.isArray(obj.itemListElement)) {
            return parseInstructions(obj.itemListElement);
          }
        }
        return "";
      })
      .filter(Boolean)
      .join("\n");
  }
  return "";
}

function parseFraction(numStr: string): number {
  const s = numStr
    .replace("½", "0.5")
    .replace("¼", "0.25")
    .replace("¾", "0.75")
    .replace("⅓", "0.33")
    .replace("⅔", "0.67")
    .trim();
  if (/^\d+\s+\d+\/\d+$/.test(s)) {
    const [whole, frac] = s.split(/\s+/);
    const [a, b] = frac.split("/").map(Number);
    return Number(whole) + (b ? a / b : 0);
  }
  if (/^\d+\/\d+$/.test(s)) {
    const [a, b] = s.split("/").map(Number);
    return b ? a / b : 1;
  }
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

export function parseIngredientLine(rawLine: string): ParsedIngredientLine {
  const cleaned = rawLine.replace(/\s+/g, " ").trim();
  // Match leading quantity + optional metric/kitchen unit
  const regex =
    /^(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?|[½¼¾⅓⅔])\s*(kg|g|grams?|ml|l|litres?|liters?|tbsp|tablespoons?|tsp|teaspoons?|tins?|cans?|slices?|cloves?|pieces?|breasts?|fillets?)?\b\.?\s*(?:of\s+)?(.*)$/i;

  const m = regex.exec(cleaned);
  if (!m) {
    return {
      raw: cleaned,
      quantity: 1,
      unit: "piece",
      ingredientQuery: cleaned,
    };
  }

  const quantity = parseFraction(m[1]);
  const rawUnit = (m[2] || "").toLowerCase();
  const rest = (m[3] || cleaned).trim();

  let unit: ParsedIngredientLine["unit"] = "piece";
  if (/^(g|gram|grams)$/.test(rawUnit)) unit = "g";
  else if (rawUnit === "kg") unit = "kg";
  else if (rawUnit === "ml") unit = "ml";
  else if (/^(l|litre|litres|liter|liters)$/.test(rawUnit)) unit = "L";
  else if (/^(tbsp|tablespoon|tablespoons)$/.test(rawUnit)) unit = "tbsp";
  else if (/^(tsp|teaspoon|teaspoons)$/.test(rawUnit)) unit = "tsp";

  return {
    raw: cleaned,
    quantity,
    unit,
    ingredientQuery: rest || cleaned,
  };
}

function findRecipeNode(node: unknown): Record<string, unknown> | null {
  if (!node || typeof node !== "object") return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findRecipeNode(item);
      if (found) return found;
    }
    return null;
  }
  const obj = node as Record<string, unknown>;
  const type = obj["@type"];
  const isRecipe =
    type === "Recipe" ||
    (Array.isArray(type) && type.some((t) => String(t).toLowerCase() === "recipe"));
  if (isRecipe) return obj;

  if (Array.isArray(obj["@graph"])) {
    return findRecipeNode(obj["@graph"]);
  }
  return null;
}

export function extractRecipeFromHtml(html: string): ImportedRecipeData | null {
  const scriptRegex =
    /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;

  while ((match = scriptRegex.exec(html)) !== null) {
    try {
      const json = JSON.parse(match[1].trim());
      const recipeNode = findRecipeNode(json);
      if (!recipeNode) continue;

      const title = String(recipeNode.name || "").trim();
      if (!title) continue;

      const rawIngredients = Array.isArray(recipeNode.recipeIngredient)
        ? recipeNode.recipeIngredient.map((x) => String(x || "").trim()).filter(Boolean)
        : [];

      return {
        title,
        description: recipeNode.description ? String(recipeNode.description).trim() : null,
        servings: parseServings(recipeNode.recipeYield),
        prepMinutes: parseIsoDurationMinutes(recipeNode.prepTime as string | undefined),
        cookMinutes: parseIsoDurationMinutes(recipeNode.cookTime as string | undefined),
        instructions: parseInstructions(recipeNode.recipeInstructions),
        ingredients: rawIngredients.map(parseIngredientLine),
      };
    } catch {
      // Try next JSON-LD block
    }
  }

  return null;
}
