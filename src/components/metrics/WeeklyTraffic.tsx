import { Grid, Row, Text, Tooltip, TooltipContent, TooltipTrigger } from '@umami/react-zen';
import { addHours, format, startOfDay } from 'date-fns';
import { Fragment } from 'react';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { useLocale, useMessages, useWeeklyTrafficQuery } from '@/components/hooks';
import { TIME_FORMATS } from '@/lib/constants';
import { getDayOfWeekAsDate } from '@/lib/date';
import { formatLongNumber } from '@/lib/format';
import chartStyles from './WeeklyTrafficChart.module.css';

export interface WeeklyTrafficProps {
  websiteId: string;
  type?: 'visitors' | 'views';
}

export function WeeklyTraffic({ websiteId, type = 'visitors' }: WeeklyTrafficProps) {
  const { data, isLoading, isFetching, error } = useWeeklyTrafficQuery(websiteId, { type });
  const { dateLocale, timeFormat } = useLocale();
  const { labels, t } = useMessages();
  const { weekStartsOn } = dateLocale.options;
  const daysOfWeek = Array(7)
    .fill(weekStartsOn)
    .map((d, i) => (d + i) % 7);

  const [, max = 1] = data
    ? data.reduce((arr: number[], hours: number[], index: number) => {
        const min = Math.min(...hours);
        const max = Math.max(...hours);

        if (index === 0) {
          return [min, max];
        }

        if (min < arr[0]) {
          arr[0] = min;
        }

        if (max > arr[1]) {
          arr[1] = max;
        }

        return arr;
      }, [])
    : [];

  const isPending = isLoading || isFetching;

  if (error && !isPending) {
    return <ErrorMessage />;
  }

  // The grid does not depend on the data, so it stays in place while loading, with empty dots.
  const emptyDay = Array(24).fill(0);

  return (
    <Grid columns="auto repeat(7, 1fr)" gap aria-busy={isPending}>
      <Row>&nbsp;</Row>
      {daysOfWeek.map((index: number) => (
        <Row key={index} alignItems="center" justifyContent="center">
          <Text weight="bold" align="center" wrap="nowrap">
            {format(getDayOfWeekAsDate(index), 'EEE', { locale: dateLocale })}
          </Text>
        </Row>
      ))}
      <Grid rows="repeat(24, 16px)" gap="1">
        {Array(24)
          .fill(null)
          .map((_, i) => {
            const label = format(
              addHours(startOfDay(new Date()), i),
              timeFormat === TIME_FORMATS.h24 ? 'H' : 'haaa',
              { locale: dateLocale },
            );
            return (
              <Row key={i} justifyContent="flex-end">
                <Text color="muted" size="sm" wrap="nowrap">
                  {label}
                </Text>
              </Row>
            );
          })}
      </Grid>
      {daysOfWeek.map((index: number) => {
        const day = isPending || !data ? emptyDay : data[index];
        return (
          <Grid
            rows="repeat(24, 16px)"
            justifyContent="center"
            alignItems="center"
            key={index}
            gap="1"
          >
            {day?.map((count: number, j) => {
              const pct = max ? count / max : 0;
              const cell = (
                <Row
                  tabIndex={0}
                  alignItems="center"
                  justifyContent="center"
                  backgroundColor="secondary"
                  width="16px"
                  height="16px"
                  borderRadius="full"
                  style={{ margin: '0 auto' }}
                  className={isPending ? chartStyles.pending : undefined}
                  role="button"
                >
                  <Row
                    backgroundColor="accent"
                    width="16px"
                    height="16px"
                    borderRadius="full"
                    style={{ opacity: pct, transform: `scale(${pct})` }}
                  />
                </Row>
              );

              if (count <= 0) {
                return <Fragment key={j}>{cell}</Fragment>;
              }

              return (
                <Tooltip key={j}>
                  <TooltipTrigger render={cell} />
                  <TooltipContent side="right">
                    {`${t(type === 'views' ? labels.views : labels.visitors)}: ${formatLongNumber(count)}`}
                  </TooltipContent>
                </Tooltip>
              );
            })}
          </Grid>
        );
      })}
    </Grid>
  );
}
