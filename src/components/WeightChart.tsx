"use client";

import React, { useMemo, useState } from "react";
import { TrendingDown, TrendingUp, Minus } from "lucide-react";
import { parseDateISO } from "@/lib/dates";

export interface WeightPoint {
  id: string;
  date: string;
  weightKg: number;
  notes: string | null;
}

type RangeKey = "30D" | "90D" | "1Y" | "ALL";

function formatAxisDate(iso: string): string {
  const dt = parseDateISO(iso);
  return dt.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function buildSmoothPath(coords: { x: number; y: number }[]): string {
  if (coords.length === 0) return "";
  if (coords.length === 1) return `M ${coords[0].x} ${coords[0].y}`;
  let d = `M ${coords[0].x} ${coords[0].y}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[Math.max(0, i - 1)];
    const p1 = coords[i];
    const p2 = coords[i + 1];
    const p3 = coords[Math.min(coords.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`;
  }
  return d;
}

export function WeightChart({
  logs,
  goalType = "MAINTAIN",
  compact = false,
}: {
  logs: WeightPoint[];
  goalType?: "LOSE" | "MAINTAIN" | "GAIN";
  compact?: boolean;
}) {
  const [range, setRange] = useState<RangeKey>("90D");
  const [showTrend, setShowTrend] = useState(true);
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  const filtered = useMemo(() => {
    if (range === "ALL" || logs.length === 0) return logs;
    const days = range === "30D" ? 30 : range === "90D" ? 90 : 365;
    const latestMs = parseDateISO(logs[logs.length - 1].date).getTime();
    const cutoff = latestMs - days * 24 * 60 * 60 * 1000;
    const sub = logs.filter((l) => parseDateISO(l.date).getTime() >= cutoff);
    return sub.length > 0 ? sub : logs;
  }, [logs, range]);

  const stats = useMemo(() => {
    if (filtered.length === 0) return null;
    const first = filtered[0];
    const latest = filtered[filtered.length - 1];
    const weights = filtered.map((l) => l.weightKg);
    const min = Math.min(...weights);
    const max = Math.max(...weights);
    const delta =
      filtered.length >= 2
        ? Math.round((latest.weightKg - first.weightKg) * 10) / 10
        : 0;

    const spanDays =
      (parseDateISO(latest.date).getTime() - parseDateISO(first.date).getTime()) /
      (24 * 60 * 60 * 1000);
    const weeklyRate =
      spanDays >= 3 ? Math.round((delta / (spanDays / 7)) * 100) / 100 : null;

    return { first, latest, min, max, delta, weeklyRate };
  }, [filtered]);

  if (logs.length === 0 || !stats) {
    return (
      <div className="rounded-2xl border border-dashed border-stone-300 bg-stone-50/70 p-6 text-center">
        <p className="text-sm font-medium text-stone-600">No weigh-ins logged yet</p>
        <p className="mt-1 text-xs text-stone-400">
          Log your current weight above to start tracking your progress graph.
        </p>
      </div>
    );
  }

  // Geometry
  const W = 680;
  const H = compact ? 150 : 250;
  const padL = compact ? 38 : 50;
  const padR = 20;
  const padT = compact ? 16 : 24;
  const padB = compact ? 26 : 36;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const rawMin = stats.min;
  const rawMax = stats.max;
  const rawSpan = Math.max(1, rawMax - rawMin);
  const padY = Math.max(0.5, rawSpan * 0.18);
  const yMin = Math.floor((rawMin - padY) * 2) / 2;
  const yMax = Math.ceil((rawMax + padY) * 2) / 2;
  const ySpan = Math.max(1, yMax - yMin);

  // Horizontal grid ticks (4–5 crisp ticks)
  const tickCount = compact ? 3 : 5;
  const yTicks = Array.from({ length: tickCount }, (_, i) => {
    const val = yMin + (ySpan * i) / (tickCount - 1);
    const y = padT + plotH - ((val - yMin) / ySpan) * plotH;
    return { val: Math.round(val * 10) / 10, y };
  });

  // Plot coordinates (time-proportional if multiple distinct dates, else evenly spaced)
  const times = filtered.map((l) => parseDateISO(l.date).getTime());
  const tMin = times[0];
  const tMax = times[times.length - 1];
  const tSpan = tMax - tMin;

  const coords = filtered.map((l, idx) => {
    const fracX =
      filtered.length === 1
        ? 0.5
        : tSpan > 0
          ? (times[idx] - tMin) / tSpan
          : idx / (filtered.length - 1);
    const x = padL + fracX * plotW;
    const y = padT + plotH - ((l.weightKg - yMin) / ySpan) * plotH;
    return { x, y, point: l };
  });

  // Moving average trend (3-point or 5-point window)
  const trendCoords = coords.map((c, idx) => {
    const winStart = Math.max(0, idx - 2);
    const winEnd = Math.min(coords.length - 1, idx + 2);
    let sum = 0;
    let cnt = 0;
    for (let j = winStart; j <= winEnd; j++) {
      sum += coords[j].point.weightKg;
      cnt++;
    }
    const avg = sum / cnt;
    return {
      x: c.x,
      y: padT + plotH - ((avg - yMin) / ySpan) * plotH,
    };
  });

  const linePath = buildSmoothPath(coords);
  const areaPath =
    coords.length >= 2
      ? `${linePath} L ${coords[coords.length - 1].x} ${padT + plotH} L ${coords[0].x} ${padT + plotH} Z`
      : "";
  const trendPath = buildSmoothPath(trendCoords);

  // X-axis labels (at most 6 evenly chosen indices)
  const maxXLabels = compact ? 4 : 6;
  const xLabelIndices: number[] = [];
  if (coords.length <= maxXLabels) {
    for (let i = 0; i < coords.length; i++) xLabelIndices.push(i);
  } else {
    for (let i = 0; i < maxXLabels; i++) {
      xLabelIndices.push(Math.round((i * (coords.length - 1)) / (maxXLabels - 1)));
    }
  }

  const focusedIdx =
    activeIdx !== null && activeIdx < coords.length ? activeIdx : coords.length - 1;
  const focused = coords[focusedIdx];
  const prevFocused = focusedIdx > 0 ? coords[focusedIdx - 1] : null;
  const stepDelta = prevFocused
    ? Math.round((focused.point.weightKg - prevFocused.point.weightKg) * 10) / 10
    : null;

  const isPositiveProgress =
    goalType === "LOSE"
      ? stats.delta <= 0
      : goalType === "GAIN"
        ? stats.delta >= 0
        : Math.abs(stats.delta) <= 1;

  return (
    <div className="space-y-3">
      {!compact && (
        <>
          {/* Summary KPI Strip */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-stone-400">
                Latest Weight
              </p>
              <p className="mt-0.5 font-mono text-lg font-bold text-stone-900">
                {stats.latest.weightKg.toFixed(1)}{" "}
                <span className="font-sans text-xs font-normal text-stone-500">kg</span>
              </p>
              <p className="text-[10px] text-stone-400">{formatAxisDate(stats.latest.date)}</p>
            </div>

            <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-stone-400">
                Change ({range})
              </p>
              <p
                className={`mt-0.5 flex items-center gap-1 font-mono text-lg font-bold ${
                  stats.delta === 0
                    ? "text-stone-700"
                    : isPositiveProgress
                      ? "text-emerald-700"
                      : "text-amber-700"
                }`}
              >
                {stats.delta < 0 ? (
                  <TrendingDown className="h-4 w-4" />
                ) : stats.delta > 0 ? (
                  <TrendingUp className="h-4 w-4" />
                ) : (
                  <Minus className="h-4 w-4" />
                )}
                {stats.delta > 0 ? `+${stats.delta}` : stats.delta} kg
              </p>
              <p className="text-[10px] text-stone-400">
                Since {formatAxisDate(stats.first.date)}
              </p>
            </div>

            <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-stone-400">
                Low / High
              </p>
              <p className="mt-0.5 font-mono text-base font-bold text-stone-900">
                {stats.min.toFixed(1)} – {stats.max.toFixed(1)}
                <span className="font-sans text-xs font-normal text-stone-500"> kg</span>
              </p>
              <p className="text-[10px] text-stone-400">{filtered.length} weigh-ins</p>
            </div>

            <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-stone-400">
                Avg Pace
              </p>
              <p className="mt-0.5 font-mono text-base font-bold text-teal-800">
                {stats.weeklyRate !== null
                  ? `${stats.weeklyRate > 0 ? "+" : ""}${stats.weeklyRate} kg/wk`
                  : "—"}
              </p>
              <p className="text-[10px] text-stone-400">
                {stats.weeklyRate !== null ? "Across selected range" : "Need 3+ days span"}
              </p>
            </div>
          </div>

          {/* Controls + Active Point Inspection Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 rounded-xl border border-stone-200 bg-stone-50 p-0.5 text-xs font-semibold">
              {(["30D", "90D", "1Y", "ALL"] as RangeKey[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    setRange(r);
                    setActiveIdx(null);
                  }}
                  className={`rounded-lg px-2.5 py-1 transition-colors ${
                    range === r ? "bg-teal-700 text-white" : "text-stone-600 hover:text-stone-900"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              {coords.length >= 3 && (
                <label className="flex cursor-pointer items-center gap-1.5 text-stone-600">
                  <input
                    type="checkbox"
                    checked={showTrend}
                    onChange={(e) => setShowTrend(e.target.checked)}
                    className="h-3.5 w-3.5 accent-amber-600"
                  />
                  <span>Smooth trend line</span>
                </label>
              )}
              <div className="rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-teal-900">
                <span className="font-semibold">{formatAxisDate(focused.point.date)}:</span>{" "}
                <strong className="font-mono">{focused.point.weightKg.toFixed(1)} kg</strong>
                {stepDelta !== null && (
                  <span className="ml-1.5 font-mono text-[11px] text-teal-700">
                    ({stepDelta > 0 ? `+${stepDelta}` : stepDelta} kg)
                  </span>
                )}
                {focused.point.notes && (
                  <span className="ml-1.5 text-stone-500">· {focused.point.notes}</span>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Main SVG Area Chart */}
      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-gradient-to-b from-white to-stone-50/60 p-2">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full select-none"
          role="img"
          aria-label="Weight history chart"
          onMouseLeave={() => setActiveIdx(null)}
        >
          <defs>
            <linearGradient id="weightAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0f766e" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#0f766e" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Horizontal Grid Lines & Y-Axis Labels */}
          {yTicks.map((t, i) => (
            <g key={i}>
              <line
                x1={padL}
                x2={W - padR}
                y1={t.y}
                y2={t.y}
                stroke="#e7e5e4"
                strokeDasharray={i === 0 ? undefined : "3 4"}
                strokeWidth="1"
              />
              <text
                x={padL - 8}
                y={t.y + 4}
                textAnchor="end"
                fontSize={compact ? "10" : "11"}
                fill="#78716c"
                fontFamily="ui-monospace, SFMono-Regular, monospace"
              >
                {t.val.toFixed(1)}
              </text>
            </g>
          ))}

          {/* X-Axis Labels */}
          {xLabelIndices.map((idx) => {
            const c = coords[idx];
            return (
              <text
                key={idx}
                x={c.x}
                y={H - 8}
                textAnchor="middle"
                fontSize={compact ? "10" : "11"}
                fill="#78716c"
              >
                {formatAxisDate(c.point.date)}
              </text>
            );
          })}

          {/* Area Fill */}
          {areaPath && <path d={areaPath} fill="url(#weightAreaGrad)" />}

          {/* Moving Average Trend Line */}
          {showTrend && coords.length >= 3 && !compact && (
            <path
              d={trendPath}
              fill="none"
              stroke="#d97706"
              strokeWidth="2"
              strokeDasharray="6 4"
              strokeOpacity="0.85"
            />
          )}

          {/* Main Weight Line */}
          {coords.length >= 2 && (
            <path
              d={linePath}
              fill="none"
              stroke="#0f766e"
              strokeWidth={compact ? "2.5" : "3"}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Vertical Crosshair for Active Point */}
          {!compact && (
            <line
              x1={focused.x}
              x2={focused.x}
              y1={padT}
              y2={padT + plotH}
              stroke="#0f766e"
              strokeOpacity="0.25"
              strokeDasharray="3 3"
              strokeWidth="1.5"
            />
          )}

          {/* Data Points with Generous Hover/Tap Targets */}
          {coords.map((c, idx) => {
            const isFocused = idx === focusedIdx;
            return (
              <g
                key={c.point.id}
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => setActiveIdx(idx)}
                className="cursor-pointer"
              >
                {/* Invisible hit target */}
                <circle cx={c.x} cy={c.y} r="14" fill="transparent" />
                {isFocused && !compact && (
                  <circle cx={c.x} cy={c.y} r="9" fill="#0f766e" fillOpacity="0.16" />
                )}
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={isFocused ? 5.5 : compact ? 3.5 : 4}
                  fill={isFocused ? "#0f766e" : "#ffffff"}
                  stroke="#0f766e"
                  strokeWidth="2.5"
                />
              </g>
            );
          })}
        </svg>

        {coords.length === 1 && !compact && (
          <p className="pb-2 text-center text-[11px] text-stone-400">
            Log one more weigh-in on another day to draw your progress curve and weekly pace.
          </p>
        )}
      </div>
    </div>
  );
}
