import { Column, Row, useTheme } from '@umami/react-zen';
import { useCallback, useMemo, useState } from 'react';
import { BarChart } from '@/components/charts/BarChart';
import type { ChartType } from '@/components/charts/Chart';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { BlockSkeleton } from '@/components/common/LoadingSkeletons';
import {
  useChartType,
  useDateRange,
  useFunnelChartQuery,
  useLocale,
  useMessages,
  useTimezone,
} from '@/components/hooks';
import { ChartTypeToggle } from '@/components/input/ChartTypeToggle';
import { DateFilter } from '@/components/input/DateFilter';
import { renderDateLabels } from '@/lib/charts';
import { getThemeColors } from '@/lib/colors';
import { CONVERSION_CHART_TYPE_CONFIG, DEFAULT_DATE_RANGE_VALUE } from '@/lib/constants';
import { generateTimeSeries, getDateRangeValue, parseDateRange } from '@/lib/date';

export interface ChartDateRange {
  /** The date filter's value, e.g. `30day` or a custom `range:…`. */
  value: string;
  onChange: (value: string) => void;
  startDate: Date;
  endDate: Date;
  unit?: string;
}

/**
 * The conversion chart's own date range. It starts from the page's range, then changes on its
 * own: a trend needs a longer window than the page's default day.
 */
export function useChartDateRange(): ChartDateRange {
  const { timezone } = useTimezone();
  const { locale } = useLocale();
  const { dateRange, offset } = useDateRange();
  // A page stepped back a period has no named range, so it starts as a custom one.
  const [value, setValue] = useState(() =>
    +offset !== 0
      ? getDateRangeValue(dateRange.startDate, dateRange.endDate)
      : (dateRange.value ?? DEFAULT_DATE_RANGE_VALUE),
  );
  const range = useMemo(
    () =>
      parseDateRange(value, '', locale, timezone) ??
      parseDateRange(DEFAULT_DATE_RANGE_VALUE, '', locale, timezone),
    [value, locale, timezone],
  );

  return {
    value,
    onChange: setValue,
    startDate: range.startDate,
    endDate: range.endDate,
    unit: range.unit,
  };
}

// Conversion rate of the whole funnel, by when sessions entered it.
export function FunnelChart({
  websiteId,
  id,
  range,
}: {
  websiteId: string;
  id: string;
  range: ChartDateRange;
}) {
  const { startDate, endDate, unit } = range;
  const query = useFunnelChartQuery({ websiteId, id, startDate, endDate, unit });

  return <ConversionOverTime range={range} {...query} />;
}

interface ConversionChartProps {
  data?: Array<{ t: string; entered: number; converted: number }>;
  isLoading?: boolean;
  error?: unknown;
}

/** The conversion chart under its own date filter, shared by the funnel and goal views. */
export function ConversionOverTime({
  range,
  ...query
}: ConversionChartProps & { range: ChartDateRange }) {
  // A rate over time reads best as a line, so conversion charts keep their own choice.
  const [chartType, setChartType] = useChartType({
    key: CONVERSION_CHART_TYPE_CONFIG,
    defaultType: 'line',
  });

  return (
    <Column gap>
      <Row justifyContent="flex-end" alignItems="center" gap="2" wrap="wrap">
        <DateFilter
          value={range.value}
          onChange={range.onChange}
          buttonProps={{ style: { minWidth: 200 } }}
        />
        <ChartTypeToggle value={chartType} onChange={setChartType} />
      </Row>
      <ConversionChart
        {...query}
        chartType={chartType}
        startDate={range.startDate}
        endDate={range.endDate}
        unit={range.unit}
      />
    </Column>
  );
}

// Converted / entered per time bucket as a line.
function ConversionChart({
  data,
  isLoading,
  error,
  chartType,
  startDate,
  endDate,
  unit,
}: ConversionChartProps & {
  chartType: ChartType;
  startDate: Date;
  endDate: Date;
  unit?: string;
}) {
  const { t, labels } = useMessages();
  const { theme } = useTheme();
  const { locale, dateLocale } = useLocale();
  const { colors } = useMemo(() => getThemeColors(theme), [theme]);

  const chartData: any = useMemo(() => {
    if (!data) return { datasets: [] };

    // No type of its own: the bars/lines toggle decides how it is drawn.
    return {
      datasets: [
        {
          label: t(labels.conversionRate),
          data: generateTimeSeries(
            data.map(({ t, entered, converted }) => ({
              x: t,
              y: entered ? Math.round((converted / entered) * 1000) / 10 : 0,
            })),
            startDate,
            endDate,
            unit,
            dateLocale,
          ),
          ...colors.chart.visitors,
        },
      ],
    };
  }, [data, startDate, endDate, unit, dateLocale, colors, t, labels]);

  const renderXLabel = useCallback(renderDateLabels(unit, locale), [unit, locale]);

  return (
    <LoadingPanel
      data={data}
      isLoading={isLoading}
      error={error}
      renderLoading={() => <BlockSkeleton height={320} />}
    >
      <BarChart
        chartData={chartData}
        chartType={chartType}
        minDate={startDate}
        maxDate={endDate}
        unit={unit}
        renderXLabel={renderXLabel}
        renderYLabel={(label: string) => `${Math.round(Number(label))}%`}
        formatValue={(value: number) => `${value}%`}
        height="320px"
      />
    </LoadingPanel>
  );
}
