import { Column, DataColumn, DataTable, Row, Text } from '@umami/react-zen';
import { useMemo } from 'react';
import { Empty } from '@/components/common/Empty';
import { PercentageProgress } from '@/components/common/PercentageBar';
import { TypeIcon } from '@/components/common/TypeIcon';
import { useCountryNames, useLocale, useMessages, useMobile } from '@/components/hooks';
import { formatLongNumber } from '@/lib/format';

const DEFAULT_LOADING_ROWS = 6;

interface RealtimeCountryRow {
  id: string;
  label: string;
  count: number;
  percent: number;
}

export function RealtimeCountries({
  data,
  loading = false,
}: {
  data?: { x: string; y: number; z: number }[];
  loading?: boolean;
}) {
  const { t, labels } = useMessages();
  const { isPhone } = useMobile();
  const { locale } = useLocale();
  const { countryNames } = useCountryNames(locale);

  const rows = useMemo<RealtimeCountryRow[]>(
    () =>
      (data ?? []).map(({ x, y, z }, index) => ({
        id: `${x}-${index}`,
        label: x,
        count: y,
        percent: z,
      })),
    [data],
  );

  return (
    <Column
      flexGrow="1"
      className="[&>[data-slot=table-container]]:flex [&>[data-slot=table-container]]:flex-1 [&>[data-slot=table-container]]:flex-col"
    >
      <DataTable
        data={rows}
        loading={loading}
        loadingRows={DEFAULT_LOADING_ROWS}
        emptyState={<Empty />}
        aria-busy={loading}
        className="flex-1 content-start"
      >
        <DataColumn id="label" label={t(labels.country)} width="minmax(0, 1fr)">
          {(row: RealtimeCountryRow) => {
            const name = countryNames[row.label] || t(labels.unknown);

            return (
              <TypeIcon type="country" value={row.label || 'unknown'}>
                <Text truncate title={name}>
                  {name}
                </Text>
              </TypeIcon>
            );
          }}
        </DataColumn>
        <DataColumn id="percent" align="end" width={isPhone ? 'auto' : 'minmax(0, 136px)'}>
          {(row: RealtimeCountryRow) => (
            <PercentageProgress value={row.percent} showBar={!isPhone} />
          )}
        </DataColumn>
        <DataColumn id="count" label={t(labels.visitors)} align="end" width="88px">
          {(row: RealtimeCountryRow) => (
            <Row
              alignItems="center"
              justifyContent="flex-end"
              border="left"
              borderColor="input"
              paddingLeft="3"
              width="100%"
            >
              <Text weight="bold" className="tabular-nums" title={String(row.count)}>
                {formatLongNumber(row.count)}
              </Text>
            </Row>
          )}
        </DataColumn>
      </DataTable>
    </Column>
  );
}
