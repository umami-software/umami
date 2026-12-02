import {
  Box,
  Column,
  Grid,
  Heading,
  Icon,
  Row,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Text,
} from '@umami/react-zen';
import { useState } from 'react';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import {
  FunnelStepsSkeleton,
  MetricsBarSkeleton,
  TextSkeleton,
} from '@/components/common/LoadingSkeletons';
import {
  useFunnelDefinitionQuery,
  useFunnelQuery,
  useFunnelTimesQuery,
  useMessages,
  useMobile,
  useNavigation,
} from '@/components/hooks';
import { Clock, File } from '@/components/icons';
import { FilterButtons } from '@/components/input/FilterButtons';
import { ChangeLabel } from '@/components/metrics/ChangeLabel';
import { MetricCard } from '@/components/metrics/MetricCard';
import { MetricsBar } from '@/components/metrics/MetricsBar';
import { Lightning } from '@/components/svg';
import { formatLongNumber } from '@/lib/format';
import type { FunnelResult } from '@/queries/sql/funnels/getFunnel';
import {
  ReportModal,
  ReportModalCloseButton,
  ReportUnavailable,
  useReportModal,
} from '../ReportModal';
import { FunnelBreakdown } from './FunnelBreakdown';
import { FunnelChart, useChartDateRange } from './FunnelChart';
import { FunnelEditButton } from './FunnelEditButton';
import { FunnelStepLabel } from './FunnelStepLabel';
import { formatDuration, formatPercent } from './format';

type PercentMode = 'first' | 'previous';

interface FunnelDefinition {
  id: string;
  name: string;
  type: string;
  websiteId: string;
  parameters: { steps?: unknown[] };
}

// The bottleneck is the largest drop-off as a share of the previous step, not in visitors.
export function getBottleneckIndex(data: FunnelResult[]) {
  return data.reduce(
    (worst, step, index) =>
      index > 0 &&
      step.previous > 0 &&
      step.dropped > 0 &&
      (worst < 0 || step.dropoff > data[worst].dropoff)
        ? index
        : worst,
    -1,
  );
}

/** A saved funnel's steps for the page's date range. The list and the detail share its cache. */
export function useFunnelStats(websiteId: string, id: string) {
  return useFunnelQuery({ websiteId, id });
}

/** The funnel named by the `funnel` URL parameter, opened over the funnels list. */
export function FunnelModal({ websiteId }: { websiteId: string }) {
  const { id, close } = useReportModal('funnel');
  const { data, isLoading } = useFunnelDefinitionQuery(websiteId, id || '');
  // A link to a deleted funnel, or to another website's, shows as unavailable.
  const definition =
    data?.type === 'funnel' && data.websiteId === websiteId
      ? (data as FunnelDefinition)
      : undefined;

  const renderContent = () => {
    if (isLoading) {
      return <FunnelViewSkeleton />;
    }

    if (!definition) {
      return (
        <ReportUnavailable
          title="Funnel unavailable"
          description="This saved funnel is no longer available for this website."
          onClose={close}
        />
      );
    }

    return <FunnelView websiteId={websiteId} definition={definition} onClose={close} />;
  };

  return (
    <ReportModal open={!!id} label={definition?.name} onClose={close}>
      {id && renderContent()}
    </ReportModal>
  );
}

function FunnelViewSkeleton({ header = true, steps }: { header?: boolean; steps?: number }) {
  return (
    <Column gap="6">
      {header && <TextSkeleton title lines={0} />}
      <MetricsBarSkeleton count={4} />
      <FunnelStepsSkeleton steps={steps} />
    </Column>
  );
}

function FunnelView({
  websiteId,
  definition,
  onClose,
}: {
  websiteId: string;
  definition: FunnelDefinition;
  onClose: () => void;
}) {
  const { pathname } = useNavigation();
  const isSharePage = pathname.includes('/share/');
  const { id, name } = definition;
  const { data, isLoading, error } = useFunnelStats(websiteId, id);

  return (
    <Column gap="6">
      <Row justifyContent="space-between" alignItems="flex-start" gap>
        <Heading size="2xl">{name}</Heading>
        <Row alignItems="center" gap="1">
          {!isSharePage && (
            <FunnelEditButton websiteId={websiteId} id={id} name={name} onDelete={onClose} />
          )}
          <ReportModalCloseButton onClose={onClose} />
        </Row>
      </Row>
      <LoadingPanel
        data={data}
        isLoading={isLoading}
        error={error}
        renderLoading={() => (
          <FunnelViewSkeleton header={false} steps={definition.parameters?.steps?.length} />
        )}
      >
        {data && <FunnelStats websiteId={websiteId} id={id} data={data} />}
      </LoadingPanel>
    </Column>
  );
}

function FunnelStats({
  websiteId,
  id,
  data,
}: {
  websiteId: string;
  id: string;
  data: FunnelResult[];
}) {
  const { t, labels } = useMessages();
  const { isMobile } = useMobile();
  const [mode, setMode] = useState<PercentMode>('first');
  // Held here rather than in its tab, so switching tabs keeps the chosen range.
  const chartRange = useChartDateRange();
  const { data: times } = useFunnelTimesQuery({ websiteId, id });
  const first = data[0]?.visitors || 0;
  const last = data[data.length - 1]?.visitors || 0;
  // Two steps make both percent modes equal and the bottleneck trivial, so both are hidden.
  const hasMiddleSteps = data.length > 2;
  const bottleneck = hasMiddleSteps ? getBottleneckIndex(data) : -1;
  const cardCount = 2 + Number(bottleneck > 0) + Number(times?.total != null);

  return (
    <Column gap="6">
      {/* Two per row until there is room for every card's large value on one row. */}
      <MetricsBar columns={{ base: 'repeat(2, 1fr)', xl: `repeat(${cardCount}, 1fr)` }}>
        <MetricCard
          label={t(labels.conversionRate)}
          value={first ? last / first : 0}
          formatValue={formatPercent}
        />
        <MetricCard
          label={t(labels.visitors)}
          value={last}
          formatValue={n => `${formatLongNumber(first)} → ${formatLongNumber(n)}`}
        />
        {bottleneck > 0 && (
          // Not a MetricCard, so the step fits on the value line and the card keeps its height.
          <Column justifyContent="center" paddingX="6" paddingY="4" gap="2" minWidth="0">
            <Text weight="bold" wrap="nowrap">
              {t(labels.biggestDropoff)}
            </Text>
            <Row alignItems="baseline" gap="3" minWidth="0">
              <Text size="4xl" weight="bold" wrap="nowrap">
                {`-${formatPercent(data[bottleneck].dropoff)}`}
              </Text>
              <Row alignItems="center" gap="2" minWidth="0">
                <Icon size="sm" color="muted">
                  {data[bottleneck].type === 'path' ? <File /> : <Lightning />}
                </Icon>
                <Text color="muted" truncate title={data[bottleneck].value}>
                  {data[bottleneck].value}
                </Text>
              </Row>
            </Row>
          </Column>
        )}
        {times?.total != null && (
          <MetricCard
            label={t(labels.medianTimeToConvert)}
            value={times.total}
            formatValue={formatDuration}
          />
        )}
      </MetricsBar>
      <Column gap="4">
        {hasMiddleSteps && (
          <Row>
            <FilterButtons
              items={[
                { id: 'first', label: t(labels.fromFirstStep) },
                { id: 'previous', label: t(labels.fromPreviousStep) },
              ]}
              value={mode}
              onChange={value => setMode(value as PercentMode)}
            />
          </Row>
        )}
        <Column gap={isMobile ? '4' : '2'}>
          {data.map((step, index) => {
            const { type, value, visitors, previous, dropped, dropoff, remaining } = step;
            const percent = mode === 'first' || index === 0 ? remaining : 1 - dropoff;
            const showDrop = index > 0 && previous > 0;

            const drop = (
              <Row justifyContent="center" alignItems="center" gap>
                <ChangeLabel value={-dropped}>
                  {`${formatLongNumber(dropped)} (${formatPercent(dropoff)})`}
                </ChangeLabel>
                {times?.steps[index] != null && (
                  <Row alignItems="center" gap="1" title={t(labels.medianTimeToConvert)}>
                    <Icon size="sm" color="muted">
                      <Clock />
                    </Icon>
                    <Text color="muted">{formatDuration(times.steps[index])}</Text>
                  </Row>
                )}
              </Row>
            );

            const bar = (
              <Row justifyContent="center">
                <Box
                  height={isMobile ? '32px' : '48px'}
                  borderRadius
                  style={{
                    width: `${(remaining || 0) * 100}%`,
                    minWidth: visitors > 0 ? '2px' : 0,
                    background: 'var(--primary)',
                  }}
                />
              </Row>
            );

            const result = (
              <Column alignItems="end">
                <Text weight="bold" size={isMobile ? 'xl' : '3xl'}>
                  {formatPercent(percent || 0)}
                </Text>
                <Text color="muted" title={visitors.toString()} transform="lowercase">
                  {`${formatLongNumber(visitors)} ${t(labels.visitors)}`}
                </Text>
              </Column>
            );

            // Phones stack each step: the label and its result, then its bar.
            if (isMobile) {
              return (
                <Column key={index} gap="2">
                  {showDrop && drop}
                  <Row justifyContent="space-between" alignItems="center" gap>
                    <FunnelStepLabel index={index} type={type} value={value} />
                    {result}
                  </Row>
                  {bar}
                </Column>
              );
            }

            return (
              // The drop label shares the step's columns so it centers on the funnel bars.
              <Grid
                key={index}
                columns="minmax(180px, 1fr) minmax(0, 3fr) minmax(120px, auto)"
                alignItems="center"
                gapX="6"
                gapY="2"
              >
                {showDrop && <Box />}
                {showDrop && drop}
                {showDrop && <Box />}
                <FunnelStepLabel index={index} type={type} value={value} />
                {bar}
                {result}
              </Grid>
            );
          })}
        </Column>
      </Column>
      {/* The trend comes first: it answers whether conversion is getting better or worse. */}
      <Tabs defaultValue="chart">
        <TabsList>
          <TabsTrigger value="chart">{t(labels.conversionOverTime)}</TabsTrigger>
          <TabsTrigger value="breakdown">{t(labels.breakdown)}</TabsTrigger>
        </TabsList>
        <TabsContent value="chart">
          <FunnelChart websiteId={websiteId} id={id} range={chartRange} />
        </TabsContent>
        <TabsContent value="breakdown">
          <FunnelBreakdown websiteId={websiteId} id={id} steps={data} mode={mode} />
        </TabsContent>
      </Tabs>
    </Column>
  );
}
