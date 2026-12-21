import { useTheme } from '@umami/react-zen';
import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { Chart, type ChartProps } from '@/components/charts/Chart';
import { ChartTooltip, type ChartTooltipItem } from '@/components/charts/ChartTooltip';
import { useLocale } from '@/components/hooks';
import { renderNumberLabels } from '@/lib/charts';
import { getThemeColors } from '@/lib/colors';
import { DATE_FORMATS, DATE_FUNCTIONS, formatDate, parseBackendDate } from '@/lib/date';
import { formatLongCurrency, formatLongNumber } from '@/lib/format';

const MemoChart = memo(Chart);

const dateFormats = {
  millisecond: 'T',
  second: 'pp',
  minute: 'p',
  hour: 'p - PP',
  day: 'PPPP',
  week: 'PPPP',
  month: 'LLLL yyyy',
  quarter: 'qqq',
  year: 'yyyy',
};

export interface BarChartProps extends ChartProps {
  unit?: string;
  stacked?: boolean;
  currency?: string;
  /** Formats a value in the tooltip, optionally using its dataset metadata. */
  formatValue?: (value: number, dataset?: any) => string;
  renderXLabel?: (label: string, index: number, values: any[]) => string;
  renderYLabel?: (label: string, index: number, values: any[]) => string;
  XAxisType?: string;
  YAxisType?: string;
  minDate?: Date;
  maxDate?: Date;
  /**
   * For data that comes in whole periods, such as daily ad or search data. A range within one
   * period gives the axis no width, so Chart.js adds ticks a millisecond either side of it,
   * labelled with the neighbouring dates. Only the period's own tick is labelled instead.
   */
  fitSinglePeriod?: boolean;
  /** Use parseable ISO date coordinates for data whose bucket labels are formatted separately. */
  useDateCoordinates?: boolean;
  /** Called with the start of the clicked bar's time bucket. */
  onBarClick?: (date: Date) => void;
  /** Enables the multi-metric tooltip. Disabled by default to preserve legacy behavior. */
  multiTooltip?: boolean;
}

interface TooltipState {
  title: string;
  color?: string;
  value?: string;
  items?: ChartTooltipItem[];
}

function BarChartComponent({
  chartData,
  renderXLabel,
  renderYLabel,
  unit,
  XAxisType = 'timeseries',
  YAxisType = 'linear',
  stacked = false,
  minDate,
  maxDate,
  fitSinglePeriod,
  useDateCoordinates = false,
  currency,
  formatValue,
  onBarClick,
  multiTooltip = false,
  ...props
}: BarChartProps) {
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const { theme } = useTheme();
  const { locale } = useLocale();
  const { colors } = useMemo(() => getThemeColors(theme), [theme]);

  // Read through a ref so a new callback doesn't rebuild the chart options.
  const onBarClickRef = useRef(onBarClick);
  onBarClickRef.current = onBarClick;
  const isClickable = !!onBarClick;

  // Touch has no hover, so the first tap on a bar shows its tooltip and a second tap drills in.
  const tappedTimeRef = useRef<number | null>(null);

  const chartOptions: any = useMemo(() => {
    const minDateValue = useDateCoordinates ? DATE_FUNCTIONS[unit].start(minDate) : minDate;
    const maxDateValue = useDateCoordinates ? DATE_FUNCTIONS[unit].start(maxDate) : maxDate;
    const dateFormat = useDateCoordinates ? 'yyyy-MM-dd' : DATE_FORMATS[unit];
    const min = formatDate(minDateValue, dateFormat, locale);
    const max = formatDate(maxDateValue, dateFormat, locale);

    return {
      __id: Date.now(),
      ...(isClickable && {
        onClick: (
          event: { native?: { target?: HTMLElement; pointerType?: string } },
          elements: { index: number }[],
        ) => {
          if (!elements.length) {
            tappedTimeRef.current = null;
            return;
          }

          // Buckets are generated from minDate, so the index gives the bar's date.
          const { add, start } = DATE_FUNCTIONS[unit];
          const date = add(start(minDate), elements[0].index);

          if (isTouch(event.native) && tappedTimeRef.current !== date.getTime()) {
            tappedTimeRef.current = date.getTime();
            return;
          }

          tappedTimeRef.current = null;

          // The canvas is reused, and the next view may not be clickable.
          if (event.native?.target) {
            event.native.target.style.cursor = 'default';
          }

          onBarClickRef.current?.(date);
        },
        onHover: (event: { native?: { target?: HTMLElement } }, elements: unknown[]) => {
          if (event.native?.target) {
            event.native.target.style.cursor = elements.length ? 'pointer' : 'default';
          }
        },
      }),
      scales: {
        x: {
          type: XAxisType,
          stacked: true,
          min,
          max,
          offset: true,
          time: {
            unit,
          },
          grid: {
            display: false,
          },
          border: {
            color: colors.chart.line,
          },
          ticks: {
            color: colors.chart.text,
            autoSkip: false,
            maxRotation: 0,
            callback:
              fitSinglePeriod && min === max && renderXLabel
                ? (label: string, index: number, values: any[]) =>
                    DATE_FUNCTIONS[unit].start(values[index].value).getTime() ===
                    values[index].value
                      ? renderXLabel(label, index, values)
                      : ''
                : renderXLabel,
          },
        },
        y: {
          type: YAxisType,
          min: 0,
          beginAtZero: true,
          stacked: !!stacked,
          grid: {
            color: colors.chart.line,
          },
          border: {
            color: colors.chart.line,
          },
          ticks: {
            color: colors.chart.text,
            callback: renderYLabel || renderNumberLabels,
          },
        },
      },
    };
  }, [
    colors,
    unit,
    stacked,
    renderXLabel,
    renderYLabel,
    minDate,
    maxDate,
    fitSinglePeriod,
    useDateCoordinates,
    locale,
    XAxisType,
    YAxisType,
    isClickable,
  ]);

  const handleTooltip = useCallback(
    ({ tooltip }: { tooltip: any }) => {
      const { opacity, labelColors, dataPoints } = tooltip;

      // Preserve the original Umami tooltip for all existing charts.
      if (!multiTooltip) {
        const nextTooltip = opacity
          ? {
              title: formatDate(
                parseBackendDate(dataPoints[0].raw?.d || dataPoints[0].raw?.x || dataPoints[0].raw),
                dateFormats[unit],
                locale,
              ),
              color: labelColors?.[0]?.borderColor || labelColors?.[0]?.backgroundColor,
              value: currency
                ? formatLongCurrency(dataPoints[0].raw.y, currency)
                : `${(formatValue ?? formatLongNumber)(dataPoints[0].raw.y)} ${
                    dataPoints[0].dataset.label
                  }`,
            }
          : null;

        setTooltip(prev => {
          if (
            prev?.title === nextTooltip?.title &&
            prev?.color === nextTooltip?.color &&
            prev?.value === nextTooltip?.value
          ) {
            return prev;
          }

          return nextTooltip;
        });

        return;
      }

      // Search Console multi-metric tooltip.
      let nextTooltip: TooltipState | null = null;

      if (opacity && dataPoints?.length) {
        const rawDate = dataPoints[0].parsed?.x ?? dataPoints[0].raw?.x ?? dataPoints[0].raw?.d;

        const date = typeof rawDate === 'number' ? new Date(rawDate) : parseBackendDate(rawDate);

        if (date instanceof Date && Number.isFinite(date.getTime())) {
          const items = dataPoints
            .filter((point: any) => point.parsed?.y != null)
            .map((point: any, index: number) => ({
              label: point.dataset.label,
              value: currency
                ? formatLongCurrency(point.parsed.y, currency)
                : (formatValue ?? formatLongNumber)(point.parsed.y, point.dataset),
              color:
                labelColors?.[index]?.borderColor ||
                labelColors?.[index]?.backgroundColor ||
                point.dataset.borderColor ||
                point.dataset.backgroundColor,
            }));

          if (items.length) {
            nextTooltip = {
              title: formatDate(date, dateFormats[unit], locale),
              items,
            };
          }
        }
      }

      setTooltip(prev => {
        if (
          prev?.title === nextTooltip?.title &&
          prev?.items?.length === nextTooltip?.items?.length &&
          prev?.items?.every(
            (item, index) =>
              item.label === nextTooltip?.items?.[index]?.label &&
              item.value === nextTooltip?.items?.[index]?.value &&
              item.color === nextTooltip?.items?.[index]?.color,
          )
        ) {
          return prev;
        }

        return nextTooltip;
      });
    },
    [currency, formatValue, locale, unit, multiTooltip],
  );

  return (
    <>
      <MemoChart
        {...props}
        type="bar"
        chartData={chartData}
        chartOptions={chartOptions}
        onTooltip={handleTooltip}
      />
      {tooltip && (
        <ChartTooltip
          title={tooltip.title}
          color={tooltip.color}
          value={tooltip.value}
          items={tooltip.items}
        />
      )}
    </>
  );
}

// Click events are PointerEvents in current browsers. Older ones only say whether the device
// can hover.
function isTouch(event?: { pointerType?: string }) {
  if (event?.pointerType) {
    return event.pointerType === 'touch';
  }

  return typeof window !== 'undefined' && window.matchMedia?.('(hover: none)').matches;
}

export const BarChart = memo(BarChartComponent);

BarChart.displayName = 'BarChart';
