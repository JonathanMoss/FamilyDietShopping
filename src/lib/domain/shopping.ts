export interface ShoppingSourceInput {
  foodId: string | null;
  foodName: string;
  brand?: string | null;
  baseUnit: "g" | "ml";
  quantity: number;
  unit: string; // g | kg | ml | L | tsp | tbsp | piece | portion
  defaultPortionLabel?: string | null;
  defaultPortionAmount?: number | null;
  customPortionAmount?: number | null;
  aisleCategoryId?: string | null;
  aisleSortOrder?: number;
  isPantryStaple?: boolean;
  estimatedPriceGbp?: number | null;
  packSizeBase?: number | null;
  sourceLabel: string; // e.g. "Tue Dinner (Shared ×2.5)" or "Mon Breakfast (Alex)"
}

export interface AggregatedShoppingItem {
  key: string;
  foodId: string | null;
  displayName: string;
  brand: string | null;
  quantity: number;
  unit: "g" | "ml" | "piece";
  displayQuantity: string;
  aisleCategoryId: string | null;
  aisleSortOrder: number;
  isPantryStaple: boolean;
  estimatedCostGbp: number | null;
  sourceBreakdown: string[];
}

type UnitFamily = "g" | "ml" | "piece";

function normalizeUnit(input: ShoppingSourceInput): {
  family: UnitFamily;
  baseQuantity: number;
} {
  const q = Math.max(0, Number.isFinite(input.quantity) ? input.quantity : 0);
  switch (input.unit) {
    case "g":
      return { family: "g", baseQuantity: q };
    case "kg":
      return { family: "g", baseQuantity: q * 1000 };
    case "ml":
      return { family: "ml", baseQuantity: q };
    case "L":
      return { family: "ml", baseQuantity: q * 1000 };
    case "tsp":
      return { family: "ml", baseQuantity: q * 5 };
    case "tbsp":
      return { family: "ml", baseQuantity: q * 15 };
    case "portion": {
      const amount = input.customPortionAmount ?? input.defaultPortionAmount;
      if (amount && amount > 0) {
        return { family: input.baseUnit, baseQuantity: q * amount };
      }
      return { family: "piece", baseQuantity: q };
    }
    case "piece":
    default: {
      if (input.customPortionAmount && input.customPortionAmount > 0) {
        return { family: input.baseUnit, baseQuantity: q * input.customPortionAmount };
      }
      return { family: "piece", baseQuantity: q };
    }
  }
}

function formatNumber(n: number, maxDecimals = 2): string {
  const factor = Math.pow(10, maxDecimals);
  const rounded = Math.round(n * factor) / factor;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

export function formatMetricDisplayQuantity(params: {
  quantity: number;
  unit: UnitFamily;
  defaultPortionLabel?: string | null;
  defaultPortionAmount?: number | null;
}): string {
  const { quantity, unit, defaultPortionLabel, defaultPortionAmount } = params;
  let primary: string;
  if (unit === "g") {
    primary =
      quantity >= 1000
        ? `${formatNumber(quantity / 1000, 2)} kg`
        : `${formatNumber(quantity, quantity < 10 ? 1 : 0)} g`;
  } else if (unit === "ml") {
    primary =
      quantity >= 1000
        ? `${formatNumber(quantity / 1000, 2)} L`
        : `${formatNumber(quantity, quantity < 10 ? 1 : 0)} ml`;
  } else {
    const rounded = formatNumber(quantity, 1);
    primary = `${rounded} ${quantity === 1 ? "piece" : "pieces"}`;
  }

  // Optional pack/portion hint when the food has a named default portion (e.g., "450 g (~3 × 1 pot)")
  if (
    (unit === "g" || unit === "ml") &&
    defaultPortionLabel &&
    defaultPortionAmount &&
    defaultPortionAmount > 0
  ) {
    const packs = quantity / defaultPortionAmount;
    if (packs >= 0.5) {
      const packStr = formatNumber(packs, 1);
      return `${primary} (~${packStr} × ${defaultPortionLabel})`;
    }
  }

  return primary;
}

export function aggregateShoppingItems(
  inputs: ShoppingSourceInput[]
): AggregatedShoppingItem[] {
  const buckets = new Map<
    string,
    {
      foodId: string | null;
      displayName: string;
      brand: string | null;
      quantity: number;
      unit: UnitFamily;
      defaultPortionLabel?: string | null;
      defaultPortionAmount?: number | null;
      aisleCategoryId: string | null;
      aisleSortOrder: number;
      isPantryStaple: boolean;
      estimatedPriceGbp: number | null;
      packSizeBase: number | null;
      sources: Set<string>;
    }
  >();

  for (const input of inputs) {
    if (input.quantity <= 0) continue;
    const { family, baseQuantity } = normalizeUnit(input);
    const idKey = input.foodId
      ? `food:${input.foodId}`
      : `name:${input.foodName.trim().toLowerCase()}|${(input.brand || "").trim().toLowerCase()}`;
    const key = `${idKey}:${family}`;

    const existing = buckets.get(key);
    if (existing) {
      existing.quantity += baseQuantity;
      existing.sources.add(input.sourceLabel);
    } else {
      buckets.set(key, {
        foodId: input.foodId,
        displayName: input.foodName.trim(),
        brand: input.brand?.trim() || null,
        quantity: baseQuantity,
        unit: family,
        defaultPortionLabel: input.defaultPortionLabel,
        defaultPortionAmount: input.defaultPortionAmount,
        aisleCategoryId: input.aisleCategoryId ?? null,
        aisleSortOrder: input.aisleSortOrder ?? 999,
        isPantryStaple: Boolean(input.isPantryStaple),
        estimatedPriceGbp: input.estimatedPriceGbp ?? null,
        packSizeBase: input.packSizeBase ?? null,
        sources: new Set([input.sourceLabel]),
      });
    }
  }

  const results: AggregatedShoppingItem[] = [];
  for (const [key, b] of buckets.entries()) {
    let estimatedCostGbp: number | null = null;
    if (b.estimatedPriceGbp && b.estimatedPriceGbp > 0) {
      if (b.packSizeBase && b.packSizeBase > 0) {
        const packsNeeded = Math.max(1, Math.ceil(b.quantity / b.packSizeBase));
        estimatedCostGbp = Math.round(packsNeeded * b.estimatedPriceGbp * 100) / 100;
      } else {
        estimatedCostGbp = Math.round(b.estimatedPriceGbp * 100) / 100;
      }
    }

    results.push({
      key,
      foodId: b.foodId,
      displayName: b.displayName,
      brand: b.brand,
      quantity: Math.round(b.quantity * 100) / 100,
      unit: b.unit,
      displayQuantity: formatMetricDisplayQuantity({
        quantity: b.quantity,
        unit: b.unit,
        defaultPortionLabel: b.defaultPortionLabel,
        defaultPortionAmount: b.defaultPortionAmount,
      }),
      aisleCategoryId: b.aisleCategoryId,
      aisleSortOrder: b.aisleSortOrder,
      isPantryStaple: b.isPantryStaple,
      estimatedCostGbp,
      sourceBreakdown: Array.from(b.sources),
    });
  }

  results.sort((a, b) => {
    if (a.aisleSortOrder !== b.aisleSortOrder) {
      return a.aisleSortOrder - b.aisleSortOrder;
    }
    return a.displayName.localeCompare(b.displayName);
  });

  return results;
}
