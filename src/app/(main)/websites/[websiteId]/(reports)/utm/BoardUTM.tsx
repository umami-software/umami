import { Column, DataColumn, DataTable, Heading, Row, Text } from '@umami/react-zen';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PieChart } from '@/components/charts/PieChart';
import { Empty } from '@/components/common/Empty';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { Panel } from '@/components/common/Panel';
import { PercentageProgress } from '@/components/common/PercentageBar';
import {
  useDateRange,
  useMessages,
  useMobile,
  useTimezone,
  useUTMMetricsQuery,
} from '@/components/hooks';
import tableStyles from '@/components/metrics/MetricsTable.module.css';
import { formatLongNumber } from '@/lib/format';
import { buildUtmChartData, getUtmDimension } from './UTM';

const STACKED_LAYOUT_WIDTH = 900;
const DEFAULT_LOADING_ROWS = 6;

interface BoardUTMRow {
  id: string;
  label: string;
  views: number;
  percent: number;
}

export function BoardUTM({
  websiteId,
  param = 'utm_source',
  limit = 10,
}: {
  websiteId: string;
  param?: string;
  limit?: number | string;
}) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [isStacked, setIsStacked] = useState(false);
  const { timezone } = useTimezone();
  const {
    dateRange: { startDate, endDate },
  } = useDateRange({ timezone });
  const { t, labels } = useMessages();
  const { isPhone } = useMobile();
  const { data, error, isLoading, isFetching } = useUTMMetricsQuery({
    type: param,
    websiteId,
    startDate,
    endDate,
  });

  const isPending = isLoading || isFetching;
  const itemLimit = Number(limit) || 10;
  const items = useMemo(() => (data ?? []).slice(0, itemLimit), [data, itemLimit]);

  const rows = useMemo<BoardUTMRow[]>(() => {
    const total = items.reduce((sum, { views }) => sum + (Number(views) || 0), 0);

    return items.map(({ utm, views }, index) => {
      const count = Number(views) || 0;

      return {
        id: `${utm}-${index}`,
        label: utm,
        views: count,
        percent: total > 0 ? (count / total) * 100 : 0,
      };
    });
  }, [items]);

  const chartData = useMemo(
    () => buildUtmChartData(items, t(labels.other)),
    [items, t, labels.other],
  );

  const dimension = getUtmDimension(param);
  const dimensionLabel = dimension ? t(labels[dimension.labelKey]) : param.replace(/^utm_/, '');

  useEffect(() => {
    const updateLayout = () => {
      const width = wrapperRef.current?.clientWidth ?? 0;

      setIsStacked(current => {
        const next = width > 0 && width < STACKED_LAYOUT_WIDTH;
        return current === next ? current : next;
      });
    };

    updateLayout();

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateLayout) : null;

    if (wrapperRef.current && resizeObserver) {
      resizeObserver.observe(wrapperRef.current);
    }

    window.addEventListener('resize', updateLayout);

    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener('resize', updateLayout);
    };
  }, []);

  if (error && !isPending) {
    return <ErrorMessage />;
  }

  return (
    <div ref={wrapperRef}>
      <Column gap="2">
        <Heading size="base">{dimensionLabel}</Heading>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: isStacked ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)',
            gap: 24,
            alignItems: 'start',
          }}
        >
          <Column minWidth="0">
            <DataTable
              data={rows}
              loading={isPending}
              loadingRows={DEFAULT_LOADING_ROWS}
              emptyState={<Empty />}
              aria-busy={isPending}
            >
              <DataColumn id="label" label={dimensionLabel} width="minmax(0, 1fr)">
                {(row: BoardUTMRow) => (
                  <Row overflow="hidden" minWidth="0">
                    <Text truncate title={row.label}>
                      {row.label}
                    </Text>
                  </Row>
                )}
              </DataColumn>
              <DataColumn id="percent" align="end" width={isPhone ? 'auto' : 'minmax(0, 136px)'}>
                {(row: BoardUTMRow) => (
                  <PercentageProgress value={row.percent} showBar={!isPhone} />
                )}
              </DataColumn>
              <DataColumn id="views" label={t(labels.views)} align="end" width="88px">
                {(row: BoardUTMRow) => (
                  <Row
                    alignItems="center"
                    justifyContent="flex-end"
                    border="left"
                    borderColor="input"
                    paddingLeft="3"
                    width="100%"
                  >
                    <Text weight="bold" className={tableStyles.number} title={String(row.views)}>
                      {formatLongNumber(row.views)}
                    </Text>
                  </Row>
                )}
              </DataColumn>
            </DataTable>
          </Column>
          <Panel minWidth="0" overflow="hidden" height="100%" justifyContent="center">
            {!isPending && items.length === 0 ? (
              <Empty height={isStacked ? '240px' : '300px'} />
            ) : (
              <PieChart
                type="doughnut"
                chartData={chartData}
                loading={isPending}
                height={isStacked ? '240px' : '300px'}
              />
            )}
          </Panel>
        </div>
      </Column>
    </div>
  );
}
