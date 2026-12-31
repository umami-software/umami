import { Column, DataColumn, DataTable, Progress, Row, Text } from '@umami/react-zen';
import { useState } from 'react';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { TableSkeleton } from '@/components/common/LoadingSkeletons';
import { useGoalBreakdownQuery, useMessages, useMobile } from '@/components/hooks';
import type { BreakdownField } from '@/lib/constants';
import { formatLongNumber } from '@/lib/format';
import { BreakdownNav, BreakdownValue, useBreakdownFieldLabels } from '../BreakdownNav';
import { formatPercent } from '../funnels/format';

// Visitors and goal conversion split by a session attribute or traffic source.
export function GoalBreakdown({ websiteId, id }: { websiteId: string; id: string }) {
  const { t, labels } = useMessages();
  // Phones show a card per row, since the columns need more width than a phone has.
  const { isMobile } = useMobile();
  const [field, setField] = useState<BreakdownField>('device');
  const { data, isLoading, error } = useGoalBreakdownQuery({ websiteId, id, field });
  const fieldLabels = useBreakdownFieldLabels();

  return (
    <BreakdownNav field={field} onChange={setField}>
      <LoadingPanel
        data={data}
        isLoading={isLoading}
        error={error}
        minHeight="300px"
        renderLoading={() => <TableSkeleton columns={3} />}
      >
        {data && (
          <DataTable data={data} displayMode={isMobile ? 'cards' : undefined}>
            <DataColumn id="name" label={fieldLabels[field]} width="minmax(160px, 1fr)">
              {(row: any) => <BreakdownValue field={field} value={row.name} />}
            </DataColumn>
            <DataColumn id="visitors" label={t(labels.visitors)} width="120px">
              {(row: any) => (
                <Text title={String(row.visitors)}>{formatLongNumber(row.visitors)}</Text>
              )}
            </DataColumn>
            <DataColumn id="conversion" label={t(labels.conversionRate)} width="minmax(200px, 2fr)">
              {(row: any) => {
                const ratio = row.visitors ? row.converted / row.visitors : 0;

                return (
                  <Column gap="1" width="100%" paddingRight="6">
                    <Row alignItems="baseline" justifyContent="space-between" gap="2">
                      <Text weight="bold">{formatPercent(ratio)}</Text>
                      <Text color="muted" title={String(row.converted)}>
                        {formatLongNumber(row.converted)}
                      </Text>
                    </Row>
                    <Progress aria-hidden="true" value={ratio * 100} min={0} max={100} />
                  </Column>
                );
              }}
            </DataColumn>
          </DataTable>
        )}
      </LoadingPanel>
    </BreakdownNav>
  );
}
