import { Column, DataColumn, DataTable, Progress, Row, Text } from '@umami/react-zen';
import { useState } from 'react';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { TableSkeleton } from '@/components/common/LoadingSkeletons';
import { useFunnelBreakdownQuery, useMessages, useMobile } from '@/components/hooks';
import type { BreakdownField } from '@/lib/constants';
import { formatLongNumber } from '@/lib/format';
import type { FunnelResult } from '@/queries/sql/funnels/getFunnel';
import { BreakdownNav, BreakdownValue, useBreakdownFieldLabels } from '../BreakdownNav';
import { FunnelStepLabel } from './FunnelStepLabel';
import { formatPercent } from './format';

// Visitors at each step split by a session attribute or traffic source, as a share of step 1.
export function FunnelBreakdown({
  websiteId,
  id,
  steps,
}: {
  websiteId: string;
  id: string;
  steps: FunnelResult[];
}) {
  const { t, labels } = useMessages();
  // Phones show a card per row, since the columns need more width than a phone has.
  const { isMobile } = useMobile();
  const [field, setField] = useState<BreakdownField>('device');
  const { data, isLoading, error } = useFunnelBreakdownQuery({ websiteId, id, field });
  const fieldLabels = useBreakdownFieldLabels();

  return (
    <BreakdownNav field={field} onChange={setField}>
      <LoadingPanel
        data={data}
        isLoading={isLoading}
        error={error}
        minHeight="300px"
        renderLoading={() => <TableSkeleton columns={4} />}
      >
        {data && (
          <DataTable data={data} displayMode={isMobile ? 'cards' : undefined}>
            <DataColumn id="name" label={fieldLabels[field]} width="minmax(160px, 1fr)">
              {(row: any) => <BreakdownValue field={field} value={row.name} />}
            </DataColumn>
            {steps.map((step, index) => (
              <DataColumn
                key={index}
                id={`step-${index}`}
                label={<FunnelStepLabel index={index} type={step.type} value={step.value} />}
              >
                {(row: any) => {
                  const visitors = row.visitors[index];
                  // Step 1 is the 100% baseline, faded so the eye goes to the steps that differ.
                  const isBaseline = index === 0;
                  // A share of the first step. 0 / 0 for a value with no visitors is NaN, shown as 0%.
                  const ratio = isBaseline ? 1 : visitors / row.visitors[0] || 0;

                  return (
                    <Column gap="1" width="100%" paddingRight="6">
                      <Row alignItems="baseline" justifyContent="space-between" gap="2">
                        <Text weight="bold">{formatPercent(ratio)}</Text>
                        <Text color="muted" title={String(visitors)}>
                          {formatLongNumber(visitors)}
                        </Text>
                      </Row>
                      {/* The baseline bar is always full, so fading the whole bar fades just its fill. */}
                      <Progress
                        aria-hidden="true"
                        value={ratio * 100}
                        min={0}
                        max={100}
                        style={isBaseline ? { opacity: 0.35 } : undefined}
                      />
                    </Column>
                  );
                }}
              </DataColumn>
            ))}
            <DataColumn id="conversion" label={t(labels.conversionRate)} width="140px">
              {(row: any) => (
                <Text weight="bold">
                  {formatPercent(row.visitors[row.visitors.length - 1] / row.visitors[0])}
                </Text>
              )}
            </DataColumn>
          </DataTable>
        )}
      </LoadingPanel>
    </BreakdownNav>
  );
}
