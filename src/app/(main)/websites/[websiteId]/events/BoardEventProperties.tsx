import { Column, DataColumn, DataTable, Row, Text } from '@umami/react-zen';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PieChart } from '@/components/charts/PieChart';
import { Empty } from '@/components/common/Empty';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { Panel } from '@/components/common/Panel';
import { PercentageProgress } from '@/components/common/PercentageBar';
import { useMessages, useMobile, usePropertyValuesQuery } from '@/components/hooks';
import tableStyles from '@/components/metrics/MetricsTable.module.css';
import {
  getOtherTotal,
  getPropertyTableData,
} from '@/components/property-data/getPropertyTableData';
import { CHART_COLORS, DATA_TYPE } from '@/lib/constants';
import { formatLongNumber } from '@/lib/format';

const STACKED_LAYOUT_WIDTH = 900;
const DEFAULT_LOADING_ROWS = 6;
const OTHER_COLOR = '#a0a0a0';

interface BoardEventPropertyRow {
  id: string;
  label: string;
  count: number;
  percent: number;
}

export function BoardEventProperties({
  websiteId,
  eventName,
  pageViews = false,
  propertyName,
  limit = 10,
  dataType,
}: {
  websiteId: string;
  eventName?: string;
  pageViews?: boolean;
  propertyName?: string;
  limit?: number | string;
  dataType?: number | string;
}) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [isStacked, setIsStacked] = useState(false);
  const { t, labels } = useMessages();
  const { isPhone } = useMobile();
  const hasSelection = Boolean((pageViews || eventName) && propertyName);
  const { data, error, isLoading, isFetching } = usePropertyValuesQuery(
    pageViews ? 'pageview' : 'event',
    websiteId,
    propertyName,
    Number(dataType) === DATA_TYPE.array ? DATA_TYPE.array : undefined,
    [],
    eventName,
    { enabled: Boolean(websiteId) && hasSelection },
  );

  const isPending = isLoading || isFetching;
  const itemLimit = Number(limit) || 10;

  // The values endpoint covers every data type; the series endpoint only returns strings and booleans.
  const { rows, chartData } = useMemo(() => {
    const rawRows = (data ?? []) as { value: string; total: number; grandTotal?: number }[];
    const totals = rawRows
      .map(({ value, total }) => ({ value: String(value), total: Number(total) }))
      .sort((a, b) => b.total - a.total);
    // The server returns its top 100 values; grandTotal also counts the ones past that limit.
    const grandTotal = rawRows.length ? Number(rawRows[0].grandTotal) || undefined : undefined;
    const items = getPropertyTableData(totals, itemLimit, grandTotal);
    const otherTotal = getOtherTotal(totals, itemLimit, grandTotal);

    return {
      rows: items.map<BoardEventPropertyRow>((item, index) => ({
        id: `${item.label}-${index}`,
        ...item,
      })),
      // The pie gets an "Other" slice for everything not shown, so its shares match the table's.
      chartData: {
        labels: [...items.map(({ label }) => label), ...(otherTotal ? [t(labels.other)] : [])],
        datasets: [
          {
            data: [...items.map(({ count }) => count), ...(otherTotal ? [otherTotal] : [])],
            backgroundColor: [
              ...items.map((_, index) => CHART_COLORS[index % CHART_COLORS.length]),
              ...(otherTotal ? [OTHER_COLOR] : []),
            ],
            borderWidth: 0,
          },
        ],
      },
    };
  }, [data, itemLimit, t, labels.other]);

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

  // The wrapper always renders, so the observer attaches on mount even before an event and property
  // are picked (the editor preview mounts this component first and fills the config in afterwards).
  return (
    <div
      ref={wrapperRef}
      style={{ display: 'flex', flexDirection: 'column', flexGrow: 1, height: '100%' }}
    >
      {!hasSelection ? (
        <Panel width="100%" flexGrow={1} justifyContent="center">
          <Empty message={t(labels.selectEvent)} />
        </Panel>
      ) : error && !isPending ? (
        <ErrorMessage />
      ) : (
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
              <DataColumn id="label" label={propertyName} width="minmax(0, 1fr)">
                {(row: BoardEventPropertyRow) => (
                  <Row overflow="hidden" minWidth="0">
                    <Text truncate title={row.label}>
                      {row.label}
                    </Text>
                  </Row>
                )}
              </DataColumn>
              <DataColumn id="percent" align="end" width={isPhone ? 'auto' : 'minmax(0, 136px)'}>
                {(row: BoardEventPropertyRow) => (
                  <PercentageProgress value={row.percent} showBar={!isPhone} />
                )}
              </DataColumn>
              <DataColumn id="count" label={t(labels.count)} align="end" width="88px">
                {(row: BoardEventPropertyRow) => (
                  <Row
                    alignItems="center"
                    justifyContent="flex-end"
                    border="left"
                    borderColor="input"
                    paddingLeft="3"
                    width="100%"
                  >
                    <Text weight="bold" className={tableStyles.number} title={String(row.count)}>
                      {formatLongNumber(row.count)}
                    </Text>
                  </Row>
                )}
              </DataColumn>
            </DataTable>
          </Column>
          <Panel minWidth="0" overflow="hidden" height="100%" justifyContent="center">
            {!isPending && rows.length === 0 ? (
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
      )}
    </div>
  );
}
