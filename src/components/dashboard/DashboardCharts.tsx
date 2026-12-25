import { useId } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export interface DualAxisSeriesConfig {
  dataKey: string;
  name: string;
  color: string;
  yAxisId: 'left' | 'right';
  isCurrency?: boolean;
}

interface ChartTooltipPayloadItem {
  dataKey?: string | number;
  name?: string;
  value?: number | string;
  color?: string;
}

interface CustomChartTooltipProps {
  active?: boolean;
  payload?: ChartTooltipPayloadItem[];
  label?: string;
  series: DualAxisSeriesConfig[];
}

function CustomChartTooltip({
  active,
  payload,
  label,
  series,
}: CustomChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div className="min-w-[140px] rounded-lg border border-zinc-200 bg-white px-3 py-2 shadow-lg dark:border-zinc-800 dark:bg-[#141418]">
      <p className="mb-1.5 text-[12px] font-semibold text-zinc-900 dark:text-zinc-100">
        {label}
      </p>
      <div className="space-y-1">
        {series.map((s) => {
          const entry = payload.find((p) => String(p.dataKey) === s.dataKey);
          const rawValue = entry?.value ?? 0;
          const numeric = typeof rawValue === 'number' ? rawValue : Number(rawValue) || 0;
          const display = s.isCurrency
            ? `$${numeric.toLocaleString('en-US', {
                minimumFractionDigits: numeric % 1 === 0 ? 0 : 2,
                maximumFractionDigits: 2,
              })}`
            : numeric.toLocaleString('en-US');

          return (
            <div
              key={s.dataKey}
              className="flex items-center justify-between gap-4 text-[12px]"
            >
              <span className="flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400">
                <span
                  className="inline-block h-2 w-2 rounded-[2px]"
                  style={{ backgroundColor: s.color }}
                  aria-hidden="true"
                />
                <span>{s.name}</span>
              </span>
              <span className="font-medium tabular-nums text-zinc-950 dark:text-zinc-100">
                {display}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface DashboardDualAxisChartProps<T extends object> {
  title: string;
  subtitle: string;
  data: T[];
  xKey: keyof T & string;
  series: DualAxisSeriesConfig[];
  leftFormat?: 'count' | 'currency';
  rightFormat?: 'count' | 'currency';
  leftMaxDefault?: number;
  rightMaxDefault?: number;
  showRightAxis?: boolean;
  theme: 'dark' | 'light';
  xInterval?: number | 'preserveStartEnd';
  height?: number;
}

export function DashboardDualAxisChart<T extends object>({
  title,
  subtitle,
  data,
  xKey,
  series,
  leftFormat = 'count',
  rightFormat = 'currency',
  leftMaxDefault = 4,
  rightMaxDefault = 60,
  showRightAxis = true,
  theme,
  xInterval = 'preserveStartEnd',
  height = 250,
}: DashboardDualAxisChartProps<T>) {
  const chartUid = useId().replace(/:/g, '');
  const isDark = theme === 'dark';

  const gridColor = isDark ? 'rgba(63, 63, 70, 0.35)' : 'rgba(212, 212, 216, 0.7)';
  const tickColor = isDark ? '#71717a' : '#71717a';
  const cursorColor = isDark ? 'rgba(113, 113, 122, 0.4)' : 'rgba(161, 161, 170, 0.5)';

  const formatAxis = (val: number, fmt: 'count' | 'currency') => {
    if (fmt === 'currency') return `$${val}`;
    return `${val}`;
  };

  return (
    <section
      aria-label={title}
      className="rounded-xl border border-zinc-200/80 bg-white p-5 sm:p-6 dark:border-zinc-800/80 dark:bg-[#111114]"
    >
      <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="font-display text-[17px] font-bold tracking-tight text-zinc-950 dark:text-white">
            {title}
          </h2>
          <p className="mt-0.5 text-[12.5px] text-zinc-500 dark:text-zinc-400">
            {subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[12px] text-zinc-500 dark:text-zinc-400">
          {series.map((s) => (
            <span key={s.dataKey} className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-2 w-2 rounded-[2px]"
                style={{ backgroundColor: s.color }}
                aria-hidden="true"
              />
              <span>{s.name}</span>
            </span>
          ))}
        </div>
      </div>

      <div className="w-full" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={data as Record<string, unknown>[]}
            margin={{ top: 8, right: showRightAxis ? 8 : 16, left: 0, bottom: 0 }}
          >
            <defs>
              {series.map((s) => (
                <linearGradient
                  key={s.dataKey}
                  id={`grad-${chartUid}-${s.dataKey}`}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop offset="0%" stopColor={s.color} stopOpacity={isDark ? 0.28 : 0.22} />
                  <stop offset="95%" stopColor={s.color} stopOpacity={0.02} />
                </linearGradient>
              ))}
            </defs>

            <CartesianGrid
              stroke={gridColor}
              strokeDasharray="2 4"
              vertical
              horizontal
            />

            <XAxis
              dataKey={String(xKey)}
              axisLine={false}
              tickLine={false}
              tick={{ fill: tickColor, fontSize: 11 }}
              dy={8}
              interval={xInterval}
              minTickGap={28}
            />

            <YAxis
              yAxisId="left"
              axisLine={false}
              tickLine={false}
              tick={{ fill: tickColor, fontSize: 11 }}
              tickFormatter={(v: number) => formatAxis(v, leftFormat)}
              domain={[0, (dataMax: number) => Math.max(leftMaxDefault, dataMax)]}
              tickCount={5}
              width={leftFormat === 'currency' ? 44 : 30}
            />

            {showRightAxis && (
              <YAxis
                yAxisId="right"
                orientation="right"
                axisLine={false}
                tickLine={false}
                tick={{ fill: tickColor, fontSize: 11 }}
                tickFormatter={(v: number) => formatAxis(v, rightFormat)}
                domain={[0, (dataMax: number) => Math.max(rightMaxDefault, dataMax)]}
                tickCount={5}
                width={rightFormat === 'currency' ? 44 : 34}
              />
            )}

            <Tooltip
              cursor={{ stroke: cursorColor, strokeWidth: 1 }}
              content={<CustomChartTooltip series={series} />}
            />

            {series.map((s) => (
              <Area
                key={s.dataKey}
                yAxisId={s.yAxisId}
                type="monotone"
                dataKey={s.dataKey}
                name={s.name}
                stroke={s.color}
                strokeWidth={1.75}
                fill={`url(#grad-${chartUid}-${s.dataKey})`}
                isAnimationActive={false}
                activeDot={{
                  r: 4,
                  fill: s.color,
                  stroke: isDark ? '#111114' : '#ffffff',
                  strokeWidth: 2,
                }}
              />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
