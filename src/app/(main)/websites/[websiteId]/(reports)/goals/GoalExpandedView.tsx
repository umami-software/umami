import {
  Column,
  Heading,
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
import { File } from '@/components/icons';
import { MetricCard } from '@/components/metrics/MetricCard';
import { MetricsBar } from '@/components/metrics/MetricsBar';
import { Lightning } from '@/components/svg';
import { formatLongNumber } from '@/lib/format';
import type { GoalResult } from '@/queries/sql/goals/getGoal';
import { type ChartDateRange, ConversionOverTime, useChartDateRange } from '../funnels/FunnelChart';
import { formatDuration, formatPercent } from '../funnels/format';
import {
  ReportModal,
  ReportModalCloseButton,
  ReportUnavailable,
  useReportModal,
} from '../ReportModal';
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
          onClose={close}
        />
      );
    }

    return <GoalView websiteId={websiteId} definition={definition} onClose={close} />;
  };

  return (
    <ReportModal open={!!id} label={definition?.name} onClose={close}>
      {id && renderContent()}
    </ReportModal>
  );
}

function GoalViewSkeleton({ header = true }: { header?: boolean }) {
  return (
    <Column gap="6">
      {header && <TextSkeleton title lines={1} />}
      <MetricsBarSkeleton count={4} />
      <TableSkeleton columns={3} />
    </Column>
  );
}

function GoalView({
  websiteId,
  definition,
  onClose,
}: {
  websiteId: string;
  definition: GoalDefinition;
  onClose: () => void;
}) {
  const { pathname } = useNavigation();
  const isSharePage = pathname.includes('/share/');
  const { id, name } = definition;
  const { type, value } = definition.parameters;
  const { data, isLoading, error } = useGoalStats(websiteId, id);

  return (
    <Column gap="6">
      <Row justifyContent="space-between" alignItems="flex-start" gap>
        <Column gap="2" minWidth="0">
          <Heading size="2xl">{name}</Heading>
          <Row alignItems="center" gap="2" minWidth="0">
            <Icon size="sm" color="muted">
              {type === 'path' ? <File /> : <Lightning />}
            </Icon>
            <Text color="muted" truncate title={value}>
              {value}
            </Text>
          </Row>
        </Column>
        <Row alignItems="center" gap="1">
          {!isSharePage && (
            <GoalEditButton websiteId={websiteId} id={id} name={name} onDelete={onClose} />
          )}
          <ReportModalCloseButton onClose={onClose} />
        </Row>
      </Row>
      <LoadingPanel
        data={data}
        isLoading={isLoading}
        error={error}
        renderLoading={() => <GoalViewSkeleton header={false} />}
      >
        {data && <GoalStats websiteId={websiteId} id={id} data={data} />}
      </LoadingPanel>
    </Column>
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
          // Not a MetricCard, so the per-visitor average fits on the value line.
          <Column justifyContent="center" paddingX="6" paddingY="4" gap="2" minWidth="0">
            <Text weight="bold" wrap="nowrap">
              {t(labels.completions)}
            </Text>
            <Row alignItems="baseline" gap="3" minWidth="0">
              <Text size="4xl" weight="bold" wrap="nowrap" title={summary.completions.toString()}>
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
      {/* The trend comes first: it answers whether conversion is getting better or worse. */}
      <Tabs defaultValue="chart">
        <TabsList>
          <TabsTrigger value="chart">{t(labels.conversionOverTime)}</TabsTrigger>
          <TabsTrigger value="breakdown">{t(labels.breakdown)}</TabsTrigger>
        </TabsList>
        <TabsContent value="chart">
          <GoalChart websiteId={websiteId} id={id} range={chartRange} />
        </TabsContent>
        <TabsContent value="breakdown">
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
