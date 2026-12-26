export type LookupRegion = "uk_first" | "uk_only" | "global";

export interface SuggestedPortion {
  label: string;
  amountInBaseUnit: number;
  isDefault?: boolean;
}

export interface ExternalFoodResult {
  externalId: string;
  source: "OPEN_FOOD_FACTS" | "USDA";
  name: string;
  brand: string | null;
  stores?: string[];
  kcalPer100: number;
  baseUnit: "g" | "ml";
  defaultPortionLabel: string | null;
  defaultPortionAmount: number | null;
  suggestedPortions: SuggestedPortion[];
  allergenTags: string[];
  isUK?: boolean;
  isBrandMatch?: boolean;
  packSize?: string | null;
  imageUrl?: string | null;
  suggestedAisleCategoryId?: string | null;
}

export interface SmartSearchOptions {
  query?: string;
  keywords?: string[];
  brandOrStore?: string;
  region?: LookupRegion;
}

export interface SmartSearchResponse {
  results: ExternalFoodResult[];
  appliedBrand: string | null;
  appliedKeywords: string[];
  exactBrandMatches: number;
}

const KNOWN_UK_STORES: Record<string, string> = {
  aldi: "aldi",
  lidl: "lidl",
  tesco: "tesco",
  sainsburys: "sainsbury",
  "sainsbury's": "sainsbury",
  sainsbury: "sainsbury",
  asda: "asda",
  morrisons: "morrisons",
  waitrose: "waitrose",
  "m&s": "marks",
  ms: "marks",
  marks: "marks",
  "co-op": "co-op",
  coop: "co-op",
  iceland: "iceland",
  ocado: "ocado",
  greggs: "greggs",
  costco: "costco",
};

export function extractUkStoreAndKeywords(params: {
  query?: string;
  keywords?: string[];
  brandOrStore?: string;
}): { brand: string | null; keywords: string[] } {
  let brand = sanitizeLuceneQuery(params.brandOrStore || "").toLowerCase() || null;
  const rawTokens: string[] = [];

  if (Array.isArray(params.keywords)) {
    for (const k of params.keywords) {
      const clean = sanitizeLuceneQuery(k);
      if (clean) rawTokens.push(...clean.split(" "));
    }
  }
  if (params.query) {
    const clean = sanitizeLuceneQuery(params.query);
    if (clean) rawTokens.push(...clean.split(" "));
  }

  const remaining: string[] = [];
  for (const tok of rawTokens) {
    const low = tok.toLowerCase();
    if (!brand && KNOWN_UK_STORES[low] && rawTokens.length > 1) {
      brand = KNOWN_UK_STORES[low];
    } else if (low.length >= 1) {
      remaining.push(tok);
    }
  }

  // Deduplicate keywords preserving order
  const seen = new Set<string>();
  const uniqueKeywords: string[] = [];
  for (const w of remaining) {
    const key = w.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      uniqueKeywords.push(w);
    }
  }

  return { brand, keywords: uniqueKeywords };
}

const OFF_HEADERS = {
  "User-Agent": "FamilyDietShopping/1.0 (self-hosted homeserver)",
  Accept: "application/json",
};

export function sanitizeLuceneQuery(raw: string): string {
  return raw
    .replace(/[+\-&|!(){}[\]^"~*?:\\/]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function formatBrandName(raw?: string | string[] | null): string | null {
  if (!raw) return null;
  const first = Array.isArray(raw) ? raw[0] : raw.split(",")[0];
  if (!first) return null;
  let cleaned = first.replace(/^[a-z]{2}:/i, "").trim();
  if (!cleaned) return null;

  // Handle common slugified brand forms like "kellogg-s", "sainsbury-s", "marks-spencer"
  if (/^[a-z0-9-]+$/.test(cleaned)) {
    cleaned = cleaned
      .replace(/-s\b/g, "'s")
      .replace(/-/g, " ")
      .replace(/(^|\s)\w/g, (c) => c.toUpperCase());
  } else if (cleaned === cleaned.toUpperCase() && cleaned.length > 3) {
    cleaned = cleaned.toLowerCase().replace(/(^|\s)\w/g, (c) => c.toUpperCase());
  }
  return cleaned;
}

export function suggestAisleFromCategories(categories?: string[]): string {
  const joined = (categories || []).join(" ").toLowerCase();
  if (/sausage|meat|poultry|chicken|beef|pork|bacon|ham|fish|salmon|seafood/.test(joined)) {
    return "aisle-meat";
  }
  if (/dairy|milk|yogurt|yoghurt|cheese|butter|egg|cream/.test(joined)) {
    return "aisle-dairy";
  }
  if (/bread|bakery|bagel|croissant|roll|wrap|tortilla|crumpet/.test(joined)) {
    return "aisle-bakery";
  }
  if (/frozen|ice-cream/.test(joined)) {
    return "aisle-frozen";
  }
  if (/fruit|vegetable|salad|produce|fresh-herb|potato/.test(joined)) {
    return "aisle-produce";
  }
  if (/beverage|drink|juice|soda|water|tea|coffee|squash/.test(joined)) {
    return "aisle-beverages";
  }
  if (/canned|tinned|jarred|soup|baked-beans/.test(joined)) {
    return "aisle-canned";
  }
  if (/sauce|oil|spice|condiment|vinegar|ketchup|mayonnaise|dressing/.test(joined)) {
    return "aisle-spices";
  }
  if (/cereal|flake|oat|pasta|rice|grain|flour|biscuit|snack|crisp|chocolate|nut/.test(joined)) {
    return "aisle-pantry";
  }
  return "aisle-other";
}

function parseServingSize(
  raw?: string | number | null,
  servingQuantity?: number | string | null,
  productUnit?: string | null
): {
  label: string | null;
  amount: number | null;
  unit: "g" | "ml";
} {
  const fallbackUnit: "g" | "ml" =
    (productUnit || "").toLowerCase() === "ml" || (productUnit || "").toLowerCase() === "l"
      ? "ml"
      : "g";

  if (raw) {
    const str = String(raw).trim();
    const match = /(\d+(?:\.\d+)?)\s*(ml|g)\b/i.exec(str);
    if (match) {
      const unit = match[2].toLowerCase() === "ml" ? "ml" : "g";
      return {
        label: str.length <= 45 ? str : `1 serving (${match[1]} ${unit})`,
        amount: Number(match[1]),
        unit,
      };
    }
  }

  const numQty = Number(servingQuantity);
  if (Number.isFinite(numQty) && numQty > 0) {
    return {
      label: `1 serving (${numQty}${fallbackUnit})`,
      amount: numQty,
      unit: fallbackUnit,
    };
  }

  return { label: null, amount: null, unit: fallbackUnit };
}

function cleanAllergenTags(tags?: string[]): string[] {
  if (!Array.isArray(tags)) return [];
  return Array.from(
    new Set(
      tags
        .map((t) => t.replace(/^[a-z]{2}:/i, "").replace(/-/g, " ").trim().toLowerCase())
        .filter(Boolean)
    )
  ).slice(0, 8);
}

interface RawOffProduct {
  code?: string;
  product_name?: string;
  product_name_en?: string;
  brands?: string | string[];
  stores?: string | string[];
  nutriments?: Record<string, number | string>;
  serving_size?: string;
  serving_quantity?: number | string;
  quantity?: string;
  product_quantity_unit?: string;
  allergens?: string[];
  allergens_tags?: string[];
  countries?: string[];
  countries_tags?: string[];
  categories?: string[];
  categories_tags?: string[];
  image_front_small_url?: string;
  image_small_url?: string;
  image_front_thumb_url?: string;
  image_thumb_url?: string;
  image_url?: string;
}

export function suggestPortionsForProduct(params: {
  name: string;
  categories?: string[];
  baseUnit: "g" | "ml";
  defaultPortionLabel?: string | null;
  defaultPortionAmount?: number | null;
}): SuggestedPortion[] {
  const nameLower = params.name.toLowerCase();
  const catTags = (params.categories || []).map((c) => c.toLowerCase().replace(/^[a-z]{2}:/, ""));
  // Exclude the overly broad umbrella tag "plant-based-foods-and-beverages" so solid foods never match "beverages"
  const specificCats = catTags.filter((c) => c !== "plant-based-foods-and-beverages");
  const text = `${nameLower} ${specificCats.join(" ")}`;
  const list: SuggestedPortion[] = [];

  const addUnique = (label: string, amount: number, isDefault = false) => {
    const rounded = Math.round(amount * 10) / 10;
    if (rounded <= 0) return;
    if (
      list.some(
        (p) =>
          p.label.toLowerCase() === label.toLowerCase() ||
          Math.abs(p.amountInBaseUnit - rounded) < 1
      )
    ) {
      return;
    }
    list.push({ label, amountInBaseUnit: rounded, isDefault });
  };

  // 1. Packet serving from Open Food Facts / USDA
  if (params.defaultPortionAmount && params.defaultPortionAmount > 0) {
    const label = params.defaultPortionLabel || "1 serving";
    addUnique(label, params.defaultPortionAmount, true);

    // If packet serving is multi-item like "2 sausages (103 g)" or "2 crumpets (110 g)", also derive 1 item
    const multiMatch = /^(\d+)\s+([a-zA-Z-]+)\b/.exec(label.trim());
    if (multiMatch) {
      const count = Number(multiMatch[1]);
      if (count >= 2 && count <= 10) {
        const singular = multiMatch[2].replace(/s$/i, "");
        addUnique(`1 ${singular}`, params.defaultPortionAmount / count, false);
      }
    }
  }

  // 2. Alcoholic drinks
  if (/\b(whiskey|whisky|bourbon|gin|vodka|rum|brandy|tequila|liqueur)\b|jack daniel/.test(text)) {
    addUnique("Single (25ml)", 25, list.length === 0);
    addUnique("Double (50ml)", 50, false);
    return list;
  }
  if (/\b(wine|prosecco|champagne|cider)\b/.test(text) && !/vinegar|sauce|crisps/.test(nameLower)) {
    addUnique("Small glass (125ml)", 125, false);
    addUnique("Medium glass (175ml)", 175, list.length === 0);
    addUnique("Large glass (250ml)", 250, false);
    return list;
  }
  if (/\b(beer|lager|ale|stout|guinness|ipa)\b/.test(text) && !/battered|steak|pie|crisps/.test(nameLower)) {
    addUnique("1 bottle (330ml)", 330, list.length === 0);
    addUnique("1 can (440ml)", 440, false);
    addUnique("1 pint (568ml)", 568, false);
    return list;
  }

  // 3. Individual baked goods (before sliced bread & before drinks!)
  if (/\bcrumpets?\b/.test(text)) {
    const single = params.defaultPortionAmount && params.defaultPortionAmount <= 75
      ? params.defaultPortionAmount
      : 55;
    addUnique("1 crumpet", single, list.length === 0);
    addUnique("2 crumpets", single * 2, false);
    return list;
  }
  if (/\bbagels?\b/.test(text)) {
    addUnique("1 bagel", 85, list.length === 0);
    addUnique("Half bagel", 42.5, false);
    return list;
  }
  if (/\bcroissants?\b/.test(text)) {
    addUnique("1 croissant", 55, list.length === 0);
    addUnique("2 croissants", 110, false);
    return list;
  }
  if (/\bmuffins?\b/.test(text)) {
    addUnique("1 muffin", 65, list.length === 0);
    return list;
  }
  if (/\b(wrap|wraps|tortilla|tortillas|pitta|pita|naan|flatbread)\b/.test(text)) {
    addUnique("1 wrap / flatbread", 62, list.length === 0);
    return list;
  }
  if (/\b(pancakes?|waffles?|scotch pancakes?)\b/.test(text)) {
    addUnique("1 piece", 40, list.length === 0);
    addUnique("2 pieces", 80, false);
    return list;
  }
  if (/\b(bread rolls?|baps?|burger buns?|hot dog rolls?|teacakes?)\b/.test(text)) {
    addUnique("1 roll / bun", 60, list.length === 0);
    return list;
  }

  // 4. Sliced bread & loaves
  if (/\b(bread|loaf|toast|sourdough)\b|hovis|kingsmill/.test(text) && !/crumb|stick|pudding/.test(nameLower)) {
    addUnique("1 medium slice", 38, list.length === 0);
    addUnique("1 thick slice", 44, false);
    addUnique("2 slices", 80, false);
    return list;
  }

  // 5. Cereals, oats, granola
  if (/cereal|flake|special k|cornflake|granola|muesli|porridge|\boats?\b|bran|weetabix|shreddies/.test(text) && !/oat\s*(milk|drink)/.test(nameLower)) {
    addUnique("1 small bowl", 30, list.length === 0);
    addUnique("1 average bowl", 45, list.length === 0);
    addUnique("1 large bowl", 60, false);
    return list;
  }

  // 6. Brew powders / sugars / creamers
  if (/coffee-mate|creamer|whitener|\bsugar\b|sweetener|cocoa|coffee powder|instant coffee/.test(nameLower)) {
    addUnique("1 tsp", 4, list.length === 0);
    addUnique("1 tbsp", 12, false);
    return list;
  }

  // 7. Sausage rolls, sausages, sliced meats, cheeses, cakes, pizza
  if (/\bsausage\s+rolls?\b/.test(text)) {
    const single =
      params.defaultPortionAmount && params.defaultPortionAmount <= 90
        ? params.defaultPortionAmount
        : 60;
    addUnique("1 sausage roll", single, list.length === 0);
    addUnique("2 sausage rolls", single * 2, false);
    return list;
  }
  if (/\b(sausage|sausages|banger|frankfurter|chipolata)\b/.test(text)) {
    addUnique("1 sausage", 50, list.length === 0);
    addUnique("2 sausages", 100, false);
    return list;
  }
  if (/\b(cheese|cheddar|mozzarella|ham|bacon|salami)\b/.test(nameLower) && !/crisp|sauce|flavour|pizza/.test(nameLower)) {
    addUnique("1 slice", 25, list.length === 0);
    addUnique("1 serving", 30, false);
    addUnique("2 slices", 50, false);
    return list;
  }
  if (/\b(cake|pie|tart|brownie|flapjack|pizza|quiche|cheesecake)\b/.test(nameLower)) {
    addUnique("1 slice", 80, list.length === 0);
    addUnique("1 generous slice", 120, false);
    return list;
  }

  // 8. Bowl meals & yogurts
  if (/\b(soup|stew|curry|chilli|chili|pasta|noodle|rice|beans|risotto|salad)\b/.test(nameLower)) {
    addUnique("1 serving", 150, list.length === 0);
    addUnique("1 average bowl", 250, false);
    addUnique("1 large bowl", 350, false);
    return list;
  }
  if (/\b(yogurt|yoghurt|ice cream|custard|pudding|dessert|mousse)\b/.test(nameLower)) {
    addUnique("1 pot / serving", 125, list.length === 0);
    addUnique("1 average bowl", 150, false);
    return list;
  }

  // 9. Milks & dairy/plant drinks (ONLY actual liquid milk/drinks, not "buttermilk crumpets" or "milk chocolate")
  const isMilkDrink =
    (/\b(milk|oat drink|almond drink|soya drink|soy drink|coconut drink)\b/.test(nameLower) ||
      specificCats.some((c) => c === "milks" || c === "plant-based-milk-alternatives")) &&
    !/chocolate|biscuit|cake|crumpet|bar|sweet|butter|cheese|yogurt|powder|shake/.test(nameLower);

  if (isMilkDrink) {
    addUnique("Splash (tea/coffee)", 30, false);
    addUnique("1 average glass", 200, list.length === 0);
    addUnique("1 mug / large glass", 250, false);
    return list;
  }

  // 10. Other liquid drinks (soft drinks, juices, squash, tonics)
  const isBeverage =
    params.baseUnit === "ml" ||
    specificCats.some((c) => c === "beverages" || c.endsWith("-drinks") || c === "sodas" || c === "juices") ||
    /\b(juice|smoothie|squash|cola|pepsi|coke|lemonade|tonic|water|cordial)\b/.test(nameLower);

  if (isBeverage) {
    addUnique("1 glass (250ml)", 250, list.length === 0);
    addUnique("1 can (330ml)", 330, false);
    addUnique("1 bottle (500ml)", 500, false);
    return list;
  }

  // 11. General solid food fallback (clean serving sizes, no irrelevant "slice" or "splash")
  addUnique("1 serving", 100, list.length === 0);
  addUnique("1 small portion", 50, false);
  addUnique("1 average bowl", 150, false);

  return list;
}

function normalizeOffProduct(p: RawOffProduct): ExternalFoodResult | null {
  const name = (p.product_name_en || p.product_name || "").trim();
  if (!name) return null;

  const nutriments = p.nutriments ?? {};
  let kcalRaw =
    nutriments["energy-kcal_100g"] ??
    nutriments["energy-kcal_value"] ??
    nutriments["energy-kcal"];

  if (kcalRaw === undefined || kcalRaw === null || kcalRaw === "") {
    const kj = Number(nutriments["energy-kj_100g"] ?? nutriments["energy_100g"]);
    if (Number.isFinite(kj) && kj > 0) {
      kcalRaw = Math.round(kj / 4.184);
    }
  }

  const kcalPer100 = Number(kcalRaw);
  if (!Number.isFinite(kcalPer100) || kcalPer100 <= 0) return null;

  const parsedServing = parseServingSize(
    p.serving_size,
    p.serving_quantity,
    p.product_quantity_unit
  );
  const countries = p.countries ?? p.countries_tags ?? [];
  const isUK = countries.some((c) => c.toLowerCase().includes("united-kingdom"));
  const categories = p.categories ?? p.categories_tags ?? [];

  const suggestedPortions = suggestPortionsForProduct({
    name,
    categories,
    baseUnit: parsedServing.unit,
    defaultPortionLabel: parsedServing.label,
    defaultPortionAmount: parsedServing.amount,
  });
  const primaryPortion = suggestedPortions.find((sp) => sp.isDefault) || suggestedPortions[0];

  const imageUrl =
    p.image_front_small_url ||
    p.image_small_url ||
    p.image_front_thumb_url ||
    p.image_thumb_url ||
    p.image_url ||
    null;

  const storesList = Array.isArray(p.stores)
    ? p.stores.map((s) => String(s).trim()).filter(Boolean)
    : typeof p.stores === "string"
      ? p.stores.split(",").map((s) => s.trim()).filter(Boolean)
      : [];

  return {
    externalId: String(p.code || `${name}-${formatBrandName(p.brands) || ""}`),
    source: "OPEN_FOOD_FACTS",
    name,
    brand: formatBrandName(p.brands),
    stores: storesList,
    kcalPer100: Math.round(kcalPer100 * 10) / 10,
    baseUnit: parsedServing.unit,
    defaultPortionLabel: parsedServing.label || primaryPortion?.label || null,
    defaultPortionAmount: parsedServing.amount || primaryPortion?.amountInBaseUnit || null,
    suggestedPortions,
    allergenTags: cleanAllergenTags(p.allergens_tags ?? p.allergens),
    isUK,
    packSize: p.quantity || null,
    imageUrl,
    suggestedAisleCategoryId: suggestAisleFromCategories(categories),
  };
}

async function fetchJsonSafe(url: string, timeoutMs = 6000): Promise<Record<string, unknown> | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: OFF_HEADERS, signal: controller.signal });
    if (!res.ok) return null;
    const ct = res.headers.get("content-type") || "";
    if (!ct.includes("application/json")) return null;
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function lookupBarcode(code: string): Promise<ExternalFoodResult[]> {
  for (const host of ["uk.openfoodfacts.org", "world.openfoodfacts.org"]) {
    const data = await fetchJsonSafe(`https://${host}/api/v2/product/${encodeURIComponent(code)}.json`, 5000);
    if (data && data.status === 1 && data.product) {
      const normalized = normalizeOffProduct(data.product as RawOffProduct);
      if (normalized) return [normalized];
    }
  }
  return [];
}

async function querySearchALicious(luceneQuery: string, pageSize = 24): Promise<ExternalFoodResult[]> {
  const url = new URL("https://search.openfoodfacts.org/search");
  url.searchParams.set("q", luceneQuery);
  url.searchParams.set("page_size", String(pageSize));

  const data = await fetchJsonSafe(url.toString(), 6000);
  if (!data || !Array.isArray(data.hits)) return [];

  const results: ExternalFoodResult[] = [];
  for (const hit of data.hits as RawOffProduct[]) {
    const item = normalizeOffProduct(hit);
    if (item) results.push(item);
  }
  return results;
}

async function queryUkCgiFallback(query: string): Promise<ExternalFoodResult[]> {
  const url = new URL("https://uk.openfoodfacts.org/cgi/search.pl");
  url.searchParams.set("search_terms", query);
  url.searchParams.set("search_simple", "1");
  url.searchParams.set("action", "process");
  url.searchParams.set("json", "1");
  url.searchParams.set("page_size", "16");
  url.searchParams.set(
    "fields",
    "code,product_name,product_name_en,brands,nutriments,serving_size,serving_quantity,quantity,product_quantity_unit,allergens_tags,countries_tags,categories_tags,image_front_small_url,image_small_url,image_thumb_url"
  );

  const data = await fetchJsonSafe(url.toString(), 6000);
  if (!data || !Array.isArray(data.products)) return [];

  const results: ExternalFoodResult[] = [];
  for (const p of data.products as RawOffProduct[]) {
    const item = normalizeOffProduct(p);
    if (item) results.push({ ...item, isUK: true });
  }
  return results;
}

function mergeUnique(lists: ExternalFoodResult[][], limit = 18): ExternalFoodResult[] {
  const seen = new Set<string>();
  const out: ExternalFoodResult[] = [];
  for (const list of lists) {
    for (const item of list) {
      const key =
        item.externalId ||
        `${item.name.toLowerCase()}|${(item.brand || "").toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(item);
      if (out.length >= limit) return out;
    }
  }
  return out;
}

function scoreSearchResult(
  item: ExternalFoodResult,
  keywords: string[],
  brand: string | null
): { score: number; isBrandMatch: boolean } {
  const nameLow = item.name.toLowerCase();
  const brandLow = (item.brand || "").toLowerCase();
  const storesLow = (item.stores || []).join(" ").toLowerCase();

  let score = 0;
  let matchedWords = 0;

  for (const rawWord of keywords) {
    const w = rawWord.toLowerCase();
    const singular = w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w;
    if (nameLow.includes(w)) {
      score += 20;
      matchedWords++;
    } else if (singular !== w && nameLow.includes(singular)) {
      score += 17;
      matchedWords++;
    } else if (brandLow.includes(w)) {
      score += 6;
    }
  }

  // Big bonus when ALL food keywords appear in the product name (e.g. both "sausage" AND "roll")
  if (keywords.length > 1 && matchedWords === keywords.length) {
    score += 35;
  }

  let isBrandMatch = false;
  if (brand) {
    const bToken = brand.toLowerCase();
    if (brandLow.includes(bToken) || storesLow.includes(bToken) || nameLow.includes(bToken)) {
      isBrandMatch = true;
      score += 50;
    }
  }

  if (item.isUK) score += 12;
  if (item.defaultPortionAmount) score += 5;
  if (item.imageUrl) score += 3;

  return { score, isBrandMatch };
}

export async function searchOpenFoodFactsSmart(
  options: SmartSearchOptions
): Promise<SmartSearchResponse> {
  const region: LookupRegion = options.region || "uk_first";
  const rawJoined = [options.query || "", ...(options.keywords || [])].join(" ").trim();

  // Direct EAN/UPC barcode lookup (e.g. 5057624363887)
  if (/^\d{8,14}$/.test(rawJoined) && !options.brandOrStore) {
    const barcodeHits = await lookupBarcode(rawJoined);
    return {
      results: barcodeHits,
      appliedBrand: null,
      appliedKeywords: [rawJoined],
      exactBrandMatches: 0,
    };
  }

  const { brand, keywords } = extractUkStoreAndKeywords(options);
  if (!brand && keywords.length === 0) {
    return { results: [], appliedBrand: null, appliedKeywords: [], exactBrandMatches: 0 };
  }

  const ukFilter = 'countries:"en:united-kingdom"';
  const foodPhrase = keywords.join(" ");
  // Also prepare singularized food phrase (e.g. "sausage rolls" -> "sausage roll") to catch singular titles
  const singularFoodPhrase = keywords
    .map((w) => (w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w))
    .join(" ");

  const brandClause = brand
    ? `(stores:"${brand}" OR brands:"${brand}" OR ${brand})`
    : "";

  const queriesToRun: Promise<ExternalFoodResult[]>[] = [];

  const buildScoped = (core: string, ukOnly: boolean) =>
    ukOnly ? `${core} ${ukFilter}`.trim() : core.trim();

  const useUk = region === "uk_first" || region === "uk_only";

  if (brand && foodPhrase) {
    // 1. Primary: Brand/Store + Food Keywords in parallel with Food Keywords alone (for UK closest-match fallback)
    queriesToRun.push(querySearchALicious(buildScoped(`${foodPhrase} ${brandClause}`, useUk), 24));
    if (singularFoodPhrase !== foodPhrase) {
      queriesToRun.push(
        querySearchALicious(buildScoped(`${singularFoodPhrase} ${brandClause}`, useUk), 20)
      );
    }
    // Also fetch top UK matches for the food phrase alone so if Aldi has 0 calorie-complete sausage rolls,
    // UK sausage rolls (Lidl, Sainsbury's, Co-op, etc.) appear immediately right below!
    queriesToRun.push(querySearchALicious(buildScoped(foodPhrase, useUk), 24));
    if (singularFoodPhrase !== foodPhrase) {
      queriesToRun.push(querySearchALicious(buildScoped(singularFoodPhrase, useUk), 16));
    }
  } else if (foodPhrase) {
    queriesToRun.push(querySearchALicious(buildScoped(foodPhrase, useUk), 24));
    if (singularFoodPhrase !== foodPhrase) {
      queriesToRun.push(querySearchALicious(buildScoped(singularFoodPhrase, useUk), 16));
    }
  } else if (brand) {
    queriesToRun.push(querySearchALicious(buildScoped(brandClause, useUk), 24));
  }

  const settled = await Promise.all(queriesToRun);
  const buckets: ExternalFoodResult[][] = [...settled];

  // If multi-word food search had very few hits (e.g. typo like "Special K flakes cerial"),
  // run OR-relaxed search on ONLY the food keywords (not the store name, so "Aldi" doesn't flood random items!)
  if (mergeUnique(buckets, 24).length < 5 && keywords.length > 1) {
    const orCore = `(${keywords.join(" OR ")})`;
    const relaxed = await querySearchALicious(buildScoped(orCore, useUk), 24);
    buckets.push(relaxed);
  }

  // Fallback to uk.openfoodfacts.org CGI if Search-a-licious returned nothing
  if (useUk && mergeUnique(buckets, 24).length === 0) {
    const cgi = await queryUkCgiFallback([brand, foodPhrase].filter(Boolean).join(" "));
    buckets.push(cgi);
  }

  // Global fallback when region is uk_first and UK results are sparse
  if (region === "uk_first" && mergeUnique(buckets, 24).length < 5 && foodPhrase) {
    const globalHits = await querySearchALicious(
      brand ? `${foodPhrase} ${brandClause}` : foodPhrase,
      16
    );
    buckets.push(globalHits);
  }

  const merged = mergeUnique(buckets, 40);
  const scored = merged.map((item) => {
    const { score, isBrandMatch } = scoreSearchResult(item, keywords, brand);
    return { item: { ...item, isBrandMatch }, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const top = scored.slice(0, 18).map((s) => s.item);
  const exactBrandMatches = top.filter((i) => i.isBrandMatch).length;

  return {
    results: top,
    appliedBrand: brand,
    appliedKeywords: keywords,
    exactBrandMatches,
  };
}

export async function searchOpenFoodFacts(
  query: string,
  region: LookupRegion = "uk_first"
): Promise<ExternalFoodResult[]> {
  const res = await searchOpenFoodFactsSmart({ query, region });
  return res.results;
}

export async function searchUsdaFoods(query: string): Promise<ExternalFoodResult[]> {
  const apiKey = process.env.USDA_API_KEY?.trim();
  const trimmed = query.trim();
  if (!apiKey || !trimmed || /^\d{8,14}$/.test(trimmed)) return [];

  const url = new URL("https://api.nal.usda.gov/fdc/v1/foods/search");
  url.searchParams.set("api_key", apiKey);
  url.searchParams.set("query", trimmed);
  url.searchParams.set("pageSize", "10");

  const data = await fetchJsonSafe(url.toString(), 6000);
  if (!data || !Array.isArray(data.foods)) return [];

  const results: ExternalFoodResult[] = [];
  for (const f of data.foods as Array<{
    fdcId: number;
    description?: string;
    brandOwner?: string;
    brandName?: string;
    servingSize?: number;
    servingSizeUnit?: string;
    foodNutrients?: Array<{ nutrientName?: string; unitName?: string; value?: number }>;
  }>) {
    const name = (f.description || "").trim();
    if (!name) continue;
    const energy = (f.foodNutrients ?? []).find(
      (n) =>
        (n.nutrientName || "").toLowerCase().includes("energy") &&
        (n.unitName || "").toUpperCase() === "KCAL"
    );
    if (!energy || typeof energy.value !== "number") continue;

    const unit: "g" | "ml" =
      (f.servingSizeUnit || "").toLowerCase() === "ml" ? "ml" : "g";
    const portionAmount =
      typeof f.servingSize === "number" && f.servingSize > 0 ? f.servingSize : null;

    const defaultPortionLabel = portionAmount
      ? `1 serving (${portionAmount}${unit})`
      : null;
    const suggestedPortions = suggestPortionsForProduct({
      name,
      baseUnit: unit,
      defaultPortionLabel,
      defaultPortionAmount: portionAmount,
    });

    results.push({
      externalId: String(f.fdcId),
      source: "USDA",
      name,
      brand: f.brandName || f.brandOwner || null,
      kcalPer100: Math.round(energy.value * 10) / 10,
      baseUnit: unit,
      defaultPortionLabel,
      defaultPortionAmount: portionAmount,
      suggestedPortions,
      allergenTags: [],
      isUK: false,
      suggestedAisleCategoryId: "aisle-other",
    });
  }
  return results;
}
