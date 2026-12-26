"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Copy,
  Pencil,
  Plus,
  Store,
  Trash2,
  Users,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import { FastingBanner } from "@/components/FastingBanner";
import { QuickPlateModal } from "@/components/QuickPlateModal";
import {
  addDaysISO,
  formatShortDay,
  getWeekDates,
  getWeekStartISO,
  todayISO,
} from "@/lib/dates";
import { calculateFoodKcal } from "@/lib/domain/calories";
import { isTimeInsideWindow } from "@/lib/domain/schedule";
import type { HydratedFood, HydratedRecipe } from "@/lib/server/recipes";
import type { HydratedScheduledMeal } from "@/lib/server/schedule";

export default function SchedulePage() {
  const { activeMember, members } = useApp();
  const [weekStart, setWeekStart] = useState(() => getWeekStartISO(todayISO()));
  const [meals, setMeals] = useState<HydratedScheduledMeal[]>([]);
  const [recipes, setRecipes] = useState<HydratedRecipe[]>([]);
  const [foods, setFoods] = useState<HydratedFood[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState("");

  // Add Individual Meal Modal
  const [addModalDate, setAddModalDate] = useState<string | null>(null);
  const [plateModalDate, setPlateModalDate] = useState<string | null>(null);
  const [mealMode, setMealMode] = useState<"recipe" | "food" | "quick">("recipe");
  const [mealTime, setMealTime] = useState("12:30");
  const [slotLabel, setSlotLabel] = useState("Lunch");
  const [selectedRecipeId, setSelectedRecipeId] = useState("");
  const [portionMultiplier, setPortionMultiplier] = useState("1");
  const [isLeftover, setIsLeftover] = useState(false);
  const [batchLeftoverEnabled, setBatchLeftoverEnabled] = useState(false);
  const [extraCookServings, setExtraCookServings] = useState("1");
  const [leftoverDate, setLeftoverDate] = useState("");

  // Food + Portion Picker state
  const [selectedFoodId, setSelectedFoodId] = useState("");
  const [foodPortionMode, setFoodPortionMode] = useState<"preset" | "exact">("preset");
  const [selectedFoodPortionId, setSelectedFoodPortionId] = useState("");
  const [foodPortionCount, setFoodPortionCount] = useState("1");
  const [foodExactAmount, setFoodExactAmount] = useState("150");
  const [foodExactUnit, setFoodExactUnit] = useState<"g" | "ml" | "tsp" | "tbsp" | "piece">("g");

  // Quick Entry / Eating Out
  const [quickTitle, setQuickTitle] = useState("");
  const [quickKcal, setQuickKcal] = useState("250");
  const [quickIsAdHoc, setQuickIsAdHoc] = useState(true);
  const [quickReplaceId, setQuickReplaceId] = useState("");

  // Edit Existing Scheduled Meal Modal (update date, time, calories, or portion on any day!)
  const [editingMeal, setEditingMeal] = useState<HydratedScheduledMeal | null>(null);
  const [editDate, setEditDate] = useState("");
  const [editTime, setEditTime] = useState("");
  const [editSlot, setEditSlot] = useState("");
  const [editTitle, setEditTitle] = useState("");
  const [editKcal, setEditKcal] = useState("");
  const [editMultiplier, setEditMultiplier] = useState("1");
  const [editPortionAmount, setEditPortionAmount] = useState("");

  // Shared Family Meal Modal
  const [sharedOpen, setSharedOpen] = useState(false);
  const [sharedDate, setSharedDate] = useState(() => todayISO());
  const [sharedTime, setSharedTime] = useState("18:30");
  const [sharedSlot, setSharedSlot] = useState("Dinner");
  const [sharedRecipeId, setSharedRecipeId] = useState("");
  const [sharedParticipants, setSharedParticipants] = useState<
    Record<string, { included: boolean; portionMultiplier: string }>
  >({});

  const weekDates = useMemo(() => getWeekDates(weekStart), [weekStart]);
  const weekEnd = weekDates[6];

  const loadData = useCallback(async () => {
    if (!activeMember) return;
    setLoading(true);
    try {
      const [sRes, rRes, fRes] = await Promise.all([
        fetch(
          `/api/schedule?memberId=${encodeURIComponent(activeMember.id)}&startDate=${weekStart}&endDate=${weekEnd}`,
          { cache: "no-store" }
        ),
        fetch("/api/recipes", { cache: "no-store" }),
        fetch("/api/foods", { cache: "no-store" }),
      ]);
      if (sRes.ok) setMeals((await sRes.json()).meals || []);
      if (rRes.ok) {
        const rList = (await rRes.json()).recipes || [];
        setRecipes(rList);
        if (!selectedRecipeId && rList[0]) setSelectedRecipeId(rList[0].id);
        if (!sharedRecipeId && rList[0]) setSharedRecipeId(rList[0].id);
      }
      if (fRes.ok) {
        const fList = (await fRes.json()).foods || [];
        setFoods(fList);
        if (!selectedFoodId && fList[0]) {
          setSelectedFoodId(fList[0].id);
          setSelectedFoodPortionId(fList[0].portions?.[0]?.id || "");
          setFoodExactUnit(fList[0].baseUnit);
          setFoodExactAmount(String(fList[0].defaultPortionAmount || 100));
        }
      }
    } finally {
      setLoading(false);
    }
  }, [activeMember, weekStart, weekEnd, selectedRecipeId, sharedRecipeId, selectedFoodId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const selectedFood = useMemo(
    () => foods.find((f) => f.id === selectedFoodId) || null,
    [foods, selectedFoodId]
  );

  const selectedRecipe = useMemo(
    () => recipes.find((r) => r.id === selectedRecipeId) || null,
    [recipes, selectedRecipeId]
  );

  const liveAddKcalPreview = useMemo(() => {
    if (mealMode === "recipe") {
      return Math.round((selectedRecipe?.kcalPerServing || 0) * (Number(portionMultiplier) || 1));
    }
    if (mealMode === "food" && selectedFood) {
      if (foodPortionMode === "preset" && selectedFood.portions.length > 0) {
        const p =
          selectedFood.portions.find((x) => x.id === selectedFoodPortionId) ||
          selectedFood.portions[0];
        return calculateFoodKcal({
          kcalPer100: selectedFood.kcalPer100,
          quantity: Number(foodPortionCount) || 0,
          unit: "portion",
          customPortionAmount: p.amountInBaseUnit,
        });
      }
      return calculateFoodKcal({
        kcalPer100: selectedFood.kcalPer100,
        quantity: Number(foodExactAmount) || 0,
        unit: foodExactUnit,
        defaultPortionAmount: selectedFood.defaultPortionAmount,
      });
    }
    return Math.round(Number(quickKcal) || 0);
  }, [
    mealMode,
    selectedRecipe,
    portionMultiplier,
    selectedFood,
    foodPortionMode,
    selectedFoodPortionId,
    foodPortionCount,
    foodExactAmount,
    foodExactUnit,
    quickKcal,
  ]);

  function openAddModal(date: string, initialMode?: "recipe" | "food" | "quick") {
    setAddModalDate(date);
    setIsLeftover(false);
    setBatchLeftoverEnabled(false);
    setExtraCookServings("1");
    setLeftoverDate(addDaysISO(date, 1));
    setQuickReplaceId("");
    setQuickIsAdHoc(true);
    const defaultSlot = activeMember?.defaultMealSlots?.[0];
    if (defaultSlot) {
      setSlotLabel(defaultSlot.label);
      setMealTime(defaultSlot.time);
    }
    if (initialMode) {
      setMealMode(initialMode);
      if (initialMode === "quick") {
        setSlotLabel("Dinner (Eating Out)");
        setMealTime("19:00");
        setQuickKcal("850");
      }
    } else if (recipes.length === 0) {
      setMealMode("food");
    }
  }

  function openEditMealModal(m: HydratedScheduledMeal) {
    setEditingMeal(m);
    setEditDate(m.date);
    setEditTime(m.mealTime);
    setEditSlot(m.slotLabel);
    setEditTitle(m.title);
    setEditKcal(String(m.kcal));
    setEditMultiplier(String(m.portionMultiplier));
    setEditPortionAmount(m.portionAmount != null ? String(m.portionAmount) : "");
  }

  async function saveEditedMeal(e: React.FormEvent) {
    e.preventDefault();
    if (!editingMeal) return;
    const payload: Record<string, unknown> = {
      date: editDate,
      mealTime: editTime,
      slotLabel: editSlot.trim() || editingMeal.slotLabel,
    };
    if (!editingMeal.recipeId && !editingMeal.foodId) {
      payload.customTitle = editTitle.trim() || editingMeal.title;
      payload.customKcal = Math.max(0, Number(editKcal) || 0);
    } else if (editingMeal.recipeId) {
      payload.portionMultiplier = Math.max(0.1, Number(editMultiplier) || 1);
    } else if (editingMeal.foodId && Number(editPortionAmount) > 0) {
      payload.portionAmount = Number(editPortionAmount);
    }
    const res = await fetch(`/api/schedule/${editingMeal.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      setEditingMeal(null);
      loadData();
    }
  }

  function openSharedModal(date?: string) {
    setSharedDate(date || todayISO());
    const init: Record<string, { included: boolean; portionMultiplier: string }> = {};
    for (const m of members) {
      init[m.id] = { included: true, portionMultiplier: m.role === "MANAGED" ? "0.6" : "1" };
    }
    setSharedParticipants(init);
    setSharedOpen(true);
  }

  async function submitIndividualMeal(e: React.FormEvent) {
    e.preventDefault();
    if (!activeMember || !addModalDate) return;

    const payload: Record<string, unknown> = {
      memberId: activeMember.id,
      date: addModalDate,
      mealTime,
      slotLabel,
    };

    if (mealMode === "recipe") {
      if (!selectedRecipeId) return;
      payload.recipeId = selectedRecipeId;
      payload.portionMultiplier = Number(portionMultiplier) || 1;
      payload.isLeftover = isLeftover;
      if (!isLeftover && batchLeftoverEnabled && Number(extraCookServings) > 0) {
        payload.extraCookServings = Number(extraCookServings);
        payload.leftoverDate = leftoverDate || addDaysISO(addModalDate, 1);
        payload.leftoverSlotLabel = "Lunch (Leftovers)";
        payload.leftoverMealTime = "13:00";
      }
    } else if (mealMode === "food") {
      if (!selectedFood) return;
      payload.foodId = selectedFood.id;
      if (foodPortionMode === "preset" && selectedFood.portions.length > 0) {
        const p =
          selectedFood.portions.find((x) => x.id === selectedFoodPortionId) ||
          selectedFood.portions[0];
        payload.foodPortionId = p.id;
        payload.portionAmount = Number(foodPortionCount) || 1;
        payload.portionUnit = "portion";
      } else {
        payload.portionAmount = Number(foodExactAmount) || 100;
        payload.portionUnit = foodExactUnit;
      }
    } else {
      payload.customTitle = quickTitle.trim();
      payload.customKcal = Number(quickKcal) || 0;
      payload.isAdHoc = quickIsAdHoc;
      if (quickReplaceId) {
        payload.replaceScheduledMealId = quickReplaceId;
      }
    }

    const res = await fetch("/api/schedule", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      setAddModalDate(null);
      setQuickTitle("");
      loadData();
    }
  }

  async function submitSharedMeal(e: React.FormEvent) {
    e.preventDefault();
    if (!sharedRecipeId) return;
    const participants = Object.entries(sharedParticipants)
      .filter(([, v]) => v.included)
      .map(([memberId, v]) => ({
        memberId,
        portionMultiplier: Number(v.portionMultiplier) || 1,
      }));
    if (participants.length === 0) return;

    const res = await fetch("/api/schedule/shared", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        date: sharedDate,
        mealTime: sharedTime,
        slotLabel: sharedSlot,
        recipeId: sharedRecipeId,
        participants,
      }),
    });
    if (res.ok) {
      setSharedOpen(false);
      loadData();
    }
  }

  async function removeMeal(meal: HydratedScheduledMeal) {
    if (meal.sharedMealId) {
      const removeAll = confirm(
        "This is a shared family meal. Click OK to remove it for ALL family members, or Cancel to remove only from this person's schedule."
      );
      if (removeAll) {
        await fetch(`/api/schedule/shared/${meal.sharedMealId}`, { method: "DELETE" });
      } else {
        await fetch(`/api/schedule/${meal.id}`, { method: "DELETE" });
      }
    } else {
      await fetch(`/api/schedule/${meal.id}`, { method: "DELETE" });
    }
    loadData();
  }

  async function copyWeekToNext() {
    if (!activeMember) return;
    const nextWeekStart = addDaysISO(weekStart, 7);
    const res = await fetch("/api/schedule/copy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        memberId: activeMember.id,
        sourceStartDate: weekStart,
        sourceEndDate: weekEnd,
        targetStartDate: nextWeekStart,
      }),
    });
    if (res.ok) {
      const d = await res.json();
      setStatusMsg(`Copied ${d.copied} meals to week starting ${formatShortDay(nextWeekStart)}.`);
      setTimeout(() => setStatusMsg(""), 4000);
    }
  }

  const targetKcal = activeMember?.dailyKcalTarget || 2000;
  const outsideWindowPreview = activeMember
    ? !isTimeInsideWindow(
        mealTime,
        activeMember.eatingWindowStart,
        activeMember.eatingWindowEnd,
        activeMember.fastingEnabled
      )
    : false;

  return (
    <AppShell>
      {activeMember && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-2xl font-bold text-stone-900">
                Weekly Schedule — {activeMember.name}
              </h2>
              <p className="text-sm text-stone-500">
                Independent daily schedule + shared family meals with per-person portion scaling.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => openAddModal(todayISO(), "quick")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-700"
              >
                <Store className="h-3.5 w-3.5" />
                Eating Out / Ad-Hoc
              </button>
              <button
                type="button"
                onClick={() => setPlateModalDate(todayISO())}
                className="inline-flex items-center gap-1.5 rounded-xl border border-teal-700 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-900 hover:bg-teal-100"
              >
                <UtensilsCrossed className="h-3.5 w-3.5" />
                Quick Plate
              </button>
              <button
                type="button"
                onClick={copyWeekToNext}
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy to Next Week
              </button>
              <button
                type="button"
                onClick={() => openSharedModal(weekDates[0])}
                disabled={recipes.length === 0}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                <Users className="h-4 w-4" />
                Add Shared Family Meal
              </button>
            </div>
          </div>

          <FastingBanner member={activeMember} />

          {statusMsg && (
            <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-sm font-medium text-teal-800">
              {statusMsg}
            </div>
          )}

          {/* Week Navigator */}
          <div className="flex items-center justify-between rounded-2xl border border-stone-200 bg-white px-4 py-3">
            <button
              type="button"
              onClick={() => setWeekStart(addDaysISO(weekStart, -7))}
              className="rounded-lg p-1.5 text-stone-600 hover:bg-stone-100"
              aria-label="Previous week"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <div className="text-center">
              <p className="text-sm font-bold text-stone-900">
                {formatShortDay(weekStart)} – {formatShortDay(weekEnd)}
              </p>
              <button
                type="button"
                onClick={() => setWeekStart(getWeekStartISO(todayISO()))}
                className="text-xs font-medium text-teal-700 hover:underline"
              >
                Jump to This Week
              </button>
            </div>
            <button
              type="button"
              onClick={() => setWeekStart(addDaysISO(weekStart, 7))}
              className="rounded-lg p-1.5 text-stone-600 hover:bg-stone-100"
              aria-label="Next week"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>

          {/* 7-Day Grid */}
          {loading ? (
            <p className="text-sm text-stone-500">Loading schedule...</p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-7">
              {weekDates.map((date) => {
                const dayMeals = meals.filter((m) => m.date === date);
                const dayKcal = dayMeals.reduce((sum, m) => sum + m.kcal, 0);
                const over = dayKcal > targetKcal;
                const isToday = date === todayISO();

                return (
                  <div
                    key={date}
                    className={`flex flex-col rounded-2xl border bg-white p-3 ${
                      isToday ? "border-teal-500 ring-1 ring-teal-500/20" : "border-stone-200"
                    }`}
                  >
                    <div className="flex items-center justify-between border-b border-stone-100 pb-2">
                      <div>
                        <p className="text-xs font-bold text-stone-900">{formatShortDay(date)}</p>
                        <p
                          className={`font-mono text-[11px] font-semibold ${
                            over ? "text-red-600" : "text-teal-700"
                          }`}
                        >
                          {dayKcal} / {targetKcal} kcal
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openAddModal(date)}
                        aria-label={`Add meal on ${date}`}
                        className="rounded-lg bg-teal-50 p-1.5 text-teal-700 hover:bg-teal-100"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-stone-100">
                      <div
                        className={`h-full ${over ? "bg-red-500" : "bg-teal-600"}`}
                        style={{
                          width: `${Math.min(100, Math.round((dayKcal / Math.max(1, targetKcal)) * 100))}%`,
                        }}
                      />
                    </div>

                    <div className="mt-2.5 flex-1 space-y-2">
                      {dayMeals.length === 0 ? (
                        <p className="py-4 text-center text-[11px] text-stone-400">No meals</p>
                      ) : (
                        dayMeals.map((m) => (
                          <div
                            key={m.id}
                            className="group relative rounded-xl border border-stone-100 bg-stone-50/70 p-2 text-xs"
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-mono text-[10px] font-semibold text-stone-500">
                                {m.mealTime} · {m.slotLabel}
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditMealModal(m)}
                                  aria-label="Edit meal"
                                  title="Edit date, time, calories or portion"
                                  className="text-stone-400 hover:text-teal-700"
                                >
                                  <Pencil className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removeMeal(m)}
                                  aria-label="Delete meal"
                                  className="text-stone-300 hover:text-red-600"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                            {m.isAdHoc && (
                              <span className="mt-0.5 inline-block rounded bg-amber-100 px-1 py-0.5 text-[9px] font-bold text-amber-800">
                                Eating Out
                              </span>
                            )}
                            <p className="mt-0.5 font-semibold text-stone-800 leading-snug">
                              {m.title}
                              {m.isCounterTally && m.recipeId && m.portionMultiplier > 1
                                ? ` ×${Math.round(m.portionMultiplier)}`
                                : ""}
                            </p>
                            {m.brand && (
                              <p className="text-[10px] text-indigo-700 font-medium">{m.brand}</p>
                            )}
                            {m.portionLabel && (
                              <p className="text-[10px] text-stone-500">{m.portionLabel}</p>
                            )}
                            <div className="mt-1 flex flex-wrap items-center justify-between gap-1">
                              <span className="font-mono text-[11px] font-bold text-teal-800">
                                {m.kcal} kcal
                              </span>
                              {m.sharedMealId && (
                                <span className="rounded bg-indigo-100 px-1 py-0.5 text-[9px] font-semibold text-indigo-800">
                                  Shared {m.portionMultiplier}×
                                </span>
                              )}
                              {m.isLeftover && (
                                <span className="rounded bg-emerald-100 px-1 py-0.5 text-[9px] font-semibold text-emerald-800">
                                  Leftover
                                </span>
                              )}
                              {m.extraCookServings > 0 && (
                                <span className="rounded bg-sky-100 px-1 py-0.5 text-[9px] font-semibold text-sky-800">
                                  Batch +{m.extraCookServings}
                                </span>
                              )}
                            </div>
                            {(m.outsideEatingWindow || m.allergyMatches.length > 0) && (
                              <div className="mt-1 flex flex-wrap gap-1">
                                {m.outsideEatingWindow && (
                                  <span
                                    title="Outside eating window"
                                    className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1 py-0.5 text-[9px] font-semibold text-amber-800"
                                  >
                                    <AlertTriangle className="h-2.5 w-2.5" />
                                    Window
                                  </span>
                                )}
                                {m.allergyMatches.length > 0 && (
                                  <span
                                    title={`Allergy: ${m.allergyMatches.join(", ")}`}
                                    className="inline-flex items-center gap-0.5 rounded bg-red-100 px-1 py-0.5 text-[9px] font-semibold text-red-700"
                                  >
                                    <AlertTriangle className="h-2.5 w-2.5" />
                                    Allergy
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ADD INDIVIDUAL MEAL MODAL */}
      {addModalDate && activeMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-stone-900">
                Schedule Meal — {formatShortDay(addModalDate)}
              </h3>
              <button
                type="button"
                onClick={() => setAddModalDate(null)}
                className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={submitIndividualMeal} className="mt-4 space-y-4">
              {/* Time & Slot */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-stone-700">
                    Meal Slot
                  </label>
                  <input
                    type="text"
                    required
                    value={slotLabel}
                    onChange={(e) => setSlotLabel(e.target.value)}
                    list="member-slots"
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  />
                  <datalist id="member-slots">
                    {activeMember.defaultMealSlots.map((s) => (
                      <option key={s.label} value={s.label} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-stone-700">
                    Eating Time
                  </label>
                  <input
                    type="time"
                    required
                    value={mealTime}
                    onChange={(e) => setMealTime(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {outsideWindowPreview && (
                <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    {mealTime} is outside {activeMember.name}&apos;s eating window (
                    {activeMember.eatingWindowStart} – {activeMember.eatingWindowEnd}).
                  </span>
                </div>
              )}

              {/* Source Mode Tabs */}
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-stone-100 p-1 text-xs font-semibold">
                {(
                  [
                    { id: "recipe", label: "Recipe" },
                    { id: "food", label: "Food / Brand" },
                    { id: "quick", label: "Eating Out / Ad-Hoc" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setMealMode(t.id)}
                    className={`rounded-lg py-2 ${
                      mealMode === t.id ? "bg-white text-teal-800 shadow-2xs" : "text-stone-600"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {mealMode === "recipe" && (
                <div className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-stone-700">
                      Choose Recipe, Drink or Snack
                    </label>
                    <select
                      value={selectedRecipeId}
                      onChange={(e) => setSelectedRecipeId(e.target.value)}
                      className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                    >
                      {recipes.length === 0 && <option value="">No recipes or combos yet</option>}
                      {recipes.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.kind === "BEVERAGE"
                            ? "[Brew] "
                            : r.kind === "ALCOHOL"
                              ? "[Alcohol] "
                              : r.kind === "SNACK"
                                ? "[Snack] "
                                : ""}
                          {r.title} ({r.kcalPerServing} kcal/srv)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-stone-700">
                      Portion Size Multiplier
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {["0.5", "0.75", "1", "1.25", "1.5", "2"].map((mult) => (
                        <button
                          key={mult}
                          type="button"
                          onClick={() => setPortionMultiplier(mult)}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                            portionMultiplier === mult
                              ? "border-teal-700 bg-teal-700 text-white"
                              : "border-stone-200 bg-white text-stone-700"
                          }`}
                        >
                          {mult}×
                        </button>
                      ))}
                      <input
                        type="number"
                        step="0.1"
                        min="0.1"
                        value={portionMultiplier}
                        onChange={(e) => setPortionMultiplier(e.target.value)}
                        className="w-20 rounded-lg border border-stone-300 px-2 py-1 text-xs font-mono"
                      />
                    </div>
                  </div>

                  {/* Batch Cooking & Leftovers Controls */}
                  <div className="rounded-2xl border border-stone-200 bg-stone-50 p-3 space-y-2">
                    <label className="flex items-center gap-2 text-xs font-semibold text-stone-700">
                      <input
                        type="checkbox"
                        checked={isLeftover}
                        onChange={(e) => {
                          setIsLeftover(e.target.checked);
                          if (e.target.checked) setBatchLeftoverEnabled(false);
                        }}
                        className="h-4 w-4 accent-teal-700"
                      />
                      Leftovers (already cooked — counts calories, skips shopping list)
                    </label>

                    {!isLeftover && (
                      <>
                        <label className="flex items-center gap-2 text-xs font-semibold text-stone-700">
                          <input
                            type="checkbox"
                            checked={batchLeftoverEnabled}
                            onChange={(e) => setBatchLeftoverEnabled(e.target.checked)}
                            className="h-4 w-4 accent-teal-700"
                          />
                          Batch cook extra & auto-schedule leftovers (no double shopping!)
                        </label>
                        {batchLeftoverEnabled && (
                          <div className="grid grid-cols-2 gap-2 pt-1">
                            <div>
                              <label className="mb-1 block text-[11px] text-stone-500">
                                Extra servings to cook
                              </label>
                              <input
                                type="number"
                                step="any"
                                min="0.1"
                                value={extraCookServings}
                                onChange={(e) => setExtraCookServings(e.target.value)}
                                className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] text-stone-500">
                                Eat leftovers on
                              </label>
                              <input
                                type="date"
                                value={leftoverDate}
                                onChange={(e) => setLeftoverDate(e.target.value)}
                                className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
                              />
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              )}

              {mealMode === "food" && (
                <div className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-stone-700">
                      Choose Food / Custom Brand
                    </label>
                    <select
                      value={selectedFoodId}
                      onChange={(e) => {
                        const f = foods.find((x) => x.id === e.target.value);
                        setSelectedFoodId(e.target.value);
                        if (f) {
                          setSelectedFoodPortionId(f.portions[0]?.id || "");
                          setFoodPortionMode(f.portions.length > 0 ? "preset" : "exact");
                          setFoodExactUnit(f.baseUnit);
                          setFoodExactAmount(String(f.defaultPortionAmount || 100));
                        }
                      }}
                      className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                    >
                      {foods.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                          {f.brand ? ` (${f.brand})` : ""} — {Math.round(f.kcalPer100)} kcal/100
                          {f.baseUnit}
                        </option>
                      ))}
                    </select>
                  </div>

                  {selectedFood && (
                    <div className="rounded-2xl border border-stone-200 bg-stone-50 p-3.5 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-stone-700">Portion Size</span>
                        <div className="flex rounded-lg border border-stone-200 bg-white p-0.5 text-[11px] font-semibold">
                          {selectedFood.portions.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setFoodPortionMode("preset")}
                              className={`rounded-md px-2 py-1 ${
                                foodPortionMode === "preset"
                                  ? "bg-teal-700 text-white"
                                  : "text-stone-600"
                              }`}
                            >
                              Named Portion
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setFoodPortionMode("exact")}
                            className={`rounded-md px-2 py-1 ${
                              foodPortionMode === "exact"
                                ? "bg-teal-700 text-white"
                                : "text-stone-600"
                            }`}
                          >
                            Exact {selectedFood.baseUnit} / Unit
                          </button>
                        </div>
                      </div>

                      {foodPortionMode === "preset" && selectedFood.portions.length > 0 ? (
                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className="mb-1 block text-[11px] text-stone-500">Count</label>
                            <input
                              type="number"
                              step="0.25"
                              min="0.25"
                              value={foodPortionCount}
                              onChange={(e) => setFoodPortionCount(e.target.value)}
                              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-sm font-mono"
                            />
                          </div>
                          <div className="col-span-2">
                            <label className="mb-1 block text-[11px] text-stone-500">Portion</label>
                            <select
                              value={selectedFoodPortionId}
                              onChange={(e) => setSelectedFoodPortionId(e.target.value)}
                              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-sm"
                            >
                              {selectedFood.portions.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.label} ({p.amountInBaseUnit} {selectedFood.baseUnit})
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="mb-1 block text-[11px] text-stone-500">Amount</label>
                            <input
                              type="number"
                              step="1"
                              min="1"
                              value={foodExactAmount}
                              onChange={(e) => setFoodExactAmount(e.target.value)}
                              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-sm font-mono"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-[11px] text-stone-500">Unit</label>
                            <select
                              value={foodExactUnit}
                              onChange={(e) =>
                                setFoodExactUnit(
                                  e.target.value as "g" | "ml" | "tsp" | "tbsp" | "piece"
                                )
                              }
                              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-sm"
                            >
                              <option value="g">g</option>
                              <option value="ml">ml</option>
                              <option value="tsp">tsp</option>
                              <option value="tbsp">tbsp</option>
                              <option value="piece">piece</option>
                            </select>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {mealMode === "quick" && (
                <div className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-stone-700">
                      Date (Past, Today, or Future)
                    </label>
                    <input
                      type="date"
                      required
                      value={addModalDate}
                      onChange={(e) => {
                        if (e.target.value) setAddModalDate(e.target.value);
                      }}
                      className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="col-span-2">
                      <label className="mb-1 block text-xs font-semibold text-stone-700">
                        Meal / Restaurant / Takeaway
                      </label>
                      <input
                        type="text"
                        required
                        value={quickTitle}
                        onChange={(e) => setQuickTitle(e.target.value)}
                        placeholder="e.g. Chinese Takeaway, Pub Lunch"
                        className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-stone-700">
                        kcal
                      </label>
                      <input
                        type="number"
                        required
                        min="0"
                        value={quickKcal}
                        onChange={(e) => setQuickKcal(e.target.value)}
                        className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm font-mono"
                      />
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-xs font-medium text-stone-700">
                    <input
                      type="checkbox"
                      checked={quickIsAdHoc}
                      onChange={(e) => setQuickIsAdHoc(e.target.checked)}
                      className="h-4 w-4 accent-amber-600"
                    />
                    Mark as Eating Out / Ad-Hoc (skip on shopping list)
                  </label>
                  {meals.filter((m) => m.date === addModalDate && !m.isCounterTally).length > 0 && (
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-stone-700">
                        Replace a planned meal on {formatShortDay(addModalDate)}? (Optional)
                      </label>
                      <select
                        value={quickReplaceId}
                        onChange={(e) => setQuickReplaceId(e.target.value)}
                        className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs"
                      >
                        <option value="">Keep all planned meals (add alongside)</option>
                        {meals
                          .filter((m) => m.date === addModalDate && !m.isCounterTally)
                          .map((m) => (
                            <option key={m.id} value={m.id}>
                              Replace: {m.mealTime} {m.slotLabel} — {m.title} ({m.kcal} kcal)
                            </option>
                          ))}
                      </select>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between rounded-xl bg-teal-50 px-4 py-3 text-sm">
                <span className="font-medium text-teal-900">Calculated Calories</span>
                <span className="font-mono text-lg font-bold text-teal-800">
                  {liveAddKcalPreview} kcal
                </span>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAddModalDate(null)}
                  className="rounded-xl border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800"
                >
                  Add to Schedule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SHARED FAMILY MEAL MODAL */}
      {sharedOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-stone-900">Schedule Shared Family Meal</h3>
              <button
                type="button"
                onClick={() => setSharedOpen(false)}
                className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={submitSharedMeal} className="mt-4 space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-stone-700">Date</label>
                  <input
                    type="date"
                    required
                    value={sharedDate}
                    onChange={(e) => setSharedDate(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-2.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-stone-700">Time</label>
                  <input
                    type="time"
                    required
                    value={sharedTime}
                    onChange={(e) => setSharedTime(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-2.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-stone-700">Slot</label>
                  <input
                    type="text"
                    required
                    value={sharedSlot}
                    onChange={(e) => setSharedSlot(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-2.5 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-700">
                  Shared Recipe
                </label>
                <select
                  value={sharedRecipeId}
                  onChange={(e) => setSharedRecipeId(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                >
                  {recipes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title} ({r.kcalPerServing} kcal / 1× serving)
                    </option>
                  ))}
                </select>
              </div>

              <div className="rounded-2xl border border-stone-200 bg-stone-50 p-4 space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-wide text-stone-600">
                  Participating Family Members & Portion Scaling
                </p>
                {members.map((m) => {
                  const cfg = sharedParticipants[m.id] || {
                    included: true,
                    portionMultiplier: "1",
                  };
                  const r = recipes.find((x) => x.id === sharedRecipeId);
                  const personKcal = Math.round(
                    (r?.kcalPerServing || 0) * (Number(cfg.portionMultiplier) || 1)
                  );
                  return (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 border border-stone-200"
                    >
                      <label className="flex items-center gap-2 text-sm font-medium text-stone-800">
                        <input
                          type="checkbox"
                          checked={cfg.included}
                          onChange={(e) =>
                            setSharedParticipants((prev) => ({
                              ...prev,
                              [m.id]: { ...cfg, included: e.target.checked },
                            }))
                          }
                          className="h-4 w-4 accent-indigo-600"
                        />
                        <span>{m.name}</span>
                      </label>

                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          step="0.1"
                          min="0.2"
                          disabled={!cfg.included}
                          value={cfg.portionMultiplier}
                          onChange={(e) =>
                            setSharedParticipants((prev) => ({
                              ...prev,
                              [m.id]: { ...cfg, portionMultiplier: e.target.value },
                            }))
                          }
                          className="w-16 rounded-lg border border-stone-300 px-2 py-1 text-xs font-mono disabled:opacity-40"
                        />
                        <span className="text-xs text-stone-500">×</span>
                        <span className="w-20 text-right font-mono text-xs font-bold text-teal-800">
                          {cfg.included ? `${personKcal} kcal` : "—"}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSharedOpen(false)}
                  className="rounded-xl border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  Schedule for Family
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* EDIT SCHEDULED MEAL MODAL (Retrospective or Future Update of Date, Time, Calories, Portion) */}
      {editingMeal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-stone-900">Edit Scheduled Meal</h3>
              <button
                type="button"
                onClick={() => setEditingMeal(null)}
                className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={saveEditedMeal} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-stone-700">Date</label>
                  <input
                    type="date"
                    required
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-2 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-stone-700">Time</label>
                  <input
                    type="time"
                    required
                    value={editTime}
                    onChange={(e) => setEditTime(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-2 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-stone-700">Slot</label>
                  <input
                    type="text"
                    required
                    value={editSlot}
                    onChange={(e) => setEditSlot(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-2 py-2 text-xs"
                  />
                </div>
              </div>

              {!editingMeal.recipeId && !editingMeal.foodId ? (
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-stone-700">
                      Meal Title
                    </label>
                    <input
                      type="text"
                      required
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-stone-700">kcal</label>
                    <input
                      type="number"
                      required
                      min="0"
                      value={editKcal}
                      onChange={(e) => setEditKcal(e.target.value)}
                      className="w-full rounded-xl border border-stone-300 px-3 py-2 font-mono text-sm font-bold"
                    />
                  </div>
                </div>
              ) : editingMeal.recipeId ? (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-stone-700">
                    Portion Multiplier ({editingMeal.title})
                  </label>
                  <input
                    type="number"
                    step="0.25"
                    min="0.25"
                    value={editMultiplier}
                    onChange={(e) => setEditMultiplier(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
              ) : (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-stone-700">
                    Portion Amount ({editingMeal.title} — {editingMeal.portionUnit || "g"})
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    value={editPortionAmount}
                    onChange={(e) => setEditPortionAmount(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingMeal(null)}
                  className="rounded-xl border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {plateModalDate && activeMember && (
        <QuickPlateModal
          open={Boolean(plateModalDate)}
          onClose={() => setPlateModalDate(null)}
          memberId={activeMember.id}
          date={plateModalDate}
          foods={foods}
          onSaved={loadData}
        />
      )}
    </AppShell>
  );
}
