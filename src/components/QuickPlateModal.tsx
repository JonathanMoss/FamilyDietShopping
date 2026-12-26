"use client";

import React, { useMemo, useState } from "react";
import { Plus, Trash2, UtensilsCrossed, X } from "lucide-react";
import { calculateFoodKcal } from "@/lib/domain/calories";
import type { HydratedFood } from "@/lib/server/recipes";

interface PlateItemDraft {
  foodId: string;
  quantity: string;
  unit: "g" | "kg" | "ml" | "L" | "tsp" | "tbsp" | "piece" | "portion";
  foodPortionId: string;
}

interface QuickPlateModalProps {
  open: boolean;
  onClose: () => void;
  memberId: string;
  date: string;
  foods: HydratedFood[];
  onSaved: () => void;
}

export function QuickPlateModal({
  open,
  onClose,
  memberId,
  date,
  foods,
  onSaved,
}: QuickPlateModalProps) {
  const [slotLabel, setSlotLabel] = useState("Breakfast");
  const [mealTime, setMealTime] = useState(() => {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  });
  const [items, setItems] = useState<PlateItemDraft[]>(() => {
    const first = foods[0];
    if (!first) return [];
    const defP = first.portions[0];
    return [
      {
        foodId: first.id,
        quantity: defP ? "1" : String(first.defaultPortionAmount || 100),
        unit: defP ? "portion" : first.baseUnit,
        foodPortionId: defP?.id || "",
      },
    ];
  });
  const [saveAsReusable, setSaveAsReusable] = useState(true);
  const [plateName, setPlateName] = useState("");
  const [saveKind, setSaveKind] = useState<"MEAL" | "SNACK">("MEAL");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const foodMap = useMemo(() => new Map(foods.map((f) => [f.id, f])), [foods]);

  const totalKcal = useMemo(() => {
    return items.reduce((sum, item) => {
      const f = foodMap.get(item.foodId);
      if (!f) return sum;
      const p = f.portions.find((x) => x.id === item.foodPortionId);
      return (
        sum +
        calculateFoodKcal({
          kcalPer100: f.kcalPer100,
          quantity: Number(item.quantity) || 0,
          unit: item.unit,
          defaultPortionAmount: f.defaultPortionAmount,
          customPortionAmount: p?.amountInBaseUnit ?? null,
        })
      );
    }, 0);
  }, [items, foodMap]);

  if (!open) return null;

  function addItemRow() {
    const first = foods[0];
    if (!first) return;
    const defP = first.portions[0];
    setItems((prev) => [
      ...prev,
      {
        foodId: first.id,
        quantity: defP ? "1" : String(first.defaultPortionAmount || 100),
        unit: defP ? "portion" : first.baseUnit,
        foodPortionId: defP?.id || "",
      },
    ]);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const valid = items.filter((i) => i.foodId && Number(i.quantity) > 0);
    if (valid.length === 0) {
      setError("Add at least one food item to your plate.");
      return;
    }
    if (saveAsReusable && !plateName.trim()) {
      setError("Enter a name to save this plate as a reusable meal/snack.");
      return;
    }

    setSubmitting(true);
    try {
      if (saveAsReusable) {
        const rRes = await fetch("/api/recipes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: saveKind,
            title: plateName.trim(),
            servings: 1,
            prepMinutes: 5,
            cookMinutes: 5,
            ingredients: valid.map((i) => ({
              foodId: i.foodId,
              quantity: Number(i.quantity),
              unit: i.unit,
              foodPortionId: i.unit === "portion" && i.foodPortionId ? i.foodPortionId : null,
            })),
          }),
        });
        const rData = await rRes.json();
        if (!rRes.ok) {
          setError(rData.error || "Could not save reusable plate");
          return;
        }
        await fetch("/api/schedule", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            memberId,
            date,
            mealTime,
            slotLabel,
            recipeId: rData.recipe.id,
            portionMultiplier: 1,
          }),
        });
      } else {
        for (const i of valid) {
          await fetch("/api/schedule", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              memberId,
              date,
              mealTime,
              slotLabel,
              foodId: i.foodId,
              foodPortionId: i.unit === "portion" && i.foodPortionId ? i.foodPortionId : null,
              portionAmount: Number(i.quantity),
              portionUnit: i.unit,
            }),
          });
        }
      }

      setPlateName("");
      onSaved();
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-3xl bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <UtensilsCrossed className="h-5 w-5 text-teal-700" />
            <h3 className="text-lg font-bold text-stone-900">Build a Quick Plate</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-1 text-xs text-stone-500">
          Mix & match items on the spot (e.g. 2 Crumpets + Butter, or Sausages + Eggs + Beans) and optionally save for reuse.
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && (
            <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-700">Meal Slot</label>
              <input
                type="text"
                required
                value={slotLabel}
                onChange={(e) => setSlotLabel(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-700">Time</label>
              <input
                type="time"
                required
                value={mealTime}
                onChange={(e) => setMealTime(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex flex-col justify-center rounded-xl bg-teal-50 px-3 py-2 text-right">
              <span className="text-[11px] font-medium text-teal-700">Plate Total</span>
              <span className="font-mono text-base font-bold text-teal-900">{totalKcal} kcal</span>
            </div>
          </div>

          <div className="rounded-2xl border border-stone-200 bg-stone-50 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wide text-stone-600">
                Items on Plate ({items.length})
              </span>
              <button
                type="button"
                onClick={addItemRow}
                className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-semibold text-stone-700 hover:bg-stone-100"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Item
              </button>
            </div>

            {items.map((item, idx) => {
              const selectedFood = foodMap.get(item.foodId);
              return (
                <div key={idx} className="grid grid-cols-12 items-center gap-2">
                  <select
                    value={item.foodId}
                    onChange={(e) => {
                      const next = foodMap.get(e.target.value);
                      const defP = next?.portions[0];
                      setItems((prev) =>
                        prev.map((x, i) =>
                          i === idx
                            ? {
                                ...x,
                                foodId: e.target.value,
                                quantity: defP ? "1" : String(next?.defaultPortionAmount || 100),
                                unit: defP ? "portion" : next?.baseUnit || "g",
                                foodPortionId: defP?.id || "",
                              }
                            : x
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
                    value={item.quantity}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, quantity: e.target.value } : x))
                      )
                    }
                    className="col-span-2 rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs font-mono"
                  />
                  <select
                    value={
                      item.unit === "portion" && item.foodPortionId
                        ? `portion:${item.foodPortionId}`
                        : item.unit
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val.startsWith("portion:")) {
                        const pid = val.slice("portion:".length);
                        setItems((prev) =>
                          prev.map((x, i) =>
                            i === idx ? { ...x, unit: "portion", foodPortionId: pid } : x
                          )
                        );
                      } else {
                        setItems((prev) =>
                          prev.map((x, i) =>
                            i === idx
                              ? {
                                  ...x,
                                  unit: val as PlateItemDraft["unit"],
                                  foodPortionId: "",
                                }
                              : x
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
                    onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                    disabled={items.length <= 1}
                    className="col-span-1 text-stone-400 hover:text-red-600 disabled:opacity-30"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Optional Save as Reusable Meal / Snack */}
          <div className="rounded-2xl border border-stone-200 bg-stone-50 p-3.5 space-y-2.5">
            <label className="flex items-center gap-2 text-xs font-semibold text-stone-800">
              <input
                type="checkbox"
                checked={saveAsReusable}
                onChange={(e) => setSaveAsReusable(e.target.checked)}
                className="h-4 w-4 accent-teal-700"
              />
              Also save this plate so I can reuse it in 1 tap later
            </label>
            {saveAsReusable && (
              <div className="grid gap-2 sm:grid-cols-3">
                <input
                  type="text"
                  value={plateName}
                  onChange={(e) => setPlateName(e.target.value)}
                  placeholder="e.g. Sausage, Egg & Beans"
                  className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm sm:col-span-2"
                />
                <select
                  value={saveKind}
                  onChange={(e) => setSaveKind(e.target.value as "MEAL" | "SNACK")}
                  className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="MEAL">Save as Meal</option>
                  <option value="SNACK">Save as Snack</option>
                </select>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
            >
              {submitting ? "Logging..." : "Log Plate"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
