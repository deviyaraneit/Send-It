"use client";

import { useState } from "react";
import type { ReportBucket } from "@/lib/report-buckets";

const SVG_WIDTH = 560;
const SVG_HEIGHT = 230;
const PAD_LEFT = 46;
const PAD_RIGHT = 16;
const PAD_TOP = 18;
const PAD_BOTTOM = 34;

export function ReportCharts({ buckets }: { buckets: ReportBucket[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (buckets.length === 0) {
    return null;
  }

  const plotW = SVG_WIDTH - PAD_LEFT - PAD_RIGHT;
  const plotH = SVG_HEIGHT - PAD_TOP - PAD_BOTTOM;

  const maxMessages = Math.max(
    1,
    ...buckets.map((b) => Math.max(b.totalSent, b.totalTarget))
  );

  const activeBucket =
    hoveredIdx !== null && buckets[hoveredIdx]
      ? buckets[hoveredIdx]
      : buckets[buckets.length - 1];

  const barSlotW = plotW / buckets.length;
  const barW = Math.min(38, Math.max(10, barSlotW * 0.56));

  // Line chart coordinates for completion %
  const linePoints = buckets.map((b, i) => {
    const x =
      buckets.length === 1
        ? PAD_LEFT + plotW / 2
        : PAD_LEFT + (i / (buckets.length - 1)) * plotW;
    const clampedPct = Math.max(0, Math.min(100, b.completionPercent));
    const y = PAD_TOP + plotH - (clampedPct / 100) * plotH;
    return { x, y, bucket: b };
  });

  const polylineStr = linePoints.map((p) => `${p.x},${p.y}`).join(" ");
  const areaPathStr =
    linePoints.length > 0
      ? `M ${linePoints[0].x},${PAD_TOP + plotH} ` +
        linePoints.map((p) => `L ${p.x},${p.y}`).join(" ") +
        ` L ${linePoints[linePoints.length - 1].x},${PAD_TOP + plotH} Z`
      : "";

  const labelStep = Math.max(1, Math.ceil(buckets.length / 6));

  return (
    <div className="space-y-4">
      {/* Selected / Hovered period readout */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E8DDD6] bg-[#FCF9F7] px-4 py-3 text-sm">
        <div>
          <span className="font-bold text-[#1F140E]">
            {activeBucket.fullLabel}
          </span>
          <span className="ml-2 text-xs text-[#6B5A50]">
            ({activeBucket.campaignsCount}{" "}
            {activeBucket.campaignsCount === 1 ? "campaign" : "campaigns"})
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm">
          <span>
            Sent:{" "}
            <strong className="text-[#1F140E]">
              {activeBucket.totalSent.toLocaleString("en-IN")}
            </strong>{" "}
            <span className="text-[#6B5A50]">
              / {activeBucket.totalTarget.toLocaleString("en-IN")}
            </span>
          </span>
          <span>
            Completion:{" "}
            <strong className="text-[#F47216]">
              {activeBucket.completionPercent}%
            </strong>
          </span>
          <span>
            Completed members:{" "}
            <strong className="text-[#7C2D12]">
              {activeBucket.totalMembersCompleted}
            </strong>
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Chart 1: Messages Sent vs Target */}
        <section className="rounded-3xl border border-[#E8DDD6] bg-white p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-[#1F140E]">
                Messages Sent vs Target
              </h3>
              <p className="text-xs text-[#6B5A50]">
                Hover or tap a bar to inspect period totals
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs text-[#6B5A50]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#F47216]" />
                Sent
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#F3EAE4]" />
                Target
              </span>
            </div>
          </div>

          <svg
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            className="w-full h-auto overflow-visible"
            role="img"
            aria-label="Messages sent vs target bar chart"
          >
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const y = PAD_TOP + plotH * (1 - t);
              const val = Math.round(maxMessages * t);
              return (
                <g key={t}>
                  <line
                    x1={PAD_LEFT}
                    y1={y}
                    x2={SVG_WIDTH - PAD_RIGHT}
                    y2={y}
                    stroke="#F1EAE4"
                    strokeWidth={1}
                  />
                  <text
                    x={PAD_LEFT - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontSize={10}
                    fill="#6B5A50"
                  >
                    {val >= 1000 ? `${(val / 1000).toFixed(1)}k` : val}
                  </text>
                </g>
              );
            })}

            {buckets.map((b, i) => {
              const centerX = PAD_LEFT + barSlotW * i + barSlotW / 2;
              const x = centerX - barW / 2;
              const targetH = (b.totalTarget / maxMessages) * plotH;
              const sentH = (b.totalSent / maxMessages) * plotH;
              const isHighlighted =
                hoveredIdx === i ||
                (hoveredIdx === null && i === buckets.length - 1);

              return (
                <g
                  key={b.key}
                  onMouseEnter={() => setHoveredIdx(i)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() => setHoveredIdx(i)}
                  className="cursor-pointer"
                >
                  {/* Target background bar */}
                  <rect
                    x={x}
                    y={PAD_TOP + plotH - targetH}
                    width={barW}
                    height={Math.max(2, targetH)}
                    rx={6}
                    fill="#F3EAE4"
                  />
                  {/* Sent foreground bar */}
                  <rect
                    x={x}
                    y={PAD_TOP + plotH - sentH}
                    width={barW}
                    height={Math.max(b.totalSent > 0 ? 4 : 0, sentH)}
                    rx={6}
                    fill={isHighlighted ? "#7C2D12" : "#F47216"}
                  />
                  {i % labelStep === 0 && (
                    <text
                      x={centerX}
                      y={SVG_HEIGHT - 10}
                      textAnchor="middle"
                      fontSize={10}
                      fill="#6B5A50"
                    >
                      {b.label}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </section>

        {/* Chart 2: Completion Rate (%) Trend */}
        <section className="rounded-3xl border border-[#E8DDD6] bg-white p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-[#1F140E]">
                Completion Rate (%)
              </h3>
              <p className="text-xs text-[#6B5A50]">
                Percentage of active recipients reached
              </p>
            </div>
            <span className="rounded-full bg-[#FFEDD5] px-2.5 py-0.5 text-xs font-bold text-[#9A3412]">
              0% – 100%
            </span>
          </div>

          <svg
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            className="w-full h-auto overflow-visible"
            role="img"
            aria-label="Completion percentage trend chart"
          >
            <defs>
              <linearGradient id="completionFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#F47216" stopOpacity="0.25" />
                <stop offset="100%" stopColor="#F47216" stopOpacity="0.02" />
              </linearGradient>
            </defs>

            {[0, 25, 50, 75, 100].map((pct) => {
              const y = PAD_TOP + plotH - (pct / 100) * plotH;
              return (
                <g key={pct}>
                  <line
                    x1={PAD_LEFT}
                    y1={y}
                    x2={SVG_WIDTH - PAD_RIGHT}
                    y2={y}
                    stroke={pct === 50 ? "#E8DDD6" : "#F1EAE4"}
                    strokeDasharray={pct === 50 ? "4 4" : undefined}
                    strokeWidth={1}
                  />
                  <text
                    x={PAD_LEFT - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontSize={10}
                    fill="#6B5A50"
                  >
                    {pct}%
                  </text>
                </g>
              );
            })}

            {areaPathStr && (
              <path d={areaPathStr} fill="url(#completionFill)" />
            )}

            {linePoints.length > 1 && (
              <polyline
                fill="none"
                stroke="#F47216"
                strokeWidth={2.5}
                strokeLinejoin="round"
                strokeLinecap="round"
                points={polylineStr}
              />
            )}

            {linePoints.map((pt, i) => {
              const isHighlighted =
                hoveredIdx === i ||
                (hoveredIdx === null && i === linePoints.length - 1);
              return (
                <g
                  key={pt.bucket.key}
                  onMouseEnter={() => setHoveredIdx(i)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() => setHoveredIdx(i)}
                  className="cursor-pointer"
                >
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isHighlighted ? 6 : 4}
                    fill={isHighlighted ? "#7C2D12" : "#F47216"}
                    stroke="#FFFFFF"
                    strokeWidth={2}
                  />
                  {i % labelStep === 0 && (
                    <text
                      x={pt.x}
                      y={SVG_HEIGHT - 10}
                      textAnchor="middle"
                      fontSize={10}
                      fill="#6B5A50"
                    >
                      {pt.bucket.label}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </section>
      </div>
    </div>
  );
}
