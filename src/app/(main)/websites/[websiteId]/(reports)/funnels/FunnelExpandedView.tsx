import {
  Badge,
  Box,
  Column,
  Grid,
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
  useOperatorLabels,
} from '@/components/hooks';
import { Clock, File, TrendingDown } from '@/components/icons';
import { MetricCard } from '@/components/metrics/MetricCard';
import { MetricsBar } from '@/components/metrics/MetricsBar';
import { Funnel, Lightning } from '@/components/svg';
import { formatLongNumber } from '@/lib/format';
import type { FunnelResult } from '@/queries/sql/funnels/getFunnel';
import { ReportModal, ReportUnavailable, useReportModal } from '../ReportModal';
import { FunnelBreakdown } from './FunnelBreakdown';
import { FunnelChart, useChartDateRange } from './FunnelChart';
import { FunnelEditButton } from './FunnelEditButton';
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
      <Tabs defaultValue="steps" className="gap-6">
        <TabsList>
          <TabsTrigger value="steps">{t(labels.steps)}</TabsTrigger>
          <TabsTrigger value="chart">{t(labels.conversionOverTime)}</TabsTrigger>
          <TabsTrigger value="breakdown">{t(labels.breakdown)}</TabsTrigger>
        </TabsList>
        <TabsContent value="steps">
          <FunnelSteps data={data} stepTimes={times?.steps} />
        </TabsContent>
        <TabsContent value="chart">
          <FunnelChart websiteId={websiteId} id={id} range={chartRange} />
        </TabsContent>
        <TabsContent value="breakdown">
          <FunnelBreakdown websiteId={websiteId} id={id} steps={data} />
        </TabsContent>
      </Tabs>
    </Column>
  );
}

/**
 * Each step's visitors as a share of the first step, on a numbered rail. Each bar shows, behind it,
 * how far the previous step reached, so the visitors lost in between read as the shaded gap.
 */
function FunnelSteps({ data, stepTimes }: { data: FunnelResult[]; stepTimes?: (number | null)[] }) {
  const { t, labels } = useMessages();
  const { isMobile } = useMobile();
  const operatorLabels = useOperatorLabels();
  const first = data[0]?.visitors || 0;

  return (
    <Column>
      {data.map((step, index) => {
        const { type, value, filters, visitors, previous, dropped, dropoff, remaining } = step;
        const isLast = index === data.length - 1;
        const time = stepTimes?.[index];

        return (
          <Grid key={index} columns="auto minmax(0, 1fr)" gapX={isMobile ? '3' : '5'}>
            {/* The rail: the step's number, joined to the next step's by a line. */}
            <Column alignItems="center">
              <Row
                className="border bg-muted"
                borderRadius="full"
                width="32px"
                height="32px"
                justifyContent="center"
                alignItems="center"
                flexShrink="0"
              >
                <Text weight="bold" size="sm">
                  {index + 1}
                </Text>
              </Row>
              {!isLast && <Box className="bg-border" width="2px" flexGrow="1" />}
            </Column>
            <Column gap="3" paddingBottom={isLast ? undefined : '8'} minWidth="0">
              <Row justifyContent="space-between" alignItems="flex-start" gap="4">
                <Column gap="1" minWidth="0">
                  <Text size="sm" color="muted">
                    {t(type === 'path' ? labels.viewedPage : labels.triggeredEvent)}
                  </Text>
                  <Row alignItems="center" gap="2" minWidth="0">
                    <Icon size="sm" color="muted">
                      {type === 'path' ? <File /> : <Lightning />}
                    </Icon>
                    <Text size="lg" weight="semibold" truncate title={value}>
                      {value}
                    </Text>
                  </Row>
                  {filters?.map((filter, filterIndex) => (
                    <Text key={filterIndex} size="sm" color="muted" truncate>
                      {`${filter.property} ${operatorLabels[filter.operator] ?? filter.operator} ${filter.value}`}
                    </Text>
                  ))}
                </Column>
                <Column alignItems="end" flexShrink="0">
                  <Text weight="bold" size={isMobile ? 'xl' : '2xl'}>
                    {formatPercent(remaining || 0)}
                  </Text>
                  <Text color="muted" title={visitors.toString()} transform="lowercase">
                    {`${formatLongNumber(visitors)} ${t(labels.visitors)}`}
                  </Text>
                </Column>
              </Row>
              <FunnelStepBar
                width={remaining || 0}
                previousWidth={index > 0 && first ? previous / first : 0}
                hasVisitors={visitors > 0}
              />
              {index > 0 && previous > 0 && (
                <Row alignItems="center" gap="4" wrap="wrap">
                  <Row alignItems="center" gap="1">
                    <Icon size="sm" color="muted">
                      <TrendingDown />
                    </Icon>
                    <Text size="sm" color="muted">
                      {t(labels.dropoff)}
                    </Text>
                    <Text size="sm" weight="medium" title={dropped.toString()}>
                      {`${formatLongNumber(dropped)} (${formatPercent(dropoff)})`}
                    </Text>
                  </Row>
                  {time != null && (
                    <Row alignItems="center" gap="1" title={t(labels.medianTimeToConvert)}>
                      <Icon size="sm" color="muted">
                        <Clock />
                      </Icon>
                      <Text size="sm" color="muted">
                        {formatDuration(time)}
                      </Text>
                    </Row>
                  )}
                </Row>
              )}
            </Column>
          </Grid>
        );
      })}
    </Column>
  );
}

/**
 * A step's bar on a shaded track, left aligned so steps compare by length. The tinted bar behind it
 * is the previous step's length.
 */
function FunnelStepBar({
  width,
  previousWidth,
  hasVisitors,
}: {
  width: number;
  previousWidth: number;
  hasVisitors: boolean;
}) {
  const { isMobile } = useMobile();

  return (
    <Box
      position="relative"
      backgroundColor="muted"
      borderRadius
      overflow="hidden"
      height={isMobile ? '20px' : '28px'}
    >
      {previousWidth > 0 && (
        <Box
          position="absolute"
          top="0"
          bottom="0"
          left="0"
          style={{
            width: `${previousWidth * 100}%`,
            background: 'var(--primary)',
            opacity: 0.2,
          }}
        />
      )}
      <Box
        position="absolute"
        top="0"
        bottom="0"
        left="0"
        borderRadius
        style={{
          width: `${width * 100}%`,
          // A step with visitors never draws as nothing, however small its share.
          minWidth: hasVisitors ? '3px' : 0,
          background: 'var(--primary)',
        }}
      />
    </Box>
  );
}
