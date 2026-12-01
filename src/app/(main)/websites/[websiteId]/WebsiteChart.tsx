import { isSameDay } from 'date-fns';
import { type ReactNode, useCallback, useMemo } from 'react';
import type { ChartAnnotation } from '@/components/charts/ChartAnnotationMarkers';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import {
  useBarDrillDown,
  useDateParameters,
  useDateRange,
  useNavigation,
  useTimezone,
  useWebsiteAnnotationsQuery,
} from '@/components/hooks';
import { useWebsitePageviewsQuery } from '@/components/hooks/queries/useWebsitePageviewsQuery';
import { type ChartType, PageviewsChart } from '@/components/metrics/PageviewsChart';
import { type AnnotationRange, getAnnotationDateRangeValue } from '@/lib/annotations';
import { alignCompareSeries, DATE_FUNCTIONS, minDate } from '@/lib/date';

export function WebsiteChart({
  websiteId,
  compareMode,
  showAnnotations,
  allowBarDrill,
  chartType,
  onAnnotationMoreClick,
  legendActions,
}: {
  websiteId: string;
  compareMode?: boolean;
  showAnnotations?: boolean;
  allowBarDrill?: boolean;
  chartType?: ChartType;
  onAnnotationMoreClick?: (range: AnnotationRange) => void;
  legendActions?: ReactNode;
}) {
  const { timezone, fromUtc, toUtc } = useTimezone();
  const { dateRange, dateCompare } = useDateRange({ timezone: timezone });
  const { startDate, endDate, unit, value } = dateRange;
  const { startAt, endAt } = useDateParameters();
  const { router, updateParams } = useNavigation();
  const { data: annotationData } = useWebsiteAnnotationsQuery(
    websiteId,
    { startAt, endAt, pageSize: 1000 },
    { enabled: !!showAnnotations && !!websiteId },
  );
  const { data, isLoading, isFetching, error } = useWebsitePageviewsQuery({
    websiteId,
    compare: compareMode ? dateCompare?.compare : undefined,
  });
  const { pageviews, sessions, compare } = (data || {}) as any;
  const canDrillIntoAnnotation =
    unit !== 'hour' && unit !== 'minute' && !isSameDay(startDate, endDate);

  const chartData = useMemo(() => {
    if (!data) {
      return { pageviews: [], sessions: [] };
    }

    // The comparison stops at the current bucket; later buckets have nothing to compare against.
    const compareEndDate = minDate(fromUtc(new Date()), endDate);

    return {
      pageviews,
      sessions,
      ...(compare && {
        compare: {
          pageviews: alignCompareSeries(
            compare.pageviews,
            fromUtc(compare.startDate),
            startDate,
            compareEndDate,
            unit,
          ),
          sessions: alignCompareSeries(
            compare.sessions,
            fromUtc(compare.startDate),
            startDate,
            compareEndDate,
            unit,
          ),
        },
      }),
    };
  }, [data, startDate, endDate, unit, timezone]);

  const annotations = useMemo<ChartAnnotation[]>(() => {
    const isSubDayUnit = unit === 'hour' || unit === 'minute';

    return (annotationData?.data || [])
      .filter(({ allDay }) => !isSubDayUnit || allDay === false)
      .map(({ id, date, note, allDay }) => {
        const annotationDate = fromUtc(new Date(date));

        return {
          id,
          date: annotationDate,
          markerDate: DATE_FUNCTIONS[unit].start(annotationDate),
          label: note,
          allDay,
          isClickable: canDrillIntoAnnotation,
          isGroupClickable: unit === 'month',
        };
      });
  }, [annotationData, timezone, unit, canDrillIntoAnnotation]);

  const handleAnnotationClick = useCallback(
    (annotations: ChartAnnotation[]) => {
      const [annotation] = annotations;
      const hasOneDate = annotations.every(item => isSameDay(item.date, annotation.date));

      if (hasOneDate) {
        router.push(
          updateParams({
            date: getAnnotationDateRangeValue(annotation.date, annotation.allDay !== false),
            offset: undefined,
          }),
        );
        return;
      }

      const markerDate = annotation.markerDate || annotation.date;
      const startDate = DATE_FUNCTIONS.month.start(markerDate);
      const endDate = DATE_FUNCTIONS.month.end(markerDate);

      router.push(
        updateParams({
          date: `range:${startDate.getTime()}:${endDate.getTime()}`,
          offset: undefined,
        }),
      );
    },
    [router, updateParams],
  );

  const handleBarClick = useBarDrillDown(unit, allowBarDrill);

  const handleAnnotationMoreClick = useCallback(
    (annotations: ChartAnnotation[]) => {
      const markerDate = annotations[0].markerDate || annotations[0].date;
      const { start, end } = DATE_FUNCTIONS[unit];

      onAnnotationMoreClick?.({
        startAt: +toUtc(start(markerDate)),
        endAt: +toUtc(end(markerDate)),
      });
    },
    [toUtc, onAnnotationMoreClick, unit],
  );

  const isPending = isLoading || isFetching;

  if (error && !isPending) {
    return <ErrorMessage />;
  }

  return (
    <PageviewsChart
      key={value}
      data={chartData}
      chartType={chartType}
      legendActions={legendActions}
      minDate={startDate}
      maxDate={endDate}
      unit={unit}
      annotations={annotations}
      onAnnotationClick={handleAnnotationClick}
      onAnnotationMoreClick={onAnnotationMoreClick ? handleAnnotationMoreClick : undefined}
      onBarClick={handleBarClick}
      loading={isPending}
    />
  );
}
