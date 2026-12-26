"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Carrot,
  Check,
  ChefHat,
  Coffee,
  Copy,
  Globe,
  Pencil,
  Plus,
  ScanBarcode,
  Search,
  Sparkles,
  Trash2,
  Wine,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import { BarcodeScannerModal } from "@/components/BarcodeScannerModal";
import {
  calculateFoodKcal,
  calculateRecipeKcalPerServing,
  deriveKcalPer100,
} from "@/lib/domain/calories";
import { checkDietaryConflicts } from "@/lib/domain/schedule";
import { todayISO } from "@/lib/dates";
import type { HydratedFood, HydratedRecipe, RecipeKind } from "@/lib/server/recipes";
import type { ExternalFoodResult } from "@/lib/nutrition-api";

interface Aisle {
  id: string;
  name: string;
  sortOrder: number;
}

interface PortionDraft {
  label: string;
  amountInBaseUnit: string;
  isDefault: boolean;
}

interface IngredientDraft {
  foodId: string;
  quantity: string;
  unit: "g" | "kg" | "ml" | "L" | "tsp" | "tbsp" | "piece" | "portion";
  foodPortionId: string;
  notes: string;
}

const DIET_TAG_OPTIONS = [
  "Vegetarian",
  "Vegan",
  "Pescatarian",
  "Keto",
  "High-Protein",
  "Low-Calorie",
  "Gluten-Free",
  "Dairy-Free",
  "Kid-Friendly",
];

const COMBO_KIND_META: Record<
  Exclude<RecipeKind, "MEAL">,
  { label: string; slotLabel: string; badgeClass: string; placeholder: string; quickFoodIds: string[] }
> = {
  BEVERAGE: {
    label: "Brew / Beverage",
    slotLabel: "Drink",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    placeholder: "e.g. Go-To Decaf Brew, Tea with Milk, Coffee with Milk",
    quickFoodIds: [
      "food-decaf-coffee",
      "food-instant-coffee",
      "food-tea-bag",
      "food-brown-sugar",
      "food-white-sugar",
      "food-coffee-mate",
      "food-semi-skimmed-milk",
      "food-whole-milk",
      "food-skimmed-milk",
      "food-oat-milk",
    ],
  },
  ALCOHOL: {
    label: "Alcoholic Drink",
    slotLabel: "Drink",
    badgeClass: "bg-purple-50 text-purple-800 border-purple-200",
    placeholder: "e.g. Double JD & Pepsi Max, Gin & Slimline Tonic, Glass of Red",
    quickFoodIds: [
      "food-jack-daniels",
      "food-pepsi-max",
      "food-gin",
      "food-slimline-tonic",
      "food-red-wine",
      "food-white-wine",
      "food-lager",
    ],
  },
  SNACK: {
    label: "Snack",
    slotLabel: "Snack",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
    placeholder: "e.g. Celery Sticks & Carrots, Yogurt & Banana",
    quickFoodIds: [
      "food-celery",
      "food-carrots",
      "food-banana",
      "food-greek-yogurt",
      "food-peanut-butter",
      "food-wholemeal-bread",
    ],
  },
};

export default function RecipesAndFoodsPage() {
  const { activeMember } = useApp();
  const [tab, setTab] = useState<"recipes" | "combos" | "foods" | "lookup">("recipes");
  const [recipes, setRecipes] = useState<HydratedRecipe[]>([]);
  const [foods, setFoods] = useState<HydratedFood[]>([]);
  const [aisles, setAisles] = useState<Aisle[]>([]);
  const [search, setSearch] = useState("");
  const [dietFilter, setDietFilter] = useState("");
  const [comboKindFilter, setComboKindFilter] = useState<"" | "BEVERAGE" | "ALCOHOL" | "SNACK">("");
  const [loading, setLoading] = useState(true);
  const [loggedToast, setLoggedToast] = useState("");

  // Food Modal state
  const [foodModalOpen, setFoodModalOpen] = useState(false);
  const [editingFoodId, setEditingFoodId] = useState<string | null>(null);
  const [foodName, setFoodName] = useState("");
  const [foodBrand, setFoodBrand] = useState("");
  const [foodBaseUnit, setFoodBaseUnit] = useState<"g" | "ml">("g");
  const [calorieInputMode, setCalorieInputMode] = useState<"per100" | "perServing">("per100");
  const [foodKcalValue, setFoodKcalValue] = useState("150");
  const [foodAisleId, setFoodAisleId] = useState("aisle-pantry");
  const [foodImageUrl, setFoodImageUrl] = useState<string | null>(null);
  const [foodAbv, setFoodAbv] = useState("");
  const [foodIsPantry, setFoodIsPantry] = useState(false);
  const [foodPriceGbp, setFoodPriceGbp] = useState("");
  const [foodPackSizeBase, setFoodPackSizeBase] = useState("");
  const [foodAllergens, setFoodAllergens] = useState("");
  const [foodNotes, setFoodNotes] = useState("");
  const [foodSource, setFoodSource] = useState<"CUSTOM" | "OPEN_FOOD_FACTS" | "USDA">("CUSTOM");
  const [foodExternalId, setFoodExternalId] = useState<string | null>(null);
  const [portions, setPortions] = useState<PortionDraft[]>([
    { label: "1 serving", amountInBaseUnit: "100", isDefault: true },
  ]);
  const [foodError, setFoodError] = useState("");

  // Recipe Modal state
  const [recipeModalOpen, setRecipeModalOpen] = useState(false);
  const [editingRecipeId, setEditingRecipeId] = useState<string | null>(null);
  const [recipeTitle, setRecipeTitle] = useState("");
  const [recipeDesc, setRecipeDesc] = useState("");
  const [recipeInstructions, setRecipeInstructions] = useState("");
  const [recipeServings, setRecipeServings] = useState("2");
  const [recipePrep, setRecipePrep] = useState("10");
  const [recipeCook, setRecipeCook] = useState("20");
  const [recipeDietTags, setRecipeDietTags] = useState<string[]>([]);
  const [ingredients, setIngredients] = useState<IngredientDraft[]>([]);
  const [recipeError, setRecipeError] = useState("");
  const [importUrl, setImportUrl] = useState("");
  const [importingUrl, setImportingUrl] = useState(false);
  const [unmatchedLines, setUnmatchedLines] = useState<string[]>([]);

  // Quick Drink / Snack Builder Modal state
  const [comboModalOpen, setComboModalOpen] = useState(false);
  const [editingComboId, setEditingComboId] = useState<string | null>(null);
  const [comboKind, setComboKind] = useState<Exclude<RecipeKind, "MEAL">>("BEVERAGE");
  const [comboTitle, setComboTitle] = useState("");
  const [comboNotes, setComboNotes] = useState("");
  const [comboIngredients, setComboIngredients] = useState<IngredientDraft[]>([]);
  const [comboError, setComboError] = useState("");

  // External Lookup state (2-key smart search: Food Keywords + Brand/Supermarket)
  const [lookupQuery, setLookupQuery] = useState("");
  const [lookupKeywords, setLookupKeywords] = useState<string[]>([]);
  const [lookupBrand, setLookupBrand] = useState("");
  const [lookupRegion, setLookupRegion] = useState<"uk_first" | "uk_only" | "global">("uk_first");
  const [lookupResults, setLookupResults] = useState<ExternalFoodResult[]>([]);
  const [lookupMeta, setLookupMeta] = useState<{
    appliedBrand: string | null;
    appliedKeywords: string[];
    exactBrandMatches: number;
  }>({ appliedBrand: null, appliedKeywords: [], exactBrandMatches: 0 });
  const [lookupLoading, setLookupLoading] = useState(false);
  const [usdaConfigured, setUsdaConfigured] = useState(false);
  const [lookupMessage, setLookupMessage] = useState("");
  const [scannerOpen, setScannerOpen] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [rRes, fRes, aRes] = await Promise.all([
        fetch("/api/recipes", { cache: "no-store" }),
        fetch("/api/foods", { cache: "no-store" }),
        fetch("/api/admin/aisles", { cache: "no-store" }),
      ]);
      if (rRes.ok) setRecipes((await rRes.json()).recipes || []);
      if (fRes.ok) setFoods((await fRes.json()).foods || []);
      if (aRes.ok) setAisles((await aRes.json()).aisles || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
    if (typeof window !== "undefined") {
      const p = new URLSearchParams(window.location.search).get("tab");
      if (p === "combos" || p === "foods" || p === "lookup" || p === "recipes") {
        setTab(p);
      }
    }
  }, [loadAll]);

  const foodMap = useMemo(() => new Map(foods.map((f) => [f.id, f])), [foods]);
  const aisleMap = useMemo(() => new Map(aisles.map((a) => [a.id, a.name])), [aisles]);

  // Live preview of kcal per 100g/ml for custom food modal
  const defaultPortionAmountNum = useMemo(() => {
    const def = portions.find((p) => p.isDefault) || portions[0];
    return Number(def?.amountInBaseUnit) || 0;
  }, [portions]);

  const previewKcalPer100 = useMemo(() => {
    return deriveKcalPer100({
      mode: calorieInputMode,
      kcalValue: Number(foodKcalValue) || 0,
      servingAmountInBaseUnit: defaultPortionAmountNum,
    });
  }, [calorieInputMode, foodKcalValue, defaultPortionAmountNum]);

  // Live preview of recipe calories
  const recipeCaloriePreview = useMemo(() => {
    const mapped = ingredients
      .map((ing) => {
        const f = foodMap.get(ing.foodId);
        if (!f) return null;
        const customP = f.portions.find((p) => p.id === ing.foodPortionId);
        return {
          kcalPer100: f.kcalPer100,
          quantity: Number(ing.quantity) || 0,
          unit: ing.unit,
          defaultPortionAmount: f.defaultPortionAmount,
          customPortionAmount: customP?.amountInBaseUnit ?? null,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    return calculateRecipeKcalPerServing(mapped, Number(recipeServings) || 1);
  }, [ingredients, foodMap, recipeServings]);

  const comboCaloriePreview = useMemo(() => {
    const mapped = comboIngredients
      .map((ing) => {
        const f = foodMap.get(ing.foodId);
        if (!f) return null;
        const customP = f.portions.find((p) => p.id === ing.foodPortionId);
        return {
          kcalPer100: f.kcalPer100,
          quantity: Number(ing.quantity) || 0,
          unit: ing.unit,
          defaultPortionAmount: f.defaultPortionAmount,
          customPortionAmount: customP?.amountInBaseUnit ?? null,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    return calculateRecipeKcalPerServing(mapped, 1).totalKcal;
  }, [comboIngredients, foodMap]);

  function openNewComboModal(kind: Exclude<RecipeKind, "MEAL"> = "BEVERAGE") {
    setEditingComboId(null);
    setComboKind(kind);
    setComboTitle("");
    setComboNotes("");
    setComboIngredients([]);
    setComboError("");
    setComboModalOpen(true);
  }

  function openEditComboModal(item: HydratedRecipe, asDuplicate = false) {
    setEditingComboId(asDuplicate ? null : item.id);
    setComboKind(item.kind === "MEAL" ? "SNACK" : item.kind);
    setComboTitle(asDuplicate ? `${item.title} (Copy)` : item.title);
    setComboNotes(item.description || "");
    setComboIngredients(
      item.ingredients.map((i) => ({
        foodId: i.foodId,
        quantity: String(i.quantity),
        unit: i.unit as IngredientDraft["unit"],
        foodPortionId: i.foodPortionId || "",
        notes: i.notes || "",
      }))
    );
    setComboError("");
    setComboModalOpen(true);
  }

  function addQuickFoodToCombo(food: HydratedFood) {
    const defPortion = food.portions.find((p) => p.isDefault) || food.portions[0];
    setComboIngredients((prev) => [
      ...prev,
      defPortion
        ? {
            foodId: food.id,
            quantity: "1",
            unit: "portion",
            foodPortionId: defPortion.id,
            notes: "",
          }
        : {
            foodId: food.id,
            quantity: String(food.defaultPortionAmount || 50),
            unit: food.baseUnit,
            foodPortionId: "",
            notes: "",
          },
    ]);
  }

  async function saveCombo(e: React.FormEvent) {
    e.preventDefault();
    setComboError("");
    const validIngredients = comboIngredients
      .filter((i) => i.foodId && Number(i.quantity) > 0)
      .map((i) => ({
        foodId: i.foodId,
        quantity: Number(i.quantity),
        unit: i.unit,
        foodPortionId: i.unit === "portion" && i.foodPortionId ? i.foodPortionId : null,
        notes: i.notes.trim() || null,
      }));

    if (validIngredients.length === 0) {
      setComboError("Add at least one ingredient to build your drink or snack.");
      return;
    }

    const res = await fetch(
      editingComboId ? `/api/recipes/${editingComboId}` : "/api/recipes",
      {
        method: editingComboId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: comboKind,
          title: comboTitle.trim(),
          description: comboNotes.trim() || null,
          instructions: null,
          servings: 1,
          prepMinutes: 1,
          cookMinutes: 0,
          dietTags: [],
          ingredients: validIngredients,
        }),
      }
    );
    const data = await res.json();
    if (!res.ok) {
      setComboError(data.error || "Could not save item");
      return;
    }
    setComboModalOpen(false);
    setTab("combos");
    loadAll();
  }

  async function quickLogComboToday(item: HydratedRecipe) {
    if (!activeMember) return;
    const res = await fetch("/api/schedule/tally", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        memberId: activeMember.id,
        date: todayISO(),
        recipeId: item.id,
        delta: 1,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setLoggedToast(
        `Added +1 "${item.title}" (${item.kcalPerServing} kcal) to ${activeMember.name}'s Beverage & Snack Bank (today's count: ${data.count}).`
      );
      setTimeout(() => setLoggedToast(""), 4000);
    }
  }

  function openNewFoodModal(prefill?: Partial<ExternalFoodResult>) {
    setEditingFoodId(null);
    setFoodName(prefill?.name || "");
    setFoodBrand(prefill?.brand || "");
    setFoodBaseUnit(prefill?.baseUnit || "g");
    setCalorieInputMode("per100");
    setFoodKcalValue(prefill ? String(prefill.kcalPer100 ?? 0) : "150");
    setFoodAisleId(prefill?.suggestedAisleCategoryId || "aisle-pantry");
    setFoodImageUrl(prefill?.imageUrl || null);
    setFoodAbv("");
    setFoodIsPantry(false);
    setFoodPriceGbp("");
    const parsedPack = prefill?.packSize ? /(\d+(?:\.\d+)?)/.exec(prefill.packSize) : null;
    setFoodPackSizeBase(parsedPack ? parsedPack[1] : "");
    setFoodAllergens((prefill?.allergenTags || []).join(", "));
    setFoodNotes("");
    setFoodSource(prefill?.source || "CUSTOM");
    setFoodExternalId(prefill?.externalId || null);
    setPortions(
      prefill?.suggestedPortions && prefill.suggestedPortions.length > 0
        ? prefill.suggestedPortions.map((sp, i) => ({
            label: sp.label,
            amountInBaseUnit: String(sp.amountInBaseUnit),
            isDefault: Boolean(sp.isDefault) || i === 0,
          }))
        : [
            {
              label: prefill?.defaultPortionLabel || "1 serving",
              amountInBaseUnit: String(prefill?.defaultPortionAmount || 100),
              isDefault: true,
            },
          ]
    );
    setFoodError("");
    setFoodModalOpen(true);
  }

  function openEditFoodModal(food: HydratedFood) {
    setEditingFoodId(food.id);
    setFoodName(food.name);
    setFoodBrand(food.brand || "");
    setFoodBaseUnit(food.baseUnit);
    setCalorieInputMode("per100");
    setFoodKcalValue(String(food.kcalPer100));
    setFoodAisleId(food.aisleCategoryId || "aisle-other");
    setFoodImageUrl(food.imageUrl || null);
    setFoodAbv(food.abvPercent != null ? String(food.abvPercent) : "");
    setFoodIsPantry(Boolean(food.isPantryStaple));
    setFoodPriceGbp(food.estimatedPriceGbp != null ? String(food.estimatedPriceGbp) : "");
    setFoodPackSizeBase(food.packSizeBase != null ? String(food.packSizeBase) : "");
    setFoodAllergens(food.allergenTags.join(", "));
    setFoodNotes(food.notes || "");
    setFoodSource(food.source as "CUSTOM" | "OPEN_FOOD_FACTS" | "USDA");
    setFoodExternalId(food.externalId);
    setPortions(
      food.portions.length > 0
        ? food.portions.map((p) => ({
            label: p.label,
            amountInBaseUnit: String(p.amountInBaseUnit),
            isDefault: p.isDefault,
          }))
        : [
            {
              label: food.defaultPortionLabel || "1 serving",
              amountInBaseUnit: String(food.defaultPortionAmount || 100),
              isDefault: true,
            },
          ]
    );
    setFoodError("");
    setFoodModalOpen(true);
  }

  async function saveFood(e: React.FormEvent) {
    e.preventDefault();
    setFoodError("");
    const cleanedPortions = portions
      .filter((p) => p.label.trim() && Number(p.amountInBaseUnit) > 0)
      .map((p, idx) => ({
        label: p.label.trim(),
        amountInBaseUnit: Number(p.amountInBaseUnit),
        isDefault: p.isDefault || idx === 0,
      }));

    if (calorieInputMode === "perServing" && cleanedPortions.length === 0) {
      setFoodError("Add a portion size in g/ml when entering calories per serving.");
      return;
    }

    const defaultP = cleanedPortions.find((p) => p.isDefault) || cleanedPortions[0];
    const payload = {
      name: foodName.trim(),
      brand: foodBrand.trim() || null,
      source: foodSource,
      externalId: foodExternalId,
      baseUnit: foodBaseUnit,
      calorieInputMode,
      kcalValue: Number(foodKcalValue) || 0,
      defaultPortionLabel: defaultP?.label || null,
      defaultPortionAmount: defaultP?.amountInBaseUnit || null,
      aisleCategoryId: foodAisleId,
      imageUrl: foodImageUrl,
      abvPercent: foodAbv.trim() ? Number(foodAbv) : null,
      isPantryStaple: foodIsPantry,
      estimatedPriceGbp: foodPriceGbp.trim() ? Number(foodPriceGbp) : null,
      packSizeBase: foodPackSizeBase.trim() ? Number(foodPackSizeBase) : null,
      allergenTags: foodAllergens
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      notes: foodNotes.trim() || null,
      portions: cleanedPortions,
    };

    const res = await fetch(editingFoodId ? `/api/foods/${editingFoodId}` : "/api/foods", {
      method: editingFoodId ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      setFoodError(data.error || "Could not save food");
      return;
    }
    setFoodModalOpen(false);
    loadAll();
  }

  async function deleteFood(id: string) {
    if (!confirm("Delete this food item from the household catalog?")) return;
    await fetch(`/api/foods/${id}`, { method: "DELETE" });
    loadAll();
  }

  function openNewRecipeModal() {
    setEditingRecipeId(null);
    setRecipeTitle("");
    setRecipeDesc("");
    setRecipeInstructions("");
    setRecipeServings("2");
    setRecipePrep("10");
    setRecipeCook("20");
    setRecipeDietTags([]);
    const firstFood = foods[0];
    setIngredients(
      firstFood
        ? [
            {
              foodId: firstFood.id,
              quantity: "150",
              unit: firstFood.baseUnit,
              foodPortionId: "",
              notes: "",
            },
          ]
        : []
    );
    setRecipeError("");
    setImportUrl("");
    setUnmatchedLines([]);
    setRecipeModalOpen(true);
  }

  async function importRecipeFromUrl() {
    if (!importUrl.trim()) return;
    setImportingUrl(true);
    setRecipeError("");
    setUnmatchedLines([]);
    try {
      const res = await fetch("/api/recipes/import-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: importUrl.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRecipeError(data.error || "Could not import recipe URL.");
        return;
      }
      const r = data.recipe;
      setRecipeTitle(r.title || "");
      setRecipeDesc(r.description || "");
      setRecipeServings(String(r.servings || 2));
      setRecipePrep(String(r.prepMinutes || 10));
      setRecipeCook(String(r.cookMinutes || 20));
      setRecipeInstructions(r.instructions || "");

      const matched: IngredientDraft[] = [];
      const unmatched: string[] = [];
      for (const ing of r.ingredients || []) {
        if (ing.matchedFoodId) {
          matched.push({
            foodId: ing.matchedFoodId,
            quantity: String(ing.quantity || 100),
            unit: ing.unit || "g",
            foodPortionId: "",
            notes: ing.raw,
          });
        } else {
          unmatched.push(ing.raw);
        }
      }
      if (matched.length > 0) setIngredients(matched);
      setUnmatchedLines(unmatched);
    } finally {
      setImportingUrl(false);
    }
  }

  function openEditRecipeModal(r: HydratedRecipe) {
    setEditingRecipeId(r.id);
    setRecipeTitle(r.title);
    setRecipeDesc(r.description || "");
    setRecipeInstructions(r.instructions || "");
    setRecipeServings(String(r.servings));
    setRecipePrep(String(r.prepMinutes));
    setRecipeCook(String(r.cookMinutes));
    setRecipeDietTags(r.dietTags);
    setIngredients(
      r.ingredients.map((i) => ({
        foodId: i.foodId,
        quantity: String(i.quantity),
        unit: i.unit as IngredientDraft["unit"],
        foodPortionId: i.foodPortionId || "",
        notes: i.notes || "",
      }))
    );
    setRecipeError("");
    setImportUrl("");
    setUnmatchedLines([]);
    setRecipeModalOpen(true);
  }

  async function saveRecipe(e: React.FormEvent) {
    e.preventDefault();
    setRecipeError("");
    const validIngredients = ingredients
      .filter((i) => i.foodId && Number(i.quantity) > 0)
      .map((i) => ({
        foodId: i.foodId,
        quantity: Number(i.quantity),
        unit: i.unit,
        foodPortionId: i.unit === "portion" && i.foodPortionId ? i.foodPortionId : null,
        notes: i.notes.trim() || null,
      }));

    if (validIngredients.length === 0) {
      setRecipeError("Add at least one ingredient.");
      return;
    }

    const res = await fetch(
      editingRecipeId ? `/api/recipes/${editingRecipeId}` : "/api/recipes",
      {
        method: editingRecipeId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: recipeTitle.trim(),
          description: recipeDesc.trim() || null,
          instructions: recipeInstructions.trim() || null,
          servings: Number(recipeServings) || 2,
          prepMinutes: Number(recipePrep) || 0,
          cookMinutes: Number(recipeCook) || 0,
          dietTags: recipeDietTags,
          ingredients: validIngredients,
        }),
      }
    );
    const data = await res.json();
    if (!res.ok) {
      setRecipeError(data.error || "Could not save recipe");
      return;
    }
    setRecipeModalOpen(false);
    loadAll();
  }

  async function deleteRecipe(id: string) {
    if (!confirm("Delete this recipe?")) return;
    await fetch(`/api/recipes/${id}`, { method: "DELETE" });
    loadAll();
  }

  async function executeLookup(params: {
    queryText?: string;
    keywords?: string[];
    brand?: string;
    region?: "uk_first" | "uk_only" | "global";
  }) {
    const q = (params.queryText ?? lookupQuery).trim();
    const kws = params.keywords ?? lookupKeywords;
    const b = (params.brand ?? lookupBrand).trim();
    const reg = params.region ?? lookupRegion;

    if (q.length < 2 && b.length < 2 && kws.length === 0) return;
    setLookupLoading(true);
    setLookupMessage("");
    try {
      const qs = new URLSearchParams();
      if (q) qs.set("q", q);
      if (b) qs.set("brand", b);
      if (kws.length > 0) qs.set("keywords", kws.join(","));
      qs.set("region", reg);

      const res = await fetch(`/api/foods/lookup?${qs.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setLookupResults(data.results || []);
        setLookupMeta({
          appliedBrand: data.appliedBrand || null,
          appliedKeywords: data.appliedKeywords || [],
          exactBrandMatches: data.exactBrandMatches ?? 0,
        });
        setUsdaConfigured(Boolean(data.usdaConfigured));
        if ((data.results || []).length === 0) {
          setLookupMessage(
            /^\d{8,14}$/.test(q)
              ? `No Open Food Facts product found for barcode ${q}. You can add it as a custom item.`
              : "No external matches found. Try removing a keyword chip or create a custom item."
          );
        }
      }
    } finally {
      setLookupLoading(false);
    }
  }

  async function runLookup(e: React.FormEvent) {
    e.preventDefault();
    await executeLookup({
      queryText: lookupQuery,
      keywords: lookupKeywords,
      brand: lookupBrand,
      region: lookupRegion,
    });
  }

  function addLookupKeywordChip(raw: string) {
    const clean = raw.trim().replace(/,+$/, "").trim();
    if (!clean) return;
    if (lookupKeywords.some((k) => k.toLowerCase() === clean.toLowerCase())) {
      setLookupQuery("");
      return;
    }
    const next = [...lookupKeywords, clean];
    setLookupKeywords(next);
    setLookupQuery("");
    executeLookup({ queryText: "", keywords: next, brand: lookupBrand, region: lookupRegion });
  }

  function removeLookupKeywordChip(idx: number) {
    const next = lookupKeywords.filter((_, i) => i !== idx);
    setLookupKeywords(next);
    if (next.length > 0 || lookupQuery.trim().length >= 2 || lookupBrand.trim().length >= 2) {
      executeLookup({ queryText: lookupQuery, keywords: next, brand: lookupBrand, region: lookupRegion });
    }
  }

  function toggleSupermarketChip(shop: string) {
    const nextBrand = lookupBrand.toLowerCase() === shop.toLowerCase() ? "" : shop;
    setLookupBrand(nextBrand);
    if (lookupQuery.trim().length >= 2 || lookupKeywords.length > 0 || nextBrand) {
      executeLookup({
        queryText: lookupQuery,
        keywords: lookupKeywords,
        brand: nextBrand,
        region: lookupRegion,
      });
    }
  }

  function handleBarcodeDetected(barcode: string) {
    setScannerOpen(false);
    setTab("lookup");
    setLookupKeywords([]);
    setLookupBrand("");
    setLookupQuery(barcode);
    executeLookup({ queryText: barcode, keywords: [], brand: "", region: lookupRegion });
  }

  const mealRecipes = recipes.filter((r) => r.kind === "MEAL");
  const drinkAndSnackCombos = recipes.filter((r) => r.kind !== "MEAL");

  const filteredRecipes = mealRecipes.filter((r) => {
    const q = search.trim().toLowerCase();
    const matchesQ =
      !q ||
      r.title.toLowerCase().includes(q) ||
      r.ingredients.some(
        (i) =>
          i.foodName.toLowerCase().includes(q) ||
          (i.foodBrand && i.foodBrand.toLowerCase().includes(q))
      );
    const matchesDiet =
      !dietFilter || r.dietTags.some((t) => t.toLowerCase() === dietFilter.toLowerCase());
    return matchesQ && matchesDiet;
  });

  const filteredCombos = drinkAndSnackCombos.filter((r) => {
    const q = search.trim().toLowerCase();
    const matchesQ =
      !q ||
      r.title.toLowerCase().includes(q) ||
      r.ingredients.some(
        (i) =>
          i.foodName.toLowerCase().includes(q) ||
          (i.foodBrand && i.foodBrand.toLowerCase().includes(q))
      );
    const matchesKind = !comboKindFilter || r.kind === comboKindFilter;
    return matchesQ && matchesKind;
  });

  const filteredFoods = foods.filter((f) => {
    const q = search.trim().toLowerCase();
    return (
      !q ||
      f.name.toLowerCase().includes(q) ||
      (f.brand && f.brand.toLowerCase().includes(q))
    );
  });

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold text-stone-900">Recipes & Branded Foods</h2>
            <p className="text-sm text-stone-500">
              Build family recipes, create custom branded items with portion sizes, or search Open Food Facts.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm font-semibold text-stone-800 hover:bg-stone-50"
            >
              <ScanBarcode className="h-4 w-4 text-teal-700" />
              Scan Barcode
            </button>
            <button
              type="button"
              onClick={() => openNewComboModal("BEVERAGE")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-600 bg-amber-50 px-3.5 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100"
            >
              <Coffee className="h-4 w-4" />
              New Drink / Snack
            </button>
            <button
              type="button"
              onClick={() => openNewFoodModal()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-teal-700 bg-white px-3.5 py-2 text-sm font-semibold text-teal-800 hover:bg-teal-50"
            >
              <Plus className="h-4 w-4" />
              New Custom Food / Brand
            </button>
            <button
              type="button"
              onClick={openNewRecipeModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-teal-800"
            >
              <ChefHat className="h-4 w-4" />
              New Recipe
            </button>
          </div>
        </div>

        {loggedToast && (
          <div className="flex items-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-sm font-medium text-teal-800">
            <Check className="h-4 w-4 shrink-0" />
            {loggedToast}
          </div>
        )}

        {/* Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-3">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: "recipes", label: `Meals & Recipes (${mealRecipes.length})` },
                { id: "combos", label: `Drinks & Snacks (${drinkAndSnackCombos.length})` },
                { id: "foods", label: `Foods & Brands (${foods.length})` },
                { id: "lookup", label: "External Lookup" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                  tab === t.id
                    ? "bg-teal-700 text-white"
                    : "bg-white text-stone-600 hover:bg-stone-100"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab !== "lookup" && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-stone-400" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={
                    tab === "recipes"
                      ? "Search recipes..."
                      : tab === "combos"
                        ? "Search brews, drinks, snacks..."
                        : "Search foods or brands..."
                  }
                  className="rounded-xl border border-stone-300 bg-white py-2 pr-3 pl-9 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
              {tab === "recipes" && (
                <select
                  value={dietFilter}
                  onChange={(e) => setDietFilter(e.target.value)}
                  className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">All diet tags</option>
                  {DIET_TAG_OPTIONS.map((tag) => (
                    <option key={tag} value={tag}>
                      {tag}
                    </option>
                  ))}
                </select>
              )}
              {tab === "combos" && (
                <select
                  value={comboKindFilter}
                  onChange={(e) =>
                    setComboKindFilter(
                      e.target.value as "" | "BEVERAGE" | "ALCOHOL" | "SNACK"
                    )
                  }
                  className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">All types</option>
                  <option value="BEVERAGE">Brews & Beverages</option>
                  <option value="ALCOHOL">Alcoholic Drinks</option>
                  <option value="SNACK">Snacks</option>
                </select>
              )}
            </div>
          )}
        </div>

        {/* RECIPES TAB */}
        {tab === "recipes" && (
          loading ? (
            <p className="text-sm text-stone-500">Loading recipes...</p>
          ) : filteredRecipes.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center">
              <ChefHat className="mx-auto h-10 w-10 text-stone-300" />
              <p className="mt-3 text-sm font-semibold text-stone-700">No recipes yet</p>
              <p className="mt-1 text-xs text-stone-500">
                Create your first family recipe using starter pantry foods or your own custom branded items.
              </p>
              <button
                type="button"
                onClick={openNewRecipeModal}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
              >
                <Plus className="h-4 w-4" />
                Create Recipe
              </button>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredRecipes.map((r) => {
                const conflicts = activeMember
                  ? checkDietaryConflicts({
                      memberAllergies: activeMember.allergies,
                      memberDislikes: activeMember.dislikes,
                      ingredientNames: r.ingredients.map((i) => i.foodName),
                      allergenTags: r.ingredients.flatMap((i) => i.allergenTags),
                    })
                  : { allergyMatches: [], dislikeMatches: [] };

                return (
                  <article
                    key={r.id}
                    className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-base font-bold text-stone-900">{r.title}</h3>
                        <span className="shrink-0 rounded-lg bg-teal-50 px-2.5 py-1 font-mono text-xs font-bold text-teal-800">
                          {r.kcalPerServing} kcal/srv
                        </span>
                      </div>
                      {r.description && (
                        <p className="mt-1 text-xs text-stone-500 line-clamp-2">{r.description}</p>
                      )}
                      <p className="mt-2 text-xs text-stone-500">
                        {r.servings} servings · {r.prepMinutes + r.cookMinutes} min ·{" "}
                        {r.ingredients.length} ingredients
                      </p>

                      {r.dietTags.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {r.dietTags.map((t) => (
                            <span
                              key={t}
                              className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-600"
                            >
                              {t}
                            </span>
                          ))}
                        </div>
                      )}

                      {(conflicts.allergyMatches.length > 0 ||
                        conflicts.dislikeMatches.length > 0) && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {conflicts.allergyMatches.length > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-700">
                              <AlertTriangle className="h-3 w-3" />
                              Allergy ({activeMember?.name}): {conflicts.allergyMatches.join(", ")}
                            </span>
                          )}
                          {conflicts.dislikeMatches.length > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                              Dislike: {conflicts.dislikeMatches.join(", ")}
                            </span>
                          )}
                        </div>
                      )}

                      <ul className="mt-3 space-y-1 border-t border-stone-100 pt-2.5 text-xs text-stone-600">
                        {r.ingredients.slice(0, 5).map((ing) => (
                          <li key={ing.id} className="truncate">
                            • {ing.quantity}{" "}
                            {ing.unit === "portion" && ing.portionLabel
                              ? `× ${ing.portionLabel}`
                              : ing.unit}{" "}
                            {ing.foodName}
                            {ing.foodBrand ? ` (${ing.foodBrand})` : ""}
                          </li>
                        ))}
                        {r.ingredients.length > 5 && (
                          <li className="text-stone-400">
                            +{r.ingredients.length - 5} more ingredients
                          </li>
                        )}
                      </ul>
                    </div>

                    <div className="mt-4 flex justify-end gap-2 border-t border-stone-100 pt-3">
                      <button
                        type="button"
                        onClick={() => openEditRecipeModal(r)}
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteRecipe(r.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )
        )}

        {/* DRINKS & SNACKS BUILDER TAB */}
        {tab === "combos" && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => openNewComboModal("BEVERAGE")}
                className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-left hover:bg-amber-50"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-600 text-white">
                  <Coffee className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-stone-900">+ Build a Brew / Beverage</p>
                  <p className="text-xs text-stone-600">Decaf, tea, coffee, milk, sugar, Coffee-Mate</p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => openNewComboModal("ALCOHOL")}
                className="flex items-center gap-3 rounded-2xl border border-purple-200 bg-purple-50/70 p-4 text-left hover:bg-purple-50"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-700 text-white">
                  <Wine className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-stone-900">+ Build an Alcoholic Drink</p>
                  <p className="text-xs text-stone-600">Single/Double spirit + mixer, wine, beer</p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => openNewComboModal("SNACK")}
                className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-left hover:bg-emerald-50"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-700 text-white">
                  <Carrot className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-stone-900">+ Build a Go-To Snack</p>
                  <p className="text-xs text-stone-600">Celery & carrots, yogurt bowl, toast, etc.</p>
                </div>
              </button>
            </div>

            {filteredCombos.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center">
                <Coffee className="mx-auto h-10 w-10 text-stone-300" />
                <p className="mt-3 text-sm font-semibold text-stone-700">
                  No saved go-to drinks or snacks yet
                </p>
                <p className="mt-1 text-xs text-stone-500">
                  Build your regulars once (like your decaf brew, tea with milk, double JD & Pepsi Max, or celery & carrots) — they&apos;ll appear as 1-tap buttons on Today&apos;s Dashboard and auto-add ingredients to your shopping list.
                </p>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {filteredCombos.map((item) => {
                  const meta =
                    COMBO_KIND_META[item.kind === "MEAL" ? "SNACK" : item.kind];
                  return (
                    <article
                      key={item.id}
                      className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-4"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span
                              className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.badgeClass}`}
                            >
                              {meta.label}
                            </span>
                            <h3 className="mt-1.5 text-base font-bold text-stone-900">
                              {item.title}
                            </h3>
                          </div>
                          <span className="shrink-0 rounded-lg bg-teal-50 px-2.5 py-1 font-mono text-xs font-bold text-teal-800">
                            {item.kcalPerServing} kcal
                          </span>
                        </div>
                        <ul className="mt-2.5 space-y-1 border-t border-stone-100 pt-2 text-xs text-stone-600">
                          {item.ingredients.map((ing) => (
                            <li key={ing.id} className="truncate">
                              • {ing.quantity}{" "}
                              {ing.unit === "portion" && ing.portionLabel
                                ? `× ${ing.portionLabel}`
                                : ing.unit}{" "}
                              {ing.foodName}
                              {ing.foodBrand ? ` (${ing.foodBrand})` : ""}
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-3">
                        <button
                          type="button"
                          onClick={() => quickLogComboToday(item)}
                          className="inline-flex items-center gap-1 rounded-xl bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Log Today
                        </button>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditComboModal(item, true)}
                            title="Duplicate to create a variation"
                            className="rounded-lg border border-stone-200 p-1.5 text-stone-600 hover:bg-stone-50"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditComboModal(item, false)}
                            title="Edit"
                            className="rounded-lg border border-stone-200 p-1.5 text-stone-600 hover:bg-stone-50"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteRecipe(item.id)}
                            title="Delete"
                            className="rounded-lg border border-stone-200 p-1.5 text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* FOODS & CUSTOM BRANDS TAB */}
        {tab === "foods" && (
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {filteredFoods.map((f) => (
              <div
                key={f.id}
                className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex min-w-0 items-start gap-2.5">
                      {f.imageUrl && (
                        <img
                          src={f.imageUrl}
                          alt={f.name}
                          loading="lazy"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).style.display = "none";
                          }}
                          className="h-12 w-12 shrink-0 rounded-xl border border-stone-200 bg-stone-50 object-contain p-0.5"
                        />
                      )}
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-bold text-stone-900">{f.name}</h3>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                          {f.brand && (
                            <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                              {f.brand}
                            </span>
                          )}
                          <span className="text-[11px] text-stone-400">
                            {f.aisleCategoryId ? aisleMap.get(f.aisleCategoryId) || "Other" : "Other"}
                          </span>
                          {f.isPantryStaple && (
                            <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                              Cupboard Staple
                            </span>
                          )}
                          {f.estimatedPriceGbp != null && (
                            <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-700">
                              ~£{f.estimatedPriceGbp.toFixed(2)}
                            </span>
                          )}
                          {f.abvPercent != null && f.abvPercent > 0 && (
                            <span className="rounded bg-purple-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-purple-700">
                              {f.abvPercent}% ABV
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-lg bg-teal-50 px-2 py-1 font-mono text-xs font-bold text-teal-800">
                      {Math.round(f.kcalPer100)} kcal / 100{f.baseUnit}
                    </span>
                  </div>

                  {/* Custom Portions Preview */}
                  {f.portions.length > 0 && (
                    <div className="mt-3 space-y-1">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-400">
                        Portion Sizes
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {f.portions.map((p) => {
                          const pKcal = calculateFoodKcal({
                            kcalPer100: f.kcalPer100,
                            quantity: p.amountInBaseUnit,
                            unit: f.baseUnit,
                          });
                          return (
                            <span
                              key={p.id}
                              className="rounded-lg border border-stone-200 bg-stone-50 px-2 py-1 text-[11px] text-stone-700"
                            >
                              <strong>{p.label}</strong> ({p.amountInBaseUnit}
                              {f.baseUnit}) · {pKcal} kcal
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {f.allergenTags.length > 0 && (
                    <p className="mt-2 text-[11px] text-red-600">
                      Allergens: {f.allergenTags.join(", ")}
                    </p>
                  )}
                </div>

                <div className="mt-3 flex justify-end gap-2 border-t border-stone-100 pt-2.5">
                  <button
                    type="button"
                    onClick={() => openEditFoodModal(f)}
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50"
                  >
                    <Pencil className="h-3 w-3" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteFood(f.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-3 w-3" />
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* EXTERNAL LOOKUP TAB (Smart 2-Key Search: Food Keywords + UK Brand/Supermarket) */}
        {tab === "lookup" && (
          <div className="space-y-4">
            <form
              onSubmit={runLookup}
              className="space-y-3 rounded-2xl border border-stone-200 bg-white p-4"
            >
              <div className="grid gap-2.5 md:grid-cols-12">
                {/* Key 1: Food / Keyword Chips */}
                <div className="md:col-span-5">
                  <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-stone-500">
                    Food / Keywords (or Barcode)
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-2.5 py-1.5 focus-within:border-teal-600">
                    <Globe className="h-4 w-4 shrink-0 text-stone-400" />
                    {lookupKeywords.map((kw, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1 rounded-lg bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-800 border border-teal-200"
                      >
                        {kw}
                        <button
                          type="button"
                          onClick={() => removeLookupKeywordChip(idx)}
                          aria-label={`Remove keyword ${kw}`}
                          className="text-teal-600 hover:text-teal-900"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                    <input
                      type="text"
                      value={lookupQuery}
                      onChange={(e) => setLookupQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "," && lookupQuery.trim()) {
                          e.preventDefault();
                          addLookupKeywordChip(lookupQuery);
                        }
                      }}
                      placeholder={
                        lookupKeywords.length > 0
                          ? "Add another keyword..."
                          : "e.g. sausage rolls, crumpets, special k..."
                      }
                      className="min-w-[120px] flex-1 bg-transparent py-1 text-sm focus:outline-none"
                    />
                    {lookupQuery.trim().length >= 2 && !/^\d{8,14}$/.test(lookupQuery.trim()) && (
                      <button
                        type="button"
                        onClick={() => addLookupKeywordChip(lookupQuery)}
                        className="rounded-md bg-stone-100 px-2 py-0.5 text-[11px] font-semibold text-stone-700 hover:bg-stone-200"
                      >
                        + Key
                      </button>
                    )}
                  </div>
                </div>

                {/* Key 2: Brand / Supermarket */}
                <div className="md:col-span-3">
                  <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-stone-500">
                    Supermarket / Brand (Optional)
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type="text"
                      value={lookupBrand}
                      onChange={(e) => setLookupBrand(e.target.value)}
                      placeholder="e.g. Aldi, Tesco, Heinz..."
                      className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                    />
                    {lookupBrand && (
                      <button
                        type="button"
                        onClick={() => toggleSupermarketChip(lookupBrand)}
                        aria-label="Clear brand filter"
                        className="absolute right-2 rounded p-0.5 text-stone-400 hover:text-stone-700"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Region + Scan + Search */}
                <div className="flex items-end gap-2 md:col-span-4">
                  <select
                    aria-label="Search region"
                    value={lookupRegion}
                    onChange={(e) =>
                      setLookupRegion(e.target.value as "uk_first" | "uk_only" | "global")
                    }
                    className="rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-sm font-medium text-stone-700"
                  >
                    <option value="uk_first">UK First</option>
                    <option value="uk_only">UK Only</option>
                    <option value="global">Global</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setScannerOpen(true)}
                    className="inline-flex items-center gap-1 rounded-xl border border-teal-700 bg-teal-50 px-3 py-2 text-sm font-semibold text-teal-800 hover:bg-teal-100"
                  >
                    <ScanBarcode className="h-4 w-4" />
                    Scan
                  </button>
                  <button
                    type="submit"
                    disabled={lookupLoading}
                    className="flex-1 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
                  >
                    {lookupLoading ? "..." : "Search"}
                  </button>
                </div>
              </div>

              {/* 1-Tap UK Supermarket Filter Pills */}
              <div className="flex flex-wrap items-center gap-1.5 border-t border-stone-100 pt-2.5">
                <span className="mr-1 text-[11px] font-semibold text-stone-400">
                  UK Shops:
                </span>
                {[
                  "Aldi",
                  "Lidl",
                  "Tesco",
                  "Sainsbury's",
                  "Asda",
                  "Morrisons",
                  "M&S",
                  "Co-op",
                  "Waitrose",
                  "Iceland",
                  "Greggs",
                ].map((shop) => {
                  const active = lookupBrand.toLowerCase() === shop.toLowerCase();
                  return (
                    <button
                      key={shop}
                      type="button"
                      onClick={() => toggleSupermarketChip(shop)}
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold transition-colors ${
                        active
                          ? "bg-indigo-600 text-white"
                          : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                      }`}
                    >
                      {shop}
                    </button>
                  );
                })}
              </div>
            </form>

            {/* Active Smart Search Explanation */}
            {lookupMeta.appliedBrand && lookupResults.length > 0 && lookupMeta.exactBrandMatches === 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
                No calorie-complete <strong>{lookupMeta.appliedBrand}</strong> entry was found in Open Food Facts for{" "}
                <strong>{lookupMeta.appliedKeywords.join(" ")}</strong> — showing the closest UK supermarket matches below. Click{" "}
                <strong>Import &amp; Customize</strong> on the nearest match and set the brand to{" "}
                <strong>{lookupBrand || lookupMeta.appliedBrand}</strong> (or tweak the calories to match the packet).
              </div>
            )}

            <p className="text-xs text-stone-500">
              Tip: Type a food like <strong>sausage rolls</strong> and tap a UK shop pill (like <strong>Aldi</strong>), separate multiple keywords with a comma (<code>,</code>) or <strong>+ Key</strong>, or scan a packet barcode{usdaConfigured ? " (+ USDA enabled)" : ""}.
            </p>

            {lookupMessage && (
              <div className="rounded-xl border border-stone-200 bg-white p-4 text-sm text-stone-600">
                {lookupMessage}
              </div>
            )}

            <div className="grid gap-3 md:grid-cols-2">
              {lookupResults.map((item) => (
                <div
                  key={`${item.source}-${item.externalId}`}
                  className={`flex flex-col justify-between gap-3 rounded-2xl border bg-white p-4 ${
                    item.isBrandMatch ? "border-indigo-300 ring-1 ring-indigo-200" : "border-stone-200"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      {item.imageUrl && (
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          loading="lazy"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).style.display = "none";
                          }}
                          className="h-14 w-14 shrink-0 rounded-xl border border-stone-200 bg-stone-50 object-contain p-0.5"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-stone-900">{item.name}</p>
                        <p className="text-xs text-stone-500">
                          {item.brand ? `${item.brand} · ` : ""}
                          <strong className="text-teal-800">
                            {item.kcalPer100} kcal / 100{item.baseUnit}
                          </strong>
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          {item.isBrandMatch && (
                            <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-bold text-indigo-800">
                              Shop/Brand Match
                            </span>
                          )}
                          {item.isUK && (
                            <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                              UK
                            </span>
                          )}
                          {item.packSize && (
                            <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-600">
                              Pack: {item.packSize}
                            </span>
                          )}
                          <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-semibold text-stone-500">
                            {item.source === "USDA" ? "USDA" : "Open Food Facts"}
                          </span>
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        openNewFoodModal({
                          ...item,
                          brand:
                            !item.isBrandMatch && lookupBrand.trim()
                              ? lookupBrand.trim()
                              : item.brand,
                        })
                      }
                      className="shrink-0 rounded-xl bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                    >
                      Import &amp; Customize
                    </button>
                  </div>

                  {/* Per-serving / Per-slice / Per-average-bowl calorie breakdown */}
                  {item.suggestedPortions && item.suggestedPortions.length > 0 && (
                    <div className="border-t border-stone-100 pt-2.5">
                      <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-stone-400">
                        Estimated Calories by Portion
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {item.suggestedPortions.map((sp, idx) => {
                          const pKcal = calculateFoodKcal({
                            kcalPer100: item.kcalPer100,
                            quantity: sp.amountInBaseUnit,
                            unit: item.baseUnit,
                          });
                          return (
                            <span
                              key={idx}
                              className="rounded-lg border border-stone-200 bg-stone-50 px-2 py-1 text-[11px] text-stone-700"
                            >
                              <strong>{sp.label}</strong> ({sp.amountInBaseUnit}
                              {item.baseUnit}) ·{" "}
                              <span className="font-mono font-semibold text-teal-800">
                                {pKcal} kcal
                              </span>
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* BARCODE SCANNER MODAL */}
      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={handleBarcodeDetected}
      />

      {/* QUICK DRINK / SNACK BUILDER MODAL */}
      {comboModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-stone-900">
                {editingComboId ? "Edit Go-To Drink / Snack" : "Build a Go-To Drink or Snack"}
              </h3>
              <button
                type="button"
                onClick={() => setComboModalOpen(false)}
                className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={saveCombo} className="mt-4 space-y-4">
              {comboError && (
                <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                  {comboError}
                </div>
              )}

              {/* Category Picker */}
              <div className="grid grid-cols-3 gap-2">
                {(["BEVERAGE", "ALCOHOL", "SNACK"] as const).map((k) => {
                  const active = comboKind === k;
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setComboKind(k)}
                      className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
                        active
                          ? "border-teal-700 bg-teal-700 text-white"
                          : "border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
                      }`}
                    >
                      {k === "BEVERAGE" && <Coffee className="h-4 w-4" />}
                      {k === "ALCOHOL" && <Wine className="h-4 w-4" />}
                      {k === "SNACK" && <Carrot className="h-4 w-4" />}
                      <span>{COMBO_KIND_META[k].label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-stone-700">
                    Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={comboTitle}
                    onChange={(e) => setComboTitle(e.target.value)}
                    placeholder={COMBO_KIND_META[comboKind].placeholder}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="flex flex-col justify-center rounded-xl bg-teal-50 px-3 py-2 text-right">
                  <span className="text-[11px] font-medium text-teal-700">Total Calories</span>
                  <span className="font-mono text-lg font-bold text-teal-900">
                    {comboCaloriePreview} kcal
                  </span>
                </div>
              </div>

              {/* 1-Tap Quick-Add Ingredient Chips */}
              <div className="rounded-2xl border border-stone-200 bg-stone-50 p-3.5">
                <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-stone-500">
                  Quick-Add Common {COMBO_KIND_META[comboKind].label} Ingredients
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {COMBO_KIND_META[comboKind].quickFoodIds
                    .map((id) => foodMap.get(id))
                    .filter((f): f is HydratedFood => Boolean(f))
                    .map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => addQuickFoodToCombo(f)}
                        className="inline-flex items-center gap-1 rounded-full border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:border-teal-600 hover:bg-teal-50 hover:text-teal-900"
                      >
                        <Plus className="h-3 w-3 text-teal-700" />
                        {f.name}
                        {f.brand ? ` (${f.brand})` : ""}
                      </button>
                    ))}
                </div>
              </div>

              {/* Ingredients List */}
              <div className="rounded-2xl border border-stone-200 bg-stone-50 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wide text-stone-600">
                    What&apos;s In It ({comboIngredients.length})
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      const first = foods[0];
                      if (!first) return;
                      addQuickFoodToCombo(first);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-semibold text-stone-700 hover:bg-stone-100"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Any Food
                  </button>
                </div>

                {comboIngredients.length === 0 ? (
                  <p className="py-3 text-center text-xs text-stone-500">
                    Tap any quick-add chip above or click &quot;Add Any Food&quot; to start building.
                  </p>
                ) : (
                  comboIngredients.map((ing, idx) => {
                    const selectedFood = foodMap.get(ing.foodId);
                    return (
                      <div key={idx} className="grid grid-cols-12 items-center gap-2">
                        <select
                          value={ing.foodId}
                          onChange={(e) => {
                            const nextFood = foodMap.get(e.target.value);
                            const defP = nextFood?.portions[0];
                            setComboIngredients((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? {
                                      ...item,
                                      foodId: e.target.value,
                                      quantity: defP ? "1" : "50",
                                      unit: defP ? "portion" : nextFood?.baseUnit || "g",
                                      foodPortionId: defP?.id || "",
                                    }
                                  : item
                              )
                            );
                          }}
                          className="col-span-5 rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs"
                        >
                          {foods.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name}
                              {f.brand ? ` (${f.brand})` : ""}
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          step="any"
                          min="0.01"
                          value={ing.quantity}
                          onChange={(e) =>
                            setComboIngredients((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, quantity: e.target.value } : item
                              )
                            )
                          }
                          className="col-span-2 rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs font-mono"
                        />
                        <select
                          value={
                            ing.unit === "portion" && ing.foodPortionId
                              ? `portion:${ing.foodPortionId}`
                              : ing.unit
                          }
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val.startsWith("portion:")) {
                              const pid = val.slice("portion:".length);
                              setComboIngredients((prev) =>
                                prev.map((item, i) =>
                                  i === idx
                                    ? { ...item, unit: "portion", foodPortionId: pid }
                                    : item
                                )
                              );
                            } else {
                              setComboIngredients((prev) =>
                                prev.map((item, i) =>
                                  i === idx
                                    ? {
                                        ...item,
                                        unit: val as IngredientDraft["unit"],
                                        foodPortionId: "",
                                      }
                                    : item
                                )
                              );
                            }
                          }}
                          className="col-span-4 rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs"
                        >
                          {selectedFood?.portions.map((p) => (
                            <option key={p.id} value={`portion:${p.id}`}>
                              {p.label} ({p.amountInBaseUnit}
                              {selectedFood.baseUnit})
                            </option>
                          ))}
                          <option value="g">g</option>
                          <option value="ml">ml</option>
                          <option value="tsp">tsp</option>
                          <option value="tbsp">tbsp</option>
                          <option value="piece">piece</option>
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            setComboIngredients((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="col-span-1 text-stone-400 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setComboModalOpen(false)}
                  className="rounded-xl border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800"
                >
                  {editingComboId ? "Save Changes" : "Save Go-To Item"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CUSTOM BRANDED FOOD MODAL */}
      {foodModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-3xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-stone-900">
                {editingFoodId ? "Edit Food / Branded Item" : "Create Custom Food / Brand"}
              </h3>
              <button
                type="button"
                onClick={() => setFoodModalOpen(false)}
                className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={saveFood} className="mt-4 space-y-4">
              {foodError && (
                <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                  {foodError}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-stone-700">
                    Food Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={foodName}
                    onChange={(e) => setFoodName(e.target.value)}
                    placeholder="e.g. Baked Beans, Protein Yogurt"
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-stone-700">
                    Brand (Optional)
                  </label>
                  <input
                    type="text"
                    value={foodBrand}
                    onChange={(e) => setFoodBrand(e.target.value)}
                    placeholder="e.g. Heinz, Fage, Alpro"
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-stone-700">
                    Measured In
                  </label>
                  <select
                    value={foodBaseUnit}
                    onChange={(e) => setFoodBaseUnit(e.target.value as "g" | "ml")}
                    className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="g">Grams (g) — solids</option>
                    <option value="ml">Milliliters (ml) — liquids</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-stone-700">
                    Supermarket Aisle
                  </label>
                  <select
                    value={foodAisleId}
                    onChange={(e) => setFoodAisleId(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                  >
                    {aisles.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Flexible Calorific Value Input */}
              <div className="rounded-2xl border border-teal-200 bg-teal-50/50 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-teal-900">
                    <Sparkles className="h-3.5 w-3.5" />
                    Calorific Value
                  </span>
                  <div className="flex rounded-lg border border-teal-200 bg-white p-0.5 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setCalorieInputMode("per100")}
                      className={`rounded-md px-2.5 py-1 ${
                        calorieInputMode === "per100"
                          ? "bg-teal-700 text-white"
                          : "text-stone-600"
                      }`}
                    >
                      Per 100{foodBaseUnit}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCalorieInputMode("perServing")}
                      className={`rounded-md px-2.5 py-1 ${
                        calorieInputMode === "perServing"
                          ? "bg-teal-700 text-white"
                          : "text-stone-600"
                      }`}
                    >
                      Per Default Portion
                    </button>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 items-end">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-stone-700">
                      {calorieInputMode === "per100"
                        ? `Calories per 100 ${foodBaseUnit}`
                        : `Calories per default portion (${defaultPortionAmountNum || "?"} ${foodBaseUnit})`}
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      required
                      value={foodKcalValue}
                      onChange={(e) => setFoodKcalValue(e.target.value)}
                      className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm font-mono font-semibold"
                    />
                  </div>
                  <div className="rounded-xl bg-white px-3 py-2 text-xs text-stone-600 border border-stone-200">
                    Stored canonical rate:{" "}
                    <strong className="text-teal-800">
                      {previewKcalPer100} kcal / 100{foodBaseUnit}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Custom Portion Sizes */}
              <div className="rounded-2xl border border-stone-200 bg-stone-50 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wide text-stone-600">
                      Custom Portion Sizes
                    </h4>
                    <p className="text-[11px] text-stone-500">
                      Define reusable portions (e.g., &quot;1 slice&quot; = 36g, &quot;1 tin&quot; = 400g).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setPortions((prev) => [
                        ...prev,
                        { label: "", amountInBaseUnit: "100", isDefault: prev.length === 0 },
                      ])
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-white border border-stone-300 px-2.5 py-1 text-xs font-semibold text-stone-700 hover:bg-stone-100"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Portion
                  </button>
                </div>

                {portions.map((p, idx) => {
                  const pKcal = calculateFoodKcal({
                    kcalPer100: previewKcalPer100,
                    quantity: Number(p.amountInBaseUnit) || 0,
                    unit: foodBaseUnit,
                  });
                  return (
                    <div key={idx} className="grid grid-cols-12 items-center gap-2">
                      <input
                        type="radio"
                        name="defaultPortion"
                        checked={p.isDefault}
                        title="Set as default portion"
                        onChange={() =>
                          setPortions((prev) =>
                            prev.map((item, i) => ({ ...item, isDefault: i === idx }))
                          )
                        }
                        className="col-span-1 h-4 w-4 accent-teal-700"
                      />
                      <input
                        type="text"
                        value={p.label}
                        onChange={(e) =>
                          setPortions((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, label: e.target.value } : item
                            )
                          )
                        }
                        placeholder="e.g. 1 pot, 1 slice"
                        className="col-span-5 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                      <div className="col-span-3 flex items-center gap-1">
                        <input
                          type="number"
                          step="any"
                          min="0.01"
                          value={p.amountInBaseUnit}
                          onChange={(e) =>
                            setPortions((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, amountInBaseUnit: e.target.value }
                                  : item
                              )
                            )
                          }
                          className="w-full rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs font-mono"
                        />
                        <span className="text-xs text-stone-500">{foodBaseUnit}</span>
                      </div>
                      <span className="col-span-2 text-right font-mono text-[11px] font-semibold text-teal-800">
                        {pKcal} kcal
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setPortions((prev) => prev.filter((_, i) => i !== idx))
                        }
                        disabled={portions.length <= 1}
                        className="col-span-1 text-stone-400 hover:text-red-600 disabled:opacity-30"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Optional UK Pack Price, Pantry Staple & ABV% */}
              <div className="rounded-2xl border border-stone-200 bg-stone-50 p-3.5 space-y-3">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-stone-700">
                      Est. Pack Price (£)
                    </label>
                    <input
                      type="number"
                      step="0.05"
                      min="0"
                      value={foodPriceGbp}
                      onChange={(e) => setFoodPriceGbp(e.target.value)}
                      placeholder="e.g. 2.20"
                      className="w-full rounded-xl border border-stone-300 bg-white px-3 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-stone-700">
                      Pack Size ({foodBaseUnit})
                    </label>
                    <input
                      type="number"
                      step="1"
                      min="1"
                      value={foodPackSizeBase}
                      onChange={(e) => setFoodPackSizeBase(e.target.value)}
                      placeholder="e.g. 400"
                      className="w-full rounded-xl border border-stone-300 bg-white px-3 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-stone-700">
                      ABV % (Alcohol)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="100"
                      value={foodAbv}
                      onChange={(e) => setFoodAbv(e.target.value)}
                      placeholder="e.g. 40 or 12.5"
                      className="w-full rounded-xl border border-stone-300 bg-white px-3 py-1.5 font-mono text-xs"
                    />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs font-semibold text-stone-700">
                  <input
                    type="checkbox"
                    checked={foodIsPantry}
                    onChange={(e) => setFoodIsPantry(e.target.checked)}
                    className="h-4 w-4 accent-teal-700"
                  />
                  Pantry / Cupboard Staple (group under &quot;Check Cupboard&quot; on shopping lists)
                </label>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-700">
                  Allergen Tags (comma-separated)
                </label>
                <input
                  type="text"
                  value={foodAllergens}
                  onChange={(e) => setFoodAllergens(e.target.value)}
                  placeholder="e.g. dairy, gluten, peanuts"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFoodModalOpen(false)}
                  className="rounded-xl border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800"
                >
                  {editingFoodId ? "Save Changes" : "Save Food Item"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RECIPE BUILDER MODAL */}
      {recipeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-stone-900">
                {editingRecipeId ? "Edit Recipe" : "Create Recipe"}
              </h3>
              <button
                type="button"
                onClick={() => setRecipeModalOpen(false)}
                className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={saveRecipe} className="mt-4 space-y-4">
              {!editingRecipeId && (
                <div className="rounded-2xl border border-teal-200 bg-teal-50/50 p-3 space-y-2">
                  <label className="block text-xs font-bold text-teal-900">
                    Import from Recipe URL (BBC Good Food, Pinch of Nom, Tesco, etc.)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="url"
                      value={importUrl}
                      onChange={(e) => setImportUrl(e.target.value)}
                      placeholder="https://www.bbcgoodfood.com/recipes/..."
                      className="flex-1 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={importRecipeFromUrl}
                      disabled={importingUrl || !importUrl.trim()}
                      className="rounded-xl bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                    >
                      {importingUrl ? "Importing..." : "Fetch URL"}
                    </button>
                  </div>
                  {unmatchedLines.length > 0 && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900">
                      <p className="font-bold">
                        Imported recipe! Review these unmatched ingredient lines and add them manually if needed:
                      </p>
                      <ul className="mt-1 list-disc pl-4 space-y-0.5">
                        {unmatchedLines.map((l, i) => (
                          <li key={i}>{l}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {recipeError && (
                <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                  {recipeError}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-stone-700">
                    Recipe Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={recipeTitle}
                    onChange={(e) => setRecipeTitle(e.target.value)}
                    placeholder="e.g. Chicken & Broccoli Rice Bowl"
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-stone-700">
                    Servings
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.1"
                    required
                    value={recipeServings}
                    onChange={(e) => setRecipeServings(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-stone-700">
                    Prep (min)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={recipePrep}
                    onChange={(e) => setRecipePrep(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-stone-700">
                    Cook (min)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={recipeCook}
                    onChange={(e) => setRecipeCook(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="flex flex-col justify-center rounded-xl bg-teal-50 px-3 py-2 text-right">
                  <span className="text-[11px] font-medium text-teal-700">Live Calories</span>
                  <span className="font-mono text-base font-bold text-teal-900">
                    {recipeCaloriePreview.kcalPerServing} kcal / srv
                  </span>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-700">
                  Diet Tags
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {DIET_TAG_OPTIONS.map((tag) => {
                    const selected = recipeDietTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() =>
                          setRecipeDietTags((prev) =>
                            selected ? prev.filter((x) => x !== tag) : [...prev, tag]
                          )
                        }
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                          selected
                            ? "bg-teal-700 text-white"
                            : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Ingredients Editor */}
              <div className="rounded-2xl border border-stone-200 bg-stone-50 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wide text-stone-600">
                    Ingredients (Total: {recipeCaloriePreview.totalKcal} kcal)
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      const first = foods[0];
                      if (!first) return;
                      setIngredients((prev) => [
                        ...prev,
                        {
                          foodId: first.id,
                          quantity: "100",
                          unit: first.baseUnit,
                          foodPortionId: "",
                          notes: "",
                        },
                      ]);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-semibold text-stone-700 hover:bg-stone-100"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Ingredient
                  </button>
                </div>

                {ingredients.map((ing, idx) => {
                  const selectedFood = foodMap.get(ing.foodId);
                  return (
                    <div key={idx} className="grid grid-cols-12 items-center gap-2">
                      <select
                        value={ing.foodId}
                        onChange={(e) => {
                          const nextFood = foodMap.get(e.target.value);
                          setIngredients((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? {
                                    ...item,
                                    foodId: e.target.value,
                                    unit: nextFood?.baseUnit || "g",
                                    foodPortionId: "",
                                  }
                                : item
                            )
                          );
                        }}
                        className="col-span-5 rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs"
                      >
                        {foods.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name}
                            {f.brand ? ` (${f.brand})` : ""}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        step="any"
                        min="0.01"
                        value={ing.quantity}
                        onChange={(e) =>
                          setIngredients((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, quantity: e.target.value } : item
                            )
                          )
                        }
                        className="col-span-2 rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs font-mono"
                      />
                      <select
                        value={
                          ing.unit === "portion" && ing.foodPortionId
                            ? `portion:${ing.foodPortionId}`
                            : ing.unit
                        }
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val.startsWith("portion:")) {
                            const pid = val.slice("portion:".length);
                            setIngredients((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, unit: "portion", foodPortionId: pid }
                                  : item
                              )
                            );
                          } else {
                            setIngredients((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? {
                                      ...item,
                                      unit: val as IngredientDraft["unit"],
                                      foodPortionId: "",
                                    }
                                  : item
                              )
                            );
                          }
                        }}
                        className="col-span-4 rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs"
                      >
                        <option value="g">g</option>
                        <option value="kg">kg</option>
                        <option value="ml">ml</option>
                        <option value="L">L</option>
                        <option value="tsp">tsp</option>
                        <option value="tbsp">tbsp</option>
                        <option value="piece">piece</option>
                        {selectedFood?.portions.map((p) => (
                          <option key={p.id} value={`portion:${p.id}`}>
                            {p.label} ({p.amountInBaseUnit}
                            {selectedFood.baseUnit})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          setIngredients((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="col-span-1 text-stone-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-700">
                  Description / Notes
                </label>
                <input
                  type="text"
                  value={recipeDesc}
                  onChange={(e) => setRecipeDesc(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-700">
                  Cooking Instructions
                </label>
                <textarea
                  rows={3}
                  value={recipeInstructions}
                  onChange={(e) => setRecipeInstructions(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRecipeModalOpen(false)}
                  className="rounded-xl border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800"
                >
                  {editingRecipeId ? "Update Recipe" : "Save Recipe"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
