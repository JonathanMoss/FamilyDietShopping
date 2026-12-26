"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CalendarPlus, LayoutTemplate, Plus, Trash2, X } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import { getWeekStartISO, todayISO } from "@/lib/dates";
import type { HydratedFood, HydratedRecipe } from "@/lib/server/recipes";

interface TemplateRecord {
  id: string;
  name: string;
  description: string | null;
  durationDays: number;
  dietType: string | null;
  avgDailyKcal: number;
  items: {
    id: string;
    dayOffset: number;
    mealTime: string;
    slotLabel: string;
    title: string;
    kcal: number;
  }[];
}

interface DraftItem {
  dayOffset: number;
  mealTime: string;
  slotLabel: string;
  kind: "recipe" | "food";
  recipeId: string;
  foodId: string;
  portionAmount: string;
  portionUnit: string;
  portionMultiplier: string;
}

export default function TemplatesPage() {
  const { activeMember } = useApp();
  const [templates, setTemplates] = useState<TemplateRecord[]>([]);
  const [recipes, setRecipes] = useState<HydratedRecipe[]>([]);
  const [foods, setFoods] = useState<HydratedFood[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [durationDays, setDurationDays] = useState(1);
  const [dietType, setDietType] = useState("Balanced");
  const [items, setItems] = useState<DraftItem[]>([]);

  // Apply modal
  const [applyTpl, setApplyTpl] = useState<TemplateRecord | null>(null);
  const [applyDate, setApplyDate] = useState(() => getWeekStartISO(todayISO()));
  const [replaceExisting, setReplaceExisting] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [tRes, rRes, fRes] = await Promise.all([
        fetch("/api/templates", { cache: "no-store" }),
        fetch("/api/recipes", { cache: "no-store" }),
        fetch("/api/foods", { cache: "no-store" }),
      ]);
      if (tRes.ok) setTemplates((await tRes.json()).templates || []);
      if (rRes.ok) setRecipes((await rRes.json()).recipes || []);
      if (fRes.ok) setFoods((await fRes.json()).foods || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  function openCreate() {
    setName("");
    setDescription("");
    setDurationDays(1);
    setDietType(activeMember?.dietType || "Balanced");
    setItems([
      {
        dayOffset: 0,
        mealTime: "12:30",
        slotLabel: "Lunch",
        kind: recipes.length > 0 ? "recipe" : "food",
        recipeId: recipes[0]?.id || "",
        foodId: foods[0]?.id || "",
        portionAmount: String(foods[0]?.defaultPortionAmount || 100),
        portionUnit: foods[0]?.baseUnit || "g",
        portionMultiplier: "1",
      },
    ]);
    setCreateOpen(true);
  }

  async function saveTemplate(e: React.FormEvent) {
    e.preventDefault();
    const payload = {
      name: name.trim(),
      description: description.trim() || null,
      durationDays,
      dietType,
      items: items.map((i) => ({
        dayOffset: i.dayOffset,
        mealTime: i.mealTime,
        slotLabel: i.slotLabel,
        recipeId: i.kind === "recipe" ? i.recipeId || null : null,
        foodId: i.kind === "food" ? i.foodId || null : null,
        portionAmount: i.kind === "food" ? Number(i.portionAmount) || 100 : null,
        portionUnit: i.kind === "food" ? i.portionUnit : null,
        portionMultiplier: i.kind === "recipe" ? Number(i.portionMultiplier) || 1 : 1,
      })),
    };
    const res = await fetch("/api/templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      setCreateOpen(false);
      loadAll();
    }
  }

  async function deleteTemplate(id: string) {
    if (!confirm("Delete this diet template?")) return;
    await fetch(`/api/templates/${id}`, { method: "DELETE" });
    loadAll();
  }

  async function handleApply(e: React.FormEvent) {
    e.preventDefault();
    if (!applyTpl || !activeMember) return;
    const res = await fetch(`/api/templates/${applyTpl.id}/apply`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        memberId: activeMember.id,
        startDate: applyDate,
        replaceExisting,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setMessage(
        `Applied "${applyTpl.name}" (${data.applied} meals) to ${activeMember.name}'s schedule starting ${applyDate}.`
      );
      setApplyTpl(null);
      setTimeout(() => setMessage(""), 5000);
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold text-stone-900">Bespoke Diet Templates</h2>
            <p className="text-sm text-stone-500">
              Create reusable 1-day or 7-day diet blueprints and apply them to any family member&apos;s calendar.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
          >
            <Plus className="h-4 w-4" />
            New Diet Template
          </button>
        </div>

        {message && (
          <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-medium text-teal-800">
            {message}
          </div>
        )}

        {loading ? (
          <p className="text-sm text-stone-500">Loading templates...</p>
        ) : templates.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center">
            <LayoutTemplate className="mx-auto h-10 w-10 text-stone-300" />
            <p className="mt-3 text-sm font-semibold text-stone-700">No diet templates yet</p>
            <p className="mt-1 text-xs text-stone-500">
              Save your favourite daily or weekly eating routines so you can stamp them onto future weeks in one click.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {templates.map((tpl) => (
              <div
                key={tpl.id}
                className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-stone-900">{tpl.name}</h3>
                      <p className="text-xs text-stone-500">
                        {tpl.durationDays}-day plan · {tpl.dietType || "Custom"}
                      </p>
                    </div>
                    <span className="rounded-lg bg-teal-50 px-2.5 py-1 font-mono text-xs font-bold text-teal-800">
                      ~{tpl.avgDailyKcal} kcal/day
                    </span>
                  </div>
                  {tpl.description && (
                    <p className="mt-2 text-xs text-stone-600">{tpl.description}</p>
                  )}
                  <ul className="mt-3 space-y-1 border-t border-stone-100 pt-2.5 text-xs text-stone-600">
                    {tpl.items.slice(0, 6).map((item) => (
                      <li key={item.id} className="flex justify-between gap-2">
                        <span className="truncate">
                          Day {item.dayOffset + 1} · {item.mealTime} {item.slotLabel}:{" "}
                          <strong>{item.title}</strong>
                        </span>
                        <span className="shrink-0 font-mono text-teal-700">{item.kcal} kcal</span>
                      </li>
                    ))}
                    {tpl.items.length > 6 && (
                      <li className="text-stone-400">+{tpl.items.length - 6} more meals</li>
                    )}
                  </ul>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-stone-100 pt-3">
                  <button
                    type="button"
                    onClick={() => deleteTemplate(tpl.id)}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setApplyTpl(tpl);
                      setApplyDate(
                        tpl.durationDays === 7 ? getWeekStartISO(todayISO()) : todayISO()
                      );
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                  >
                    <CalendarPlus className="h-3.5 w-3.5" />
                    Apply to {activeMember?.name}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* CREATE TEMPLATE MODAL */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-stone-900">Create Diet Template</h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={saveTemplate} className="mt-4 space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-stone-700">
                    Template Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. 16:8 Weekday Cut (1800 kcal)"
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-stone-700">
                    Duration
                  </label>
                  <select
                    value={durationDays}
                    onChange={(e) => setDurationDays(Number(e.target.value))}
                    className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value={1}>1 Day</option>
                    <option value={7}>7 Days (Full Week)</option>
                  </select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-stone-700">
                    Diet Style
                  </label>
                  <input
                    type="text"
                    value={dietType}
                    onChange={(e) => setDietType(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-stone-700">
                    Description
                  </label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-stone-200 bg-stone-50 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wide text-stone-600">
                    Template Meals
                  </h4>
                  <button
                    type="button"
                    onClick={() =>
                      setItems((prev) => [
                        ...prev,
                        {
                          dayOffset: 0,
                          mealTime: "18:30",
                          slotLabel: "Dinner",
                          kind: recipes.length > 0 ? "recipe" : "food",
                          recipeId: recipes[0]?.id || "",
                          foodId: foods[0]?.id || "",
                          portionAmount: String(foods[0]?.defaultPortionAmount || 100),
                          portionUnit: foods[0]?.baseUnit || "g",
                          portionMultiplier: "1",
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-semibold text-stone-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Meal
                  </button>
                </div>

                {items.map((item, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-12 items-center gap-1.5 rounded-xl bg-white p-2 border border-stone-200"
                  >
                    {durationDays > 1 && (
                      <select
                        value={item.dayOffset}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, dayOffset: Number(e.target.value) } : x
                            )
                          )
                        }
                        className="col-span-2 rounded-lg border border-stone-300 px-1.5 py-1 text-xs"
                      >
                        {Array.from({ length: durationDays }, (_, d) => (
                          <option key={d} value={d}>
                            Day {d + 1}
                          </option>
                        ))}
                      </select>
                    )}
                    <input
                      type="time"
                      value={item.mealTime}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((x, i) =>
                            i === idx ? { ...x, mealTime: e.target.value } : x
                          )
                        )
                      }
                      className="col-span-2 rounded-lg border border-stone-300 px-1.5 py-1 text-xs"
                    />
                    <select
                      value={item.kind}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((x, i) =>
                            i === idx
                              ? { ...x, kind: e.target.value as "recipe" | "food" }
                              : x
                          )
                        )
                      }
                      className="col-span-2 rounded-lg border border-stone-300 px-1.5 py-1 text-xs"
                    >
                      <option value="recipe">Recipe</option>
                      <option value="food">Food</option>
                    </select>

                    {item.kind === "recipe" ? (
                      <>
                        <select
                          value={item.recipeId}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((x, i) =>
                                i === idx ? { ...x, recipeId: e.target.value } : x
                              )
                            )
                          }
                          className={`${durationDays > 1 ? "col-span-3" : "col-span-5"} rounded-lg border border-stone-300 px-1.5 py-1 text-xs`}
                        >
                          {recipes.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.title}
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          step="0.25"
                          min="0.25"
                          value={item.portionMultiplier}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((x, i) =>
                                i === idx ? { ...x, portionMultiplier: e.target.value } : x
                              )
                            )
                          }
                          title="Portion multiplier"
                          className="col-span-2 rounded-lg border border-stone-300 px-1.5 py-1 text-xs font-mono"
                        />
                      </>
                    ) : (
                      <>
                        <select
                          value={item.foodId}
                          onChange={(e) => {
                            const f = foods.find((z) => z.id === e.target.value);
                            setItems((prev) =>
                              prev.map((x, i) =>
                                i === idx
                                  ? {
                                      ...x,
                                      foodId: e.target.value,
                                      portionUnit: f?.baseUnit || "g",
                                      portionAmount: String(f?.defaultPortionAmount || 100),
                                    }
                                  : x
                              )
                            );
                          }}
                          className={`${durationDays > 1 ? "col-span-3" : "col-span-5"} rounded-lg border border-stone-300 px-1.5 py-1 text-xs`}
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
                          min="1"
                          value={item.portionAmount}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((x, i) =>
                                i === idx ? { ...x, portionAmount: e.target.value } : x
                              )
                            )
                          }
                          title="Amount in g/ml"
                          className="col-span-2 rounded-lg border border-stone-300 px-1.5 py-1 text-xs font-mono"
                        />
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                      className="col-span-1 text-stone-400 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-xl border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800"
                >
                  Save Template
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* APPLY TEMPLATE MODAL */}
      {applyTpl && activeMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-stone-900">Apply &quot;{applyTpl.name}&quot;</h3>
            <p className="mt-1 text-xs text-stone-500">
              Applying to <strong>{activeMember.name}</strong> ({applyTpl.durationDays} day
              {applyTpl.durationDays > 1 ? "s" : ""}).
            </p>
            <form onSubmit={handleApply} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-700">
                  Start Date
                </label>
                <input
                  type="date"
                  required
                  value={applyDate}
                  onChange={(e) => setApplyDate(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <label className="flex items-center gap-2 text-sm text-stone-700">
                <input
                  type="checkbox"
                  checked={replaceExisting}
                  onChange={(e) => setReplaceExisting(e.target.checked)}
                  className="h-4 w-4 accent-teal-700"
                />
                Replace existing meals in those dates
              </label>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setApplyTpl(null)}
                  className="rounded-xl border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800"
                >
                  Apply Now
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
