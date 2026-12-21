import {
  Column,
  Icon,
  Row,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Text,
} from '@umami/react-zen';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import {
  MetricsBarSkeleton,
  TableSkeleton,
  TextSkeleton,
} from '@/components/common/LoadingSkeletons';
import {
  useGoalChartQuery,
  useGoalDefinitionQuery,
  useGoalSummaryQuery,
  useMessages,
  useNavigation,
} from '@/components/hooks';
import { ChartLine, Eye, Sheet } from '@/components/icons';
import { MetricCard } from '@/components/metrics/MetricCard';
import { MetricsBar } from '@/components/metrics/MetricsBar';
import { Lightning, Target } from '@/components/svg';
import { formatLongNumber } from '@/lib/format';
import type { GoalResult } from '@/queries/sql/goals/getGoal';
import { type ChartDateRange, ConversionOverTime, useChartDateRange } from '../funnels/FunnelChart';
import { formatDuration, formatPercent } from '../funnels/format';
import { ReportModal, ReportUnavailable, useReportModal } from '../ReportModal';
import { GoalBreakdown } from './GoalBreakdown';
import { GoalEditButton } from './GoalEditButton';
import { useGoalStats } from './useGoalStats';

interface GoalDefinition {
  id: string;
  name: string;
  type: string;
  websiteId: string;
  parameters: { type: string; value: string };
}

/** The goal named by the `goal` URL parameter, opened over the goals list. */
export function GoalModal({ websiteId }: { websiteId: string }) {
  const { id, close } = useReportModal('goal');
  const { pathname } = useNavigation();
  const isSharePage = pathname.includes('/share/');
  const { data, isLoading } = useGoalDefinitionQuery(websiteId, id || '');
  // A link to a deleted goal, or to another website's, shows as unavailable.
  const definition =
    data?.type === 'goal' && data.websiteId === websiteId ? (data as GoalDefinition) : undefined;

  const renderContent = () => {
    if (isLoading) {
      return <GoalViewSkeleton />;
    }

    if (!definition) {
      return (
        <ReportUnavailable
          title="Goal unavailable"
          description="This saved goal is no longer available for this website."
        />
      );
    }

    return <GoalView websiteId={websiteId} id={definition.id} />;
  };

  return (
    <ReportModal
      open={!!id}
      label={definition?.name}
      icon={<Target />}
      title={isLoading ? <TextSkeleton title lines={1} /> : definition?.name}
      subtitle={definition && <GoalTarget {...definition.parameters} />}
      actions={
        definition &&
        !isSharePage && (
          <GoalEditButton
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

/** What the goal counts: a page path or an event name. */
function GoalTarget({ type, value }: { type: string; value: string }) {
  return (
    <Row alignItems="center" gap="2" minWidth="0">
      <Icon size="sm" color="muted">
        {type === 'path' ? <Eye /> : <Lightning />}
      </Icon>
      <Text color="muted" truncate title={value}>
        {value}
      </Text>
    </Row>
  );
}

function GoalViewSkeleton() {
  return (
    <Column gap="6">
      <MetricsBarSkeleton count={4} />
      <TableSkeleton columns={3} />
    </Column>
  );
}

function GoalView({ websiteId, id }: { websiteId: string; id: string }) {
  const { data, isLoading, error } = useGoalStats(websiteId, id);

  return (
    <LoadingPanel
      data={data}
      isLoading={isLoading}
      error={error}
      renderLoading={() => <GoalViewSkeleton />}
    >
      {data && <GoalStats websiteId={websiteId} id={id} data={data} />}
    </LoadingPanel>
  );
}

function GoalStats({ websiteId, id, data }: { websiteId: string; id: string; data: GoalResult }) {
  const { t, labels } = useMessages();
  const { data: summary } = useGoalSummaryQuery({ websiteId, id });
  // Held here rather than in its tab, so switching tabs keeps the chosen range.
  const chartRange = useChartDateRange();
  const num = Number(data.num) || 0;
  const total = Number(data.total) || 0;
  const cardCount = 2 + Number(!!summary) + Number(summary?.median != null);

  return (
    <Column gap="6">
      {/* Two per row until there is room for every card's large value on one row. */}
      <MetricsBar columns={{ base: 'repeat(2, 1fr)', xl: `repeat(${cardCount}, 1fr)` }}>
        <MetricCard
          label={t(labels.conversionRate)}
          value={total ? num / total : 0}
          formatValue={formatPercent}
        />
        <MetricCard
          label={t(labels.visitors)}
          value={num}
          formatValue={n => `${formatLongNumber(total)} → ${formatLongNumber(n)}`}
        />
        {summary && (
          // Not a MetricCard, so the per-visitor average fits on the value line. The label and value
          // are styled to match MetricCard's.
          <Column justifyContent="center" paddingX="6" paddingY="4" gap="2" minWidth="0">
            <Text weight="medium" color="muted" wrap="nowrap">
              {t(labels.completions)}
            </Text>
            <Row alignItems="baseline" gap="3" minWidth="0">
              <Text
                size="4xl"
                weight="bold"
                wrap="nowrap"
                className="tabular-nums"
                title={summary.completions.toString()}
              >
                {formatLongNumber(summary.completions)}
              </Text>
              {num > 0 && (
                <Text color="muted" wrap="nowrap">
                  {`${Number((summary.completions / num).toFixed(1))} ${t(labels.perVisitor)}`}
                </Text>
              )}
            </Row>
          </Column>
        )}
        {summary?.median != null && (
          <MetricCard
            label={t(labels.medianTimeToConvert)}
            value={summary.median}
            formatValue={formatDuration}
          />
        )}
      </MetricsBar>
      {/*
        The trend comes first: it answers whether conversion is getting better or worse. The gap
        below the tabs matches the gap between the modal's other sections.
      */}
      <Tabs defaultValue="chart" className="flex-1 gap-6">
        <TabsList>
          <TabsTrigger value="chart">
            <ChartLine />
            {t(labels.conversions)}
          </TabsTrigger>
          <TabsTrigger value="breakdown">
            <Sheet />
            {t(labels.breakdown)}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="chart" className="flex-col [&:not([hidden])]:flex">
          <GoalChart websiteId={websiteId} id={id} range={chartRange} />
        </TabsContent>
        <TabsContent value="breakdown" className="flex-col [&:not([hidden])]:flex">
          <GoalBreakdown websiteId={websiteId} id={id} />
        </TabsContent>
      </Tabs>
    </Column>
  );
}

function GoalChart({
  websiteId,
  id,
  range,
}: {
  websiteId: string;
  id: string;
  range: ChartDateRange;
}) {
  const { startDate, endDate, unit } = range;
  const query = useGoalChartQuery({ websiteId, id, startDate, endDate, unit });

  return <ConversionOverTime range={range} {...query} />;
}
