import { Row, Text, Tooltip, TooltipContent, TooltipTrigger } from '@umami/react-zen';
import { addHours, format, startOfDay } from 'date-fns';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { useLocale, useMessages, useWeeklyTrafficQuery } from '@/components/hooks';
import { TIME_FORMATS } from '@/lib/constants';
import { getDayOfWeekAsDate } from '@/lib/date';
import { formatLongNumber } from '@/lib/format';

const HOURS = 24;
const ROW_HEIGHT = 32;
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
    <div
      className="grid items-end gap-x-3 gap-y-2"
      style={{ gridTemplateColumns: GRID_COLUMNS }}
      aria-busy={isPending}
    >
      {daysOfWeek.map(day => {
        const hours = days[day];
        const total = hours?.reduce((sum, n) => sum + n, 0) ?? 0;

        return [
          <Row key={`${day}-label`} alignItems="center" style={{ height: ROW_HEIGHT }}>
            <Text color="muted" size="sm">
              {formatDay(day)}
            </Text>
          </Row>,
          <div
            key={`${day}-bars`}
            className="grid items-end gap-[2px] border-b border-border"
            style={{ gridTemplateColumns: `repeat(${HOURS}, minmax(0, 1fr))`, height: ROW_HEIGHT }}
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
                          className="w-full max-w-6 mx-auto rounded-t-[4px] bg-primary transition-opacity group-hover:opacity-70 group-focus-visible:opacity-70"
                          style={{ height: `${Math.max((count / max) * 100, 4)}%` }}
                        />
                      )}
                    </TooltipTrigger>
                    <TooltipContent side="top">
                      {`${formatDay(day)} ${formatHour(hour)} · ${metricLabel}: ${formatLongNumber(count)}`}
                    </TooltipContent>
                  </Tooltip>
                ))
              : isPending && (
                  <div className="col-span-full h-1/3 animate-pulse rounded-t bg-muted" />
                )}
          </div>,
          <Row
            key={`${day}-total`}
            alignItems="center"
            justifyContent="flex-end"
            style={{ height: ROW_HEIGHT }}
          >
            {hours && (
              <Text weight="bold" size="sm" className="tabular-nums" title={String(total)}>
                {formatLongNumber(total)}
              </Text>
            )}
          </Row>,
        ];
      })}
      <div />
      <div
        className="grid"
        style={{ gridTemplateColumns: `repeat(${HOURS}, minmax(0, 1fr))` }}
        aria-hidden="true"
      >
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
  );
}
