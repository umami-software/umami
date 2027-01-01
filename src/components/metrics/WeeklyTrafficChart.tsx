import { Row, Text, Tooltip, TooltipContent, TooltipTrigger } from '@umami/react-zen';
import { addHours, format, startOfDay } from 'date-fns';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { useLocale, useMessages, useWeeklyTrafficQuery } from '@/components/hooks';
import { TIME_FORMATS } from '@/lib/constants';
import { getDayOfWeekAsDate } from '@/lib/date';
import { formatLongNumber } from '@/lib/format';
import tableStyles from './MetricsTable.module.css';
import chartStyles from './WeeklyTrafficChart.module.css';

const HOURS = 24;
// Rows share the height the chart is given, but their bars are never shorter than this.
const MIN_BAR_HEIGHT = 32;
// Vertical padding of each row, so the bars clear the borders above and below them.
const ROW_PADDING_Y = 12;
// Hours labelled on the shared axis under the rows.
const AXIS_TICKS = [
  { hour: 0, gridColumn: '1 / span 6' },
  { hour: 6, gridColumn: '7 / span 6' },
  { hour: 12, gridColumn: '13 / span 6' },
  { hour: 18, gridColumn: '19 / span 3' },
  { hour: 23, gridColumn: '22 / span 3', align: 'right' as const },
];
const GRID_COLUMNS = '40px minmax(0, 1fr) 64px';

export interface WeeklyTrafficChartProps {
  websiteId: string;
  type?: 'visitors' | 'views';
}

/**
 * Traffic by weekday and hour as one row of hourly bars per day. Every row shares one scale, so a
 * quiet day looks quiet next to a busy one.
 */
export function WeeklyTrafficChart({ websiteId, type = 'visitors' }: WeeklyTrafficChartProps) {
  const { data, isLoading, isFetching, error } = useWeeklyTrafficQuery(websiteId, { type });
  const { dateLocale, timeFormat } = useLocale();
  const { labels, t } = useMessages();
  const { weekStartsOn } = dateLocale.options;
  const daysOfWeek = Array.from({ length: 7 }, (_, i) => (weekStartsOn + i) % 7);
  const isPending = isLoading || isFetching;
  const metricLabel = t(type === 'views' ? labels.views : labels.visitors);

  if (error && !isPending) {
    return <ErrorMessage />;
  }

  const days: number[][] = !isPending && data ? data : [];
  const max = Math.max(1, ...days.flat());

  const formatHour = (hour: number) =>
    format(addHours(startOfDay(new Date()), hour), timeFormat === TIME_FORMATS.h24 ? 'H' : 'haaa', {
      locale: dateLocale,
    });

  const formatDay = (day: number) => format(getDayOfWeekAsDate(day), 'EEE', { locale: dateLocale });

  return (
    // Rows run edge to edge with their own padding, like data table rows, so their borders reach
    // the sides of the container.
    <div className={chartStyles.chart} aria-busy={isPending}>
      <div className={chartStyles.header} style={{ gridTemplateColumns: GRID_COLUMNS }}>
        <Row alignItems="center">
          <Text size="sm" weight="medium" wrap="nowrap">
            {t(labels.day)}
          </Text>
        </Row>
        <div />
        <Row alignItems="center" justifyContent="flex-end">
          <Text size="sm" weight="medium" wrap="nowrap">
            {metricLabel}
          </Text>
        </Row>
      </div>
      {daysOfWeek.map(day => {
        const hours = days[day];
        const total = hours?.reduce((sum, n) => sum + n, 0) ?? 0;

        return (
          <div
            key={day}
            className={chartStyles.day}
            style={{
              gridTemplateColumns: GRID_COLUMNS,
              paddingBlock: ROW_PADDING_Y,
              minHeight: MIN_BAR_HEIGHT + ROW_PADDING_Y * 2,
            }}
          >
            <Row alignItems="center">
              <Text color="muted" size="sm" weight="semibold">
                {formatDay(day)}
              </Text>
            </Row>
            <div
              className={chartStyles.hours}
              style={{ gridTemplateColumns: `repeat(${HOURS}, minmax(0, 1fr))` }}
            >
              {hours
                ? hours.map((count, hour) => (
                    <Tooltip key={hour}>
                      <TooltipTrigger
                        render={
                          // The whole column is the hover target, not just the painted bar.
                          <div
                            tabIndex={0}
                            aria-label={`${formatDay(day)} ${formatHour(hour)}: ${count}`}
                            // A light track behind the bar shows the full scale of every hour.
                            className={chartStyles.track}
                          />
                        }
                      >
                        {count > 0 && (
                          <div
                            // Every day shares one scale; a sliver keeps the quietest hour visible.
                            className={chartStyles.bar}
                            style={{ height: `${(count / max) * 100}%`, minHeight: 2 }}
                          />
                        )}
                      </TooltipTrigger>
                      <TooltipContent side="top">
                        {`${formatDay(day)} ${formatHour(hour)} · ${metricLabel}: ${formatLongNumber(count)}`}
                      </TooltipContent>
                    </Tooltip>
                  ))
                : isPending &&
                  // One placeholder track per hour, the same shape as the loaded bars' tracks.
                  Array.from({ length: HOURS }, (_, hour) => (
                    <div
                      key={hour}
                      data-test="weekly-traffic-skeleton"
                      className={chartStyles.placeholder}
                    />
                  ))}
            </div>
            <Row alignItems="center" justifyContent="flex-end">
              {hours && (
                <Text weight="bold" size="sm" className={tableStyles.number} title={String(total)}>
                  {formatLongNumber(total)}
                </Text>
              )}
            </Row>
          </div>
        );
      })}
      <div
        className={chartStyles.axis}
        style={{ gridTemplateColumns: GRID_COLUMNS }}
        aria-hidden="true"
      >
        <div />
        <div
          className={chartStyles.ticks}
          style={{ gridTemplateColumns: `repeat(${HOURS}, minmax(0, 1fr))` }}
        >
          {AXIS_TICKS.map(({ hour, gridColumn, align }) => (
            <Text
              key={hour}
              color="muted"
              size="xs"
              align={align}
              wrap="nowrap"
              style={{ gridColumn, justifySelf: align === 'right' ? 'end' : undefined }}
            >
              {formatHour(hour)}
            </Text>
          ))}
        </div>
        <div />
      </div>
    </div>
  );
}
