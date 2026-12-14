import { useState, type ReactNode } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { cn } from '@/shared/lib/cn';

/**
 * Dependency-free SVG chart primitives.
 *
 * The admin analytics only needs a line, a donut and stacked bars, so these
 * small accessible components are preferred over a charting dependency. Every
 * chart is responsive through `viewBox`, exposes a screen-reader data list and
 * uses hover/focus tooltips.
 */

export interface SeriesPoint {
  label: string;
  value: number;
}

export interface DonutSegment {
  label: string;
  value: number;
  color: string;
}

export interface StackedBarCategory {
  label: string;
  segments: Array<{ label: string; value: number; color: string }>;
}

const numberFormatter = new Intl.NumberFormat('uz-UZ');

export function formatNumber(value: number): string {
  return numberFormatter.format(value);
}

// ---------------------------------------------------------------- ChartCard

export type ChartState = 'ready' | 'loading' | 'error' | 'empty';

interface ChartCardProps {
  title: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
  state?: ChartState;
  errorMessage?: string;
  emptyMessage?: string;
  onRetry?: () => void;
  className?: string;
  children: ReactNode;
}

export function ChartCard({
  title,
  description,
  icon,
  action,
  state = 'ready',
  errorMessage,
  emptyMessage = "Bu davr uchun ma'lumot topilmadi.",
  onRetry,
  className,
  children,
}: ChartCardProps) {
  return (
    <section
      aria-label={title}
      className={cn(
        'flex min-w-0 flex-col rounded-2xl border border-line bg-white p-4 shadow-[0_1px_2px_rgba(13,43,29,0.04)] sm:p-5',
        className,
      )}
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          {icon ? (
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-mint text-primary">
              {icon}
            </span>
          ) : null}
          <div className="min-w-0">
            <h2 className="text-[15px] font-bold leading-tight tracking-tight text-ink">{title}</h2>
            {description ? (
              <p className="mt-1 text-[12px] leading-snug text-muted-foreground">{description}</p>
            ) : null}
          </div>
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>

      {state === 'loading' ? (
        <div className="flex-1 space-y-3" aria-busy="true" aria-label="Yuklanmoqda">
          <div className="h-40 animate-pulse rounded-xl bg-subtle" />
          <div className="h-3 w-2/3 animate-pulse rounded bg-subtle" />
        </div>
      ) : state === 'error' ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-danger/20 bg-danger-soft/50 px-4 py-8 text-center">
          <AlertCircle className="h-6 w-6 text-danger" aria-hidden="true" />
          <p className="text-sm font-semibold text-danger">Ma&apos;lumotni yuklab bo&apos;lmadi</p>
          {errorMessage ? (
            <p className="max-w-sm text-xs text-danger/80">{errorMessage}</p>
          ) : null}
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="mt-1 inline-flex items-center gap-1.5 rounded-lg border border-danger/30 bg-white px-3 py-1.5 text-xs font-semibold text-danger transition-colors hover:bg-danger-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger/40"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Qayta urinish
            </button>
          ) : null}
        </div>
      ) : state === 'empty' ? (
        <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-line bg-subtle/60 px-4 py-10 text-center">
          <p className="text-sm text-muted-foreground">{emptyMessage}</p>
        </div>
      ) : (
        children
      )}
    </section>
  );
}

// ---------------------------------------------------------------- LineChart

interface LineChartProps {
  points: SeriesPoint[];
  color?: string;
  height?: number;
  ariaLabel: string;
}

export function LineChart({
  points,
  color = 'hsl(var(--primary))',
  height = 200,
  ariaLabel,
}: LineChartProps) {
  const [active, setActive] = useState<number | null>(null);

  const width = 640;
  const padding = { top: 14, right: 14, bottom: 28, left: 40 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const max = Math.max(1, ...points.map((point) => point.value));
  const step = points.length > 1 ? plotWidth / (points.length - 1) : 0;

  const x = (index: number) => padding.left + index * step;
  const y = (value: number) => padding.top + (1 - value / max) * plotHeight;

  const linePath = points
    .map((point, index) => `${index === 0 ? 'M' : 'L'}${x(index)},${y(point.value)}`)
    .join(' ');
  const areaPath = `${linePath} L${x(points.length - 1)},${padding.top + plotHeight} L${x(0)},${padding.top + plotHeight} Z`;

  const tickCount = 4;
  const ticks = Array.from({ length: tickCount + 1 }, (_, index) =>
    Math.round((max / tickCount) * index),
  );

  const labelEvery = Math.max(1, Math.ceil(points.length / 6));
  const activePoint = active === null ? null : points[active];

  return (
    <figure className="relative min-w-0">
      <svg
        role="img"
        aria-label={ariaLabel}
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full overflow-visible"
        preserveAspectRatio="none"
        onMouseLeave={() => setActive(null)}
      >
        {ticks.map((tick, tickIndex) => (
          <g key={`tick-${tickIndex}`}>
            <line
              x1={padding.left}
              x2={width - padding.right}
              y1={y(tick)}
              y2={y(tick)}
              stroke="hsl(var(--border))"
              strokeWidth={1}
              strokeDasharray={tick === 0 ? undefined : '3 5'}
            />
            <text
              x={padding.left - 8}
              y={y(tick) + 4}
              textAnchor="end"
              className="fill-muted-foreground"
              fontSize={11}
            >
              {formatNumber(tick)}
            </text>
          </g>
        ))}

        <path d={areaPath} fill={color} opacity={0.08} />
        <path d={linePath} fill="none" stroke={color} strokeWidth={2.25} strokeLinejoin="round" />

        {points.map((point, index) => (
          <g key={point.label}>
            {index === active ? (
              <>
                <line
                  x1={x(index)}
                  x2={x(index)}
                  y1={padding.top}
                  y2={padding.top + plotHeight}
                  stroke={color}
                  strokeWidth={1}
                  strokeDasharray="3 3"
                  opacity={0.5}
                />
                <circle cx={x(index)} cy={y(point.value)} r={4.5} fill={color} stroke="#fff" strokeWidth={2} />
              </>
            ) : null}
            {(points.length <= 60 || index === active) ? (
              <circle cx={x(index)} cy={y(point.value)} r={2.5} fill={color} opacity={index === active ? 0 : 0.7} />
            ) : null}
            <rect
              x={x(index) - step / 2}
              y={padding.top}
              width={Math.max(step, 8)}
              height={plotHeight}
              fill="transparent"
              tabIndex={0}
              role="button"
              aria-label={`${point.label}: ${formatNumber(point.value)}`}
              onMouseEnter={() => setActive(index)}
              onFocus={() => setActive(index)}
              onBlur={() => setActive(null)}
            />
            {index % labelEvery === 0 || index === points.length - 1 ? (
              <text
                x={x(index)}
                y={height - 8}
                textAnchor="middle"
                className="fill-muted-foreground"
                fontSize={11}
              >
                {point.label}
              </text>
            ) : null}
          </g>
        ))}
      </svg>

      {activePoint ? (
        <div
          role="status"
          className="pointer-events-none absolute left-1/2 top-2 -translate-x-1/2 rounded-lg border border-line bg-white px-2.5 py-1 text-[11px] font-semibold text-ink shadow-md"
        >
          {activePoint.label}: {formatNumber(activePoint.value)}
        </div>
      ) : null}

      <ul className="sr-only">
        {points.map((point) => (
          <li key={point.label}>
            {point.label}: {point.value}
          </li>
        ))}
      </ul>
    </figure>
  );
}

// ---------------------------------------------------------------- DonutChart

interface DonutChartProps {
  segments: DonutSegment[];
  ariaLabel: string;
  centerLabel?: string;
}

export function DonutChart({ segments, ariaLabel, centerLabel }: DonutChartProps) {
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <figure className="flex min-w-0 flex-col items-center gap-4 sm:flex-row sm:items-center sm:gap-6">
      <div className="relative shrink-0">
        <svg
          role="img"
          aria-label={ariaLabel}
          viewBox="0 0 140 140"
          className="h-[140px] w-[140px]"
        >
          <circle cx="70" cy="70" r={radius} fill="none" stroke="hsl(var(--muted))" strokeWidth="16" />
          {segments.map((segment) => {
            const dash = total === 0 ? 0 : (segment.value / total) * circumference;
            const element = (
              <circle
                key={segment.label}
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke={segment.color}
                strokeWidth="16"
                strokeDasharray={`${dash} ${circumference - dash}`}
                strokeDashoffset={-offset}
                strokeLinecap="butt"
                transform="rotate(-90 70 70)"
              >
                <title>
                  {segment.label}: {segment.value}
                </title>
              </circle>
            );
            offset += dash;
            return element;
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xl font-extrabold tabular-nums text-ink">{formatNumber(total)}</span>
          {centerLabel ? (
            <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
              {centerLabel}
            </span>
          ) : null}
        </div>
      </div>

      <ul className="w-full min-w-0 space-y-2">
        {segments.map((segment) => (
          <li key={segment.label} className="flex items-center justify-between gap-3 text-sm">
            <span className="flex min-w-0 items-center gap-2">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: segment.color }}
              />
              <span className="truncate text-[#3d4b43]">{segment.label}</span>
            </span>
            <span className="shrink-0 font-semibold tabular-nums text-ink">
              {formatNumber(segment.value)}
              <span className="ml-1 text-[11px] font-medium text-muted-foreground">
                {total === 0 ? '0%' : `${Math.round((segment.value / total) * 100)}%`}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

// ----------------------------------------------------------- StackedBarChart

interface StackedBarChartProps {
  categories: StackedBarCategory[];
  ariaLabel: string;
}

export function StackedBarChart({ categories, ariaLabel }: StackedBarChartProps) {
  const max = Math.max(1, ...categories.map((category) =>
    category.segments.reduce((sum, segment) => sum + segment.value, 0),
  ));

  const legend = Array.from(
    new Map(
      categories
        .flatMap((category) => category.segments)
        .map((segment) => [segment.label, segment.color]),
    ),
  );

  return (
    <figure className="min-w-0">
      <ul className="mb-4 flex flex-wrap gap-x-4 gap-y-2" aria-label={ariaLabel}>
        {legend.map(([label, color]) => (
          <li key={label} className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: color }}
            />
            {label}
          </li>
        ))}
      </ul>

      <div className="space-y-3.5">
        {categories.map((category) => {
          const total = category.segments.reduce((sum, segment) => sum + segment.value, 0);
          return (
            <div key={category.label} className="min-w-0">
              <div className="mb-1 flex items-center justify-between gap-2 text-[12px]">
                <span className="truncate font-semibold text-ink">{category.label}</span>
                <span className="shrink-0 tabular-nums text-muted-foreground">
                  {formatNumber(total)}
                </span>
              </div>
              <div
                className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted"
                role="img"
                aria-label={`${category.label}: ${category.segments
                  .map((segment) => `${segment.label} ${segment.value}`)
                  .join(', ')}`}
              >
                {category.segments.map((segment) => (
                  <div
                    key={segment.label}
                    title={`${segment.label}: ${segment.value}`}
                    style={{
                      width: `${(segment.value / max) * 100}%`,
                      backgroundColor: segment.color,
                    }}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <table className="sr-only">
        <caption>{ariaLabel}</caption>
        <thead>
          <tr>
            <th>Bo&apos;lim</th>
            <th>Holat</th>
            <th>Soni</th>
          </tr>
        </thead>
        <tbody>
          {categories.flatMap((category) =>
            category.segments.map((segment) => (
              <tr key={`${category.label}-${segment.label}`}>
                <td>{category.label}</td>
                <td>{segment.label}</td>
                <td>{segment.value}</td>
              </tr>
            )),
          )}
        </tbody>
      </table>
    </figure>
  );
}
