"use client";

/**
 * Chart kit for the administrator dashboard.
 *
 * Colour: the iBanga brand blue carries every single-series chart. Ordered data (funnels,
 * heat maps, two-part shares) uses one validated brand ramp, light to dark. The previous period
 * is always a neutral grey dashed line, never a second hue. Status colours (good / bad) appear
 * only where they mean good or bad, and always with an arrow and text.
 *
 * Accessibility (WCAG 2.2 AA): every chart has a text summary, a keyboard-reachable tooltip and
 * a "Data table" view with the exact figures, so nothing depends on colour or hovering.
 */
import Link from "next/link";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

export const C = {
  brand: "#00628b",
  brandSoft: "#e5f2f7",
  /** Validated ordinal ramp (light → dark), all in the brand hue. */
  ramp: ["#7fb8d0", "#3d8fb3", "#00628b", "#00405c"],
  previous: "#8a9ba6",
  grid: "#d5e0e7",
  axis: "#4d6470",
  ink: "#122832",
  empty: "#eef3f6",
} as const;

// ---------------------------------------------------------------------------------------------
// Number formatting (one locale everywhere: thousands separators, ISO 4217 currency code)
// ---------------------------------------------------------------------------------------------

const integer = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });
const compact = new Intl.NumberFormat("en-GB", { notation: "compact", maximumFractionDigits: 1 });

export const fmt = {
  int: (value: number) => integer.format(value),
  compact: (value: number) => compact.format(value),
  rwf: (value: number) => `RWF ${integer.format(Math.round(value))}`,
  rwfCompact: (value: number) => `RWF ${compact.format(value)}`,
  pct: (value: number | null, digits = 1) => (value === null ? "—" : `${value.toFixed(digits)}%`),
  km: (value: number | null) => (value === null ? "—" : `${integer.format(Math.round(value))} km`),
  hours: (value: number | null) =>
    value === null ? "—" : value < 1 ? `${Math.round(value * 60)} min` : value < 48 ? `${value.toFixed(1)} h` : `${(value / 24).toFixed(1)} d`,
};

/** Round axis ticks: 0, then 3–5 evenly spaced "nice" steps covering max. */
export function niceTicks(max: number, target = 4): number[] {
  if (max <= 0) return [0, 1];
  const raw = max / target;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * magnitude).find((candidate) => candidate >= raw) ?? 10 * magnitude;
  const ticks: number[] = [];
  for (let value = 0; value < max + step * 0.999; value += step) ticks.push(Number(value.toPrecision(12)));
  if (ticks.length < 2) ticks.push(step);
  return ticks;
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => setWidth(element.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

// ---------------------------------------------------------------------------------------------
// Card shell with a data-table view
// ---------------------------------------------------------------------------------------------

export type TableData = { columns: string[]; rows: (string | number)[][]; align?: ("left" | "right")[] };

export function ChartCard({
  title,
  subtitle,
  badge,
  table,
  footnote,
  href,
  children,
  className = "",
}: {
  title: string;
  subtitle: string;
  badge?: ReactNode;
  table?: TableData;
  footnote?: string;
  href?: string;
  children: ReactNode;
  className?: string;
}) {
  const [showTable, setShowTable] = useState(false);
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className={`flex min-w-0 flex-col rounded-2xl border border-line bg-card p-5 shadow-soft sm:p-6 ${className}`}>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 id={headingId} className="font-display text-base font-semibold text-navy sm:text-lg">{title}</h3>
          <p className="mt-0.5 text-sm text-muted">{subtitle}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {badge ? <span className="rounded-lg bg-brand-soft px-2.5 py-1 text-xs font-semibold tabular-nums text-brand-dark">{badge}</span> : null}
          {table ? (
            <button
              type="button"
              aria-pressed={showTable}
              onClick={() => setShowTable((value) => !value)}
              className="rounded-lg border border-line px-2.5 py-1 text-xs font-semibold text-navy transition hover:border-brand/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              {showTable ? "Chart" : "Data table"}
            </button>
          ) : null}
        </div>
      </header>
      <div className="mt-4 flex-1">
        {showTable && table ? <DataTable caption={title} data={table} /> : children}
      </div>
      {footnote || href ? (
        <footer className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs text-muted">
          <span>{footnote}</span>
          {href ? <Link href={href} className="font-semibold text-brand hover:text-brand-dark">View records →</Link> : null}
        </footer>
      ) : null}
    </section>
  );
}

export function DataTable({ caption, data }: { caption: string; data: TableData }) {
  return (
    <div className="max-h-80 overflow-auto rounded-lg border border-line">
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="sticky top-0 bg-background">
          <tr>
            {data.columns.map((column, index) => (
              <th key={column} scope="col" className={`whitespace-nowrap px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted ${(data.align?.[index] ?? (index === 0 ? "left" : "right")) === "right" ? "text-right" : "text-left"}`}>
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.rows.map((row, rowIndex) => (
            <tr key={rowIndex} className="border-t border-line">
              {row.map((cell, index) => {
                const right = (data.align?.[index] ?? (index === 0 ? "left" : "right")) === "right";
                return index === 0 ? (
                  <th key={index} scope="row" className="whitespace-nowrap px-3 py-1.5 text-left font-medium text-navy">{cell}</th>
                ) : (
                  <td key={index} className={`whitespace-nowrap px-3 py-1.5 tabular-nums text-ink ${right ? "text-right" : "text-left"}`}>{cell}</td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="flex min-h-32 items-center justify-center rounded-lg bg-background px-4 text-center text-sm text-muted">{children}</p>;
}

function Tooltip({ x, y, width, children }: { x: number; y: number; width: number; children: ReactNode }) {
  const flip = x > width - 180;
  return (
    <div
      role="status"
      className="pointer-events-none absolute z-10 min-w-36 rounded-lg border border-line bg-card px-3 py-2 text-xs shadow-card"
      style={{ left: flip ? undefined : x + 12, right: flip ? width - x + 12 : undefined, top: Math.max(0, y - 12) }}
    >
      {children}
    </div>
  );
}

function TooltipRow({ color, dashed, label, value }: { color: string; dashed?: boolean; label: string; value: string }) {
  return (
    <div className="mt-1 flex items-center gap-2">
      <svg width="14" height="4" aria-hidden="true"><line x1="0" x2="14" y1="2" y2="2" stroke={color} strokeWidth="2.5" strokeDasharray={dashed ? "3 2" : undefined} /></svg>
      <span className="font-semibold tabular-nums text-navy">{value}</span>
      <span className="text-muted">{label}</span>
    </div>
  );
}

export function Legend({ items }: { items: { label: string; color: string; kind?: "line" | "dashed" | "box" }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-medium text-muted">
      {items.map((item) => (
        <li key={item.label} className="inline-flex items-center gap-1.5">
          {item.kind === "box" ? (
            <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: item.color }} aria-hidden="true" />
          ) : (
            <svg width="16" height="6" aria-hidden="true"><line x1="0" x2="16" y1="3" y2="3" stroke={item.color} strokeWidth="2.5" strokeDasharray={item.kind === "dashed" ? "4 3" : undefined} /></svg>
          )}
          {item.label}
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------------------------------------
// Trend line: current period vs previous period on one axis
// ---------------------------------------------------------------------------------------------

export type TrendPoint = { label: string; value: number; previous?: number; range: string };

export function TrendChart({
  points,
  format,
  axisFormat = fmt.compact,
  yTitle,
  currentLabel = "This period",
  previousLabel = "Previous period",
  height = 230,
  summary,
}: {
  points: TrendPoint[];
  format: (value: number) => string;
  axisFormat?: (value: number) => string;
  yTitle: string;
  currentLabel?: string;
  previousLabel?: string;
  height?: number;
  summary: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const hasPrevious = points.some((point) => point.previous !== undefined);
  const max = Math.max(...points.map((point) => Math.max(point.value, point.previous ?? 0)), 0);
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1];
  const margin = { left: 52, right: 12, top: 18, bottom: 26 };
  const innerW = Math.max(10, width - margin.left - margin.right);
  const innerH = height - margin.top - margin.bottom;
  const x = (index: number) => margin.left + (points.length <= 1 ? innerW / 2 : (index * innerW) / (points.length - 1));
  const y = (value: number) => margin.top + innerH - (value / top) * innerH;
  const path = (values: number[]) => values.map((value, index) => `${index ? "L" : "M"}${x(index).toFixed(1)},${y(value).toFixed(1)}`).join(" ");
  const current = path(points.map((point) => point.value));
  const area = `${current} L${x(points.length - 1)},${y(0)} L${x(0)},${y(0)} Z`;
  const labelEvery = Math.max(1, Math.ceil(points.length / Math.max(2, Math.floor(innerW / 64))));
  const peak = points.reduce((best, point, index) => (point.value > points[best].value ? index : best), 0);

  const pick = (clientX: number, rect: DOMRect) => {
    const relative = clientX - rect.left - margin.left;
    const index = points.length <= 1 ? 0 : Math.round((relative / innerW) * (points.length - 1));
    setActive(Math.min(points.length - 1, Math.max(0, index)));
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.key === "ArrowRight") setActive((index) => Math.min(points.length - 1, (index ?? -1) + 1));
    else if (event.key === "ArrowLeft") setActive((index) => Math.max(0, (index ?? points.length) - 1));
    else if (event.key === "Escape") setActive(null);
    else return;
    event.preventDefault();
  };

  return (
    <div>
      <Legend items={[{ label: currentLabel, color: C.brand }, ...(hasPrevious ? [{ label: previousLabel, color: C.previous, kind: "dashed" as const }] : [])]} />
      <div ref={ref} className="relative mt-2" style={{ height }}>
        {width > 0 ? (
          <svg width={width} height={height} role="img" aria-label={summary} className="block overflow-visible">
            <text x={0} y={10} fill={C.axis} fontSize="11">{yTitle}</text>
            {ticks.map((tick) => (
              <g key={tick}>
                <line x1={margin.left} x2={width - margin.right} y1={y(tick)} y2={y(tick)} stroke={C.grid} strokeDasharray={tick === 0 ? undefined : "3 4"} />
                <text x={margin.left - 8} y={y(tick) + 4} textAnchor="end" fill={C.axis} fontSize="11" className="tabular-nums">{axisFormat(tick)}</text>
              </g>
            ))}
            {points.map((point, index) =>
              index % labelEvery === 0 || index === points.length - 1 ? (
                <text key={point.range} x={x(index)} y={height - 6} textAnchor={index === 0 ? "start" : index === points.length - 1 ? "end" : "middle"} fill={C.axis} fontSize="11">
                  {point.label}
                </text>
              ) : null,
            )}
            <path d={area} fill={C.brandSoft} />
            {hasPrevious ? <path d={path(points.map((point) => point.previous ?? 0))} fill="none" stroke={C.previous} strokeWidth="2" strokeDasharray="5 4" strokeLinejoin="round" /> : null}
            <path d={current} fill="none" stroke={C.brand} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
            {points[peak]?.value > 0 ? (
              <g>
                <circle cx={x(peak)} cy={y(points[peak].value)} r="4" fill={C.brand} stroke="#fff" strokeWidth="2" />
                <text x={x(peak)} y={y(points[peak].value) - 9} textAnchor="middle" fill={C.ink} fontSize="11" fontWeight="600">
                  {axisFormat(points[peak].value)}
                </text>
              </g>
            ) : null}
            {active !== null ? (
              <g>
                <line x1={x(active)} x2={x(active)} y1={margin.top} y2={margin.top + innerH} stroke={C.axis} strokeWidth="1" />
                <circle cx={x(active)} cy={y(points[active].value)} r="5" fill="#fff" stroke={C.brand} strokeWidth="2.5" />
                {hasPrevious ? <circle cx={x(active)} cy={y(points[active].previous ?? 0)} r="4" fill="#fff" stroke={C.previous} strokeWidth="2" /> : null}
              </g>
            ) : null}
            <rect
              x={margin.left - 8}
              y={margin.top}
              width={innerW + 16}
              height={innerH}
              fill="transparent"
              tabIndex={0}
              aria-label={`${yTitle} chart. Use the left and right arrow keys to read each value.`}
              className="cursor-crosshair outline-none focus-visible:stroke-brand"
              onPointerMove={(event) => pick(event.clientX, (event.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect())}
              onPointerLeave={() => setActive(null)}
              onFocus={() => setActive((index) => index ?? points.length - 1)}
              onBlur={() => setActive(null)}
              onKeyDown={onKey}
            />
          </svg>
        ) : null}
        {active !== null && width > 0 ? (
          <Tooltip x={x(active)} y={y(points[active].value)} width={width}>
            <p className="font-medium text-muted">{points[active].range.replace("/", " – ")}</p>
            <TooltipRow color={C.brand} label={currentLabel} value={format(points[active].value)} />
            {hasPrevious ? <TooltipRow color={C.previous} dashed label={previousLabel} value={format(points[active].previous ?? 0)} /> : null}
          </Tooltip>
        ) : null}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Column chart (one series)
// ---------------------------------------------------------------------------------------------

export function ColumnChart({
  points,
  format,
  axisFormat = fmt.compact,
  yTitle,
  height = 210,
  summary,
  color = C.brand,
}: {
  points: { label: string; value: number; range: string }[];
  format: (value: number) => string;
  axisFormat?: (value: number) => string;
  yTitle: string;
  height?: number;
  summary: string;
  color?: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(0, ...points.map((point) => point.value));
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1];
  const margin = { left: 52, right: 8, top: 18, bottom: 26 };
  const innerW = Math.max(10, width - margin.left - margin.right);
  const innerH = height - margin.top - margin.bottom;
  const slot = innerW / Math.max(1, points.length);
  const barW = Math.max(2, Math.min(44, slot - 2));
  const y = (value: number) => margin.top + innerH - (value / top) * innerH;
  const labelEvery = Math.max(1, Math.ceil(points.length / Math.max(2, Math.floor(innerW / 56))));
  const peak = points.reduce((best, point, index) => (point.value > points[best].value ? index : best), 0);

  return (
    <div ref={ref} className="relative" style={{ height }}>
      {width > 0 ? (
        <svg width={width} height={height} role="img" aria-label={summary} className="block overflow-visible">
          <text x={0} y={10} fill={C.axis} fontSize="11">{yTitle}</text>
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={margin.left} x2={width - margin.right} y1={y(tick)} y2={y(tick)} stroke={C.grid} strokeDasharray={tick === 0 ? undefined : "3 4"} />
              <text x={margin.left - 8} y={y(tick) + 4} textAnchor="end" fill={C.axis} fontSize="11">{axisFormat(tick)}</text>
            </g>
          ))}
          {points.map((point, index) => {
            const cx = margin.left + slot * index + slot / 2;
            const h = Math.max(point.value > 0 ? 2 : 0, y(0) - y(point.value));
            const r = Math.min(4, barW / 2, h);
            const left = cx - barW / 2;
            const topY = y(0) - h;
            const d = h > 0
              ? `M${left},${y(0)} V${topY + r} Q${left},${topY} ${left + r},${topY} H${left + barW - r} Q${left + barW},${topY} ${left + barW},${topY + r} V${y(0)} Z`
              : "";
            return (
              <g
                key={point.range}
                tabIndex={0}
                role="img"
                aria-label={`${point.range}: ${format(point.value)}`}
                className="outline-none"
                onPointerEnter={() => setActive(index)}
                onPointerLeave={() => setActive(null)}
                onFocus={() => setActive(index)}
                onBlur={() => setActive(null)}
              >
                <rect x={cx - slot / 2} y={margin.top} width={slot} height={innerH} fill="transparent" />
                {d ? <path d={d} fill={color} opacity={active === null || active === index ? 1 : 0.55} /> : null}
                {index === peak && point.value > 0 ? (
                  <text x={cx} y={topY - 6} textAnchor="middle" fill={C.ink} fontSize="11" fontWeight="600">{axisFormat(point.value)}</text>
                ) : null}
                {index % labelEvery === 0 || index === points.length - 1 ? (
                  <text x={cx} y={height - 6} textAnchor="middle" fill={C.axis} fontSize="11">{point.label}</text>
                ) : null}
              </g>
            );
          })}
        </svg>
      ) : null}
      {active !== null && width > 0 ? (
        <Tooltip x={margin.left + slot * active + slot / 2} y={y(points[active].value)} width={width}>
          <p className="font-medium text-muted">{points[active].range.replace("/", " – ")}</p>
          <p className="mt-1 text-sm font-semibold tabular-nums text-navy">{format(points[active].value)}</p>
        </Tooltip>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Ranked horizontal bars (one series, sorted, with share of total)
// ---------------------------------------------------------------------------------------------

export function RankedBars({
  items,
  format,
  secondary,
  showShare = true,
  empty,
}: {
  items: { key: string; label: string; value: number; share?: number; secondary?: number }[];
  format: (value: number) => string;
  secondary?: (item: { value: number; secondary?: number }) => string;
  showShare?: boolean;
  empty: string;
}) {
  const max = Math.max(0, ...items.map((item) => item.value));
  if (!items.length || max === 0) return <EmptyState>{empty}</EmptyState>;
  return (
    <ol className="space-y-3">
      {items.map((item, index) => (
        <li key={item.key} tabIndex={0} className="group rounded-md outline-none focus-visible:ring-2 focus-visible:ring-brand" title={`${item.label}: ${format(item.value)}${item.share !== undefined ? ` (${fmt.pct(item.share)})` : ""}`}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="flex min-w-0 items-baseline gap-2">
              <span className="w-4 shrink-0 text-right text-xs tabular-nums text-muted">{index + 1}</span>
              <span className="truncate font-medium text-navy">{item.label}</span>
            </span>
            <span className="shrink-0 tabular-nums">
              <span className="font-semibold text-navy">{format(item.value)}</span>
              {showShare && item.share !== undefined ? <span className="ml-2 text-xs text-muted">{fmt.pct(item.share)}</span> : null}
            </span>
          </div>
          <div className="ml-6 mt-1.5 flex items-center gap-2">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-background">
              <div className="h-full rounded-full transition-[width] duration-500 group-hover:opacity-80 motion-reduce:transition-none" style={{ width: `${Math.max(1.5, (item.value / max) * 100)}%`, backgroundColor: C.brand }} />
            </div>
            {secondary ? <span className="w-28 shrink-0 text-right text-xs tabular-nums text-muted">{secondary(item)}</span> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}

// ---------------------------------------------------------------------------------------------
// Two-part stacked bars (e.g. available vs unavailable trucks per type)
// ---------------------------------------------------------------------------------------------

export function SplitBars({
  rows,
  first,
  second,
  empty,
}: {
  rows: { label: string; a: number; b: number; note?: string }[];
  first: string;
  second: string;
  empty: string;
}) {
  const max = Math.max(0, ...rows.map((row) => row.a + row.b));
  if (!rows.length || max === 0) return <EmptyState>{empty}</EmptyState>;
  return (
    <div>
      <Legend items={[{ label: first, color: C.ramp[2], kind: "box" }, { label: second, color: C.ramp[0], kind: "box" }]} />
      <ul className="mt-3 space-y-3">
        {rows.map((row) => (
          <li key={row.label} tabIndex={0} className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-brand" title={`${row.label}: ${row.a} ${first.toLowerCase()}, ${row.b} ${second.toLowerCase()}`}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="truncate font-medium text-navy">{row.label}</span>
              <span className="shrink-0 text-xs tabular-nums text-muted">
                <span className="font-semibold text-navy">{row.a}</span> / {row.a + row.b}
                {row.note ? <span className="ml-2">{row.note}</span> : null}
              </span>
            </div>
            <div className="mt-1.5 flex h-2.5 gap-0.5" style={{ width: `${((row.a + row.b) / max) * 100}%` }}>
              {row.a ? <span className="h-full rounded-l-full" style={{ flex: row.a, backgroundColor: C.ramp[2], borderTopRightRadius: row.b ? 0 : 9999, borderBottomRightRadius: row.b ? 0 : 9999 }} /> : null}
              {row.b ? <span className="h-full rounded-r-full" style={{ flex: row.b, backgroundColor: C.ramp[0], borderTopLeftRadius: row.a ? 0 : 9999, borderBottomLeftRadius: row.a ? 0 : 9999 }} /> : null}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Conversion funnel
// ---------------------------------------------------------------------------------------------

export function Funnel({ stages, empty }: { stages: { label: string; value: number; ofFirst: number; ofPrevious: number }[]; empty: string }) {
  if (!stages.length || stages[0].value === 0) return <EmptyState>{empty}</EmptyState>;
  return (
    <ol className="space-y-2">
      {stages.map((stage, index) => (
        <li key={stage.label} tabIndex={0} className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-brand" title={`${stage.label}: ${stage.value} (${fmt.pct(stage.ofFirst)} of requests)`}>
          {index > 0 ? (
            <p className="mb-1 pl-1 text-[11px] font-medium text-muted">
              ↓ {fmt.pct(stage.ofPrevious)} continued · {fmt.int(stages[index - 1].value - stage.value)} dropped
            </p>
          ) : null}
          <div className="flex items-center gap-3">
            <div className="relative h-9 flex-1 overflow-hidden rounded-md bg-background">
              <div
                className="flex h-full items-center rounded-md px-3 transition-[width] duration-500 motion-reduce:transition-none"
                style={{ width: `${Math.max(6, stage.ofFirst)}%`, backgroundColor: C.ramp[Math.min(C.ramp.length - 1, Math.floor((index / Math.max(1, stages.length - 1)) * (C.ramp.length - 1)))] }}
              />
              <span className="absolute inset-y-0 left-3 flex items-center text-sm font-semibold text-navy mix-blend-normal">
                <span className="rounded bg-card/85 px-1.5">{stage.label}</span>
              </span>
            </div>
            <span className="w-24 shrink-0 text-right tabular-nums">
              <span className="block text-sm font-semibold text-navy">{fmt.int(stage.value)}</span>
              <span className="block text-xs text-muted">{fmt.pct(stage.ofFirst)} of total</span>
            </span>
          </div>
        </li>
      ))}
    </ol>
  );
}

// ---------------------------------------------------------------------------------------------
// Heat map: weekday × hour
// ---------------------------------------------------------------------------------------------

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function Heatmap({ matrix, unit, empty }: { matrix: number[][]; unit: string; empty: string }) {
  const [active, setActive] = useState<{ day: number; hour: number } | null>(null);
  const max = Math.max(0, ...matrix.flat());
  if (max === 0) return <EmptyState>{empty}</EmptyState>;
  const step = (value: number) => (value === 0 ? -1 : Math.min(C.ramp.length - 1, Math.ceil((value / max) * C.ramp.length) - 1));
  const bands = C.ramp.map((color, index) => {
    const low = Math.floor((index * max) / C.ramp.length) + 1;
    const high = Math.ceil(((index + 1) * max) / C.ramp.length);
    return { color, label: low >= high ? fmt.int(high) : `${fmt.int(low)}–${fmt.int(high)}` };
  });
  const pad = (hour: number) => String(hour).padStart(2, "0");
  return (
    <div>
      <div className="overflow-x-auto pb-1">
        <div className="min-w-140">
          <div className="grid gap-0.5" style={{ gridTemplateColumns: "36px repeat(24, minmax(0, 1fr))" }}>
            <span />
            {Array.from({ length: 24 }, (_, hour) => (
              <span key={hour} className="text-center text-[10px] tabular-nums text-muted">{hour % 3 === 0 ? pad(hour) : ""}</span>
            ))}
            {matrix.map((row, day) => (
              <div key={WEEKDAYS[day]} className="contents">
                <span className="pr-1 text-right text-[11px] font-medium leading-5 text-muted">{WEEKDAYS[day]}</span>
                {row.map((value, hour) => {
                  const level = step(value);
                  const isActive = active?.day === day && active.hour === hour;
                  return (
                    <span
                      key={hour}
                      tabIndex={0}
                      role="img"
                      aria-label={`${WEEKDAYS[day]} ${pad(hour)}:00–${pad(hour)}:59: ${value} ${unit}`}
                      onPointerEnter={() => setActive({ day, hour })}
                      onPointerLeave={() => setActive(null)}
                      onFocus={() => setActive({ day, hour })}
                      onBlur={() => setActive(null)}
                      className={`h-5 rounded-[3px] outline-none ${isActive ? "ring-2 ring-navy ring-offset-1" : ""}`}
                      style={{ backgroundColor: level < 0 ? C.empty : C.ramp[level] }}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-muted">
        <p aria-live="polite" className="min-h-4 tabular-nums">
          {active
            ? `${WEEKDAYS[active.day]} ${pad(active.hour)}:00–${pad(active.hour)}:59 · ${matrix[active.day][active.hour]} ${unit}`
            : "Hover or focus a cell to read it."}
        </p>
        <ul className="flex items-center gap-2" aria-label="Colour scale">
          <li className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded-sm" style={{ backgroundColor: C.empty }} />0</li>
          {bands.map((band) => (
            <li key={band.color} className="inline-flex items-center gap-1 tabular-nums"><span className="h-3 w-3 rounded-sm" style={{ backgroundColor: band.color }} />{band.label}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Segmented share bar (part-to-whole, ≤ 4 parts, ordered)
// ---------------------------------------------------------------------------------------------

export function ShareBar({ parts, total, unit }: { parts: { label: string; value: number }[]; total: number; unit: string }) {
  if (total === 0) return <EmptyState>No {unit} recorded yet.</EmptyState>;
  const colors = parts.length <= 2 ? [C.ramp[2], C.ramp[0]] : C.ramp.slice().reverse();
  return (
    <div>
      <div className="flex h-4 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={parts.map((part) => `${part.label} ${part.value} of ${total}`).join(", ")}>
        {parts.filter((part) => part.value > 0).map((part) => (
          <span key={part.label} title={`${part.label}: ${part.value}`} style={{ flex: part.value, backgroundColor: colors[parts.indexOf(part) % colors.length] }} />
        ))}
      </div>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {parts.map((part, index) => (
          <li key={part.label} className="flex items-center justify-between gap-2 text-sm">
            <span className="inline-flex items-center gap-2 text-navy">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: colors[index % colors.length] }} aria-hidden="true" />
              {part.label}
            </span>
            <span className="tabular-nums text-muted">
              <span className="font-semibold text-navy">{fmt.int(part.value)}</span> · {fmt.pct((part.value / total) * 100)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// KPI tile with period-over-period change and sparkline
// ---------------------------------------------------------------------------------------------

export function Sparkline({ values, label }: { values: number[]; label: string }) {
  if (values.length < 2) return null;
  const max = Math.max(1, ...values);
  const w = 96;
  const h = 28;
  const d = values.map((value, index) => `${index ? "L" : "M"}${((index * w) / (values.length - 1)).toFixed(1)},${(h - 2 - (value / max) * (h - 4)).toFixed(1)}`).join(" ");
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label} className="shrink-0 overflow-visible">
      <path d={`${d} L${w},${h} L0,${h} Z`} fill={C.brandSoft} />
      <path d={d} fill="none" stroke={C.brand} strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function KpiTile({
  label,
  value,
  delta,
  higherIsBetter = true,
  hint,
  spark,
  href,
  comparisonLabel,
  deltaUnit = "%",
}: {
  label: string;
  value: string;
  /** Relative change in %, or for rates the difference in percentage points (deltaUnit "pp"). */
  delta: number | null;
  higherIsBetter?: boolean;
  hint?: string;
  spark?: number[];
  href?: string;
  comparisonLabel: string | null;
  deltaUnit?: "%" | " pp";
}) {
  const flat = delta !== null && Math.abs(delta) < 0.05;
  const good = delta !== null && !flat && (delta > 0) === higherIsBetter;
  const tone = delta === null || flat ? "bg-background text-muted" : good ? "bg-good-soft text-good" : "bg-bad-soft text-bad";
  const arrow = delta === null || flat ? "→" : delta > 0 ? "▲" : "▼";
  const deltaText = comparisonLabel === null
    ? null
    : delta === null
      ? "No prior data"
      : `${arrow} ${flat ? "0.0" : Math.abs(delta).toFixed(1)}${deltaUnit}`;
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-medium text-muted">{label}</p>
        {spark ? <Sparkline values={spark} label={`${label} trend`} /> : null}
      </div>
      <p className="mt-1 text-2xl font-semibold leading-tight tracking-tight text-navy tabular-nums">{value}</p>
      <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 pt-3 text-xs">
        {deltaText ? (
          <span className={`rounded-md px-1.5 py-0.5 font-semibold tabular-nums ${tone}`}>
            <span className="sr-only">{delta === null ? "" : good ? "Improved: " : flat ? "Unchanged: " : "Worsened: "}</span>
            {deltaText}
          </span>
        ) : null}
        <span className="text-muted">{comparisonLabel ? `vs ${comparisonLabel}` : hint}</span>
      </div>
      {comparisonLabel && hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </>
  );
  const className = "flex min-h-36 flex-col rounded-xl border border-line bg-card p-4 shadow-soft transition";
  return href ? (
    <Link href={href} className={`${className} hover:-translate-y-0.5 hover:border-brand/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:hover:translate-y-0`}>{body}</Link>
  ) : (
    <article className={className}>{body}</article>
  );
}

/** Compact "attention" figure for the live operations strip. */
export function LiveFigure({ label, value, detail, href, tone = "neutral" }: { label: string; value: string; detail?: string; href: string; tone?: "neutral" | "warn" | "bad" }) {
  const accent = tone === "bad" ? "border-l-bad" : tone === "warn" ? "border-l-warn" : "border-l-brand";
  return (
    <Link href={href} className={`flex flex-col rounded-lg border border-line border-l-4 ${accent} bg-card px-4 py-3 shadow-soft transition hover:border-brand/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand`}>
      <span className="text-xs font-medium uppercase tracking-wide text-muted">{label}</span>
      <span className="mt-1 text-xl font-semibold tabular-nums text-navy">{value}</span>
      {detail ? <span className="text-xs text-muted">{detail}</span> : null}
    </Link>
  );
}
