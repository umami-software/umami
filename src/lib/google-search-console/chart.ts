import { format } from 'date-fns';
import { DATE_FUNCTIONS } from '@/lib/date';

export type GscChartUnit = 'day' | 'week' | 'month';
export type GscChartMetric = 'clicks' | 'impressions' | 'ctr' | 'position';

export interface GscDailyChartRow {
  key: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number | null;
}

/** Aggregate daily Search Console rows without averaging already-averaged metrics. */
export function bucketGscRows(
  rows: GscDailyChartRow[],
  unit: GscChartUnit,
  metric: GscChartMetric,
) {
  const start = DATE_FUNCTIONS[unit].start;
  const totals = new Map<
    string,
    {
      clicks: number;
      impressions: number;
      positionImpressions: number;
      weightedPosition: number;
    }
  >();

  for (const row of rows) {
    const x = format(start(new Date(`${row.key}T00:00:00`)), 'yyyy-MM-dd');
    const current = totals.get(x) || {
      clicks: 0,
      impressions: 0,
      positionImpressions: 0,
      weightedPosition: 0,
    };

    current.clicks += row.clicks;
    current.impressions += row.impressions;

    if (row.position !== null) {
      current.weightedPosition += row.position * row.impressions;
      current.positionImpressions += row.impressions;
    }

    totals.set(x, current);
  }

  return [...totals].map(([x, total]) => {
    let y: number | null = 0;

    if (metric === 'clicks') y = total.clicks;
    if (metric === 'impressions') y = total.impressions;
    if (metric === 'ctr') y = total.impressions ? total.clicks / total.impressions : 0;
    if (metric === 'position') {
      y = total.positionImpressions ? total.weightedPosition / total.positionImpressions : null;
    }

    return { x, y };
  });
}

/** Fill missing buckets while keeping every x coordinate parseable by Chart.js. */
export function generateGscTimeSeries(
  data: { x: string; y: number | null }[],
  minDate: Date,
  maxDate: Date,
  unit: GscChartUnit,
) {
  const { add, start } = DATE_FUNCTIONS[unit];
  const lookup = new Map(data.map(({ x, y }) => [x, y]));
  const result: { x: string; y: number | null }[] = [];
  let current = start(minDate);
  const end = start(maxDate);

  while (current.getTime() <= end.getTime()) {
    const x = format(current, 'yyyy-MM-dd');
    result.push({ x, y: lookup.get(x) ?? null });
    current = add(current, 1);
  }

  return result;
}
