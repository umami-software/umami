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
const AXIS_HOURS = [0, 6, 12, 18];
const GRID_COLUMNS = '40px minmax(0, 1fr) 48px';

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
              <Text color="muted" size="sm">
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
                            className="group flex h-full items-end outline-none"
                          />
                        }
                      >
                        {count > 0 && (
                          <div
                            // Half the hour's width, so the bars scale with the card, within 4-12px.
                            className="w-1/2 min-w-1 max-w-3 mx-auto rounded-full bg-primary opacity-70 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                            // Tall enough that the smallest bar is still a dot.
                            style={{
                              height: `${Math.max((count / max) * 100, 4)}%`,
                              minHeight: 8,
                            }}
                          />
                        )}
                      </TooltipTrigger>
                      <TooltipContent side="top">
                        {`${formatDay(day)} ${formatHour(hour)} · ${metricLabel}: ${formatLongNumber(count)}`}
                      </TooltipContent>
                    </Tooltip>
                  ))
                : isPending && <div className="col-span-full h-1/3 animate-pulse bg-muted" />}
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
        <div className="grid" style={{ gridTemplateColumns: `repeat(${HOURS}, minmax(0, 1fr))` }}>
          {AXIS_HOURS.map(hour => (
            <Text
              key={hour}
              color="muted"
              size="xs"
              wrap="nowrap"
              style={{ gridColumn: `${hour + 1} / span 6` }}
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
