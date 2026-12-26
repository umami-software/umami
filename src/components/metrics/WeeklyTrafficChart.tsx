import { Row, Text, Tooltip, TooltipContent, TooltipTrigger } from '@umami/react-zen';
import { addHours, format, startOfDay } from 'date-fns';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { useLocale, useMessages, useWeeklyTrafficQuery } from '@/components/hooks';
import { TIME_FORMATS } from '@/lib/constants';
import { getDayOfWeekAsDate } from '@/lib/date';
import { formatLongNumber } from '@/lib/format';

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
    <div className="flex h-full flex-col" aria-busy={isPending}>
      <div
        className="grid h-10 items-center gap-x-3 border-b border-border bg-muted/50 px-4"
        style={{ gridTemplateColumns: GRID_COLUMNS }}
      >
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
            className="grid flex-1 gap-x-3 border-b border-border px-4"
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
              className="grid items-end gap-[2px]"
              style={{ gridTemplateColumns: `repeat(${HOURS}, minmax(0, 1fr))` }}
            >
              {hours
                ? hours.map((count, hour) => (
                    <Tooltip key={hour}>
                      <TooltipTrigger
                        delay={0}
                        render={
                          // The whole column is the hover target, not just the painted bar.
                          <div
                            tabIndex={0}
                            aria-label={`${formatDay(day)} ${formatHour(hour)}: ${count}`}
                            // A light track behind the bar shows the full scale of every hour.
                            className="group flex h-full items-end overflow-hidden rounded-[2px] bg-primary/10 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          />
                        }
                      >
                        {count > 0 && (
                          <div
                            // Every day shares one scale; a sliver keeps the quietest hour visible.
                            className="w-full rounded-[2px] bg-primary opacity-70 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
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
                      className="h-full animate-pulse rounded-[2px] bg-muted"
                    />
                  ))}
            </div>
            <Row alignItems="center" justifyContent="flex-end">
              {hours && (
                <Text weight="bold" size="sm" className="tabular-nums" title={String(total)}>
                  {formatLongNumber(total)}
                </Text>
              )}
            </Row>
          </div>
        );
      })}
      <div
        className="grid gap-x-3 px-4 py-2"
        style={{ gridTemplateColumns: GRID_COLUMNS }}
        aria-hidden="true"
      >
        <div />
        <div
          className="grid gap-[2px]"
          style={{ gridTemplateColumns: `repeat(${HOURS}, minmax(0, 1fr))` }}
        >
          {AXIS_TICKS.map(({ hour, gridColumn, align }) => (
            <Text
              key={hour}
              color="muted"
              size="xs"
              align={align}
              wrap="nowrap"
              className={align === 'right' ? 'justify-self-end' : undefined}
              style={{ gridColumn }}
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
