import { Badge, Column, Row, Tabs, TabsContent, TabsList, TabsTrigger } from '@umami/react-zen';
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
  useNavigation,
} from '@/components/hooks';
import { ChartLine, ListOrdered, Sheet } from '@/components/icons';
import { MetricCard } from '@/components/metrics/MetricCard';
import { MetricsBar } from '@/components/metrics/MetricsBar';
import { Funnel } from '@/components/svg';
import { formatLongNumber } from '@/lib/format';
import type { FunnelResult } from '@/queries/sql/funnels/getFunnel';
import { ReportModal, ReportUnavailable, useReportModal } from '../ReportModal';
import { FunnelBreakdown } from './FunnelBreakdown';
import { FunnelChart, useChartDateRange } from './FunnelChart';
import { FunnelEditButton } from './FunnelEditButton';
import { FunnelSteps } from './FunnelSteps';
import { formatDuration, formatPercent } from './format';

interface FunnelDefinition {
  id: string;
  name: string;
  type: string;
  websiteId: string;
  parameters: { steps?: unknown[]; strict?: boolean };
}

/** A saved funnel's steps for the page's date range. The list and the detail share its cache. */
export function useFunnelStats(websiteId: string, id: string) {
  return useFunnelQuery({ websiteId, id });
}

/** The funnel named by the `funnel` URL parameter, opened over the funnels list. */
export function FunnelModal({ websiteId }: { websiteId: string }) {
  const { t, labels } = useMessages();
  const { id, close } = useReportModal('funnel');
  const { pathname } = useNavigation();
  const isSharePage = pathname.includes('/share/');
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
        />
      );
    }

    return (
      <FunnelView
        websiteId={websiteId}
        id={definition.id}
        stepCount={definition.parameters?.steps?.length}
      />
    );
  };

  return (
    <ReportModal
      open={!!id}
      label={definition?.name}
      icon={<Funnel />}
      title={isLoading ? <TextSkeleton title lines={0} /> : definition?.name}
      subtitle={
        definition?.parameters?.strict && (
          <Row>
            <Badge variant="outline">{t(labels.strictOrder)}</Badge>
          </Row>
        )
      }
      actions={
        definition &&
        !isSharePage && (
          <FunnelEditButton
            websiteId={websiteId}
            id={definition.id}
            name={definition.name}
            onDelete={close}
          />
        )
      }
      onClose={close}
    >
      {id && renderContent()}
    </ReportModal>
  );
}

function FunnelViewSkeleton({ steps }: { steps?: number }) {
  return (
    <Column gap="6">
      <MetricsBarSkeleton count={3} />
      <FunnelStepsSkeleton steps={steps} />
    </Column>
  );
}

function FunnelView({
  websiteId,
  id,
  stepCount,
}: {
  websiteId: string;
  id: string;
  stepCount?: number;
}) {
  const { data, isLoading, error } = useFunnelStats(websiteId, id);

  return (
    <LoadingPanel
      data={data}
      isLoading={isLoading}
      error={error}
      renderLoading={() => <FunnelViewSkeleton steps={stepCount} />}
    >
      {data && <FunnelStats websiteId={websiteId} id={id} data={data} />}
    </LoadingPanel>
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
  // Held here rather than in its tab, so switching tabs keeps the chosen range.
  const chartRange = useChartDateRange();
  const { data: times } = useFunnelTimesQuery({ websiteId, id });
  const first = data[0]?.visitors || 0;
  const last = data[data.length - 1]?.visitors || 0;
  const cardCount = 2 + Number(times?.total != null);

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
        {times?.total != null && (
          <MetricCard
            label={t(labels.medianTimeToConvert)}
            value={times.total}
            formatValue={formatDuration}
          />
        )}
      </MetricsBar>
      {/* The gap below the tabs matches the gap between the modal's other sections. */}
      <Tabs defaultValue="steps" className="flex-1 gap-6">
        <TabsList>
          <TabsTrigger value="steps">
            <ListOrdered />
            {t(labels.steps)}
          </TabsTrigger>
          <TabsTrigger value="chart">
            <ChartLine />
            {t(labels.conversions)}
          </TabsTrigger>
          <TabsTrigger value="breakdown">
            <Sheet />
            {t(labels.breakdown)}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="steps">
          <FunnelSteps data={data} stepTimes={times?.steps} />
        </TabsContent>
        <TabsContent value="chart" className="flex-col [&:not([hidden])]:flex">
          <FunnelChart websiteId={websiteId} id={id} range={chartRange} />
        </TabsContent>
        <TabsContent value="breakdown" className="flex-col [&:not([hidden])]:flex">
          <FunnelBreakdown websiteId={websiteId} id={id} steps={data} />
        </TabsContent>
      </Tabs>
    </Column>
  );
}
