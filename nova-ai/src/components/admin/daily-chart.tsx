"use client";

import { useState } from "react";
import { money, shortDate, whole } from "@/lib/format";

/** Rounds up to a tidy axis maximum. */
function niceMax(value: number, integers: boolean) {
  if (value <= 0) return integers ? 4 : 1;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 4, 5, 10].find((s) => s * power >= value)! * power;
  return integers ? Math.max(4, step) : step;
}

const W = 440;
const H = 170;
const PAD = { left: 42, right: 4, top: 10, bottom: 24 };

export function DailyChart({ title, data, unit }: { title: string; data: { day: string; value: number }[]; unit: "count" | "usd" }) {
  const [hover, setHover] = useState<number | null>(null);
  const format = unit === "usd" ? money : whole;
  const max = niceMax(Math.max(...data.map((d) => d.value)), unit === "count");
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const band = plotW / data.length;
  const barW = Math.min(24, Math.max(2, band - 2));
  const y = (v: number) => PAD.top + plotH * (1 - v / max);
  const labelEvery = Math.ceil(data.length / 5);
  const point = hover === null ? null : data[hover];

  return (
    <figure className="rounded-2xl border border-line bg-raised p-4">
      <figcaption className="mb-2 flex items-baseline justify-between gap-4">
        <span className="font-medium">{title}</span>
        <span className="text-sm text-ink-3">{format(data.reduce((s, d) => s + d.value, 0))} total</span>
      </figcaption>
      <div className="relative" onPointerLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label={`${title}. The same numbers are in the table below.`}>
          {[0, 0.5, 1].map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(max * t)} y2={y(max * t)} stroke="var(--line)" />
              <text x={PAD.left - 8} y={y(max * t) + 4} textAnchor="end" fontSize="12" fill="var(--ink-3)">
                {unit === "usd" ? `$${max * t}` : whole(max * t)}
              </text>
            </g>
          ))}
          {data.map((d, i) => {
            const x = PAD.left + band * i + (band - barW) / 2;
            const top = y(d.value);
            const h = PAD.top + plotH - top;
            const r = Math.min(4, barW / 2, h);
            return (
              <g key={d.day}>
                {d.value > 0 && (
                  <path
                    d={`M${x},${top + h} V${top + r} Q${x},${top} ${x + r},${top} H${x + barW - r} Q${x + barW},${top} ${x + barW},${top + r} V${top + h} Z`}
                    fill="var(--chart)"
                    opacity={hover === null || hover === i ? 1 : 0.45}
                  />
                )}
                {i % labelEvery === 0 && (
                  <text x={PAD.left + band * i + band / 2} y={H - 6} textAnchor="middle" fontSize="12" fill="var(--ink-3)">
                    {shortDate(d.day)}
                  </text>
                )}
                <rect x={PAD.left + band * i} y={PAD.top} width={band} height={plotH} fill="transparent" onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)} />
              </g>
            );
          })}
        </svg>
        {point && (
          <div
            className="pointer-events-none absolute top-0 rounded-lg border border-line-strong bg-raised px-2.5 py-1.5 text-sm whitespace-nowrap shadow-float"
            style={{
              left: `${((PAD.left + band * (hover! + 0.5)) / W) * 100}%`,
              transform: `translateX(${hover! > data.length / 2 ? "calc(-100% - 12px)" : "12px"})`,
            }}
          >
            <span className="font-semibold">{format(point.value)}</span> <span className="text-ink-3">{shortDate(point.day)}</span>
          </div>
        )}
      </div>
      <details className="mt-1 text-sm">
        <summary className="text-ink-3 hover:text-ink">Show as table</summary>
        <div className="mt-2 max-h-48 overflow-y-auto">
          <table className="w-full">
            <tbody>
              {data.map((d) => (
                <tr key={d.day} className="border-t border-line">
                  <th scope="row" className="py-1 text-left font-normal text-ink-2">
                    {shortDate(d.day)}
                  </th>
                  <td className="py-1 text-right tabular-nums">{format(d.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
