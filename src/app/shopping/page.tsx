"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Plus,
  Radio,
  RefreshCw,
  ShoppingCart,
  Trash2,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import { addDaysISO, formatShortDay, getWeekStartISO, todayISO } from "@/lib/dates";

interface ShoppingListSummary {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  memberIds: string[];
  totalItems: number;
  checkedItems: number;
}

interface ShoppingItem {
  id: string;
  displayName: string;
  brand: string | null;
  displayQuantity: string;
  aisleCategoryId: string | null;
  aisleName: string;
  aisleSortOrder: number;
  isChecked: boolean;
  isManual: boolean;
  isPantryStaple: boolean;
  estimatedCostGbp: number | null;
  sourceBreakdown: string[];
}

interface Aisle {
  id: string;
  name: string;
  sortOrder: number;
}

export default function ShoppingPage() {
  const { members } = useApp();
  const [lists, setLists] = useState<ShoppingListSummary[]>([]);
  const [activeListId, setActiveListId] = useState<string | null>(null);
  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [aisles, setAisles] = useState<Aisle[]>([]);
  const [hideChecked, setHideChecked] = useState(false);
  const [showCupboard, setShowCupboard] = useState(false);
  const [liveConnected, setLiveConnected] = useState(false);
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);

  // Manual item add bar
  const [manualName, setManualName] = useState("");
  const [manualBrand, setManualBrand] = useState("");
  const [manualQty, setManualQty] = useState("1");
  const [manualAisle, setManualAisle] = useState("aisle-other");

  // Generate Modal
  const [genOpen, setGenOpen] = useState(false);
  const [genName, setGenName] = useState("");
  const [genStart, setGenStart] = useState(() => getWeekStartISO(todayISO()));
  const [genEnd, setGenEnd] = useState(() => addDaysISO(getWeekStartISO(todayISO()), 6));
  const [genMemberIds, setGenMemberIds] = useState<string[]>([]);

  const loadLists = useCallback(async () => {
    const res = await fetch("/api/shopping-lists", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      const loaded: ShoppingListSummary[] = data.lists || [];
      setLists(loaded);
      setActiveListId((prev) => {
        if (prev && loaded.some((l) => l.id === prev)) return prev;
        return loaded[0]?.id || null;
      });
    }
  }, []);

  const loadActiveList = useCallback(async (listId: string) => {
    const res = await fetch(`/api/shopping-lists/${listId}`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setItems(data.items || []);
      setAisles(data.aisles || []);
    }
  }, []);

  useEffect(() => {
    loadLists();
  }, [loadLists]);

  useEffect(() => {
    if (!activeListId) {
      setItems([]);
      return;
    }
    loadActiveList(activeListId);

    // Live multi-device check-off sync via SSE
    const es = new EventSource(`/api/shopping-lists/${activeListId}/events`);
    es.addEventListener("connected", () => setLiveConnected(true));
    es.addEventListener("update", () => {
      loadActiveList(activeListId);
      loadLists();
    });
    es.onerror = () => setLiveConnected(false);

    return () => {
      setLiveConnected(false);
      es.close();
    };
  }, [activeListId, loadActiveList, loadLists]);

  function openGenerator() {
    const wkStart = getWeekStartISO(todayISO());
    const wkEnd = addDaysISO(wkStart, 6);
    setGenStart(wkStart);
    setGenEnd(wkEnd);
    setGenName(`Family Shop (${formatShortDay(wkStart)})`);
    setGenMemberIds(members.map((m) => m.id));
    setGenOpen(true);
  }

  async function generateList(e: React.FormEvent) {
    e.preventDefault();
    if (genMemberIds.length === 0) return;
    const res = await fetch("/api/shopping-lists", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: genName.trim() || "Family Shopping List",
        startDate: genStart,
        endDate: genEnd,
        memberIds: genMemberIds,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setGenOpen(false);
      await loadLists();
      if (data.list?.id) setActiveListId(data.list.id);
    }
  }

  async function refreshFromSchedule() {
    if (!activeListId) return;
    await fetch(`/api/shopping-lists/${activeListId}`, { method: "POST" });
    loadActiveList(activeListId);
    loadLists();
  }

  async function deleteActiveList() {
    if (!activeListId || !confirm("Delete this shopping list?")) return;
    await fetch(`/api/shopping-lists/${activeListId}`, { method: "DELETE" });
    setActiveListId(null);
    loadLists();
  }

  async function toggleItem(item: ShoppingItem) {
    if (!activeListId) return;
    const next = !item.isChecked;
    setItems((prev) =>
      prev.map((i) => (i.id === item.id ? { ...i, isChecked: next } : i))
    );
    await fetch(`/api/shopping-lists/${activeListId}/items/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isChecked: next }),
    });
  }

  async function removeItem(itemId: string) {
    if (!activeListId) return;
    setItems((prev) => prev.filter((i) => i.id !== itemId));
    await fetch(`/api/shopping-lists/${activeListId}/items/${itemId}`, {
      method: "DELETE",
    });
  }

  async function addManualItem(e: React.FormEvent) {
    e.preventDefault();
    if (!activeListId || !manualName.trim()) return;
    const res = await fetch(`/api/shopping-lists/${activeListId}/items`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        displayName: manualName.trim(),
        brand: manualBrand.trim() || null,
        displayQuantity: manualQty.trim() || "1",
        aisleCategoryId: manualAisle,
      }),
    });
    if (res.ok) {
      setManualName("");
      setManualBrand("");
      setManualQty("1");
      loadActiveList(activeListId);
    }
  }

  const activeList = lists.find((l) => l.id === activeListId) || null;
  const mainItems = useMemo(() => items.filter((i) => !i.isPantryStaple), [items]);
  const cupboardItems = useMemo(() => items.filter((i) => i.isPantryStaple), [items]);

  const checkedCount = mainItems.filter((i) => i.isChecked).length;
  const totalCount = mainItems.length;
  const progressPct = totalCount > 0 ? Math.round((checkedCount / totalCount) * 100) : 0;

  const estimatedTotalGbp = useMemo(() => {
    const priced = mainItems.filter((i) => i.estimatedCostGbp != null && i.estimatedCostGbp > 0);
    const total = priced.reduce((sum, i) => sum + (i.estimatedCostGbp || 0), 0);
    return {
      total: Math.round(total * 100) / 100,
      pricedCount: priced.length,
    };
  }, [mainItems]);

  const groupedByAisle = useMemo(() => {
    const visible = hideChecked ? mainItems.filter((i) => !i.isChecked) : mainItems;
    const map = new Map<string, { aisleName: string; sortOrder: number; items: ShoppingItem[] }>();
    for (const item of visible) {
      const key = item.aisleName || "Household & Other";
      const existing = map.get(key);
      if (existing) {
        existing.items.push(item);
      } else {
        map.set(key, {
          aisleName: key,
          sortOrder: item.aisleSortOrder,
          items: [item],
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.sortOrder - b.sortOrder);
  }, [mainItems, hideChecked]);

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold text-stone-900">Family Shopping List</h2>
            <p className="text-sm text-stone-500">
              Auto-merged metric quantities across family schedules, grouped by aisle with live mobile check-off.
            </p>
          </div>
          <button
            type="button"
            onClick={openGenerator}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
          >
            <ShoppingCart className="h-4 w-4" />
            Generate from Schedule
          </button>
        </div>

        {/* List Selector Strip */}
        {lists.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {lists.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => setActiveListId(l.id)}
                className={`rounded-xl border px-3.5 py-2 text-left text-xs font-semibold transition-colors ${
                  l.id === activeListId
                    ? "border-teal-700 bg-teal-700 text-white"
                    : "border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
                }`}
              >
                <div>{l.name}</div>
                <div
                  className={`text-[10px] font-normal ${
                    l.id === activeListId ? "text-teal-100" : "text-stone-400"
                  }`}
                >
                  {l.checkedItems}/{l.totalItems} checked
                </div>
              </button>
            ))}
          </div>
        )}

        {!activeList ? (
          <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center">
            <ShoppingCart className="mx-auto h-10 w-10 text-stone-300" />
            <p className="mt-3 text-sm font-semibold text-stone-700">No shopping lists yet</p>
            <p className="mt-1 text-xs text-stone-500">
              Generate a combined list from your family&apos;s scheduled recipes and custom branded foods.
            </p>
            <button
              type="button"
              onClick={openGenerator}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
            >
              <Plus className="h-4 w-4" />
              Generate Shopping List
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Active List Header + Live Sync Status */}
            <div className="rounded-2xl border border-stone-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-bold text-stone-900">{activeList.name}</h3>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        liveConnected
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-stone-100 text-stone-500"
                      }`}
                    >
                      <Radio className="h-3 w-3" />
                      {liveConnected ? "Live sync on" : "Connecting..."}
                    </span>
                  </div>
                  <p className="text-xs text-stone-500">
                    {formatShortDay(activeList.startDate)} – {formatShortDay(activeList.endDate)} ·{" "}
                    {checkedCount} of {totalCount} items ticked
                    {cupboardItems.length > 0 ? ` · ${cupboardItems.length} cupboard staples` : ""}
                  </p>
                  {estimatedTotalGbp.pricedCount > 0 && (
                    <p className="mt-1 text-xs font-semibold text-emerald-700">
                      Est. Shop Cost: ~£{estimatedTotalGbp.total.toFixed(2)}{" "}
                      <span className="font-normal text-stone-400">
                        ({estimatedTotalGbp.pricedCount}/{totalCount} priced)
                      </span>
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-stone-200 px-3 py-1.5 text-xs font-medium text-stone-700">
                    <input
                      type="checkbox"
                      checked={hideChecked}
                      onChange={(e) => setHideChecked(e.target.checked)}
                      className="h-3.5 w-3.5 accent-teal-700"
                    />
                    Hide checked
                  </label>
                  <button
                    type="button"
                    onClick={refreshFromSchedule}
                    className="inline-flex items-center gap-1 rounded-xl border border-stone-200 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Sync Schedule
                  </button>
                  <button
                    type="button"
                    onClick={deleteActiveList}
                    className="inline-flex items-center gap-1 rounded-xl border border-stone-200 px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-stone-100">
                <div
                  className="h-full rounded-full bg-teal-600 transition-all"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            {/* Quick Add Manual Item Bar */}
            <form
              onSubmit={addManualItem}
              className="grid gap-2 rounded-2xl border border-stone-200 bg-white p-3 sm:grid-cols-12"
            >
              <input
                type="text"
                required
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder="Add extra item (e.g. Kitchen roll, Coffee beans)..."
                className="rounded-xl border border-stone-300 px-3 py-2 text-sm sm:col-span-4"
              />
              <input
                type="text"
                value={manualBrand}
                onChange={(e) => setManualBrand(e.target.value)}
                placeholder="Brand (optional)"
                className="rounded-xl border border-stone-300 px-3 py-2 text-sm sm:col-span-2"
              />
              <input
                type="text"
                value={manualQty}
                onChange={(e) => setManualQty(e.target.value)}
                placeholder="Qty"
                className="rounded-xl border border-stone-300 px-3 py-2 text-sm sm:col-span-2"
              />
              <select
                value={manualAisle}
                onChange={(e) => setManualAisle(e.target.value)}
                className="rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-sm sm:col-span-2"
              >
                {aisles.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1 rounded-xl bg-teal-700 px-3 py-2 text-sm font-semibold text-white hover:bg-teal-800 sm:col-span-2"
              >
                <Plus className="h-4 w-4" />
                Add
              </button>
            </form>

            {/* Aisle-Grouped Checklist (Large Mobile Tap Targets) */}
            {groupedByAisle.length === 0 ? (
              <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
                {items.length === 0
                  ? "No ingredients found in the selected dates. Schedule recipes or foods, then tap Sync Schedule."
                  : "All items checked off!"}
              </div>
            ) : (
              <div className="space-y-4">
                {groupedByAisle.map((group) => (
                  <section
                    key={group.aisleName}
                    className="overflow-hidden rounded-2xl border border-stone-200 bg-white"
                  >
                    <header className="border-b border-stone-100 bg-stone-50 px-4 py-2.5">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-stone-600">
                        {group.aisleName} ({group.items.length})
                      </h4>
                    </header>

                    <ul className="divide-y divide-stone-100">
                      {group.items.map((item) => {
                        const expanded = expandedItemId === item.id;
                        return (
                          <li key={item.id} className="px-3 py-2">
                            <div className="flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => toggleItem(item)}
                                className="flex min-h-[44px] flex-1 items-center gap-3 text-left"
                              >
                                <span
                                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2 transition-colors ${
                                    item.isChecked
                                      ? "border-teal-600 bg-teal-600 text-white"
                                      : "border-stone-300 bg-white"
                                  }`}
                                >
                                  {item.isChecked && <Check className="h-4 w-4 stroke-[3]" />}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span
                                      className={`text-sm font-semibold ${
                                        item.isChecked
                                          ? "text-stone-400 line-through"
                                          : "text-stone-900"
                                      }`}
                                    >
                                      {item.displayName}
                                    </span>
                                    {item.brand && (
                                      <span className="rounded-md bg-indigo-50 px-1.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                                        {item.brand}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs font-medium text-teal-800">
                                    {item.displayQuantity}
                                    {item.estimatedCostGbp != null && item.estimatedCostGbp > 0 && (
                                      <span className="ml-2 rounded bg-emerald-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-700">
                                        ~£{item.estimatedCostGbp.toFixed(2)}
                                      </span>
                                    )}
                                  </p>
                                </div>
                              </button>

                              <div className="flex items-center gap-1">
                                {item.sourceBreakdown.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedItemId(expanded ? null : item.id)
                                    }
                                    aria-label="Show meal breakdown"
                                    className="rounded-lg p-2 text-stone-400 hover:bg-stone-100"
                                  >
                                    {expanded ? (
                                      <ChevronUp className="h-4 w-4" />
                                    ) : (
                                      <ChevronDown className="h-4 w-4" />
                                    )}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => removeItem(item.id)}
                                  aria-label="Remove item"
                                  className="rounded-lg p-2 text-stone-300 hover:bg-red-50 hover:text-red-600"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            </div>

                            {expanded && item.sourceBreakdown.length > 0 && (
                              <div className="mt-1 ml-9 rounded-xl bg-stone-50 px-3 py-2 text-[11px] text-stone-500">
                                <p className="font-semibold text-stone-600">Used in:</p>
                                <ul className="mt-0.5 space-y-0.5">
                                  {item.sourceBreakdown.map((src, i) => (
                                    <li key={i}>• {src}</li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ))}

                {/* Collapsible Pantry / Check Cupboard Section */}
                {cupboardItems.length > 0 && (
                  <section className="overflow-hidden rounded-2xl border border-amber-200 bg-amber-50/40">
                    <button
                      type="button"
                      onClick={() => setShowCupboard((v) => !v)}
                      className="flex w-full items-center justify-between px-4 py-3 text-left"
                    >
                      <div>
                        <h4 className="text-xs font-bold uppercase tracking-wider text-amber-900">
                          Check Cupboard / Pantry Staples ({cupboardItems.length})
                        </h4>
                        <p className="text-[11px] text-amber-800/80">
                          Items marked as staples you usually keep in stock — tap to inspect or tick if running low.
                        </p>
                      </div>
                      {showCupboard ? (
                        <ChevronUp className="h-4 w-4 text-amber-800" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-amber-800" />
                      )}
                    </button>

                    {showCupboard && (
                      <ul className="divide-y divide-amber-100 border-t border-amber-200 bg-white">
                        {cupboardItems.map((item) => (
                          <li key={item.id} className="px-3 py-2">
                            <div className="flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => toggleItem(item)}
                                className="flex min-h-[42px] flex-1 items-center gap-3 text-left"
                              >
                                <span
                                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 ${
                                    item.isChecked
                                      ? "border-teal-600 bg-teal-600 text-white"
                                      : "border-stone-300 bg-white"
                                  }`}
                                >
                                  {item.isChecked && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <span
                                    className={`text-sm font-semibold ${
                                      item.isChecked
                                        ? "text-stone-400 line-through"
                                        : "text-stone-900"
                                    }`}
                                  >
                                    {item.displayName}
                                    {item.brand ? ` (${item.brand})` : ""}
                                  </span>
                                  <p className="text-xs text-stone-500">{item.displayQuantity}</p>
                                </div>
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* GENERATE SHOPPING LIST MODAL */}
      {genOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-stone-900">Generate Family Shopping List</h3>
              <button
                type="button"
                onClick={() => setGenOpen(false)}
                className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={generateList} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-700">
                  List Name
                </label>
                <input
                  type="text"
                  required
                  value={genName}
                  onChange={(e) => setGenName(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-stone-700">
                    Start Date
                  </label>
                  <input
                    type="date"
                    required
                    value={genStart}
                    onChange={(e) => setGenStart(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-stone-700">
                    End Date
                  </label>
                  <input
                    type="date"
                    required
                    value={genEnd}
                    onChange={(e) => setGenEnd(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-stone-200 bg-stone-50 p-3.5 space-y-2">
                <p className="text-xs font-bold uppercase tracking-wide text-stone-600">
                  Include Family Members
                </p>
                {members.map((m) => {
                  const checked = genMemberIds.includes(m.id);
                  return (
                    <label key={m.id} className="flex items-center gap-2 text-sm text-stone-800">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setGenMemberIds((prev) =>
                            e.target.checked
                              ? [...prev, m.id]
                              : prev.filter((id) => id !== m.id)
                          )
                        }
                        className="h-4 w-4 accent-teal-700"
                      />
                      <span>{m.name}</span>
                    </label>
                  );
                })}
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setGenOpen(false)}
                  className="rounded-xl border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800"
                >
                  Generate List
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
